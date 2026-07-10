// 简易限流中间件（内存实现）
const logger = require('../config/logger');

// 每个 IP 的默认限制：60秒内最多100次请求
const DEFAULT_WINDOW_MS = 60 * 1000;
const DEFAULT_MAX_REQUESTS = 100;

function createRateLimiter(options = {}) {
  const windowMs = options.windowMs || DEFAULT_WINDOW_MS;
  const maxRequests = options.maxRequests || DEFAULT_MAX_REQUESTS;
  const store = new Map();

  // 定期清理过期记录，并保存 interval 引用以便外部清除
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (now - entry.startTime > windowMs) {
        store.delete(key);
      }
    }
  }, windowMs);

  const limiter = (req, res, next) => {
    const key = req.ip || req.connection.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = store.get(key);

    if (!entry || now - entry.startTime > windowMs) {
      entry = { startTime: now, count: 0 };
      store.set(key, entry);
    }

    entry.count++;

    // 设置响应头
    res.set('X-RateLimit-Limit', maxRequests);
    res.set('X-RateLimit-Remaining', Math.max(0, maxRequests - entry.count));

    if (entry.count > maxRequests) {
      logger.warn('请求频率超限', { ip: key, count: entry.count });
      return res.status(429).json({
        success: false,
        message: '请求过于频繁，请稍后再试',
      });
    }

    next();
  };

  limiter.stop = () => clearInterval(cleanupInterval);
  return limiter;
}

module.exports = createRateLimiter;
