// 输入校验中间件
// 使用方式: router.post('/xxx', validate({ body: ['name','category'] }), handler)
const logger = require('../config/logger');

function validate(schema) {
  return (req, res, next) => {
    const errors = [];

    // 校验 body 必填字段
    if (schema.body) {
      for (const field of schema.body) {
        const val = req.body[field];
        if (val === undefined || val === null || val === '') {
          errors.push(`缺少必填字段: ${field}`);
        }
      }
    }

    // 校验 query 必填字段
    if (schema.query) {
      for (const field of schema.query) {
        const val = req.query[field];
        if (val === undefined || val === null || val === '') {
          errors.push(`缺少必填参数: ${field}`);
        }
      }
    }

    // 校验 params 必填字段
    if (schema.params) {
      for (const field of schema.params) {
        const val = req.params[field];
        if (val === undefined || val === null || val === '') {
          errors.push(`缺少路径参数: ${field}`);
        }
      }
    }

    // 校验 body 中的数组字段非空
    if (schema.nonEmptyArray) {
      for (const field of schema.nonEmptyArray) {
        const val = req.body[field];
        if (!Array.isArray(val) || val.length === 0) {
          errors.push(`字段 ${field} 必须为非空数组`);
        }
      }
    }

    if (errors.length > 0) {
      logger.warn('输入校验失败', { errors, path: req.originalUrl });
      return res.status(400).json({ success: false, message: '参数错误', errors });
    }

    next();
  };
}

module.exports = validate;
