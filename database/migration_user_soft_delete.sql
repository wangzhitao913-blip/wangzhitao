-- 迁移：用户表 status 枚举添加 deleted 状态（支持软删除）
ALTER TABLE `users`
  MODIFY COLUMN `status` ENUM('active','disabled','deleted') NOT NULL DEFAULT 'active' COMMENT '状态';
