-- 软删除迁移：为 products 表添加 is_deleted 字段
-- 执行前请备份数据库

ALTER TABLE `products`
  ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否已删除（软删除）' AFTER `updated_at`,
  ADD INDEX `idx_is_deleted` (`is_deleted`);
