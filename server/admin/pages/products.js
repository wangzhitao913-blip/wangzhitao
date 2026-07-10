const ProductsPage = {
  template: `<div>
    <div class="page-card">
      <div class="search-bar">
        <el-input v-model="keyword" placeholder="搜索款号/品名" clearable style="width:240px" @keyup.enter="loadData" />
        <el-button type="primary" @click="loadData">搜索</el-button>
        <el-button @click="keyword=''; loadData()">重置</el-button>
        <el-button type="success" @click="openAdd">新增商品</el-button>
        <el-button @click="exportCsv('/api/export/products')">导出</el-button>
      </div>

      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="product_code" label="款号" width="140" />
        <el-table-column prop="name" label="品名" min-width="120" />
        <el-table-column prop="category" label="分类" width="80" />
        <el-table-column prop="purchase_price" label="进价" width="80">
          <template #default="{ row }">¥{{ row.purchase_price }}</template>
        </el-table-column>
        <el-table-column prop="sale_price" label="售价" width="80">
          <template #default="{ row }">¥{{ row.sale_price }}</template>
        </el-table-column>
        <el-table-column prop="supplier" label="供应商" width="120" />
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button size="small" @click="openEdit(row)">编辑</el-button>
            <el-button size="small" type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top:16px; display:flex; justify-content:flex-end">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="pageSize" v-model:current-page="page" @current-change="loadData" />
      </div>
    </div>

    <!-- 新增/编辑对话框 -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑商品' : '新增商品'" width="600px" destroy-on-close>
      <el-form :model="form" label-width="70px">
        <el-form-item label="款号"><el-input v-model="form.product_code" placeholder="留空自动生成" /></el-form-item>
        <el-form-item label="品名"><el-input v-model="form.name" placeholder="请输入品名" /></el-form-item>
        <el-form-item label="分类">
          <el-select v-model="form.category" placeholder="请选择分类" style="width:100%">
            <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="进价"><el-input-number v-model="form.purchase_price" :min="0" :precision="2" style="width:100%" /></el-form-item>
        <el-form-item label="售价"><el-input-number v-model="form.sale_price" :min="0" :precision="2" style="width:100%" /></el-form-item>
        <el-form-item label="供应商"><el-input v-model="form.supplier" placeholder="请输入供应商" /></el-form-item>
        <el-form-item label="图片">
          <el-upload action="#" :auto-upload="false" :on-change="onFileChange" :show-file-list="false" accept="image/*">
            <el-image v-if="form.imageUrl" :src="form.imageUrl" style="width:120px;height:120px;border-radius:4px" fit="cover" />
            <el-button v-else size="small">选择图片</el-button>
          </el-upload>
        </el-form-item>
        <el-form-item label="颜色尺码" v-if="!isEdit">
          <div style="width:100%">
            <div style="margin-bottom:8px">
              <el-checkbox-group v-model="selectedColors">
                <el-checkbox v-for="c in colorOptions" :key="c" :label="c">{{ c }}</el-checkbox>
              </el-checkbox-group>
            </div>
            <div>
              <el-checkbox-group v-model="selectedSizes">
                <el-checkbox v-for="s in sizeOptions" :key="s" :label="s">{{ s }}</el-checkbox>
              </el-checkbox-group>
            </div>
            <div v-if="skuPreview.length > 0" style="margin-top:8px;color:#909399;font-size:13px">
              将生成 {{ skuPreview.length }} 个 SKU 组合
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible=false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>`,

  setup() {
    const keyword = ref('');
    const list = ref([]);
    const total = ref(0);
    const page = ref(1);
    const pageSize = 20;
    const loading = ref(false);

    const dialogVisible = ref(false);
    const isEdit = ref(false);
    const editId = ref('');
    const submitting = ref(false);
    const categories = ['上衣', '裤装', '裙装', '配饰'];
    const colorOptions = ['红色', '白色', '黑色', '蓝色', '灰色', '粉色', '黄色', '绿色'];
    const sizeOptions = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];
    const selectedColors = ref([]);
    const selectedSizes = ref([]);

    const defaultForm = () => ({
      product_code: '', name: '', category: '', purchase_price: 0, sale_price: 0, supplier: '', imageUrl: '', imageFile: null
    });
    const form = ref(defaultForm());

    const skuPreview = computed(() => {
      const skus = [];
      selectedColors.value.forEach(c => selectedSizes.value.forEach(s => skus.push({ color: c, size: s })));
      return skus;
    });

    const loadData = async () => {
      loading.value = true;
      try {
        const res = await API.getProducts({ keyword: keyword.value, page: page.value, pageSize });
        list.value = res.data.list;
        total.value = res.data.total;
      } catch (e) {
        ElementPlus.ElMessage.error('加载商品列表失败');
      } finally { loading.value = false; }
    };

    const openAdd = () => {
      isEdit.value = false;
      editId.value = '';
      form.value = defaultForm();
      selectedColors.value = [];
      selectedSizes.value = [];
      dialogVisible.value = true;
    };

    const openEdit = async (row) => {
      isEdit.value = true;
      editId.value = row.id;
      const res = await API.getProductDetail(row.id);
      const p = res.data;
      form.value = {
        product_code: p.product_code,
        name: p.name,
        category: p.category,
        purchase_price: parseFloat(p.purchase_price) || 0,
        sale_price: parseFloat(p.sale_price) || 0,
        supplier: p.supplier || '',
        imageUrl: p.image || '',
        imageFile: null
      };
      dialogVisible.value = true;
    };

    const onFileChange = async (uploadFile) => {
      if (form.value.imageUrl && form.value.imageUrl.startsWith('blob:')) {
        URL.revokeObjectURL(form.value.imageUrl);
      }
      form.value.imageUrl = URL.createObjectURL(uploadFile.raw);
      form.value.imageFile = uploadFile.raw;
    };

    const handleSubmit = async () => {
      if (!form.value.name) return ElementPlus.ElMessage.warning('请输入品名');
      if (!form.value.category) return ElementPlus.ElMessage.warning('请选择分类');
      submitting.value = true;
      try {
        let imageUrl = form.value.imageUrl;
        if (form.value.imageFile) {
          const uploadRes = await API.uploadImage(form.value.imageFile);
          imageUrl = uploadRes.data.url;
        }
        if (isEdit.value) {
          await API.updateProduct(editId.value, {
            product_code: form.value.product_code,
            name: form.value.name, category: form.value.category,
            purchase_price: form.value.purchase_price, sale_price: form.value.sale_price,
            supplier: form.value.supplier, image: imageUrl
          });
        } else {
          if (skuPreview.value.length === 0) return ElementPlus.ElMessage.warning('请至少选择一组颜色和尺码');
          await API.addProduct({
            product_code: form.value.product_code || undefined,
            name: form.value.name, category: form.value.category,
            purchase_price: form.value.purchase_price, sale_price: form.value.sale_price,
            supplier: form.value.supplier, image: imageUrl, skuList: skuPreview.value
          });
        }
        ElementPlus.ElMessage.success(isEdit.value ? '修改成功' : '添加成功');
        dialogVisible.value = false;
        loadData();
      } catch (e) {
        ElementPlus.ElMessage.error('操作失败，请重试');
      } finally { submitting.value = false; }
    };

    const handleDelete = (row) => {
      ElementPlus.ElMessageBox.confirm('确定删除商品"' + escapeHtml(row.name) + '"？删除后将不再显示。', '确认删除', {
        confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning'
      }).then(async () => {
        try {
          await API.deleteProduct(row.id);
          ElementPlus.ElMessage.success('已删除');
          loadData();
        } catch (e) {
          ElementPlus.ElMessage.error('删除失败，请重试');
        }
      }).catch(() => {});
    };

    onMounted(loadData);
    return {
      keyword, list, total, page, pageSize, loading, loadData, exportCsv,
      dialogVisible, isEdit, form, categories, submitting,
      colorOptions, sizeOptions, selectedColors, selectedSizes, skuPreview,
      openAdd, openEdit, onFileChange, handleSubmit, handleDelete
    };
  }
};
