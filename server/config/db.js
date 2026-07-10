const mysql = require('mysql2/promise');
const config = require('./index');
const logger = require('./logger');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  waitForConnections: true,
  connectionLimit: config.db.connectionLimit,
  queueLimit: 50,
  charset: config.db.charset,
  connectTimeout: 10000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
});

// 连接池事件监听
pool.on('connection', () => logger.debug('数据库新连接已建立'));
pool.on('acquire', () => logger.debug('连接被获取'));
pool.on('release', () => logger.debug('连接已释放'));

module.exports = {
  pool,
  getConnection: () => pool.getConnection(),
};
