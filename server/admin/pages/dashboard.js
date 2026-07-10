const DashboardPage = {
  template: `<div>
    <div class="stat-cards" v-loading="loading">
      <div class="stat-card"><div class="stat-icon blue">📦</div><div class="stat-info"><div class="stat-value">{{ stats.productCount }}</div><div class="stat-label">商品总数</div></div></div>
      <div class="stat-card"><div class="stat-icon blue">🏷️</div><div class="stat-info"><div class="stat-value">{{ stats.skuCount }}</div><div class="stat-label">SKU 总数</div></div></div>
      <div class="stat-card"><div class="stat-icon green">📊</div><div class="stat-info"><div class="stat-value">{{ stats.totalStock }}</div><div class="stat-label">总库存量</div></div></div>
      <div class="stat-card"><div class="stat-icon red">⚠️</div><div class="stat-info"><div class="stat-value">{{ stats.lowStockCount }}</div><div class="stat-label">缺货 SKU</div></div></div>
      <div class="stat-card"><div class="stat-icon green">📥</div><div class="stat-info"><div class="stat-value">{{ stats.todayInbound }}</div><div class="stat-label">今日入库</div></div></div>
      <div class="stat-card"><div class="stat-icon orange">📤</div><div class="stat-info"><div class="stat-value">{{ stats.todayOutbound }}</div><div class="stat-label">今日出库</div></div></div>
    </div>

    <el-row :gutter="16">
      <el-col :span="14">
        <div class="page-card">
          <h3 style="margin-bottom:16px">最近操作日志</h3>
          <el-table :data="recentLogs" stripe size="small" max-height="400">
            <el-table-column prop="created_at" label="时间" width="160">
              <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
            </el-table-column>
            <el-table-column prop="type" label="类型" width="90">
              <template #default="{ row }">
                <el-tag :type="row.type==='入库'?'success':row.type==='出库'?'danger':'warning'" size="small">{{ row.type }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="product_code" label="款号" width="130" />
            <el-table-column prop="color" label="颜色" width="70" />
            <el-table-column prop="size" label="尺码" width="60" />
            <el-table-column prop="change_quantity" label="变动" width="70">
              <template #default="{ row }">
                <span :style="{ color: row.change_quantity > 0 ? '#67c23a' : '#f56c6c' }">{{ row.change_quantity > 0 ? '+' : '' }}{{ row.change_quantity }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="operator" label="操作人" width="80" />
          </el-table>
        </div>
      </el-col>
      <el-col :span="10">
        <div class="page-card">
          <h3 style="margin-bottom:16px">缺货预警</h3>
          <el-table :data="lowStockList" stripe size="small" max-height="400" empty-text="库存充足">
            <el-table-column prop="product_code" label="款号" width="120" />
            <el-table-column prop="color" label="颜色" width="70" />
            <el-table-column prop="size" label="尺码" width="60" />
            <el-table-column prop="stock_quantity" label="库存" width="70">
              <template #default="{ row }">
                <span class="low-stock">{{ row.stock_quantity }}</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
    </el-row>
  </div>`,

  setup() {
    const stats = ref({ productCount: 0, skuCount: 0, totalStock: 0, lowStockCount: 0, todayInbound: 0, todayOutbound: 0 });
    const recentLogs = ref([]);
    const lowStockList = ref([]);
    const loading = ref(true);

    const load = async () => {
      loading.value = true;
      try {
        const [dashRes, lowRes, logsRes, todayRes] = await Promise.all([
          API.getDashboardStats(),
          API.getLowStock(),
          API.getLogs({ pageSize: 20 }),
          API.getTodayStats()
        ]);
        stats.value.productCount = dashRes.data.productCount || 0;
        stats.value.skuCount = dashRes.data.skuCount || 0;
        stats.value.totalStock = dashRes.data.totalStock || 0;
        stats.value.lowStockCount = dashRes.data.lowStockCount || 0;
        lowStockList.value = (lowRes.data?.list || []).slice(0, 10);
        recentLogs.value = (logsRes.data?.list || []);

        const todayData = todayRes.data || {};
        stats.value.todayInbound = todayData.todayInbound || 0;
        stats.value.todayOutbound = todayData.todayOutbound || 0;
      } catch (e) {
        ElementPlus.ElMessage.error('仪表盘数据加载失败');
      } finally {
        loading.value = false;
      }
    };

    onMounted(load);
    return { stats, recentLogs, lowStockList, formatTime, loading };
  }
};
