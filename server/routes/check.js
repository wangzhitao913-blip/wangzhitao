const express = require('express');
const router = express.Router();
const { pool, getConnection } = require('../config/db');
const validate = require('../middleware/validate');
const requireRole = require('../middleware/requireRole');
const logger = require('../config/logger');
const { logAudit } = require('../utils/audit');
const { SIZE_ORDER_SQL } = require('../config/constants');

// 创建和提交盘点任务仅管理员可操作
router.post('/create', requireRole('admin'));
router.post('/submit/:taskId', requireRole('admin'));

// ==================== 盘点任务 ====================

async function generateTaskNo(conn) {
  const today = new Date();
  const dateStr = today.getFullYear().toString() +
    String(today.getMonth() + 1).padStart(2, '0') +
    String(today.getDate()).padStart(2, '0');
  const [rows] = await conn.query(
    `SELECT MAX(task_no) AS maxNo FROM check_tasks WHERE task_no LIKE ? FOR UPDATE`,
    [`PD${dateStr}%`]
  );
  let seq = 1;
  if (rows[0] && rows[0].maxNo) {
    const lastSeq = parseInt(rows[0].maxNo.substring(10));
    seq = lastSeq + 1;
  }
  return `PD${dateStr}${String(seq).padStart(4, '0')}`;
}

