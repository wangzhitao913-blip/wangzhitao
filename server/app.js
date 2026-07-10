const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config');
const logger = require('./config/logger');
const authMiddleware = require('./middleware/auth');
const createRateLimiter = require('./middleware/rateLimiter');
const path = require('path');
const productsRouter = require('./routes/products');
const stockRouter = require('./routes/stock');
const checkRouter = require('./routes/check');
const uploadRouter = require('./routes/upload');
const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const exportRouter = require('./routes/export');
const auditRouter = require('./routes/audit');
const { pool } = require('./config/db');

const app = express();

// 信任反向代理，正确获取客户端真实 IP
app.set('trust proxy', 1);

// 全局限流
const globalLimiter = createRateLimiter({ windowMs: 60000, maxRequests: 100 });
app.use(globalLimiter);

// 安全响应头
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cdn.jsdelivr.net"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
      imgSrc: ["'self'", "data:", "blob:"],
      fontSrc: ["'self'", "https://cdn.jsdelivr.net"],
      connectSrc: ["'self'"],
    },
  },
}));
app.use((req, res, next) => {
  res.set("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// CORS 限制
app.use(cors({
  origin: config.isProd
    ? (origin, callback) => {
        const allowed = config.server.corsOrigins;
        if (!origin || (Array.isArray(allowed) && allowed.includes(origin))) {
          callback(null, true);
        } else {
          callback(new Error("CORS not allowed"));
        }
      }
    : "*",
  credentials: true,
}));

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// 请求日志（含状态码和响应时间）
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl}`, { ip: req.ip, status: res.statusCode, duration: `${duration}ms` });
  });
  next();
});

// API 鉴权
app.use("/api", authMiddleware);

// 静态文件（上传图片）
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// 管理后台（SPA）
app.use("/admin", express.static(path.join(__dirname, "admin")));
app.get("/admin/*", (req, res) => {
  res.sendFile(path.join(__dirname, "admin", "index.html"));
});

// 路由
app.use("/api/products", productsRouter);
app.use("/api/stock", stockRouter);
app.use("/api/check", checkRouter);
app.use("/api/upload", uploadRouter);
app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/export", exportRouter);
app.use("/api/audit", auditRouter);

// 健康检查（含数据库连通性验证）
app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", time: new Date().toISOString(), db: "connected" });
  } catch (err) {
    logger.error("数据库健康检查失败", { message: err.message });
    res.status(503).json({ status: "error", time: new Date().toISOString(), db: "disconnected" });
  }
});

// 仪表盘统计接口（并行查询）
app.get("/api/dashboard/stats", async (req, res) => {
  try {
    const [result1, result2, result3] = await Promise.all([
      pool.query("SELECT COUNT(*) AS c FROM products WHERE is_deleted = 0"),
      pool.query("SELECT COUNT(*) AS c, COALESCE(SUM(stock_quantity),0) AS total FROM product_skus"),
      pool.query("SELECT COUNT(*) AS c FROM product_skus ps JOIN products p ON ps.product_id=p.id WHERE ps.stock_quantity < ? AND p.is_deleted = 0", [config.stock.lowStockThreshold]),
    ]);
    const products = result1[0][0];
    const skus = result2[0][0];
    const lowStock = result3[0][0];
    res.json({ success: true, data: {
      productCount: products.c, skuCount: skus.c, totalStock: skus.total, lowStockCount: lowStock.c,
      lowStockThreshold: config.stock.lowStockThreshold,
    }});
  } catch (err) {
    logger.error("获取仪表盘统计失败", { message: err.message });
    res.status(500).json({ success: false, message: "服务器内部错误" });
  }
});

// 今日出入库聚合统计
app.get("/api/dashboard/today-stats", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT type, COUNT(*) AS count, COALESCE(SUM(ABS(change_quantity)), 0) AS total_qty
       FROM inventory_logs WHERE created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY GROUP BY type`
    );
    const result = { todayInbound: 0, todayOutbound: 0, todayInCount: 0, todayOutCount: 0 };
    for (const row of rows) {
      if (row.type === "入库") { result.todayInbound = row.total_qty; result.todayInCount = row.count; }
      else if (row.type === "出库") { result.todayOutbound = row.total_qty; result.todayOutCount = row.count; }
    }
    res.json({ success: true, data: result });
  } catch (err) {
    logger.error("获取今日统计失败", { message: err.message });
    res.status(500).json({ success: false, message: "服务器内部错误" });
  }
});

// 404 JSON 处理
app.use((req, res) => {
  res.status(404).json({ success: false, message: "接口不存在" });
});

// 全局错误处理（生产环境隐藏内部错误详情）
app.use((err, req, res, next) => {
  logger.error("Server Error", { message: err.message, stack: err.stack, url: req.originalUrl });
  const message = config.isProd
    ? "服务器内部错误，请联系管理员"
    : err.message || "服务器内部错误";
  res.status(500).json({ success: false, message });
});

const server = app.listen(config.server.port, () => {
  logger.info(`若希服装管理后端服务运行在 http://localhost:${config.server.port} [${config.env}]`);
});

// 定时清理：每天分批删除旧出入库记录（可通过 LOG_RETENTION_DAYS 环境变量配置保留天数）
const CLEANUP_DAYS = parseInt(process.env.LOG_RETENTION_DAYS, 10) || 60;

async function cleanupOldLogs() {
  const BATCH_SIZE = 1000;
  let totalDeleted = 0;
  try {
    while (true) {
      const [result] = await pool.query(
        `DELETE FROM inventory_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY) LIMIT ?`,
        [CLEANUP_DAYS, BATCH_SIZE]
      );
      totalDeleted += result.affectedRows;
      if (result.affectedRows < BATCH_SIZE) break;
      await new Promise(r => setTimeout(r, 100));
    }
    if (totalDeleted > 0) {
      logger.info(`已清理 ${totalDeleted} 条超过${CLEANUP_DAYS}天的出入库记录`);
    }
  } catch (err) {
    logger.error("清理出入库记录失败", { message: err.message });
  }
}
cleanupOldLogs();
const cleanupTimer = setInterval(cleanupOldLogs, 24 * 60 * 60 * 1000);

// 优雅关闭
function gracefulShutdown(signal) {
  logger.info(`收到 ${signal} 信号，开始优雅关闭...`);
  clearInterval(cleanupTimer);
  globalLimiter.stop();
  server.close(async () => {
    logger.info("HTTP 服务已关闭");
    try {
      await pool.end();
      logger.info("数据库连接池已释放");
    } catch (err) {
      logger.error("关闭连接池失败", { message: err.message });
    }
    process.exit(0);
  });

  // 10秒后强制退出
  setTimeout(() => {
    logger.error("优雅关闭超时，强制退出");
    process.exit(1);
  }, 10000);
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

module.exports = app;
