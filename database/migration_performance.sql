-- 性能优化迁移：删除冗余索引、新增复合索引、新增CHECK约束
-- 每条语句单独执行，失败时由迁移脚本判断是否跳过

-- 删除冗余索引（UNIQUE约束已自动创建索引，无需额外的非唯一索引）
-- 注意：idx_product_code 保留，因为 generateProductCode() 使用 LIKE 前缀查询需要此索引
ALTER TABLE users DROP INDEX idx_username;

-- 新增复合索引：加速按商品+时间查询流水
ALTER TABLE inventory_logs ADD INDEX idx_product_created (product_id, created_at);

-- 新增复合索引：加速盘点明细按任务+SKU查询
ALTER TABLE check_task_items ADD INDEX idx_task_sku (task_id, sku_id);

-- 新增索引：盘点任务按时间排序
ALTER TABLE check_tasks ADD INDEX idx_created_at (created_at);

-- 新增CHECK约束：防止负库存和负价格 (MySQL 8.0.16+)
ALTER TABLE product_skus ADD CONSTRAINT chk_stock_non_negative CHECK (stock_quantity >= 0);
ALTER TABLE products ADD CONSTRAINT chk_purchase_price CHECK (purchase_price >= 0);
ALTER TABLE products ADD CONSTRAINT chk_sale_price CHECK (sale_price >= 0);
