const api = require('../../../utils/api');
const { chooseAndUploadImage } = require('../../../utils/upload');

Page({
  data: {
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
    colorOptions: [
      { label: '红色', value: '红色', hex: '#E74C3C', selected: false },
      { label: '白色', value: '白色', hex: '#FFFFFF', selected: false },
      { label: '黑色', value: '黑色', hex: '#2C3E50', selected: false },
      { label: '蓝色', value: '蓝色', hex: '#3498DB', selected: false },
      { label: '灰色', value: '灰色', hex: '#95A5A6', selected: false },
      { label: '粉色', value: '粉色', hex: '#FF69B4', selected: false },
      { label: '黄色', value: '黄色', hex: '#F1C40F', selected: false },
      { label: '绿色', value: '绿色', hex: '#2ECC71', selected: false }
    ],
    sizeOptions: [
      { label: 'XS', value: 'XS', selected: false },
      { label: 'S', value: 'S', selected: false },
      { label: 'M', value: 'M', selected: false },
      { label: 'L', value: 'L', selected: false },
      { label: 'XL', value: 'XL', selected: false },
      { label: '2XL', value: '2XL', selected: false },
      { label: '3XL', value: '3XL', selected: false },
      { label: '4XL', value: '4XL', selected: false },
      { label: '5XL', value: '5XL', selected: false }
    ],
    customColor: '',
    skuPreview: [],
    submitting: false,
    // 初始入库弹窗
    showStockInModal: false,
    stockInProductId: '',
    stockInItems: [],
    stockInSubmitting: false
  },

  goBack() { wx.navigateBack(); },

  autoGenCode() {
    const now = new Date();
    const dateStr = now.getFullYear().toString() +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0') +
      String(now.getHours()).padStart(2, '0') +
      String(now.getMinutes()).padStart(2, '0');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    this.setData({ ['form.product_code']: dateStr + random });
  },

  onFieldChange(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ ['form.' + field]: e.detail.value });
  },

  onCategoryChange(e) {
    const idx = parseInt(e.detail.value);
    this.setData({
      categoryIndex: idx,
      'form.category': this.data.categories[idx]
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

  toggleColor(e) {
    const idx = e.currentTarget.dataset.index;
    const key = 'colorOptions[' + idx + '].selected';
    this.setData({ [key]: !this.data.colorOptions[idx].selected });
    this.updatePreview();
  },

  toggleSize(e) {
    const idx = e.currentTarget.dataset.index;
    const key = 'sizeOptions[' + idx + '].selected';
    this.setData({ [key]: !this.data.sizeOptions[idx].selected });
    this.updatePreview();
  },

  onCustomColor(e) {
    this.setData({ customColor: e.detail.value });
  },

  addCustomColor() {
    const name = this.data.customColor.trim();
    if (!name) return;
    const exists = this.data.colorOptions.find(c => c.value === name);
    if (exists) {
      wx.showToast({ title: '颜色已存在', icon: 'none' });
      return;
    }
    const hex = '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
    const newColors = [...this.data.colorOptions, { label: name, value: name, hex, selected: true }];
    this.setData({ colorOptions: newColors, customColor: '' });
    this.updatePreview();
  },

  updatePreview() {
    const selectedColors = this.data.colorOptions.filter(c => c.selected);
    const selectedSizes = this.data.sizeOptions.filter(s => s.selected);
    const preview = [];
    selectedColors.forEach(c => {
      selectedSizes.forEach(s => {
        preview.push({ key: c.value + '-' + s.value, color: c.value, size: s.value });
      });
    });
    this.setData({ skuPreview: preview });
  },

  async onSubmit() {
    const { form, skuPreview } = this.data;
    if (!form.name.trim()) {
      wx.showToast({ title: '请输入品名', icon: 'none' }); return;
    }
    if (!form.category) {
      wx.showToast({ title: '请选择分类', icon: 'none' }); return;
    }
    if (skuPreview.length === 0) {
      wx.showToast({ title: '请至少选择一组颜色和尺码', icon: 'none' }); return;
    }
    if (form.purchase_price && (isNaN(parseFloat(form.purchase_price)) || parseFloat(form.purchase_price) < 0)) {
      wx.showToast({ title: '进价格式不正确', icon: 'none' }); return;
    }
    if (form.sale_price && (isNaN(parseFloat(form.sale_price)) || parseFloat(form.sale_price) < 0)) {
      wx.showToast({ title: '售价格式不正确', icon: 'none' }); return;
    }

    this.setData({ submitting: true });
    try {
      const res = await api.addProduct({
        product_code: form.product_code.trim() || '',
        name: form.name.trim(),
        category: form.category,
        purchase_price: parseFloat(form.purchase_price) || 0,
        sale_price: parseFloat(form.sale_price) || 0,
        supplier: form.supplier.trim() || '',
        image: form.imagePath || '',
        skuList: skuPreview
      });
      // 弹出初始入库弹窗 — 先获取刚创建的SKU列表（含ID）
      try {
        const skuRes = await api.getInSkuList(res.data.id);
        const serverSkus = skuRes.data || [];
        this.setData({
          submitting: false,
          showStockInModal: true,
          stockInProductId: res.data.id,
          stockInItems: serverSkus.map(s => ({ sku_id: s.id, color: s.color, size: s.size, _qty: 0 }))
        });
      } catch (e) {
        // 获取SKU失败，用本地预览数据（无ID，入库可能失败）
        this.setData({
          submitting: false,
          showStockInModal: true,
          stockInProductId: res.data.id,
          stockInItems: skuPreview.map(s => ({ color: s.color, size: s.size, _qty: 0 }))
        });
      }
    } catch (e) {
      wx.showModal({ title: '添加失败', content: e.message || '请重试', showCancel: false });
    } finally {
      this.setData({ submitting: false });
    }
  },

  // 初始入库 — 数量输入
  onStockInQtyInput(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ ['stockInItems[' + idx + ']._qty']: parseInt(e.detail.value) || 0 });
  },

  // 跳过入库直接返回
  skipStockIn() {
    wx.showToast({ title: '商品已保存', icon: 'success', duration: 1500 });
    setTimeout(() => wx.navigateBack(), 1500);
  },

  // 确认入库
  async onSubmitStockIn() {
    const { stockInProductId, stockInItems } = this.data;
    const items = stockInItems
      .filter(s => s._qty && s._qty > 0)
      .map(s => ({ skuId: s.sku_id, quantity: s._qty }));
    if (items.length === 0) {
      wx.showToast({ title: '请至少输入一项数量', icon: 'none' });
      return;
    }
    this.setData({ stockInSubmitting: true });
    try {
      await api.submitStockIn({
        productId: stockInProductId,
        items: items,
        remark: '新品首次入库'
      });
      wx.showToast({ title: '入库成功', icon: 'success', duration: 1500 });
      setTimeout(() => wx.navigateBack(), 1500);
    } catch (e) {
      wx.showModal({ title: '入库失败', content: e.message || '请重试', showCancel: false });
    } finally {
      this.setData({ stockInSubmitting: false });
    }
  }
});