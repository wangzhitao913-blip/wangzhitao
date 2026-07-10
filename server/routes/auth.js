const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const https = require('https');
const { pool } = require('../config/db');
const config = require('../config');
const validate = require('../middleware/validate');
const createRateLimiter = require('../middleware/rateLimiter');
const { logAudit } = require('../utils/audit');
const logger = require('../config/logger');

// 注册专用限流：每 IP 每小时最多 5 次
const registerLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, maxRequests: 5 });

// 登录专用限流：每 IP 每分钟最多 10 次
const loginLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 10 });

// 密码修改限流：每 IP 每分钟最多 5 次
const passwordLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 5 });

// 注册
router.post('/register',
  registerLimiter,
  validate({ body: ['username', 'password'] }),
  async (req, res) => {
    try {
      const { username, password } = req.body;

      if (username.length < 3 || username.length > 50) {
        return res.status(400).json({ success: false, message: '用户名长度需为3-50个字符' });
      }
      if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return res.status(400).json({ success: false, message: '用户名只能包含字母、数字和下划线' });
      }
      if (password.length < 6) {
        return res.status(400).json({ success: false, message: '密码长度不能少于6位' });
      }
      if (password.length > 128) {
        return res.status(400).json({ success: false, message: '密码长度不能超过128位' });
      }

      const [existing] = await pool.query(
        `SELECT id FROM users WHERE username = ?`, [username]
      );
      if (existing.length > 0) {
        return res.status(400).json({ success: false, message: '用户名已存在' });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const [result] = await pool.query(
        `INSERT INTO users (username, password_hash, nickname, role) VALUES (?, ?, ?, 'operator')`,
        [username, passwordHash, username]
      );

      logger.info('用户注册成功', { userId: result.insertId, username });
      logAudit({ userId: result.insertId, username, action: 'register', resource: 'user', resourceId: result.insertId, detail: `用户注册: ${username}`, ip: req.ip });
      res.json({
        success: true,
        message: '注册成功',
        data: { id: result.insertId, username, nickname: username, role: 'operator' }
      });
    } catch (err) {
      logger.error('注册失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    }
  }
);

// 登录
router.post('/login',
  loginLimiter,
  validate({ body: ['username', 'password'] }),
  async (req, res) => {
    try {
      const { username, password } = req.body;

      const [[user]] = await pool.query(
        `SELECT * FROM users WHERE username = ? AND status = 'active'`,
        [username]
      );
      if (!user) {
        return res.status(401).json({ success: false, message: '用户名或密码错误' });
      }

      if (!await bcrypt.compare(password, user.password_hash)) {
        return res.status(401).json({ success: false, message: '用户名或密码错误' });
      }

      const token = jwt.sign(
        { id: user.id, username: user.username, role: user.role },
        config.auth.jwtSecret,
        { expiresIn: config.auth.jwtExpiresIn }
      );

      await pool.query(
        `UPDATE users SET last_login_at = NOW() WHERE id = ?`,
        [user.id]
      );

      logger.info('用户登录成功', { userId: user.id, username });
      logAudit({ userId: user.id, username, action: 'login', resource: 'user', resourceId: user.id, detail: '密码登录', ip: req.ip });
      res.json({
        success: true,
        data: {
          token,
          user: {
            id: user.id,
            username: user.username,
            nickname: user.nickname,
            phone: user.phone,
            avatar: user.avatar,
            role: user.role,
          }
        }
      });
    } catch (err) {
      logger.error('登录失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    }
  }
);

// 微信登录核心逻辑
async function handleWxLogin(openid, res) {
  let [[user]] = await pool.query(`SELECT * FROM users WHERE wx_openid = ?`, [openid]);

  if (!user) {
    const username = 'wx_' + openid.substring(openid.length - 8);
    const nickname = '微信用户';
    const [result] = await pool.query(
      `INSERT INTO users (username, password_hash, wx_openid, nickname, role, status) VALUES (?, '', ?, ?, 'operator', 'active')`,
      [username, openid, nickname]
    );
    [[user]] = await pool.query(`SELECT * FROM users WHERE id = ?`, [result.insertId]);
    logger.info('微信用户自动注册', { userId: user.id, username });
  }

  if (user.status !== 'active') {
    return res.status(403).json({ success: false, message: '账号已被禁用，请联系管理员' });
  }

  if (!user.wx_openid) {
    await pool.query(`UPDATE users SET wx_openid = ? WHERE id = ?`, [openid, user.id]);
  }

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    config.auth.jwtSecret,
    { expiresIn: config.auth.jwtExpiresIn }
  );

  await pool.query(`UPDATE users SET last_login_at = NOW() WHERE id = ?`, [user.id]);

  logger.info('微信登录成功', { userId: user.id, username: user.username });
  logAudit({ userId: user.id, username: user.username, action: 'login', resource: 'user', resourceId: user.id, detail: '微信登录', ip: req.ip });
  res.json({
    success: true,
    data: {
      token,
      user: { id: user.id, username: user.username, nickname: user.nickname, phone: user.phone, avatar: user.avatar, role: user.role }
    }
  });
}

// 微信一键登录
router.post('/wx-login',
  loginLimiter,
  async (req, res) => {
    try {
      const { code } = req.body;
      if (!code) {
        return res.status(400).json({ success: false, message: '缺少 code 参数' });
      }

      if (!config.wx.appId || !config.wx.secret) {
        if (config.isDev) {
          return await handleWxLogin('dev_openid_' + code, res);
        }
        return res.status(500).json({ success: false, message: '微信登录未配置' });
      }

      const wxUrl = `https://api.weixin.qq.com/sns/jscode2session?appid=${config.wx.appId}&secret=${config.wx.secret}&js_code=${code}&grant_type=authorization_code`;

      const wxData = await new Promise((resolve, reject) => {
        https.get(wxUrl, (wxRes) => {
          let data = '';
          wxRes.on('data', chunk => { data += chunk; });
          wxRes.on('end', () => {
            try { resolve(JSON.parse(data)); } catch (e) { reject(new Error('微信接口返回异常')); }
          });
        }).on('error', reject);
      });

      if (wxData.errcode) {
        logger.error('微信登录失败', { errcode: wxData.errcode, errmsg: wxData.errmsg });
        return res.status(401).json({ success: false, message: '微信登录失败: ' + (wxData.errmsg || '未知错误') });
      }

      const { openid } = wxData;
      if (!openid) {
        return res.status(401).json({ success: false, message: '获取 openid 失败' });
      }

      await handleWxLogin(openid, res);
    } catch (err) {
      logger.error('微信登录异常', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    }
  }
);

// 获取当前用户资料
router.get('/profile', async (req, res) => {
  try {
    const [[user]] = await pool.query(
      `SELECT id, username, nickname, phone, avatar, role, status, password_hash, last_login_at, created_at
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ success: false, message: '账号已被禁用' });
    }
    const hasPassword = !!(user.password_hash && user.password_hash.length > 0);
    delete user.password_hash;
    res.json({ success: true, data: { ...user, has_password: hasPassword } });
  } catch (err) {
    logger.error('获取用户资料失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 更新当前用户资料
router.put('/profile', async (req, res) => {
  try {
    const { nickname, phone, avatar } = req.body;
    const fields = [];
    const params = [];

    if (nickname !== undefined) {
      if (nickname && nickname.length > 50) {
        return res.status(400).json({ success: false, message: '昵称不能超过50个字符' });
      }
      fields.push('nickname = ?'); params.push(nickname);
    }
    if (phone !== undefined) {
      if (phone && !/^1\d{10}$/.test(phone)) {
        return res.status(400).json({ success: false, message: '手机号格式不正确' });
      }
      fields.push('phone = ?'); params.push(phone || null);
    }
    if (avatar !== undefined) {
      if (avatar && avatar.length > 500) {
        return res.status(400).json({ success: false, message: '头像URL过长' });
      }
      fields.push('avatar = ?'); params.push(avatar || null);
    }

    if (fields.length === 0) {
      return res.status(400).json({ success: false, message: '没有需要更新的字段' });
    }

    params.push(req.user.id);
    await pool.query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
      params
    );

    const [[user]] = await pool.query(
      `SELECT id, username, nickname, phone, avatar, role FROM users WHERE id = ?`,
      [req.user.id]
    );

    logger.info('用户资料更新成功', { userId: req.user.id });
    res.json({ success: true, message: '资料更新成功', data: user });
  } catch (err) {
    logger.error('更新用户资料失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 修改密码
router.put('/password',
  passwordLimiter,
  validate({ body: ['oldPassword', 'newPassword'] }),
  async (req, res) => {
    try {
      const { oldPassword, newPassword } = req.body;

      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: '新密码长度不能少于6位' });
      }
      if (newPassword.length > 128) {
        return res.status(400).json({ success: false, message: '新密码长度不能超过128位' });
      }

      const [[user]] = await pool.query(
        `SELECT password_hash FROM users WHERE id = ?`,
        [req.user.id]
      );
      if (!await bcrypt.compare(oldPassword, user.password_hash)) {
        return res.status(400).json({ success: false, message: '原密码错误' });
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await pool.query(
        `UPDATE users SET password_hash = ? WHERE id = ?`,
        [newHash, req.user.id]
      );

      logger.info('密码修改成功', { userId: req.user.id });
      res.json({ success: true, message: '密码修改成功' });
    } catch (err) {
      logger.error('修改密码失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    }
  }
);

// 设置密码（微信用户首次设置，无需旧密码）
router.post('/set-password',
  passwordLimiter,
  validate({ body: ['newPassword'] }),
  async (req, res) => {
    try {
      const { newPassword } = req.body;

      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: '密码长度不能少于6位' });
      }
      if (newPassword.length > 128) {
        return res.status(400).json({ success: false, message: '密码长度不能超过128位' });
      }

      const [[user]] = await pool.query(
        `SELECT password_hash FROM users WHERE id = ?`, [req.user.id]
      );

      // 已有密码的用户不能用此接口，需用修改密码
      if (user.password_hash && user.password_hash.length > 0) {
        return res.status(400).json({ success: false, message: '已设置过密码，请使用修改密码功能' });
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await pool.query(`UPDATE users SET password_hash = ? WHERE id = ?`, [newHash, req.user.id]);

      logger.info('密码设置成功', { userId: req.user.id });
      res.json({ success: true, message: '密码设置成功' });
    } catch (err) {
      logger.error('设置密码失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    }
  }
);

module.exports = router;
