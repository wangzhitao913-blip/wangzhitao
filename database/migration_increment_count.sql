-- 迁移：为 product_skus 表添加 increment_count 列
-- 解决仪表盘查询报错 Unknown column 'increment_count'

ALTER TABLE `product_skus`
  ADD COLUMN `increment_count` INT NOT NULL DEFAULT 0 COMMENT '累计入库次数' AFTER `stock_quantity`;
