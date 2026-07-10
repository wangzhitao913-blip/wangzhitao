const api = require('../../../utils/api');
const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];

Page({
  data: {
    keyword: '',
    list: [],
    searched: false,
    loading: true,
    loadingMore: false,
    hasMore: true,
    page: 1,
    pageSize: 20
  },

  onShow() {
    this.resetAndLoad();
  },

  resetAndLoad() {
    this.setData({ page: 1, hasMore: true, list: [] });
    this.loadData(false);
  },

  onSearchInput(e) {
    this.setData({ keyword: e.detail.value });
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => {
      if (this.data.keyword.trim()) {
        this.doSearch();
      }
    }, 300);
  },

  doSearch() {
    this.setData({ searched: true, page: 1, hasMore: true, list: [] });
    this.loadData(false);
  },

  clearSearch() {
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this.setData({ keyword: '', searched: false, page: 1, hasMore: true, list: [] });
    this.loadData(false);
  },

  goBack() {
    wx.navigateBack();
  },

  buildMatrix(skus) {
    const colorMap = {};
    skus.forEach(s => {
      if (!colorMap[s.color]) colorMap[s.color] = {};
      colorMap[s.color][s.size] = s.stock_quantity;
    });
    return Object.keys(colorMap).map(color => ({
      color,
      cells: ALL_SIZES.map(size => ({
        size,
        qty: colorMap[color][size] !== undefined ? colorMap[color][size] : -1
      }))
    }));
  },

  async loadData(append) {
    if (append) {
      this.setData({ loadingMore: true });
    } else {
      this.setData({ loading: true });
    }
    try {
      const res = await api.getStockOverview({
        keyword: this.data.keyword.trim(),
        page: this.data.page,
        pageSize: this.data.pageSize
      });
      const serverList = (res.data && res.data.list) || [];
      const total = (res.data && res.data.total) || 0;

      const mapped = serverList.map(item => {
        const skus = item.skus || [];
        return {
          id: item.id,
          product_code: String(item.product_code || ''),
          name: String(item.name || ''),
          image: api.fixImageUrl(item.image),
          total_stock: Number(skus.reduce((s, v) => s + (v.stock_quantity || 0), 0)),
          _hasLowStock: !!skus.some(v => v.stock_quantity < 5),
          _expanded: false,
          _matrixSizes: ALL_SIZES,
          _matrixRows: this.buildMatrix(skus)
        };
      });

      const finalList = append ? this.data.list.concat(mapped) : mapped;

      this.setData({
        list: finalList,
        searched: true,
        loading: false,
        loadingMore: false,
        hasMore: total > 0 ? finalList.length < total : false
      });
    } catch (e) {
      console.error('加载库存失败:', e);
      this.setData({ loading: false, loadingMore: false, searched: true });
    }
  },

  onReachBottom() {
    if (!this.data.hasMore || this.data.loadingMore) return;
    this.setData({ page: this.data.page + 1 });
    this.loadData(true);
  },

  toggleExpand(e) {
    const idx = e.currentTarget.dataset.index;
    const key = 'list[' + idx + ']._expanded';
    this.setData({ [key]: !this.data.list[idx]._expanded });
  },

  goEditProduct(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/product/edit/edit?id=' + id });
  }
});
