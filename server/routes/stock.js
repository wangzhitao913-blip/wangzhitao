const express = require('express');
const router = express.Router();
const { pool, getConnection } = require('../config/db');
const validate = require('../middleware/validate');
const logger = require('../config/logger');
const { logAudit } = require('../utils/audit');
const config = require('../config');
const { SIZE_ORDER, SIZE_ORDER_SQL } = require('../config/constants');

const LOW_THRESHOLD = config.stock.lowStockThreshold;

// ==================== 公共：SKU查询 ====================
async function getSkuListByProduct(productId) {
  const [skus] = await pool.query(
    `SELECT ps.*, p.product_code, p.name AS product_name
     FROM product_skus ps
     JOIN products p ON ps.product_id = p.id
     WHERE ps.product_id = ?
     ORDER BY ps.color, ${SIZE_ORDER_SQL}`,
    [productId]
  );
  return skus;
}

// ==================== 公共：出入库事务执行 ====================
async function executeStockTransaction({ type, productId, items, operator, conn }) {
  const isInbound = type === 'in';
  const errors = [];

  // 过滤有效项
  const validItems = items.filter(item => {
    const qty = parseInt(item.quantity);
    return item.skuId && !isNaN(qty) && qty > 0;
  });
  if (validItems.length === 0) return errors;

  // 批量获取所有相关 SKU（一次查询代替 N 次）
  const skuIds = validItems.map(i => i.skuId);
  const placeholders = skuIds.map(() => '?').join(',');
  const [skuRows] = await conn.query(
    `SELECT * FROM product_skus WHERE id IN (${placeholders}) FOR UPDATE`,
    skuIds
  );
  const skuMap = {};
  for (const row of skuRows) skuMap[row.id] = row;

  const logEntries = [];

  for (const item of validItems) {
    const skuId = item.skuId;
    const qty = parseInt(item.quantity);
    const sku = skuMap[skuId];

    if (!sku) {
      errors.push({ skuId, message: 'SKU不存在' });
      continue;
    }

    if (isInbound) {
      const beforeQty = sku.stock_quantity;
      const afterQty = beforeQty + qty;
      await conn.query(`UPDATE product_skus SET stock_quantity = stock_quantity + ?, increment_count = increment_count + 1 WHERE id = ?`, [qty, skuId]);
      logEntries.push(['入库', skuId, productId, sku.color, sku.size, qty, beforeQty, afterQty, operator, '采购入库']);
    } else {
      const [result] = await conn.query(
        `UPDATE product_skus SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?`,
        [qty, skuId, qty]
      );
      if (result.affectedRows === 0) {
        errors.push({ skuId, color: sku.color, size: sku.size, message: `库存不足，当前仅余 ${sku.stock_quantity} 件` });
        continue;
      }
      const afterQty = sku.stock_quantity - qty;
      logEntries.push(['出库', skuId, productId, sku.color, sku.size, -qty, sku.stock_quantity, afterQty, operator, '销售出库']);
    }
  }

  // 批量写入出入库日志
  if (logEntries.length > 0) {
    await conn.query(
      `INSERT INTO inventory_logs (type, sku_id, product_id, color, size, change_quantity, before_quantity, after_quantity, operator, remark) VALUES ?`,
      [logEntries]
    );
  }

  return errors;
}

