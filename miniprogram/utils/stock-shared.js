const api = require('./api');

/**
 * 出入库页面共享逻辑工厂函数
 * @param {Object} options
 * @param {'in'|'out'} options.type - 操作方向
 * @param {string} options.storageKey - 本地存储键名
 * @param {Function} options.skuListApi - SKU列表接口
 * @param {Function} options.submitApi - 提交接口
 * @param {string} options.submitLabel - 提示文字（入库/出库）
 */
function createStockPage(options) {
  const { type, storageKey, skuListApi, submitApi, submitLabel } = options;
  const isOut = type === 'out';

  return {
    data: Object.assign({
      step: 1,
      keyword: '',
      products: [],
      searched: false,
      loading: false,
      recentProducts: [],
      selectedProduct: null,
      skuList: [],
      submitting: false,
      remark: '',
      showQuickFillModal: false,
      quickFillValue: ''
    }, isOut ? { showConfirmModal: false, confirmItems: [] } : {}),

    onShow() {
      this.loadRecentProducts();
      if (this.data.products.length === 0 && !this.data.searched) {
        this.loadInitialProducts();
      }
    },

    onLoad(opts) {
      // 支持从预警页跳转自动选中商品
      if (opts && opts.id) {
        this._pendingProductId = opts.id;
      }
    },

    loadRecentProducts() {
      try {
        const recent = wx.getStorageSync(storageKey) || [];
        this.setData({ recentProducts: recent.slice(0, 5) });
      } catch (e) {}
    },

    saveRecentProduct(product) {
      try {
        let recent = wx.getStorageSync(storageKey) || [];
        recent = recent.filter(p => p.id !== product.id);
        recent.unshift({ id: product.id, product_code: product.product_code || product.code, name: product.name });
        if (recent.length > 10) recent = recent.slice(0, 10);
        wx.setStorageSync(storageKey, recent);
      } catch (e) {}
    },

    async loadInitialProducts() {
      this.setData({ loading: true });
      try {
        const res = await api.getProducts({ pageSize: 30 });
        const products = res.data.list || [];
        this.setData({ products, loading: false });
        // 从预警页跳转自动选中商品
        if (this._pendingProductId) {
          const pid = this._pendingProductId;
          this._pendingProductId = null;
          const match = products.find(p => String(p.id) === String(pid));
          if (match) {
            this.selectProduct({ currentTarget: { dataset: { id: match.id, code: match.product_code, name: match.name } } });
          }
        }
      } catch (e) {
        this.setData({ loading: false });
      }
    },

    goBack() {
      if (this.data.step === 2) {
        this.backToStep1();
        return;
      }
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack();
      } else {
        wx.switchTab({ url: '/pages/index/index' });
      }
    },

    onSearchInput(e) {
      const val = e.detail.value;
      this.setData({ keyword: val });
      if (this._searchTimer) clearTimeout(this._searchTimer);
      this._searchTimer = setTimeout(() => {
        this.doSearch();
      }, 300);
    },

    async doSearch() {
      const kw = this.data.keyword.trim();
      this.setData({ loading: true, searched: true });
      try {
        const res = await api.getProducts({ keyword: kw, pageSize: 30 });
        this.setData({ products: res.data.list || [], loading: false });
      } catch (e) {
        wx.showToast({ title: '搜索失败', icon: 'none' });
        this.setData({ loading: false });
      }
    },

    async selectProduct(e) {
      const { id, code, name } = e.currentTarget.dataset;
      this.setData({ selectedProduct: { id, code, name } });
      this.saveRecentProduct({ id, product_code: code, name });
      await this.loadSkus(id);
      this.setData({ step: 2 });
    },

    async quickSelect(e) {
      this.selectProduct(e);
    },

    async loadSkus(productId) {
      wx.showLoading({ title: '加载中...' });
      try {
        const res = await skuListApi(productId);
        const skus = (res.data || []).map(s => ({
          ...s,
          _qty: '',
          ...(isOut ? { _overStock: false } : { _error: false })
        }));
        this.setData({ skuList: skus });
      } catch (e) {
        wx.showToast({ title: '加载SKU失败', icon: 'none' });
      } finally {
        wx.hideLoading();
      }
    },

    onQtyInput(e) {
      const idx = e.currentTarget.dataset.index;
      const val = e.detail.value;
      if (isOut) {
        const qty = parseInt(val);
        const sku = this.data.skuList[idx];
        const over = val && !isNaN(qty) && qty > sku.stock_quantity;
        this.setData({
          ['skuList[' + idx + ']._qty']: val,
          ['skuList[' + idx + ']._overStock']: over
        });
      } else {
        this.setData({
          ['skuList[' + idx + ']._qty']: val,
          ['skuList[' + idx + ']._error']: false
        });
      }
    },

    clearAll() {
      const resetField = isOut ? { _overStock: false } : { _error: false };
      const updated = this.data.skuList.map(s => ({ ...s, _qty: '', ...resetField }));
      this.setData({ skuList: updated });
    },

    showQuickFill() {
      this.setData({ showQuickFillModal: true, quickFillValue: '' });
    },
    hideQuickFill() {
      this.setData({ showQuickFillModal: false });
    },
    onQuickFillInput(e) {
      this.setData({ quickFillValue: e.detail.value });
    },
    applyQuickFill() {
      const val = this.data.quickFillValue;
      if (!val) { this.hideQuickFill(); return; }
      const qty = parseInt(val);
      if (isNaN(qty) || qty <= 0) {
        wx.showToast({ title: '请输入有效数字', icon: 'none' });
        return;
      }
      const updated = this.data.skuList.map(s => {
        if (!s._qty || s._qty === '' || parseInt(s._qty) === 0) {
          const extra = isOut ? { _overStock: qty > s.stock_quantity } : {};
          return { ...s, _qty: String(qty), ...extra };
        }
        return s;
      });
      this.setData({ skuList: updated, showQuickFillModal: false });
    },

    onRemarkInput(e) {
      this.setData({ remark: e.detail.value });
    },

    backToStep1() {
      this.setData({ step: 1, skuList: [], selectedProduct: null });
    },

    noop() {},

    _collectItems() {
      const items = [];
      let hasOver = false;
      this.data.skuList.forEach(s => {
        const qty = parseInt(s._qty);
        if (qty && qty > 0 && !isNaN(qty)) {
          if (isOut && qty > s.stock_quantity) hasOver = true;
          items.push({ skuId: s.id, quantity: qty });
        }
      });
      return { items, hasOver };
    },

    async _doSubmit(items) {
      this.setData({ submitting: true });
      try {
        await submitApi({
          productId: this.data.selectedProduct.id,
          items,
          remark: this.data.remark
        });
        const { showSuccess } = require('./ui');
        showSuccess(submitLabel + '成功');
        setTimeout(() => {
          const pages = getCurrentPages();
          if (pages.length > 1) wx.navigateBack();
          else wx.switchTab({ url: '/pages/index/index' });
        }, 1500);
      } catch (e) {
        wx.showModal({ title: submitLabel + '失败', content: e.message || '请重试', showCancel: false });
      } finally {
        this.setData({ submitting: false });
      }
    },

    // 入库提交
    submitIn() {
      const { items } = this._collectItems();
      if (items.length === 0) {
        wx.showToast({ title: '请至少填写一个' + submitLabel + '数量', icon: 'none' });
        return;
      }
      this._doSubmit(items);
    },

    // 出库确认
    confirmSubmit() {
      const { items, hasOver } = this._collectItems();
      if (items.length === 0) {
        wx.showToast({ title: '请至少填写一个出库数量', icon: 'none' });
        return;
      }
      if (hasOver) {
        wx.showToast({ title: '存在超额出库，请修正', icon: 'none' });
        return;
      }
      this.setData({ showConfirmModal: true, confirmItems: items });
    },

    hideConfirmModal() {
      this.setData({ showConfirmModal: false });
    },

    submitOut() {
      this.setData({ showConfirmModal: false });
      this._doSubmit(this.data.confirmItems);
    }
  };
}

module.exports = { createStockPage };
