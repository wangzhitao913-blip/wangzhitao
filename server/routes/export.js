const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const requireRole = require('../middleware/requireRole');
const { SIZE_ORDER_SQL } = require('../config/constants');

router.use(requireRole('admin'));

const MAX_EXPORT_ROWS = 10000;

function sendCsv(res, filename, rows, headers) {
  const BOM = '﻿';
  const headerLine = headers.join(',');
  const lines = rows.map(row => headers.map(h => {
    const val = row[h] ?? '';
    const str = String(val);
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? '"' + str.replace(/"/g, '""') + '"'
      : str;
  }).join(','));
  const csv = BOM + headerLine + '\n' + lines.join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}.csv"`);
  res.send(csv);
}

// 导出商品列表
router.get('/products', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT product_code AS 款号, name AS 品名, category AS 分类, purchase_price AS 进价, sale_price AS 售价, supplier AS 供应商, created_at AS 创建时间
       FROM products WHERE is_deleted = 0 ORDER BY created_at DESC LIMIT ?`,
      [MAX_EXPORT_ROWS + 1]
    );
    if (rows.length > MAX_EXPORT_ROWS) {
      return res.status(400).json({ success: false, message: `导出数据超过 ${MAX_EXPORT_ROWS} 行限制，请缩小筛选范围` });
    }
    sendCsv(res, '商品列表', rows, ['款号', '品名', '分类', '进价', '售价', '供应商', '创建时间']);
  } catch (err) {
    res.status(500).json({ success: false, message: '导出失败' });
  }
});

// 导出库存总览
router.get('/stock', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.product_code AS 款号, p.name AS 品名, ps.color AS 颜色, ps.size AS 尺码, ps.stock_quantity AS 库存量
       FROM product_skus ps
       JOIN products p ON ps.product_id = p.id
       WHERE p.is_deleted = 0
       ORDER BY p.product_code, ps.color, ${SIZE_ORDER_SQL}
       LIMIT ?`,
      [MAX_EXPORT_ROWS + 1]
    );
    if (rows.length > MAX_EXPORT_ROWS) {
      return res.status(400).json({ success: false, message: `导出数据超过 ${MAX_EXPORT_ROWS} 行限制，请缩小筛选范围` });
    }
    sendCsv(res, '库存总览', rows, ['款号', '品名', '颜色', '尺码', '库存量']);
  } catch (err) {
    res.status(500).json({ success: false, message: '导出失败' });
  }
});

// 导出出入库流水
router.get('/logs', async (req, res) => {
  try {
    const { type, startDate, endDate } = req.query;
    let where = 'WHERE 1=1';
    const params = [];
    if (type) { where += ' AND il.type = ?'; params.push(type); }
    if (startDate) { where += ' AND il.created_at >= ?'; params.push(startDate); }
    if (endDate) { where += ' AND il.created_at <= ?'; params.push(endDate + ' 23:59:59'); }

    const [rows] = await pool.query(
      `SELECT p.product_code AS 款号, p.name AS 品名, il.color AS 颜色, il.size AS 尺码,
              il.type AS 类型, il.change_quantity AS 变动数量, il.before_quantity AS 变动前, il.after_quantity AS 变动后,
              il.operator AS 操作人, il.remark AS 备注, il.created_at AS 时间
       FROM inventory_logs il
       JOIN products p ON il.product_id = p.id
       ${where} ORDER BY il.created_at DESC LIMIT ?`,
      [...params, MAX_EXPORT_ROWS + 1]
    );
    if (rows.length > MAX_EXPORT_ROWS) {
      return res.status(400).json({ success: false, message: `导出数据超过 ${MAX_EXPORT_ROWS} 行限制，请缩小筛选范围` });
    }
    sendCsv(res, '出入库流水', rows, ['款号', '品名', '颜色', '尺码', '类型', '变动数量', '变动前', '变动后', '操作人', '备注', '时间']);
  } catch (err) {
    res.status(500).json({ success: false, message: '导出失败' });
  }
});

// 导出盘点结果
router.get('/check/:taskId', async (req, res) => {
  try {
    const [[task]] = await pool.query(`SELECT * FROM check_tasks WHERE id = ?`, [req.params.taskId]);
    if (!task) return res.status(404).json({ success: false, message: '盘点单不存在' });

    const [items] = await pool.query(
      `SELECT product_code AS 款号, color AS 颜色, size AS 尺码, book_quantity AS 账面数量, actual_quantity AS 实盘数量, diff_quantity AS 盈亏数量
       FROM check_task_items WHERE task_id = ? ORDER BY product_code, color, ${SIZE_ORDER_SQL}`,
      [req.params.taskId]
    );
    sendCsv(res, `盘点结果_${task.task_no}`, items, ['款号', '颜色', '尺码', '账面数量', '实盘数量', '盈亏数量']);
  } catch (err) {
    res.status(500).json({ success: false, message: '导出失败' });
  }
});

module.exports = router;
