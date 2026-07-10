const app = getApp();

Page({
  onLoad() {
    if (app.globalData.loggedIn) {
      wx.switchTab({ url: '/pages/index/index' });
    } else {
      wx.redirectTo({ url: '/pages/login/login' });
    }
  }
});
