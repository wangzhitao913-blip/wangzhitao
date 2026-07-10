const api = require('../../../utils/api');

Page({
  data: { list: [], loading: true },

  onShow() { this.loadData(); },

  goBack() { wx.navigateBack(); },

  async loadData() {
    this.setData({ loading: true });
    try {
      const res = await api.getLowStock();
      let list = (res.data?.list || []).map(item => ({ ...item, image: api.fixImageUrl(item.image) }));
      // 按库存从低到高排列
      list.sort((a, b) => a.stock_quantity - b.stock_quantity);
      this.setData({ list, loading: false });
    } catch (e) {
      console.error('加载预警失败:', e);
      this.setData({ loading: false });
    }
  },

  goInbound(e) {
    const { code, id } = e.currentTarget.dataset;
    // 跳转入库页，可以传递款号参数供自动选中
    wx.navigateTo({ url: '/pages/stock/in/in?code=' + (code || '') + '&id=' + (id || '') });
  }
});