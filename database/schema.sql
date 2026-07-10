CREATE DATABASE IF NOT EXISTS `fzgl`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `fzgl`;

CREATE TABLE IF NOT EXISTS `products` (
  `id`            INT AUTO_INCREMENT PRIMARY KEY,
  `product_code`  VARCHAR(20)  NOT NULL        COMMENT '款号',
  `name`          VARCHAR(100) NOT NULL        COMMENT '品名',
  `image`         VARCHAR(500) DEFAULT NULL    COMMENT '商品图片URL',
  `category`      ENUM('上衣','裤装','裙装','配饰') NOT NULL COMMENT '分类',
  `purchase_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '进价',
  `sale_price`    DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '售价',
  `supplier`      VARCHAR(100) DEFAULT NULL    COMMENT '供应商',
  `created_at`    DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_product_code (`product_code`),
  INDEX idx_name (`name`),
  INDEX idx_category (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商品主表';

CREATE TABLE IF NOT EXISTS `product_skus` (
  `id`             INT AUTO_INCREMENT PRIMARY KEY,
  `product_id`     INT NOT NULL        COMMENT '关联商品ID',
  `color`          VARCHAR(20) NOT NULL COMMENT '颜色',
  `size`           VARCHAR(10) NOT NULL COMMENT '尺码',
  `stock_quantity` INT NOT NULL DEFAULT 0 COMMENT '当前库存数量',
  `increment_count` INT NOT NULL DEFAULT 0 COMMENT '累计入库次数',
  `created_at`     DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sku_product
    FOREIGN KEY (`product_id`) REFERENCES `products`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE KEY uk_product_color_size (`product_id`, `color`, `size`),
  INDEX idx_product_id (`product_id`),
  INDEX idx_color_size (`color`, `size`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SKU库存明细表';

CREATE TABLE IF NOT EXISTS `inventory_logs` (
  `id`              INT AUTO_INCREMENT PRIMARY KEY,
  `type`            ENUM('入库','出库','盘点盈亏') NOT NULL COMMENT '变动类型',
  `sku_id`          INT NOT NULL        COMMENT '关联SKU ID',
  `product_id`      INT NOT NULL        COMMENT '关联商品ID',
  `color`           VARCHAR(20) NOT NULL COMMENT '颜色',
  `size`            VARCHAR(10) NOT NULL COMMENT '尺码',
  `change_quantity` INT NOT NULL        COMMENT '变动数量',
  `before_quantity` INT NOT NULL DEFAULT 0 COMMENT '变动前库存',
  `after_quantity`  INT NOT NULL DEFAULT 0 COMMENT '变动后库存',
  `operator`        VARCHAR(50) DEFAULT '管理员' COMMENT '操作人',
  `remark`          VARCHAR(200) DEFAULT NULL COMMENT '备注',
  `created_at`      DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`sku_id`)   REFERENCES `product_skus`(`id`),
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`),
  INDEX idx_sku_id (`sku_id`),
  INDEX idx_product_id (`product_id`),
  INDEX idx_type (`type`),
  INDEX idx_created_at (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='出入库流水表';

CREATE TABLE IF NOT EXISTS `check_tasks` (
  `id`           INT AUTO_INCREMENT PRIMARY KEY,
  `task_no`      VARCHAR(20) NOT NULL UNIQUE COMMENT '盘点单号',
  `status`       ENUM('进行中','已完成') NOT NULL DEFAULT '进行中' COMMENT '状态',
  `scope`        VARCHAR(50) DEFAULT '全盘' COMMENT '盘点范围',
  `total_items`  INT DEFAULT 0 COMMENT '总SKU数',
  `diff_items`   INT DEFAULT 0 COMMENT '差异项数',
  `operator`     VARCHAR(50) DEFAULT '管理员' COMMENT '操作人',
  `created_at`   DATETIME DEFAULT CURRENT_TIMESTAMP,
  `completed_at` DATETIME DEFAULT NULL,
  INDEX idx_status (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='盘点任务表';

CREATE TABLE IF NOT EXISTS `check_task_items` (
  `id`              INT AUTO_INCREMENT PRIMARY KEY,
  `task_id`         INT NOT NULL COMMENT '盘点任务ID',
  `sku_id`          INT NOT NULL COMMENT 'SKU ID',
  `product_id`      INT NOT NULL COMMENT '商品ID',
  `product_code`    VARCHAR(20)  NOT NULL COMMENT '款号',
  `color`           VARCHAR(20)  NOT NULL COMMENT '颜色',
  `size`            VARCHAR(10)  NOT NULL COMMENT '尺码',
  `book_quantity`   INT NOT NULL DEFAULT 0  COMMENT '账面库存数',
  `actual_quantity` INT NOT NULL DEFAULT 0  COMMENT '实盘数',
  `diff_quantity`   INT NOT NULL DEFAULT 0  COMMENT '盈亏数',
  `created_at`      DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_item_task
    FOREIGN KEY (`task_id`) REFERENCES `check_tasks`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY (`sku_id`)   REFERENCES `product_skus`(`id`),
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`),
  INDEX idx_task_id (`task_id`),
  INDEX idx_sku_id (`sku_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='盘点明细表';