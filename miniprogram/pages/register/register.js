const api = require('../../utils/api');

Page({
  data: {
    username: '',
    password: '',
    confirmPassword: '',
    errorMsg: '',
    loading: false
  },

  onUsernameInput(e) {
    this.setData({ username: e.detail.value, errorMsg: '' });
  },

  onPasswordInput(e) {
    this.setData({ password: e.detail.value, errorMsg: '' });
  },

  onConfirmInput(e) {
    this.setData({ confirmPassword: e.detail.value, errorMsg: '' });
  },

  async onRegister() {
    const { username, password, confirmPassword } = this.data;
    const trimUsername = username.trim();

    if (!trimUsername) {
      this.setData({ errorMsg: '请输入用户名' });
      return;
    }
    if (trimUsername.length < 3) {
      this.setData({ errorMsg: '用户名至少3个字符' });
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(trimUsername)) {
      this.setData({ errorMsg: '用户名只能包含字母、数字和下划线' });
      return;
    }
    if (password.length < 6) {
      this.setData({ errorMsg: '密码至少6位' });
      return;
    }
    if (password !== confirmPassword) {
      this.setData({ errorMsg: '两次输入的密码不一致' });
      return;
    }

    this.setData({ loading: true, errorMsg: '' });
    try {
      await api.register({ username: trimUsername, password });
      this.setData({ loading: false });
      wx.showToast({ title: '注册成功', icon: 'success' });
      setTimeout(() => {
        wx.navigateBack();
      }, 1500);
    } catch (e) {
      this.setData({ errorMsg: e.message || '注册失败', loading: false });
    }
  },

  goLogin() {
    wx.navigateBack();
  }
});
