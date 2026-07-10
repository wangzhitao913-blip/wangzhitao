-- 用户表
CREATE TABLE IF NOT EXISTS `users` (
  `id`            INT AUTO_INCREMENT PRIMARY KEY,
  `username`      VARCHAR(50)  NOT NULL UNIQUE COMMENT '登录用户名',
  `password_hash` VARCHAR(255) NOT NULL COMMENT 'bcrypt哈希',
  `wx_openid`     VARCHAR(64)  DEFAULT NULL COMMENT '微信openid',
  `nickname`      VARCHAR(50)  DEFAULT '' COMMENT '显示昵称',
  `phone`         VARCHAR(20)  DEFAULT NULL COMMENT '手机号',
  `avatar`        VARCHAR(500) DEFAULT NULL COMMENT '头像URL',
  `role`          ENUM('admin','operator') NOT NULL DEFAULT 'operator' COMMENT '角色',
  `status`        ENUM('active','disabled','deleted') NOT NULL DEFAULT 'active' COMMENT '状态',
  `last_login_at` DATETIME     DEFAULT NULL COMMENT '最后登录时间',
  `created_at`    DATETIME     DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_username (`username`),
  INDEX idx_role (`role`),
  INDEX idx_status (`status`),
  UNIQUE INDEX uk_wx_openid (`wx_openid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- 默认管理员账号 (密码: admin123)
INSERT IGNORE INTO `users` (`username`, `password_hash`, `nickname`, `role`)
VALUES ('admin', '$2a$10$IFb7gxlFcpn8spmj965GT.GstRbqAPzKW0JlbVDa4diUDYKF7JtOi', '系统管理员', 'admin');
