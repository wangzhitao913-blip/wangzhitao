const api = require('../../../utils/api');

Page({
  data: {
    taskId: '',
    task: null,
    items: [],
    submitting: false,
    showConfirmModal: false,
    showDiffSummary: false,
    gainCount: 0,
    lossCount: 0,
    sameCount: 0
  },

  onLoad(opts) {
    this.setData({ taskId: opts.taskId });
    this.loadDetail();
  },

  goBack() { wx.navigateBack(); },

  async loadDetail() {
    try {
      const res = await api.getCheckTaskDetail(this.data.taskId);
      const task = res.data.task;
      const items = (res.data.items || []).map(item => {
        if (task.status === '已完成') {
          const diff = item.diff_quantity || 0;
          return {
            ...item,
            _actualVal: String(item.actual_quantity || ''),
            _isDiff: diff !== 0,
            _diffText: diff
          };
        }
        return { ...item, _actualVal: '', _isDiff: false, _diffText: 0 };
      });

      // 如果是已完成状态，计算盈亏汇总
      let showDiffSummary = false;
      let gainCount = 0;
      let lossCount = 0;
      let sameCount = 0;
      if (task.status === '已完成') {
        showDiffSummary = true;
        items.forEach(item => {
          const diff = item.diff_quantity || 0;
          if (diff > 0) gainCount++;
          else if (diff < 0) lossCount++;
          else sameCount++;
        });
      }

      this.setData({
        task,
        items,
        showDiffSummary,
        gainCount,
        lossCount,
        sameCount
      });

      // 恢复草稿（仅进行中的任务）
      if (task.status !== '已完成') {
        this.restoreDraft();
      }
    } catch (e) {
      wx.showToast({ title: '加载失败', icon: 'none' });
    }
  },

  restoreDraft() {
    const draftKey = 'checkDraft_' + this.data.taskId;
    const draft = wx.getStorageSync(draftKey);
    if (!draft || !Array.isArray(draft)) return;

    const draftMap = {};
    draft.forEach(d => { draftMap[d.id] = d._actualVal; });

    const items = this.data.items.map(item => {
      const saved = draftMap[item.id];
      if (saved !== undefined && saved !== '') {
        const actual = parseInt(saved);
        const diff = isNaN(actual) ? 0 : actual - item.book_quantity;
        return {
          ...item,
          _actualVal: saved,
          _isDiff: diff !== 0,
          _diffText: diff
        };
      }
      return item;
    });

    const hasDraft = items.some(i => i._actualVal !== '');
    if (hasDraft) {
      this.setData({ items });
      wx.showToast({ title: '已恢复草稿', icon: 'none', duration: 1500 });
    }
  },

  onActualInput(e) {
    const idx = e.currentTarget.dataset.index;
    const val = e.detail.value;
    const item = this.data.items[idx];
    const book = item.book_quantity;
    const actual = val === '' ? NaN : parseInt(val);

    let diffText = 0;
    let isDiff = false;
    if (val !== '' && !isNaN(actual)) {
      diffText = actual - book;
      isDiff = diffText !== 0;
    } else if (val !== '') {
      diffText = 0;
      isDiff = false;
    }

    this.setData({
      ['items[' + idx + ']._actualVal']: val,
      ['items[' + idx + ']._isDiff']: isDiff,
      ['items[' + idx + ']._diffText']: diffText
    });
  },

  noop() {},

  saveDraft() {
    // 保存草稿到本地存储
    const draft = this.data.items.map(item => ({
      id: item.id,
      _actualVal: item._actualVal
    }));
    wx.setStorageSync('checkDraft_' + this.data.taskId, draft);
    wx.showToast({ title: '草稿已保存', icon: 'success' });
  },

  confirmSubmit() {
    this.setData({ showConfirmModal: true });
  },

  hideConfirmModal() {
    this.setData({ showConfirmModal: false });
  },

  async submitCheck() {
    this.setData({ showConfirmModal: false, submitting: true });

    const submitItems = [];
    for (let i = 0; i < this.data.items.length; i++) {
      const item = this.data.items[i];
      const val = item._actualVal;
      const actual = val === '' ? item.book_quantity : parseInt(val);
      if (val !== '' && isNaN(actual)) {
        wx.showToast({ title: '请输入有效数字', icon: 'none' });
        this.setData({ submitting: false });
        return;
      }
      submitItems.push({
        id: item.id,
        sku_id: item.sku_id,
        product_id: item.product_id,
        color: item.color,
        size: item.size,
        book_quantity: item.book_quantity,
        actual_quantity: actual
      });
    }

    try {
      const app = getApp();
      const operator = (app && app.globalData.userInfo && app.globalData.userInfo.username) || '未知用户';
      const res = await api.submitCheckTask(this.data.taskId, { items: submitItems, operator });
      // 清除草稿
      wx.removeStorageSync('checkDraft_' + this.data.taskId);
      wx.showToast({ title: '盘点完成', icon: 'success', duration: 2000 });
      setTimeout(() => wx.navigateBack(), 2000);
    } catch (e) {
      wx.showModal({ title: '提交失败', content: e.message || '请重试', showCancel: false });
    } finally {
      this.setData({ submitting: false });
    }
  }
});