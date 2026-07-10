const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const MIGRATIONS = [
  path.join(__dirname, '..', '..', 'database', 'schema.sql'),
  path.join(__dirname, '..', '..', 'database', 'migration_soft_delete.sql'),
  path.join(__dirname, '..', '..', 'database', 'migration_users.sql'),
  path.join(__dirname, '..', '..', 'database', 'migration_performance.sql'),
  path.join(__dirname, '..', '..', 'database', 'migration_increment_count.sql'),
  path.join(__dirname, '..', '..', 'database', 'migration_user_soft_delete.sql'),
  path.join(__dirname, '..', '..', 'database', 'migration_wx_login.sql'),
  path.join(__dirname, '..', '..', 'database', 'migration_audit_logs.sql'),
];

function isIgnorableError(err) {
  // 已存在类错误：字段/索引/约束重复
  if (err.code === 'ER_DUP_FIELDNAME') return true;
  if (err.code === 'ER_DUP_KEYNAME') return true;
  if (err.errno === 1060) return true;
  // 不存在类错误：DROP INDEX/CONSTRAINT 时目标不存在
  if (err.code === 'ER_CANT_DROP_FIELD_OR_KEY') return true;
  if (err.errno === 1091) return true;
  // 重复CHECK约束名
  if (err.code === 'ER_DUP_KEY') return true;
  if (err.errno === 1062) return true;
  return false;
}

async function runMigration(conn, sql, filename) {
  // 按分号拆分，逐条执行以实现细粒度的幂等控制
  const statements = sql
    .split(/;\s*(?:\n|$)/)
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));

  for (const stmt of statements) {
    try {
      await conn.query(stmt);
    } catch (err) {
      if (isIgnorableError(err)) continue;
      throw err;
    }
  }
}

async function run() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'fzgl',
    charset: 'utf8mb4',
  });

  try {
    // 创建迁移版本追踪表
    await conn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 查询已执行的迁移
    const [applied] = await conn.query('SELECT filename FROM schema_migrations');
    const appliedSet = new Set(applied.map(r => r.filename));

    for (const file of MIGRATIONS) {
      const filename = path.basename(file);
      if (!fs.existsSync(file)) {
        console.log(`[跳过] ${filename} — 文件不存在`);
        continue;
      }
      if (appliedSet.has(filename)) {
        console.log(`[跳过] ${filename} — 已执行`);
        continue;
      }
      let sql = fs.readFileSync(file, 'utf8');
      if (sql.charCodeAt(0) === 0xFEFF) sql = sql.slice(1);
      console.log(`[执行] ${filename}`);
      await runMigration(conn, sql, filename);
      await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [filename]);
      console.log(`[完成] ${filename}`);
    }
    console.log('\n数据库迁移全部完成');
  } catch (err) {
    console.error('\n迁移失败:', err.message);
    process.exit(1);
  } finally {
    await conn.end();
  }
}

run();
