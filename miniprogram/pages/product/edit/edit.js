const api = require('../../../utils/api');
const { chooseAndUploadImage } = require('../../../utils/upload');

Page({
  data: {
    productId: '',
    categories: ['上衣', '裤装', '裙装', '配饰'],
    categoryIndex: -1,
    form: {
      product_code: '',
      name: '',
      category: '',
      purchase_price: '',
      sale_price: '',
      supplier: '',
      imageUrl: '',
      imagePath: ''
    },
    skus: [],
    loading: true,
    submitting: false,
    deleting: false
  },

  onLoad(opts) {
    if (opts.id) {
      this.setData({ productId: opts.id });
      this.loadProduct(opts.id);
    }
  },

  goBack() { wx.navigateBack(); },

  async loadProduct(id) {
    this.setData({ loading: true });
    try {
      const res = await api.getProductDetail(id);
      const p = res.data;
      const catIdx = this.data.categories.indexOf(p.category);
      this.setData({
        form: {
          product_code: p.product_code || '',
          name: p.name || '',
          category: p.category || '',
          purchase_price: p.purchase_price ? String(p.purchase_price) : '',
          sale_price: p.sale_price ? String(p.sale_price) : '',
          supplier: p.supplier || '',
          imageUrl: api.fixImageUrl(p.image) || '',
          imagePath: p.image || ''
        },
        categoryIndex: catIdx >= 0 ? catIdx : -1,
        skus: p.skus || [],
        loading: false
      });
    } catch (e) {
      this.setData({ loading: false });
      wx.showModal({ title: '加载失败', content: e.message || '请重试', showCancel: false });
    }
  },

  onFieldChange(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ ['form.' + field]: e.detail.value });
  },

  onCategoryTap() {
    wx.showActionSheet({
      itemList: this.data.categories,
      success: (res) => {
        this.setData({
          categoryIndex: res.tapIndex,
          'form.category': this.data.categories[res.tapIndex]
        });
      }
    });
  },

  async chooseImage() {
    try {
      const { url, path } = await chooseAndUploadImage();
      this.setData({ 'form.imageUrl': path, 'form.imagePath': url });
    } catch (e) {
      // 用户取消或上传失败，由 upload.js 处理提示
    }
  },

  async onSubmit() {
    const { form } = this.data;
    if (!form.name.trim()) {
      wx.showToast({ title: '请输入品名', icon: 'none' }); return;
    }
    if (!form.category) {
      wx.showToast({ title: '请选择分类', icon: 'none' }); return;
    }
    if (form.purchase_price && (isNaN(parseFloat(form.purchase_price)) || parseFloat(form.purchase_price) < 0)) {
      wx.showToast({ title: '进价格式不正确', icon: 'none' }); return;
    }
    if (form.sale_price && (isNaN(parseFloat(form.sale_price)) || parseFloat(form.sale_price) < 0)) {
      wx.showToast({ title: '售价格式不正确', icon: 'none' }); return;
    }

    this.setData({ submitting: true });
    try {
      await api.updateProduct(this.data.productId, {
        product_code: form.product_code.trim() || '',
        name: form.name.trim(),
        category: form.category,
        purchase_price: parseFloat(form.purchase_price) || 0,
        sale_price: parseFloat(form.sale_price) || 0,
        supplier: form.supplier.trim() || '',
        image: form.imagePath || ''
      });
      wx.showToast({ title: '保存成功', icon: 'success', duration: 1500 });
      setTimeout(() => wx.navigateBack(), 1500);
    } catch (e) {
      wx.showModal({ title: '保存失败', content: e.message || '请重试', showCancel: false });
    } finally {
      this.setData({ submitting: false });
    }
  },

  onDelete() {
    wx.showModal({
      title: '确认删除',
      content: '删除后商品将不再显示，是否继续？',
      confirmColor: '#FF3141',
      success: (res) => {
        if (res.confirm) {
          this.doDelete();
        }
      }
    });
  },

  async doDelete() {
    this.setData({ deleting: true });
    try {
      await api.deleteProduct(this.data.productId);
      wx.showToast({ title: '已删除', icon: 'success', duration: 1500 });
      setTimeout(() => wx.navigateBack(), 1500);
    } catch (e) {
      wx.showModal({ title: '删除失败', content: e.message || '请重试', showCancel: false });
    } finally {
      this.setData({ deleting: false });
    }
  }
});
