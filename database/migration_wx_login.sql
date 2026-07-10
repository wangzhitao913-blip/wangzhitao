-- 迁移：用户表新增 wx_openid 字段，支持微信一键登录
ALTER TABLE `users`
  ADD COLUMN `wx_openid` VARCHAR(64) DEFAULT NULL COMMENT '微信openid' AFTER `password_hash`;
ALTER TABLE `users`
  ADD UNIQUE INDEX `uk_wx_openid` (`wx_openid`);
