const AlertPage = {
  template: `<div>
    <div class="stat-cards" v-if="list.length > 0">
      <div class="stat-card">
        <div class="stat-icon red">⚠️</div>
        <div class="stat-info"><div class="stat-value">{{ list.length }}</div><div class="stat-label">缺货 SKU 数量</div></div>
      </div>
      <div class="stat-card">
        <div class="stat-icon red">🔴</div>
        <div class="stat-info"><div class="stat-value">{{ zeroCount }}</div><div class="stat-label">零库存 SKU</div></div>
      </div>
    </div>

    <div class="page-card">
      <el-table :data="list" v-loading="loading" stripe border empty-text="所有商品库存充足 🎉">
        <el-table-column prop="product_code" label="款号" width="140" />
        <el-table-column prop="product_name" label="品名" min-width="120" />
        <el-table-column prop="color" label="颜色" width="80" />
        <el-table-column prop="size" label="尺码" width="70" />
        <el-table-column prop="stock_quantity" label="当前库存" width="100" align="center">
          <template #default="{ row }">
            <span class="low-stock" style="font-size:18px">{{ row.stock_quantity }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button size="small" type="warning" @click="goInbound(row)">去入库</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>`,

  setup() {
    const list = ref([]);
    const loading = ref(false);
    const zeroCount = computed(() => list.value.filter(i => i.stock_quantity === 0).length);

    const loadData = async () => {
      loading.value = true;
      try {
        const res = await API.getLowStock();
        list.value = res.data?.list || [];
      } catch (e) {} finally { loading.value = false; }
    };

    const goInbound = (row) => {
      ElementPlus.ElMessageBox.confirm(
        '即将前往库存查询页查看商品"' + escapeHtml(row.product_code) + '"的库存详情。请在小程序端完成入库操作。',
        '提示',
        { confirmButtonText: '知道了', showCancelButton: false, type: 'info' }
      ).catch(() => {});
    };

    onMounted(loadData);
    return { list, loading, zeroCount, goInbound };
  }
};
