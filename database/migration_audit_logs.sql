-- 操作审计日志表
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id`          INT AUTO_INCREMENT PRIMARY KEY,
  `user_id`     INT DEFAULT NULL COMMENT '操作人ID',
  `username`    VARCHAR(50) NOT NULL COMMENT '操作人用户名',
  `action`      VARCHAR(50) NOT NULL COMMENT '操作类型',
  `resource`    VARCHAR(50) DEFAULT NULL COMMENT '资源类型',
  `resource_id` INT DEFAULT NULL COMMENT '资源ID',
  `detail`      TEXT DEFAULT NULL COMMENT '操作详情',
  `ip`          VARCHAR(50) DEFAULT NULL COMMENT 'IP地址',
  `created_at`  DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (`user_id`),
  INDEX idx_action (`action`),
  INDEX idx_created_at (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='操作审计日志';
