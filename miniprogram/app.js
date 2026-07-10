App({
  globalData: {
    loggedIn: false,
    serverUrl: 'http://127.0.0.1:3000/api',
    authToken: '',
    userInfo: null,
    statusBarHeight: 20,
  },

  onLaunch() {
    try {
      const windowInfo = wx.getWindowInfo();
      this.globalData.statusBarHeight = windowInfo.statusBarHeight || 20;
    } catch (e) {}

    const loggedIn = wx.getStorageSync('loggedIn');
    if (loggedIn) {
      this.globalData.loggedIn = true;
    }
    const savedServerUrl = wx.getStorageSync('serverUrl');
    if (savedServerUrl) {
      this.globalData.serverUrl = savedServerUrl;
    }
    const savedToken = wx.getStorageSync('authToken');
    if (savedToken) {
      this.globalData.authToken = savedToken;
    }
    const savedUserInfo = wx.getStorageSync('userInfo');
    if (savedUserInfo) {
      this.globalData.userInfo = savedUserInfo;
    }

    // 启动时静默验证 token（仅认证失败才清登录态，网络错误忽略）
    this.globalData._profileChecked = false;
    if (this.globalData.authToken) {
      const api = require('./utils/api');
      api.getProfile().then(res => {
        if (res.data) {
          this.globalData.userInfo = res.data;
          wx.setStorageSync('userInfo', res.data);
        }
      }).catch(err => {
        if (err && err.message && !/网络|failure|timeout/i.test(err.message)) {
          this.clearAuth();
        }
      }).finally(() => {
        this.globalData._profileChecked = true;
      });
    } else {
      this.globalData._profileChecked = true;
    }
  },

  setLoggedIn(status) {
    this.globalData.loggedIn = status;
    wx.setStorageSync('loggedIn', status);
  },

  setAuthToken(token) {
    this.globalData.authToken = token;
    wx.setStorageSync('authToken', token);
  },

  setUserInfo(user) {
    this.globalData.userInfo = user;
    wx.setStorageSync('userInfo', user);
  },

  setServerUrl(url) {
    this.globalData.serverUrl = url;
    wx.setStorageSync('serverUrl', url);
  },

  clearAuth() {
    this.globalData.loggedIn = false;
    this.globalData.authToken = '';
    this.globalData.userInfo = null;
    wx.removeStorageSync('loggedIn');
    wx.removeStorageSync('authToken');
    wx.removeStorageSync('userInfo');
  },

  checkLogin() {
    if (!this.globalData.loggedIn) {
      wx.reLaunch({ url: '/pages/login/login' });
      return false;
    }
    return true;
  },
});
