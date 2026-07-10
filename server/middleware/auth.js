// JWT Token 鉴权中间件
const jwt = require('jsonwebtoken');
const config = require('../config');

// 白名单路由（无需鉴权）
const WHITELIST = [
  { method: 'GET', path: '/api/health' },
  { method: 'POST', path: '/api/auth/login' },
  { method: 'POST', path: '/api/auth/register' },
  { method: 'POST', path: '/api/auth/wx-login' },
];

function isWhitelisted(method, path) {
  return WHITELIST.some(r => r.method === method && path.startsWith(r.path));
}

function authMiddleware(req, res, next) {
  if (isWhitelisted(req.method, req.originalUrl)) {
    return next();
  }

  const token = req.headers['x-auth-token'];
  if (!token) {
    return res.status(401).json({ success: false, message: '未授权访问' });
  }

  try {
    const decoded = jwt.verify(token, config.auth.jwtSecret);
    req.user = { id: decoded.id, username: decoded.username, role: decoded.role };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: '登录已过期，请重新登录' });
    }
    return res.status(401).json({ success: false, message: '未授权访问' });
  }
}

module.exports = authMiddleware;
