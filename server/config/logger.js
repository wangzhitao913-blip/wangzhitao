// 轻量级结构化日志（零依赖）
const config = require('./index');

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = LEVELS[process.env.LOG_LEVEL] || LEVELS.info;

function formatLog(level, message, extra = {}) {
  const timestamp = new Date().toISOString();
  const extras = Object.keys(extra).length ? ' ' + JSON.stringify(extra) : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${extras}`;
}

const logger = {
  debug(message, extra) {
    if (currentLevel <= LEVELS.debug) console.debug(formatLog('debug', message, extra));
  },
  info(message, extra) {
    if (currentLevel <= LEVELS.info) console.info(formatLog('info', message, extra));
  },
  warn(message, extra) {
    if (currentLevel <= LEVELS.warn) console.warn(formatLog('warn', message, extra));
  },
  error(message, extra) {
    if (currentLevel <= LEVELS.error) console.error(formatLog('error', message, extra));
  },
};

module.exports = logger;
