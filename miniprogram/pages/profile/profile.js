const app = getApp();
const api = require('../../utils/api');
const { chooseAndUploadImage } = require('../../utils/upload');

Page({
  data: {
    userInfo: null,
    lowStockCount: 0,
    isWxUser: false,
    hasPassword: false,
    showEditModal: false,
    editForm: { nickname: '', phone: '' },
    saving: false,
    showPasswordModal: false,
    passwordForm: { oldPassword: '', newPassword: '', confirmPassword: '' },
    changingPwd: false,
    showSetPwdModal: false,
    setPwdForm: { newPassword: '', confirmPassword: '' },
    settingPwd: false
  },

  onShow() {
    if (!app.checkLogin()) return;
    // 60秒内不重复加载
    const now = Date.now();
    if (!this._lastLoadTime || now - this._lastLoadTime > 60000) {
      this._lastLoadTime = now;
      this.loadProfile();
      this.loadLowStock();
    }
  },

  async loadProfile() {
    try {
      const res = await api.getProfile();
      const user = res.data;
      if (user.avatar) user.avatar = api.fixImageUrl(user.avatar);
      this.setData({ userInfo: user, isWxUser: !user.has_password, hasPassword: !!user.has_password });
      app.setUserInfo(user);
    } catch (e) {
      console.warn('获取用户资料失败:', e);
    }
  },

  async loadLowStock() {
    try {
      const res = await api.getLowStock();
      this.setData({ lowStockCount: (res.data?.list || []).length });
    } catch (e) {
      // ignore
    }
  },

  // 更换头像
  async onChangeAvatar() {
    try {
      const { url, path } = await chooseAndUploadImage();
      wx.showLoading({ title: '保存中...' });
      await api.updateProfile({ avatar: url });
      this.setData({ 'userInfo.avatar': path });
      app.setUserInfo(this.data.userInfo);
      wx.hideLoading();
      wx.showToast({ title: '头像已更新', icon: 'success' });
    } catch (e) {
      // 用户取消或上传失败，由 upload.js 处理提示
    }
  },

  // 编辑个人信息
  onEditProfile() {
    this.setData({
      showEditModal: true,
      editForm: {
        nickname: this.data.userInfo.nickname || '',
        phone: this.data.userInfo.phone || ''
      }
    });
  },

  onCloseEditModal() {
    this.setData({ showEditModal: false });
  },

  onEditNickname(e) {
    this.setData({ 'editForm.nickname': e.detail.value });
  },

  onEditPhone(e) {
    this.setData({ 'editForm.phone': e.detail.value });
  },

  async onSaveProfile() {
    const { nickname, phone } = this.data.editForm;
    if (!nickname.trim()) {
      wx.showToast({ title: '昵称不能为空', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    try {
      const res = await api.updateProfile({
        nickname: nickname.trim(),
        phone: phone.trim()
      });
      this.setData({
        userInfo: res.data,
        showEditModal: false,
        saving: false
      });
      app.setUserInfo(res.data);
      wx.showToast({ title: '资料已更新', icon: 'success' });
    } catch (e) {
      this.setData({ saving: false });
      wx.showToast({ title: e.message || '更新失败', icon: 'none' });
    }
  },

  // 修改密码
  onShowPasswordModal() {
    this.setData({
      showPasswordModal: true,
      passwordForm: { oldPassword: '', newPassword: '', confirmPassword: '' }
    });
  },

  onClosePasswordModal() {
    this.setData({ showPasswordModal: false });
  },

  onOldPwdInput(e) { this.setData({ 'passwordForm.oldPassword': e.detail.value }); },
  onNewPwdInput(e) { this.setData({ 'passwordForm.newPassword': e.detail.value }); },
  onConfirmPwdInput(e) { this.setData({ 'passwordForm.confirmPassword': e.detail.value }); },

  async onChangePassword() {
    const { oldPassword, newPassword, confirmPassword } = this.data.passwordForm;
    if (!oldPassword || !newPassword) {
      wx.showToast({ title: '请填写完整', icon: 'none' });
      return;
    }
    if (newPassword.length < 6) {
      wx.showToast({ title: '新密码至少6位', icon: 'none' });
      return;
    }
    if (newPassword !== confirmPassword) {
      wx.showToast({ title: '两次密码不一致', icon: 'none' });
      return;
    }
    this.setData({ changingPwd: true });
    try {
      await api.changePassword({ oldPassword, newPassword });
      this.setData({ showPasswordModal: false, changingPwd: false });
      wx.showToast({ title: '密码已修改', icon: 'success' });
    } catch (e) {
      this.setData({ changingPwd: false });
      wx.showToast({ title: e.message || '修改失败', icon: 'none' });
    }
  },

  // 导航到其他页面
  navigateTo(e) {
    wx.navigateTo({ url: e.currentTarget.dataset.url });
  },

  // 关于系统
  onShowAbout() {
    wx.showModal({
      title: '关于系统',
      content: '若希服装管理系统 v1.0\n\n基于微信小程序的仓库管理工具，支持商品管理、出入库、盘点等功能。',
      showCancel: false,
      confirmText: '知道了'
    });
  },

  noop() {},

  // 设置密码（微信用户首次）
  onShowSetPwdModal() {
    this.setData({ showSetPwdModal: true, setPwdForm: { newPassword: '', confirmPassword: '' } });
  },

  onCloseSetPwdModal() {
    this.setData({ showSetPwdModal: false });
  },

  onSetPwdInput(e) { this.setData({ 'setPwdForm.newPassword': e.detail.value }); },
  onSetPwdConfirmInput(e) { this.setData({ 'setPwdForm.confirmPassword': e.detail.value }); },

  async onSetPassword() {
    const { newPassword, confirmPassword } = this.data.setPwdForm;
    if (!newPassword) {
      wx.showToast({ title: '请输入密码', icon: 'none' }); return;
    }
    if (newPassword.length < 6) {
      wx.showToast({ title: '密码至少6位', icon: 'none' }); return;
    }
    if (newPassword !== confirmPassword) {
      wx.showToast({ title: '两次密码不一致', icon: 'none' }); return;
    }
    this.setData({ settingPwd: true });
    try {
      await api.setPassword({ newPassword });
      this.setData({ showSetPwdModal: false, settingPwd: false, hasPassword: true });
      wx.showModal({
        title: '密码设置成功',
        content: '您的登录账号为：' + this.data.userInfo.username + '\n现在可以用账号密码登录管理后台',
        showCancel: false,
        confirmText: '知道了'
      });
    } catch (e) {
      this.setData({ settingPwd: false });
      wx.showToast({ title: e.message || '设置失败', icon: 'none' });
    }
  },

  // 退出登录
  onLogout() {
    wx.showModal({
      title: '确认退出',
      content: '确定要退出登录吗？',
      confirmColor: '#FF3141',
      success: (res) => {
        if (res.confirm) {
          app.clearAuth();
          wx.reLaunch({ url: '/pages/login/login' });
        }
      }
    });
  }
});
