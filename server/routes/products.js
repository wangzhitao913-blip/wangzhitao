const express = require('express');
const router = express.Router();
const { pool, getConnection } = require('../config/db');
const validate = require('../middleware/validate');
const logger = require('../config/logger');
const { logAudit } = require('../utils/audit');
const { SIZE_ORDER_SQL } = require('../config/constants');

// ==================== 商品管理 ====================

// 获取款号自动生成的流水号（防竞态：DB唯一约束 + 重试）
async function generateProductCode(conn) {
  const today = new Date();
  const dateStr = today.getFullYear().toString() +
    String(today.getMonth() + 1).padStart(2, '0') +
    String(today.getDate()).padStart(2, '0');

  // 使用事务连接 + FOR UPDATE 锁住查询结果，防止并发生成同一款号
  const [rows] = await conn.query(
    `SELECT MAX(product_code) AS maxCode FROM products WHERE product_code LIKE ? FOR UPDATE`,
    [`${dateStr}%`]
  );
  let seq = 1;
  if (rows[0] && rows[0].maxCode) {
    const lastSeq = parseInt(rows[0].maxCode.substring(8));
    seq = lastSeq + 1;
  }
  return dateStr + String(seq).padStart(4, '0');
}

// 获取商品列表（支持搜索）
router.get('/list', async (req, res) => {
  try {
    const { keyword = '', page = 1, pageSize = 20 } = req.query;
    const pageNum = Math.max(parseInt(page) || 1, 1);
    const size = Math.min(parseInt(pageSize) || 20, 100);
    const offset = (pageNum - 1) * size;
    let sql = `SELECT * FROM products WHERE is_deleted = 0`;
    const params = [];
    if (keyword) {
      sql += ` AND (product_code LIKE ? OR name LIKE ?)`;
      params.push(`%${keyword}%`, `%${keyword}%`);
    }
    sql += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    params.push(size, offset);

    const [rows] = await pool.query(sql, params);
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM products WHERE is_deleted = 0` +
      (keyword ? ` AND (product_code LIKE ? OR name LIKE ?)` : ''),
      keyword ? [`%${keyword}%`, `%${keyword}%`] : []
    );
    res.json({ success: true, data: { list: rows, total, page: pageNum } });
  } catch (err) {
    logger.error('获取商品列表失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 获取单个商品详情（含SKU列表）
router.get('/detail/:id', async (req, res) => {
  try {
    const [[product]] = await pool.query(
      `SELECT * FROM products WHERE id = ? AND is_deleted = 0`,
      [req.params.id]
    );
    if (!product) return res.status(404).json({ success: false, message: '商品不存在' });
    const [skus] = await pool.query(
      `SELECT * FROM product_skus WHERE product_id = ? ORDER BY color, ${SIZE_ORDER_SQL}`,
      [req.params.id]
    );
    res.json({ success: true, data: { ...product, skus } });
  } catch (err) {
    logger.error('获取商品详情失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 新增商品（主子表：公共信息 + 颜色尺码组合）
router.post('/add',
  validate({ body: ['name', 'category'], nonEmptyArray: ['skuList'] }),
  async (req, res) => {
    const conn = await getConnection();
    try {
      await conn.beginTransaction();

      const { name, image, category, purchase_price, sale_price, supplier, skuList } = req.body;
      let { product_code } = req.body;

      if (!name || !name.trim() || name.trim().length > 100) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: '品名不能为空且不超过100字' });
      }

      if (!product_code) {
        product_code = await generateProductCode(conn);
      } else {
        const [existing] = await conn.query(
          `SELECT id FROM products WHERE product_code = ? AND is_deleted = 0 FOR UPDATE`,
          [product_code]
        );
        if (existing.length > 0) {
          await conn.rollback();
          return res.status(400).json({ success: false, message: '款号已存在' });
        }
      }

      const [result] = await conn.query(
        `INSERT INTO products (product_code, name, image, category, purchase_price, sale_price, supplier) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [product_code, name, image || null, category, purchase_price || 0, sale_price || 0, supplier || null]
      );
      const productId = result.insertId;

      const skuValues = skuList.map(s => [productId, s.color, s.size, 0]);
      await conn.query(
        `INSERT INTO product_skus (product_id, color, size, stock_quantity) VALUES ?`,
        [skuValues]
      );

      await conn.commit();
      logger.info('商品添加成功', { productId, product_code });
      logAudit({ userId: req.user.id, username: req.user.username, action: 'create', resource: 'product', resourceId: productId, detail: `添加商品: ${name} (${product_code})`, ip: req.ip });
      res.json({ success: true, message: '商品添加成功', data: { id: productId, product_code } });
    } catch (err) {
      await conn.rollback();
      logger.error('添加商品失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    } finally {
      conn.release();
    }
  }
);

// 更新商品（支持修改款号、品名等所有字段）
router.put('/update/:id',
  validate({ body: ['name', 'category'] }),
  async (req, res) => {
    try {
      const { product_code, name, image, category, purchase_price, sale_price, supplier } = req.body;
      const productId = req.params.id;

      if (!name || !name.trim() || name.trim().length > 100) {
        return res.status(400).json({ success: false, message: '品名不能为空且不超过100字' });
      }

      // 如果修改了款号，检查唯一性
      if (product_code !== undefined && product_code !== '') {
        const [existing] = await pool.query(
          `SELECT id FROM products WHERE product_code = ? AND id != ? AND is_deleted = 0`,
          [product_code, productId]
        );
        if (existing.length > 0) {
          return res.status(400).json({ success: false, message: '款号已存在，请使用其他款号' });
        }
      }

      const fields = [];
      const params = [];

      if (product_code !== undefined && product_code !== '') {
        fields.push('product_code = ?');
        params.push(product_code);
      }
      fields.push('name = ?', 'category = ?', 'purchase_price = ?', 'sale_price = ?', 'supplier = ?');
      params.push(name, category, purchase_price, sale_price, supplier);
      if (image !== undefined) {
        fields.push('image = ?');
        params.push(image);
      }
      params.push(productId);

      const [result] = await pool.query(
        `UPDATE products SET ${fields.join(', ')} WHERE id = ? AND is_deleted = 0`,
        params
      );
      if (result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: '商品不存在' });
      }
      res.json({ success: true, message: '商品更新成功' });
      logAudit({ userId: req.user.id, username: req.user.username, action: 'update', resource: 'product', resourceId: productId, detail: `更新商品: ${name}`, ip: req.ip });
    } catch (err) {
      logger.error('更新商品失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    }
  }
);

// 删除商品（软删除）
router.delete('/delete/:id', async (req, res) => {
  try {
    const [result] = await pool.query(
      `UPDATE products SET is_deleted = 1 WHERE id = ? AND is_deleted = 0`,
      [req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: '商品不存在' });
    }
    logger.info('商品已软删除', { productId: req.params.id });
    logAudit({ userId: req.user.id, username: req.user.username, action: 'delete', resource: 'product', resourceId: req.params.id, detail: `删除商品ID: ${req.params.id}`, ip: req.ip });
    res.json({ success: true, message: '商品删除成功' });
  } catch (err) {
    logger.error('删除商品失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

module.exports = router;