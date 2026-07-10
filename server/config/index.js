// 集中配置管理
require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production';

// 生产环境启动校验：禁止使用默认密钥
if (isProd) {
  const missing = [];
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.includes('change-me') || process.env.AUTH_SECRET.includes('dev-secret')) {
    missing.push('AUTH_SECRET');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('change-me') || process.env.JWT_SECRET.includes('dev-secret')) {
    missing.push('JWT_SECRET');
  }
  if (missing.length) {
    console.error(`[FATAL] 生产环境必须设置安全的环境变量: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (!process.env.LOCK_PASSWORD || process.env.LOCK_PASSWORD === '1234') {
    console.error('[FATAL] 生产环境必须设置安全的 LOCK_PASSWORD，不能使用默认值 1234');
    process.exit(1);
  }
}

module.exports = {
  env,
  isDev: env === 'development',
  isProd,

  server: {
    port: parseInt(process.env.PORT, 10) || 3000,
    corsOrigins: process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
      : [],
  },

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'fzgl',
    connectionLimit: parseInt(process.env.DB_POOL_SIZE, 10) || 10,
    charset: 'utf8mb4',
  },

  auth: {
    secret: process.env.AUTH_SECRET || 'fzgl-dev-secret-change-me',
    jwtSecret: process.env.JWT_SECRET || process.env.AUTH_SECRET || 'fzgl-jwt-secret-change-me',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    lockPassword: process.env.LOCK_PASSWORD || '1234',
  },

  stock: {
    lowStockThreshold: parseInt(process.env.LOW_STOCK_THRESHOLD, 10) || 5,
  },

  wx: {
    appId: process.env.WX_APPID || '',
    secret: process.env.WX_SECRET || '',
  },
};