// ==================== 采购入库 ====================
router.get('/in/sku-list/:productId', async (req, res) => {
  try {
    const skus = await getSkuListByProduct(req.params.productId);
    res.json({ success: true, data: skus });
  } catch (err) {
    logger.error('加载入库SKU失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.post('/in/submit',
  validate({ body: ['productId'], nonEmptyArray: ['items'] }),
  async (req, res) => {
    const conn = await getConnection();
    try {
      await conn.beginTransaction();
      const { productId, items } = req.body;
      const operator = req.user ? req.user.username : '未知用户';

      const errors = await executeStockTransaction({ type: 'in', productId, items, operator, conn });
      if (errors.length > 0) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: '入库校验不通过', data: errors });
      }

      await conn.commit();
      logger.info('入库成功', { productId, itemCount: items.length });
      logAudit({ userId: req.user.id, username: req.user.username, action: 'stock_in', resource: 'stock', resourceId: productId, detail: `入库 ${items.length} 项`, ip: req.ip });
      res.json({ success: true, message: '入库成功' });
    } catch (err) {
      await conn.rollback();
      logger.error('入库失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    } finally {
      conn.release();
    }
  }
);

// ==================== 销售出库 ====================
router.get('/out/sku-list/:productId', async (req, res) => {
  try {
    const skus = await getSkuListByProduct(req.params.productId);
    res.json({ success: true, data: skus });
  } catch (err) {
    logger.error('加载出库SKU失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.post('/out/submit',
  validate({ body: ['productId'], nonEmptyArray: ['items'] }),
  async (req, res) => {
    const conn = await getConnection();
    try {
      await conn.beginTransaction();
      const { productId, items } = req.body;
      const operator = req.user ? req.user.username : '未知用户';

      const errors = await executeStockTransaction({ type: 'out', productId, items, operator, conn });
      if (errors.length > 0) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: '库存校验不通过', data: errors });
      }

      await conn.commit();
      logger.info('出库成功', { productId, itemCount: items.length });
      logAudit({ userId: req.user.id, username: req.user.username, action: 'stock_out', resource: 'stock', resourceId: productId, detail: `出库 ${items.length} 项`, ip: req.ip });
      res.json({ success: true, message: '出库成功' });
    } catch (err) {
      await conn.rollback();
      logger.error('出库失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    } finally {
      conn.release();
    }
  }
);

// ==================== 库存查询 ====================
router.get('/overview', async (req, res) => {
  try {
    const { keyword = '', page = 1, pageSize = 20 } = req.query;
    const pageNum = Math.max(parseInt(page) || 1, 1);
    const size = Math.min(parseInt(pageSize) || 20, 100);
    const offset = (pageNum - 1) * size;

    let productWhere = 'WHERE p.is_deleted = 0';
    const params = [];
    if (keyword) {
      productWhere += ' AND (p.product_code LIKE ? OR p.name LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`);
    }

    // 查询总数
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(DISTINCT p.id) AS total FROM products p ${productWhere}`,
      params
    );

    const [products] = await pool.query(
      `SELECT p.*, COALESCE(SUM(ps.stock_quantity), 0) AS total_stock
       FROM products p
       LEFT JOIN product_skus ps ON p.id = ps.product_id
       ${productWhere}
       GROUP BY p.id
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, size, offset]
    );

    if (products.length > 0) {
      const productIds = products.map(p => p.id);
      const placeholders = productIds.map(() => '?').join(',');
      const [allSkus] = await pool.query(
        `SELECT *, CASE WHEN stock_quantity < ? THEN 1 ELSE 0 END AS is_low
         FROM product_skus WHERE product_id IN (${placeholders})
         ORDER BY product_id, color, ${SIZE_ORDER_SQL}`,
        [LOW_THRESHOLD, ...productIds]
      );

      const skuMap = {};
      for (const sku of allSkus) {
        if (!skuMap[sku.product_id]) skuMap[sku.product_id] = [];
        skuMap[sku.product_id].push(sku);
      }
      for (const product of products) {
        product.skus = skuMap[product.id] || [];
        product.hasLowStock = product.skus.some(s => s.stock_quantity < LOW_THRESHOLD);
      }
    }

    res.json({ success: true, data: { list: products, total, page: pageNum } });
  } catch (err) {
    logger.error('获取库存总览失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.get('/low-stock', async (req, res) => {
  try {
    const { page = 1, pageSize = 50 } = req.query;
    const pageNum = Math.max(parseInt(page) || 1, 1);
    const size = Math.min(parseInt(pageSize) || 50, 200);
    const offset = (pageNum - 1) * size;

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM product_skus ps JOIN products p ON ps.product_id = p.id WHERE ps.stock_quantity < ? AND p.is_deleted = 0`,
      [LOW_THRESHOLD]
    );

    const [rows] = await pool.query(
      `SELECT ps.*, p.product_code, p.name AS product_name
       FROM product_skus ps
       JOIN products p ON ps.product_id = p.id
       WHERE ps.stock_quantity < ? AND p.is_deleted = 0
       ORDER BY ps.stock_quantity ASC
       LIMIT ? OFFSET ?`,
      [LOW_THRESHOLD, size, offset]
    );
    res.json({ success: true, data: { list: rows, total, page: pageNum } });
  } catch (err) {
    logger.error('获取缺货预警失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.get('/logs', async (req, res) => {
  try {
    const { type, productId, page = 1, pageSize = 50 } = req.query;
    const pageNum = Math.max(parseInt(page) || 1, 1);
    const size = Math.min(parseInt(pageSize) || 50, 100);
    let whereClause = 'WHERE 1=1';
    const params = [];
    if (type) { whereClause += ' AND il.type = ?'; params.push(type); }
    if (productId) { whereClause += ' AND il.product_id = ?'; params.push(productId); }

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM inventory_logs il ${whereClause}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT il.*, p.product_code, p.name AS product_name
       FROM inventory_logs il
       JOIN products p ON il.product_id = p.id
       ${whereClause}
       ORDER BY il.created_at DESC LIMIT ? OFFSET ?`,
      [...params, size, (pageNum - 1) * size]
    );

    res.json({ success: true, data: { list: rows, total, page: pageNum } });
  } catch (err) {
    logger.error('获取流水日志失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

module.exports = router;