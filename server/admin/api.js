// API 封装层
const BASE_URL = '/api';

const http = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' }
});

// 请求拦截：自动带上 auth token
http.interceptors.request.use(config => {
  const token = localStorage.getItem('admin_token') || '';
  if (token) config.headers['x-auth-token'] = token;
  return config;
});

// 响应拦截
http.interceptors.response.use(
  res => res.data,
  err => {
    const msg = err.response?.data?.message || err.message || '网络错误';
    if (err.response?.status === 401) {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
      window.dispatchEvent(new CustomEvent('auth:logout'));
    } else if (!err.response) {
      // 网络错误（连接拒绝、超时等）：不强制登出，仅提示
      ElementPlus.ElMessage.error('网络连接失败，请检查网络后重试');
    } else {
      ElementPlus.ElMessage.error(msg);
    }
    return Promise.reject(err);
  }
);

const API = {
  // 认证
  login: (data) => http.post('/auth/login', data),
  getProfile: () => http.get('/auth/profile'),

  // 用户管理
  getUsers: (params) => http.get('/users/list', { params }),
  getUserDetail: (id) => http.get('/users/detail/' + id),
  addUser: (data) => http.post('/users/add', data),
  updateUser: (id, data) => http.put('/users/update/' + id, data),
  updateUserStatus: (id, data) => http.put('/users/status/' + id, data),
  deleteUser: (id) => http.delete('/users/delete/' + id),
  resetUserPassword: (id, data) => http.put('/users/reset-password/' + id, data),

  // 仪表盘
  getDashboardStats: () => http.get('/dashboard/stats'),
  getTodayStats: () => http.get('/dashboard/today-stats'),

  // 商品
  getProducts: (params) => http.get('/products/list', { params }),
  getProductDetail: (id) => http.get('/products/detail/' + id),
  addProduct: (data) => http.post('/products/add', data),
  updateProduct: (id, data) => http.put('/products/update/' + id, data),
  deleteProduct: (id) => http.delete('/products/delete/' + id),

  // 库存
  getStockOverview: (params) => http.get('/stock/overview', { params }),
  getLowStock: () => http.get('/stock/low-stock'),
  getLogs: (params) => http.get('/stock/logs', { params }),
  getInSkuList: (productId) => http.get('/stock/in/sku-list/' + productId),
  getOutSkuList: (productId) => http.get('/stock/out/sku-list/' + productId),
  submitStockIn: (data) => http.post('/stock/in/submit', data),
  submitStockOut: (data) => http.post('/stock/out/submit', data),

  // 盘点
  getCheckTasks: (params) => http.get('/check/tasks', { params }),
  createCheckTask: (data) => http.post('/check/create', data),
  getCheckTaskDetail: (id) => http.get('/check/task-detail/' + id),
  submitCheckTask: (id, data) => http.post('/check/submit/' + id, data),
  getCheckAnalysis: () => http.get('/check/analysis'),

  // 审计日志
  getAuditLogs: (params) => http.get('/audit/list', { params }),

  // 上传
  uploadImage: (file) => {
    const form = new FormData();
    form.append('file', file);
    return http.post('/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  }
};

// 通用格式化时间
function formatTime(t) { return t ? new Date(t).toLocaleString('zh-CN') : ''; }

// HTML 转义（防止 XSS）
function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

// CSV 导出工具函数（通过 XHR 发送带鉴权头的请求，避免 token 泄露到 URL）
function exportCsv(url) {
  const token = localStorage.getItem('admin_token') || '';
  const xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.setRequestHeader('x-auth-token', token);
  xhr.responseType = 'blob';
  xhr.onload = function () {
    if (xhr.status === 200) {
      const blob = xhr.response;
      const disposition = xhr.getResponseHeader('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^";\n]+)"?/);
      const filename = match ? decodeURIComponent(match[1]) : 'export.csv';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
    } else {
      ElementPlus.ElMessage.error('导出失败');
    }
  };
  xhr.onerror = function () { ElementPlus.ElMessage.error('导出请求失败'); };
  xhr.send();
}
