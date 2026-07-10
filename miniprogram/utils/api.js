const app = getApp();

// 防重复 401 跳转
let _redirecting = false;

function getBaseUrl() {
  return app ? app.globalData.serverUrl : 'http://127.0.0.1:3000/api';
}

function getServerRoot() {
  return getBaseUrl().replace(/\/api\/?$/, '');
}

function fixImageUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('wxfile://') || url.startsWith('http://tmp')) {
    return url;
  }
  return getServerRoot() + (url.startsWith('/') ? '' : '/') + url;
}

function getAuthToken() {
  return app ? app.globalData.authToken : '';
}

// 连接类错误自动重试（处理微信开发者工具启动时网络未就绪的情况）
function isConnectionError(errMsg) {
  return /(ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_CONNECTION_TIMED_OUT|ERR_PROXY_CONNECTION_FAILED|timeout)/i.test(errMsg || '');
}

function request(url, options = {}) {
  const maxRetries = 3;
  const retryDelays = [500, 1000, 2000];

  return new Promise((resolve, reject) => {
    let attempt = 0;

    function doRequest() {
      const BASE_URL = getBaseUrl();
      wx.request({
        url: BASE_URL + url,
        method: options.method || 'GET',
        data: options.data || {},
        timeout: 10000,
        header: {
          'Content-Type': 'application/json',
          'x-auth-token': getAuthToken(),
        },
        success(res) {
          if (res.statusCode === 200 && res.data && res.data.success) {
            resolve(res.data);
          } else if (res.statusCode === 401) {
            if (app && !_redirecting) {
              _redirecting = true;
              app.clearAuth();
              wx.reLaunch({ url: '/pages/login/login' });
            }
            reject(res.data || { message: '登录已过期，请重新登录' });
          } else {
            const msg = (res.data && res.data.message) || '请求失败';
            reject({ message: msg });
          }
        },
        fail(err) {
          if (isConnectionError(err.errMsg) && attempt < maxRetries) {
            const delay = retryDelays[attempt];
            attempt++;
            console.warn('API重试 ' + attempt + '/' + maxRetries + ': ' + url + ' (' + delay + 'ms)');
            setTimeout(doRequest, delay);
          } else {
            console.warn('API请求失败:', url, err.errMsg);
            reject({ message: '网络请求失败，请检查网络连接' });
          }
        }
      });
    }

    doRequest();
  });
}

module.exports = {
  request,
  fixImageUrl,
  // 认证
  login: (data) => request('/auth/login', { method: 'POST', data }),
  wxLogin: (code) => request('/auth/wx-login', { method: 'POST', data: { code } }),
  register: (data) => request('/auth/register', { method: 'POST', data }),
  getProfile: () => request('/auth/profile'),
  updateProfile: (data) => request('/auth/profile', { method: 'PUT', data }),
  changePassword: (data) => request('/auth/password', { method: 'PUT', data }),
  setPassword: (data) => request('/auth/set-password', { method: 'POST', data }),
  // 商品
  getProducts: (params) => request('/products/list', { data: params }),
  getProductDetail: (id) => request('/products/detail/' + id),
  addProduct: (data) => request('/products/add', { method: 'POST', data }),
  updateProduct: (id, data) => request('/products/update/' + id, { method: 'PUT', data }),
  deleteProduct: (id) => request('/products/delete/' + id, { method: 'DELETE' }),
  getInSkuList: (productId) => request('/stock/in/sku-list/' + productId),
  submitStockIn: (data) => request('/stock/in/submit', { method: 'POST', data }),
  getOutSkuList: (productId) => request('/stock/out/sku-list/' + productId),
  submitStockOut: (data) => request('/stock/out/submit', { method: 'POST', data }),
  getStockOverview: (params) => request('/stock/overview', { data: params }),
  getLowStock: () => request('/stock/low-stock'),
  getLogs: (params) => request('/stock/logs', { data: params }),
  getTodayStats: () => request('/dashboard/today-stats'),
  getCheckTasks: () => request('/check/tasks'),
  createCheckTask: (data) => request('/check/create', { method: 'POST', data }),
  getCheckTaskDetail: (taskId) => request('/check/task-detail/' + taskId),
  submitCheckTask: (taskId, data) => request('/check/submit/' + taskId, { method: 'POST', data }),

  uploadImage: (filePath) => new Promise((resolve, reject) => {
    const BASE_URL = getBaseUrl();
    wx.uploadFile({
      url: BASE_URL + '/upload',
      filePath,
      name: 'file',
      header: { 'x-auth-token': getAuthToken() },
      success(res) {
        try {
          const data = JSON.parse(res.data);
          if (res.statusCode === 200 && data.success) {
            resolve(data);
          } else {
            reject({ message: data.message || '上传失败' });
          }
        } catch (e) {
          reject({ message: '上传响应解析失败' });
        }
      },
      fail() { reject({ message: '图片上传失败，请检查网络' }); }
    });
  }),
};
