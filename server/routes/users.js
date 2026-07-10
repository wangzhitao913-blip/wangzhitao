const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const validate = require('../middleware/validate');
const requireRole = require('../middleware/requireRole');
const { logAudit } = require('../utils/audit');
const logger = require('../config/logger');

// 所有用户管理接口仅管理员可访问
router.use(requireRole('admin'));

// 获取用户列表
router.get('/list', async (req, res) => {
  try {
    const { keyword = '', status = '', page = 1, pageSize = 20 } = req.query;
    const pageNum = Math.max(parseInt(page) || 1, 1);
    const size = Math.min(parseInt(pageSize) || 20, 100);
    const offset = (pageNum - 1) * size;

    let sql = `SELECT id, username, nickname, phone, avatar, role, status, last_login_at, created_at FROM users WHERE status != 'deleted'`;
    let countSql = `SELECT COUNT(*) AS total FROM users WHERE status != 'deleted'`;
    const params = [];
    const countParams = [];

    if (keyword) {
      const condition = ` AND (username LIKE ? OR nickname LIKE ?)`;
      sql += condition;
      countSql += condition;
      params.push(`%${keyword}%`, `%${keyword}%`);
      countParams.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (status) {
      const condition = ` AND status = ?`;
      sql += condition;
      countSql += condition;
      params.push(status);
      countParams.push(status);
    }

    sql += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    params.push(size, offset);

    const [rows] = await pool.query(sql, params);
    const [[{ total }]] = await pool.query(countSql, countParams);

    res.json({ success: true, data: { list: rows, total, page: pageNum } });
  } catch (err) {
    logger.error('获取用户列表失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 获取用户详情
router.get('/detail/:id', async (req, res) => {
  try {
    const [[user]] = await pool.query(
      `SELECT id, username, nickname, phone, avatar, role, status, last_login_at, created_at
       FROM users WHERE id = ?`,
      [req.params.id]
    );
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    res.json({ success: true, data: user });
  } catch (err) {
    logger.error('获取用户详情失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 创建用户
router.post('/add',
  validate({ body: ['username', 'password'] }),
  async (req, res) => {
    try {
      const { username, password, nickname, phone, role } = req.body;

      if (username.length < 3 || username.length > 50) {
        return res.status(400).json({ success: false, message: '用户名长度需为3-50个字符' });
      }
      if (password.length < 6) {
        return res.status(400).json({ success: false, message: '密码长度不能少于6位' });
      }

      const [existing] = await pool.query(
        `SELECT id FROM users WHERE username = ?`, [username]
      );
      if (existing.length > 0) {
        return res.status(400).json({ success: false, message: '用户名已存在' });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const validRoles = ['admin', 'operator'];
      const userRole = validRoles.includes(role) ? role : 'operator';

      const [result] = await pool.query(
        `INSERT INTO users (username, password_hash, nickname, phone, role) VALUES (?, ?, ?, ?, ?)`,
        [username, passwordHash, nickname || username, phone || null, userRole]
      );

      logger.info('管理员创建用户成功', { userId: result.insertId, username, createdBy: req.user.id });
      logAudit({ userId: req.user.id, username: req.user.username, action: 'create', resource: 'user', resourceId: result.insertId, detail: `创建用户: ${username}`, ip: req.ip });
      res.json({
        success: true,
        message: '用户创建成功',
        data: { id: result.insertId, username, role: userRole }
      });
    } catch (err) {
      logger.error('创建用户失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    }
  }
);

// 更新用户信息
router.put('/update/:id', async (req, res) => {
  try {
    const { nickname, phone, role, avatar } = req.body;
    const userId = parseInt(req.params.id);

    const [[targetUser]] = await pool.query(`SELECT id, role FROM users WHERE id = ?`, [userId]);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    const fields = [];
    const params = [];

    if (nickname !== undefined) { fields.push('nickname = ?'); params.push(nickname); }
    if (phone !== undefined) { fields.push('phone = ?'); params.push(phone || null); }
    if (avatar !== undefined) { fields.push('avatar = ?'); params.push(avatar || null); }
    if (role !== undefined) {
      if (userId === req.user.id) {
        return res.status(400).json({ success: false, message: '不能修改自己的角色' });
      }
      const validRoles = ['admin', 'operator'];
      if (!validRoles.includes(role)) {
        return res.status(400).json({ success: false, message: '无效的角色' });
      }
      fields.push('role = ?');
      params.push(role);
    }

    if (fields.length === 0) {
      return res.status(400).json({ success: false, message: '没有需要更新的字段' });
    }

    params.push(userId);
    await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);

    logger.info('用户信息更新成功', { userId, updatedBy: req.user.id });
    logAudit({ userId: req.user.id, username: req.user.username, action: 'update', resource: 'user', resourceId: userId, detail: `更新用户信息`, ip: req.ip });
    res.json({ success: true, message: '用户更新成功' });
  } catch (err) {
    logger.error('更新用户失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 启用/禁用用户
router.put('/status/:id', async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    const { status } = req.body;

    if (!['active', 'disabled'].includes(status)) {
      return res.status(400).json({ success: false, message: '无效的状态值' });
    }
    if (userId === req.user.id) {
      return res.status(400).json({ success: false, message: '不能禁用自己的账号' });
    }

    const [[user]] = await pool.query(`SELECT id FROM users WHERE id = ?`, [userId]);
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    await pool.query(`UPDATE users SET status = ? WHERE id = ?`, [status, userId]);

    logger.info(`用户${status === 'active' ? '启用' : '禁用'}成功`, { userId, updatedBy: req.user.id });
    logAudit({ userId: req.user.id, username: req.user.username, action: 'update', resource: 'user', resourceId: userId, detail: status === 'active' ? '启用用户' : '禁用用户', ip: req.ip });
    res.json({ success: true, message: status === 'active' ? '用户已启用' : '用户已禁用' });
  } catch (err) {
    logger.error('更新用户状态失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 删除用户（软删除）
router.delete('/delete/:id', async (req, res) => {
  try {
    const userId = parseInt(req.params.id);

    if (userId === req.user.id) {
      return res.status(400).json({ success: false, message: '不能删除自己的账号' });
    }

    const [[user]] = await pool.query(`SELECT id, username FROM users WHERE id = ? AND status != 'deleted'`, [userId]);
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    await pool.query(`UPDATE users SET status = 'deleted' WHERE id = ?`, [userId]);

    logger.info('用户已软删除', { userId, username: user.username, deletedBy: req.user.id });
    logAudit({ userId: req.user.id, username: req.user.username, action: 'delete', resource: 'user', resourceId: userId, detail: `删除用户: ${user.username}`, ip: req.ip });
    res.json({ success: true, message: '用户删除成功' });
  } catch (err) {
    logger.error('删除用户失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 重置用户密码
router.put('/reset-password/:id',
  validate({ body: ['newPassword'] }),
  async (req, res) => {
    try {
      const userId = parseInt(req.params.id);
      const { newPassword } = req.body;

      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: '新密码长度不能少于6位' });
      }
      if (newPassword.length > 128) {
        return res.status(400).json({ success: false, message: '新密码长度不能超过128位' });
      }

      const [[user]] = await pool.query(`SELECT id FROM users WHERE id = ?`, [userId]);
      if (!user) {
        return res.status(404).json({ success: false, message: '用户不存在' });
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await pool.query(`UPDATE users SET password_hash = ? WHERE id = ?`, [newHash, userId]);

      logger.info('管理员重置用户密码', { userId, resetBy: req.user.id });
      logAudit({ userId: req.user.id, username: req.user.username, action: 'update', resource: 'user', resourceId: userId, detail: '重置密码', ip: req.ip });
      res.json({ success: true, message: '密码重置成功' });
    } catch (err) {
      logger.error('重置密码失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    }
  }
);

module.exports = router;
