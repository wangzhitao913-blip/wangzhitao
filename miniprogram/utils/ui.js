/**
 * 通用 UI 工具模块
 * 提供 Toast、确认弹窗、骨架屏等通用组件
 */

/**
 * 显示成功 Toast
 */
function showSuccess(title, duration = 2000) {
  wx.showToast({ title, icon: 'success', duration });
}

/**
 * 显示错误 Toast
 */
function showError(title, duration = 2000) {
  wx.showToast({ title, icon: 'error', duration });
}

/**
 * 显示普通提示 Toast
 */
function showToast(title, icon = 'none', duration = 2000) {
  wx.showToast({ title, icon, duration });
}

/**
 * 显示确认弹窗
 * @param {Object} options - { title, content, confirmText, cancelText, onConfirm, danger }
 */
function showConfirm(options) {
  const {
    title = '提示',
    content = '',
    confirmText = '确定',
    cancelText = '取消',
    onConfirm,
    danger = false
  } = options;

  wx.showModal({
    title,
    content,
    confirmText,
    cancelText,
    confirmColor: danger ? '#FF3141' : '#0052D9',
    success(res) {
      if (res.confirm && onConfirm) {
        onConfirm();
      }
    }
  });
}

/**
 * 显示 Loading
 */
function showLoading(title = '加载中...') {
  wx.showLoading({ title, mask: true });
}

/**
 * 隐藏 Loading
 */
function hideLoading() {
  wx.hideLoading();
}

/**
 * 格式化日期时间
 * @param {String|Date} dateStr
 * @param {Boolean} showTime 是否显示时间
 */
function formatDate(dateStr, showTime = true) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const pad = (n) => String(n).padStart(2, '0');
  const date = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  if (!showTime) return date;
  return date + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

/**
 * 防抖函数
 */
function debounce(fn, delay = 500) {
  let timer = null;
  return function (...args) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * 生成唯一 ID（客户端用）
 */
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

module.exports = {
  showSuccess,
  showError,
  showToast,
  showConfirm,
  showLoading,
  hideLoading,
  formatDate,
  debounce,
  generateId
};