// 盘点任务列表（支持分页）
router.get('/tasks', async (req, res) => {
  try {
    const { page = 1, pageSize = 20 } = req.query;
    const pageNum = Math.max(parseInt(page) || 1, 1);
    const size = Math.min(parseInt(pageSize) || 20, 100);
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM check_tasks`);
    const [rows] = await pool.query(
      `SELECT * FROM check_tasks ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [size, (pageNum - 1) * size]
    );

    // 补充已盘点数量
    if (rows.length > 0) {
      const taskIds = rows.map(r => r.id);
      const placeholders = taskIds.map(() => '?').join(',');
      const [checkedCounts] = await pool.query(
        `SELECT task_id, COUNT(*) AS checked_items
         FROM check_task_items
         WHERE task_id IN (${placeholders}) AND actual_quantity > 0
         GROUP BY task_id`,
        taskIds
      );
      const countMap = {};
      checkedCounts.forEach(c => { countMap[c.task_id] = c.checked_items; });
      rows.forEach(r => { r.checked_items = countMap[r.id] || 0; });
    }

    res.json({ success: true, data: { list: rows, total, page: pageNum } });
  } catch (err) {
    logger.error('获取盘点任务列表失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 创建盘点单
router.post('/create',
  validate({ body: [] }),
  async (req, res) => {
    const conn = await getConnection();
    try {
      await conn.beginTransaction();
      const { productIds = [], scope = '全盘' } = req.body;
      const operator = req.user ? req.user.username : '未知用户';

      const taskNo = await generateTaskNo(conn);

      let skuSql = `
        SELECT ps.*, p.product_code, p.name AS product_name
        FROM product_skus ps
        JOIN products p ON ps.product_id = p.id
        WHERE p.is_deleted = 0
      `;
      const params = [];
      if (productIds.length > 0) {
        skuSql += ` AND ps.product_id IN (${productIds.map(() => '?').join(',')})`;
        params.push(...productIds);
      }
      skuSql += ` ORDER BY p.product_code, ps.color, ${SIZE_ORDER_SQL}`;

      const [skus] = await conn.query(skuSql, params);

      const [taskResult] = await conn.query(
        `INSERT INTO check_tasks (task_no, status, scope, total_items, operator) VALUES (?, '进行中', ?, ?, ?)`,
        [taskNo, scope, skus.length, operator]
      );
      const taskId = taskResult.insertId;

      const itemValues = skus.map(s => [
        taskId, s.id, s.product_id, s.product_code, s.color, s.size,
        s.stock_quantity, 0, 0
      ]);
      if (itemValues.length > 0) {
        await conn.query(
          `INSERT INTO check_task_items (task_id, sku_id, product_id, product_code, color, size, book_quantity, actual_quantity, diff_quantity)
           VALUES ?`,
          [itemValues]
        );
      }

      await conn.commit();
      logger.info('盘点单创建成功', { taskId, taskNo });
      logAudit({ userId: req.user.id, username: req.user.username, action: 'create', resource: 'check', resourceId: taskId, detail: `创建盘点单: ${taskNo}`, ip: req.ip });
      res.json({ success: true, message: '盘点单创建成功', data: { id: taskId, task_no: taskNo } });
    } catch (err) {
      await conn.rollback();
      logger.error('创建盘点单失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    } finally {
      conn.release();
    }
  }
);

// 获取盘点单明细
router.get('/task-detail/:taskId', async (req, res) => {
  try {
    const [[task]] = await pool.query(`SELECT * FROM check_tasks WHERE id = ?`, [req.params.taskId]);
    if (!task) return res.status(404).json({ success: false, message: '盘点单不存在' });

    const [items] = await pool.query(
      `SELECT * FROM check_task_items WHERE task_id = ? ORDER BY product_code, color, ${SIZE_ORDER_SQL}`,
      [req.params.taskId]
    );

    res.json({ success: true, data: { task, items } });
  } catch (err) {
    logger.error('获取盘点明细失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

// 提交盘点结果（从DB读取book_quantity，防负库存）
router.post('/submit/:taskId',
  validate({ nonEmptyArray: ['items'] }),
  async (req, res) => {
    const conn = await getConnection();
    try {
      await conn.beginTransaction();
      const { items } = req.body;
      const operator = req.user ? req.user.username : '未知用户';
      const taskId = req.params.taskId;

      // 验证 task 存在
      const [[task]] = await conn.query(`SELECT id FROM check_tasks WHERE id = ?`, [taskId]);
      if (!task) {
        await conn.rollback();
        return res.status(404).json({ success: false, message: '盘点单不存在' });
      }

      let diffCount = 0;

      // 批量获取所有账面数量（一次查询代替 N 次）
      const itemIds = items.filter(i => !isNaN(parseInt(i.actual_quantity)) && parseInt(i.actual_quantity) >= 0).map(i => i.id);
      if (itemIds.length === 0) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: '无有效盘点数据' });
      }
      const idPlaceholders = itemIds.map(() => '?').join(',');
      const [dbItems] = await conn.query(
        `SELECT id, sku_id, product_id, color, size, book_quantity FROM check_task_items WHERE id IN (${idPlaceholders}) AND task_id = ?`,
        [...itemIds, taskId]
      );
      const dbItemMap = {};
      for (const item of dbItems) dbItemMap[item.id] = item;

      // 批量获取当前 SKU 库存（实时值，比盘点创建时的快照更准确）
      const skuIds = [...new Set(dbItems.map(i => i.sku_id))];
      const skuPlaceholders = skuIds.map(() => '?').join(',');
      const [currentSkus] = await conn.query(
        `SELECT id, stock_quantity FROM product_skus WHERE id IN (${skuPlaceholders}) FOR UPDATE`,
        skuIds
      );
      const currentStockMap = {};
      for (const s of currentSkus) currentStockMap[s.id] = s.stock_quantity;

      const logEntries = [];
      const updatedSkuIds = [];

      for (const item of items) {
        const actualQty = parseInt(item.actual_quantity);
        if (isNaN(actualQty) || actualQty < 0) continue;

        const dbItem = dbItemMap[item.id];
        if (!dbItem) continue;

        const bookQty = dbItem.book_quantity;
        // 使用实时库存计算差异（比盘点创建时的快照更准确）
        const realStock = currentStockMap[dbItem.sku_id] || 0;
        const diffQty = actualQty - realStock;

        await conn.query(
          `UPDATE check_task_items SET actual_quantity = ?, diff_quantity = ? WHERE id = ?`,
          [actualQty, diffQty, dbItem.id]
        );

        if (diffQty !== 0) {
          diffCount++;

          if (diffQty > 0) {
            await conn.query(
              `UPDATE product_skus SET stock_quantity = stock_quantity + ? WHERE id = ?`,
              [diffQty, dbItem.sku_id]
            );
          } else {
            const [updateResult] = await conn.query(
              `UPDATE product_skus SET stock_quantity = stock_quantity + ? WHERE id = ? AND stock_quantity >= ?`,
              [diffQty, dbItem.sku_id, Math.abs(diffQty)]
            );
            if (updateResult.affectedRows === 0) {
              await conn.query(`UPDATE product_skus SET stock_quantity = 0 WHERE id = ?`, [dbItem.sku_id]);
            }
          }

          updatedSkuIds.push(dbItem.sku_id);
          logEntries.push([dbItem.sku_id, dbItem.product_id, dbItem.color, dbItem.size, diffQty, realStock, operator, `盘点盈亏，盘点单: ${taskId}`]);
        }
      }

      // 批量读取更新后的库存量并写入日志
      if (logEntries.length > 0) {
        const skuPlaceholders = updatedSkuIds.map(() => '?').join(',');
        const [updatedSkus] = await conn.query(
          `SELECT id, stock_quantity FROM product_skus WHERE id IN (${skuPlaceholders})`,
          updatedSkuIds
        );
        const skuQtyMap = {};
        for (const s of updatedSkus) skuQtyMap[s.id] = s.stock_quantity;

        const fullLogEntries = logEntries.map(([skuId, productId, color, size, diffQty, bookQty, operator, remark]) =>
          ['盘点盈亏', skuId, productId, color, size, diffQty, realStock, skuQtyMap[skuId] || 0, operator, remark]
        );
        await conn.query(
          `INSERT INTO inventory_logs (type, sku_id, product_id, color, size, change_quantity, before_quantity, after_quantity, operator, remark) VALUES ?`,
          [fullLogEntries]
        );
      }

      await conn.query(
        `UPDATE check_tasks SET status = '已完成', diff_items = ?, completed_at = NOW() WHERE id = ?`,
        [diffCount, taskId]
      );

      await conn.commit();
      logger.info('盘点提交成功', { taskId, diffCount });
      logAudit({ userId: req.user.id, username: req.user.username, action: 'check', resource: 'check', resourceId: taskId, detail: `盘点提交, 差异项: ${diffCount}`, ip: req.ip });
      res.json({ success: true, message: '盘点提交成功', data: { diffItems: diffCount } });
    } catch (err) {
      await conn.rollback();
      logger.error('盘点提交失败', { message: err.message });
      res.status(500).json({ success: false, message: '服务器内部错误' });
    } finally {
      conn.release();
    }
  }
);

// 盘点盈亏汇总分析
router.get('/analysis', async (req, res) => {
  try {
    const [[stats]] = await pool.query(
      `SELECT COUNT(*) AS total_tasks,
              COALESCE(SUM(diff_items), 0) AS total_diff_items
       FROM check_tasks WHERE status = '已完成'`
    );

    const [typeStats] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN diff_quantity > 0 THEN diff_quantity ELSE 0 END), 0) AS gain_qty,
         COALESCE(SUM(CASE WHEN diff_quantity < 0 THEN ABS(diff_quantity) ELSE 0 END), 0) AS loss_qty,
         COUNT(CASE WHEN diff_quantity != 0 THEN 1 END) AS diff_sku_count
       FROM check_task_items ci
       JOIN check_tasks ct ON ci.task_id = ct.id
       WHERE ct.status = '已完成'`
    );

    // 按进价计算差异金额
    const [[amountStats]] = await pool.query(
      `SELECT COALESCE(SUM(ci.diff_quantity * p.purchase_price), 0) AS diff_amount
       FROM check_task_items ci
       JOIN check_tasks ct ON ci.task_id = ct.id
       JOIN products p ON ci.product_id = p.id
       WHERE ct.status = '已完成' AND ci.diff_quantity != 0`
    );

    res.json({
      success: true,
      data: {
        totalTasks: stats.total_tasks,
        totalDiffItems: stats.total_diff_items,
        gainQty: typeStats[0].gain_qty,
        lossQty: typeStats[0].loss_qty,
        diffSkuCount: typeStats[0].diff_sku_count,
        diffAmount: amountStats.diff_amount
      }
    });
  } catch (err) {
    logger.error('盘点分析查询失败', { message: err.message });
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

module.exports = router;