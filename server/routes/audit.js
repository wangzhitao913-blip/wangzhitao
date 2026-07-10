const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const requireRole = require('../middleware/requireRole');

router.use(requireRole('admin'));

// 查询审计日志
router.get('/list', async (req, res) => {
  try {
    const { action, resource, userId, startDate, endDate, page = 1, pageSize = 20 } = req.query;
    const pageNum = Math.max(parseInt(page) || 1, 1);
    const size = Math.min(parseInt(pageSize) || 20, 100);
    const offset = (pageNum - 1) * size;

    let where = 'WHERE 1=1';
    const params = [];
    if (action) { where += ' AND action = ?'; params.push(action); }
    if (resource) { where += ' AND resource = ?'; params.push(resource); }
    if (userId) { where += ' AND user_id = ?'; params.push(userId); }
    if (startDate) { where += ' AND created_at >= ?'; params.push(startDate); }
    if (endDate) { where += ' AND created_at <= ?'; params.push(endDate + ' 23:59:59'); }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM audit_logs ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, size, offset]
    );

    res.json({ success: true, data: { list: rows, total, page: pageNum } });
  } catch (err) {
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

module.exports = router;
