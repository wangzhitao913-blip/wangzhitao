const api = require('./api');

/**
 * 选择并上传图片（从相册或拍照）
 * @param {Object} options - 可选项
 * @param {string} options.sourceType - 'album' | 'camera' | 'both' (默认 both)
 * @returns {Promise<{url: string, path: string}>} 上传后的图片URL和路径
 */
function chooseAndUploadImage(options = {}) {
  return new Promise((resolve, reject) => {
    const sourceType = options.sourceType || 'both';
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: sourceType === 'both' ? ['album', 'camera'] : [sourceType],
      success: async (res) => {
        const tempPath = res.tempFiles[0].tempFilePath;
        try {
          wx.showLoading({ title: '上传中...' });
          const uploadRes = await api.uploadImage(tempPath);
          wx.hideLoading();
          const url = uploadRes.data.url;
          resolve({ url, path: api.fixImageUrl(url) });
        } catch (e) {
          wx.hideLoading();
          wx.showToast({ title: e.message || '上传失败', icon: 'none' });
          reject(e);
        }
      },
      fail: () => reject({ message: '取消选择' })
    });
  });
}

module.exports = { chooseAndUploadImage };
