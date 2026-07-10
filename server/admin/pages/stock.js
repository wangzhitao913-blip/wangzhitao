const StockPage = {
  template: `<div>
    <div class="page-card">
      <div class="search-bar">
        <el-input v-model="keyword" placeholder="搜索款号/品名" clearable style="width:240px" @keyup.enter="loadData" />
        <el-button type="primary" @click="loadData">搜索</el-button>
        <el-button @click="keyword=''; loadData()">重置</el-button>
        <el-button @click="exportCsv('/api/export/stock')">导出库存</el-button>
      </div>

      <el-table :data="list" v-loading="loading" stripe border row-key="id">
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="sku-matrix" v-if="row.skus && row.skus.length > 0">
              <table>
                <thead>
                  <tr><th>颜色</th><th v-for="s in allSizes" :key="s">{{ s }}</th></tr>
                </thead>
                <tbody>
                  <tr v-for="color in getColors(row.skus)" :key="color">
                    <td style="font-weight:600;color:#409eff">{{ color }}</td>
                    <td v-for="s in allSizes" :key="s" :class="{ 'low-stock': getQty(row.skus, color, s) < 5 && getQty(row.skus, color, s) >= 0 }">
                      {{ getQty(row.skus, color, s) >= 0 ? getQty(row.skus, color, s) : '-' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else style="padding:12px;color:#909399">暂无 SKU 数据</div>
          </template>
        </el-table-column>
        <el-table-column prop="product_code" label="款号" width="140" />
        <el-table-column prop="name" label="品名" min-width="120" />
        <el-table-column prop="category" label="分类" width="80" />
        <el-table-column label="总库存" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.hasLowStock ? 'danger' : 'success'" size="large">{{ row.total_stock }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="缺货" width="70" align="center">
          <template #default="{ row }">
            <el-badge v-if="row.hasLowStock" is-dot type="danger">⚠️</el-badge>
            <span v-else style="color:#67c23a">✓</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="success" @click="openStockOp(row, 'in')">入库</el-button>
            <el-button size="small" type="danger" @click="openStockOp(row, 'out')">出库</el-button>
            <el-button size="small" type="info" @click="openStockOp(row, 'set')">调整</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top:16px; display:flex; justify-content:flex-end">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="pageSize" v-model:current-page="page" @current-change="loadData" />
      </div>
    </div>

    <!-- 入库/出库操作对话框 -->
    <el-dialog v-model="opDialogVisible" :title="opDialogTitle" width="700px" destroy-on-close>
      <div style="margin-bottom:12px; color:#606266">
        {{ opProduct.product_code }} - {{ opProduct.name }}
        <el-tag v-if="opType==='in'" type="success" size="small" style="margin-left:8px">入库</el-tag>
        <el-tag v-else-if="opType==='out'" type="danger" size="small" style="margin-left:8px">出库</el-tag>
        <el-tag v-else type="warning" size="small" style="margin-left:8px">库存调整</el-tag>
      </div>

      <el-table :data="opSkuList" stripe border size="small">
        <el-table-column prop="color" label="颜色" width="80" />
        <el-table-column prop="size" label="尺码" width="60" />
        <el-table-column label="当前库存" width="90" align="center">
          <template #default="{ row }">
            <span :class="{ 'low-stock': row.stock_quantity < 5 }">{{ row.stock_quantity }}</span>
          </template>
        </el-table-column>
        <el-table-column label="数量" width="150">
          <template #default="{ row }">
            <el-input-number v-model="row._qty" :min="0" size="small" controls-position="right" style="width:120px" />
          </template>
        </el-table-column>
        <el-table-column label="操作后库存" width="100" align="center">
          <template #default="{ row }">
            <span :style="{ color: getAfterQty(row) < 0 ? '#f56c6c' : '#606266', fontWeight: 600 }">
              {{ row._qty > 0 ? getAfterQty(row) : row.stock_quantity }}
            </span>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top:12px">
        <el-input v-model="opRemark" placeholder="备注（可选）" />
      </div>

      <template #footer>
        <el-button @click="opDialogVisible=false">取消</el-button>
        <el-button type="primary" :loading="opSubmitting" @click="handleStockSubmit">
          {{ opType === 'set' ? '确认调整' : '确认' + (opType === 'in' ? '入库' : '出库') }}
        </el-button>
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
    const allSizes = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];

    // 操作对话框
    const opDialogVisible = ref(false);
    const opType = ref('in'); // 'in' | 'out' | 'set'
    const opProduct = ref({});
    const opSkuList = ref([]);
    const opRemark = ref('');
    const opSubmitting = ref(false);

    const opDialogTitle = computed(() => {
      const titles = { in: '采购入库', out: '销售出库', set: '库存调整' };
      return titles[opType.value] || '库存操作';
    });

    const getColors = (skus) => [...new Set(skus.map(s => s.color))];
    const getQty = (skus, color, size) => {
      const sku = skus.find(s => s.color === color && s.size === size);
      return sku ? sku.stock_quantity : -1;
    };

    const getAfterQty = (row) => {
      const op = opType.value;
      const qty = row._qty || 0;
      if (op === 'in') return row.stock_quantity + qty;
      if (op === 'out') return row.stock_quantity - qty;
      if (op === 'set') return qty; // 调整模式：直接设置目标值
      return row.stock_quantity;
    };

    const loadData = async () => {
      loading.value = true;
      try {
        const res = await API.getStockOverview({ keyword: keyword.value, page: page.value, pageSize });
        list.value = (res.data.list || []).map(p => ({
          ...p,
          total_stock: parseInt(p.total_stock) || 0
        }));
        total.value = res.data.total;
      } catch (e) { ElementPlus.ElMessage.error('加载库存数据失败'); } finally { loading.value = false; }
    };

    const openStockOp = async (row, type) => {
      opType.value = type;
      opProduct.value = row;
      opRemark.value = '';
      // 加载最新 SKU 列表
      try {
        const apiMethod = type === 'in' ? API.getInSkuList : API.getOutSkuList;
        const res = await apiMethod(row.id);
        opSkuList.value = (res.data || []).map(s => ({ ...s, _qty: 0 }));
      } catch (e) {
        // 如果接口不存在，用现有数据
        opSkuList.value = (row.skus || []).map(s => ({ ...s, _qty: 0 }));
      }
      opDialogVisible.value = true;
    };

    const handleStockSubmit = async () => {
      const op = opType.value;
      let items;

      if (op === 'set') {
        // 调整模式：计算差值作为 change_quantity
        items = opSkuList.value
          .filter(s => s._qty > 0 && s._qty !== s.stock_quantity)
          .map(s => ({ skuId: s.id, quantity: s._qty - s.stock_quantity }));
        if (items.length === 0) return ElementPlus.ElMessage.warning('请至少输入一项调整数量');
        // 正数走入库，负数走出库
        const inItems = items.filter(i => i.quantity > 0);
        const outItems = items.filter(i => i.quantity < 0).map(i => ({ skuId: i.skuId, quantity: Math.abs(i.quantity) }));
        opSubmitting.value = true;
        try {
          if (inItems.length > 0) {
            await API.submitStockIn({ productId: opProduct.value.id, items: inItems, operator: getOperator(), remark: opRemark.value || '库存调整(增)' });
          }
          if (outItems.length > 0) {
            await API.submitStockOut({ productId: opProduct.value.id, items: outItems, operator: getOperator(), remark: opRemark.value || '库存调整(减)' });
          }
          ElementPlus.ElMessage.success('库存调整成功');
          opDialogVisible.value = false;
          loadData();
        } catch (e) { ElementPlus.ElMessage.error('库存调整失败，请重试'); } finally { opSubmitting.value = false; }
        return;
      }

      // 入库/出库模式
      items = opSkuList.value.filter(s => s._qty > 0).map(s => ({ skuId: s.id, quantity: s._qty }));
      if (items.length === 0) return ElementPlus.ElMessage.warning('请至少输入一项数量');

      // 出库校验
      if (op === 'out') {
        const overItems = opSkuList.value.filter(s => s._qty > 0 && s._qty > s.stock_quantity);
        if (overItems.length > 0) {
          return ElementPlus.ElMessage.error('出库数量不能超过当前库存：' + overItems.map(s => s.color + s.size).join(', '));
        }
      }

      opSubmitting.value = true;
      try {
        if (op === 'in') {
          await API.submitStockIn({ productId: opProduct.value.id, items, operator: getOperator(), remark: opRemark.value || '采购入库' });
        } else {
          await API.submitStockOut({ productId: opProduct.value.id, items, operator: getOperator(), remark: opRemark.value || '销售出库' });
        }
        ElementPlus.ElMessage.success(op === 'in' ? '入库成功' : '出库成功');
        opDialogVisible.value = false;
        loadData();
      } catch (e) { ElementPlus.ElMessage.error('操作失败，请重试'); } finally { opSubmitting.value = false; }
    };

    const getOperator = () => {
      try { return JSON.parse(localStorage.getItem('admin_user') || '{}').username || '未知用户'; } catch { return '未知用户'; }
    };

    onMounted(loadData);
    return {
      keyword, list, total, page, pageSize, loading, allSizes, loadData, getColors, getQty, exportCsv,
      opDialogVisible, opType, opProduct, opSkuList, opRemark, opSubmitting, opDialogTitle,
      openStockOp, getAfterQty, handleStockSubmit
    };
  }
};
