const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const logger = require('../config/logger');

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads'),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    const name = Date.now() + '-' + Math.round(Math.random() * 1e6) + ext;
    cb(null, name);
  }
});

const allowedMimes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp)$/i;
    if (!allowed.test(path.extname(file.originalname))) {
      return cb(new Error('仅支持 jpg/png/gif/webp 格式图片'));
    }
    if (!allowedMimes.includes(file.mimetype)) {
      return cb(new Error('文件 MIME 类型不合法'));
    }
    cb(null, true);
  }
});

router.post('/', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: '请选择图片' });
  }
  const url = '/uploads/' + req.file.filename;
  logger.info('图片上传成功', { filename: req.file.filename });
  res.json({ success: true, data: { url } });
});

module.exports = router;
