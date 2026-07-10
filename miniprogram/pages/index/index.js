const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    currentTime: '',
    todayInCount: 0,
    todayOutCount: 0,
    totalSkus: '--',
    lowStockCount: 0,
    recentLogs: [],
    totalLogs: 0,
    loading: true,
    userInfo: null
  },

  onShow() {
    if (!app.checkLogin()) return;
    // 首次 onShow 时，等待 app 验证 token 后重试
    if (!app.globalData._profileChecked) {
      this._waitTimer = setTimeout(() => { this._lastLoadTime = 0; this.onShow(); }, 2000);
      return;
    }
    // token 验证完成但已清空，说明已过期，交给 checkLogin 处理
    if (!app.globalData.authToken && app.globalData.loggedIn) {
      app.checkLogin();
      return;
    }
    this.setData({ userInfo: app.globalData.userInfo });
    this.updateTime();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.updateTime(), 30000);
    // 30秒内不重复加载
    const now = Date.now();
    if (!this._lastLoadTime || now - this._lastLoadTime > 30000) {
      this._lastLoadTime = now;
      this.loadData();
    }
  },

  onHide() {
    if (this.timer) clearInterval(this.timer);
  },

  onUnload() {
    if (this.timer) clearInterval(this.timer);
  },

  updateTime() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    this.setData({ currentTime: h + ':' + m + ':' + s });
  },

  async loadData() {
    this.setData({ loading: true });
    try {
      const [statsRes, overviewRes, logsRes, todayRes] = await Promise.all([
        api.request('/dashboard/stats').catch(() => ({ data: {} })),
        api.getStockOverview({}).catch(() => ({ data: { list: [] } })),
        api.getLogs({ pageSize: 10 }).catch(() => ({ data: { list: [] } })),
        api.getTodayStats().catch(() => ({ data: {} }))
      ]);

      const threshold = (statsRes.data && statsRes.data.lowStockThreshold) || 5;
      const overviewData = (overviewRes.data && overviewRes.data.list) || [];
      const todayData = todayRes.data || {};
      const logs = (logsRes.data && logsRes.data.list) || [];

      let totalSkus = 0;
      let lowCount = 0;
      overviewData.forEach(p => {
        const skus = p.skus || [];
        totalSkus += skus.length;
        skus.forEach(s => {
          if (s.stock_quantity < threshold) lowCount++;
        });
      });

      this.setData({
        totalSkus,
        lowStockCount: lowCount,
        todayInCount: todayData.todayInCount || 0,
        todayOutCount: todayData.todayOutCount || 0,
        recentLogs: logs.slice(0, 10),
        totalLogs: logs.length,
        loading: false
      });
    } catch (e) {
      wx.showToast({ title: '数据加载失败', icon: 'none' });
      this.setData({ loading: false });
    }
  },

  navigate(e) {
    wx.navigateTo({ url: e.currentTarget.dataset.url });
  }
});
