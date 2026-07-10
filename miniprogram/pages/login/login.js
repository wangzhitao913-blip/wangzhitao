const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    username: '',
    password: '',
    errorMsg: '',
    loading: false,
    wxLoading: false
  },

  onLoad() {
    if (app.globalData.loggedIn) {
      wx.switchTab({ url: '/pages/index/index' });
    }
  },

  onUsernameInput(e) {
    this.setData({ username: e.detail.value, errorMsg: '' });
  },

  onPasswordInput(e) {
    this.setData({ password: e.detail.value, errorMsg: '' });
  },

  async onLogin() {
    const { username, password } = this.data;
    if (!username.trim()) {
      this.setData({ errorMsg: '请输入用户名' });
      return;
    }
    if (!password) {
      this.setData({ errorMsg: '请输入密码' });
      return;
    }

    this.setData({ loading: true, errorMsg: '' });
    try {
      const res = await api.login({ username: username.trim(), password });
      app.setAuthToken(res.data.token);
      app.setLoggedIn(true);
      app.setUserInfo(res.data.user);
      this.setData({ loading: false });
      wx.switchTab({ url: '/pages/index/index' });
    } catch (e) {
      this.setData({ errorMsg: e.message || '登录失败，请重试', loading: false });
    }
  },

  onWxLogin() {
    this.setData({ wxLoading: true, errorMsg: '' });
    wx.login({
      success: async (loginRes) => {
        if (!loginRes.code) {
          this.setData({ errorMsg: '获取微信登录凭证失败', wxLoading: false });
          return;
        }
        try {
          const res = await api.wxLogin(loginRes.code);
          app.setAuthToken(res.data.token);
          app.setLoggedIn(true);
          app.setUserInfo(res.data.user);
          this.setData({ wxLoading: false });
          wx.switchTab({ url: '/pages/index/index' });
        } catch (e) {
          this.setData({ errorMsg: e.message || '微信登录失败', wxLoading: false });
        }
      },
      fail: () => {
        this.setData({ errorMsg: '微信登录取消', wxLoading: false });
      }
    });
  },

  goRegister() {
    wx.navigateTo({ url: '/pages/register/register' });
  }
});
