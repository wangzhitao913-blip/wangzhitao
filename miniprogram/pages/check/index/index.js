const api = require('../../../utils/api');

Page({
  data: {
    activeTab: 'active',
    scopeOptions: ['全盘', '指定分类'],
    scopeIndex: 0,
    activeTasks: [],
    doneTasks: [],
    loading: true,
    showCreateModal: false,
    creating: false
  },

  onShow() {
    this.loadTasks();
  },

  goBack() { wx.navigateBack(); },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
    if (tab === 'done' && this.data.doneTasks.length === 0) {
      this.loadTasks();
    }
  },

  async loadTasks() {
    this.setData({ loading: true });
    try {
      const res = await api.getCheckTasks();
      const allTasks = res.data || [];
      const active = [];
      const done = [];

      allTasks.forEach(t => {
        const checkedCount = t.checked_items || 0;
        const total = t.total_items || 0;
        const percent = total > 0 ? Math.round(checkedCount / total * 100) : 0;

        const enriched = {
          ...t,
          _checkedCount: checkedCount,
          _percent: percent,
          _diffCount: t.diff_items || 0,
          _gainCount: t.gain_items || 0,
          _lossCount: t.loss_items || 0
        };

        if (t.status === '已完成') {
          done.push(enriched);
        } else {
          active.push(enriched);
        }
      });

      this.setData({
        activeTasks: active,
        doneTasks: done,
        loading: false
      });
    } catch (e) {
      console.error('加载盘点任务失败:', e);
      this.setData({ loading: false });
    }
  },

  showCreateModal() {
    this.setData({ showCreateModal: true });
  },

  hideCreateModal() {
    this.setData({ showCreateModal: false });
  },

  onScopeChange(e) {
    this.setData({ scopeIndex: parseInt(e.detail.value) });
  },

  noop() {},

  async createTask() {
    const scope = this.data.scopeOptions[this.data.scopeIndex];
    this.setData({ creating: true });
    try {
      const res = await api.createCheckTask({ productIds: [], scope });
      wx.showToast({ title: '创建成功', icon: 'success' });
      this.setData({ showCreateModal: false, scopeIndex: 0 });
      this.loadTasks();
    } catch (e) {
      wx.showModal({ title: '创建失败', content: e.message || '请重试', showCancel: false });
    } finally {
      this.setData({ creating: false });
    }
  },

  openTask(e) {
    wx.navigateTo({ url: '/pages/check/detail/detail?taskId=' + e.currentTarget.dataset.id });
  }
});