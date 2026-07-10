const LogsPage = {
  template: `<div>
    <div class="page-card">
      <div class="search-bar">
        <el-select v-model="filterType" placeholder="变动类型" clearable style="width:140px" @change="loadData">
          <el-option label="入库" value="入库" />
          <el-option label="出库" value="出库" />
          <el-option label="盘点盈亏" value="盘点盈亏" />
        </el-select>
        <el-input v-model="filterProduct" placeholder="款号筛选" clearable style="width:180px" @keyup.enter="loadData" />
        <el-button type="primary" @click="loadData">查询</el-button>
        <el-button @click="filterType=''; filterProduct=''; loadData()">重置</el-button>
        <el-button @click="handleExport">导出流水</el-button>
      </div>

      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="created_at" label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column prop="type" label="类型" width="100">
          <template #default="{ row }">
            <el-tag :type="row.type==='入库'?'success':row.type==='出库'?'danger':'warning'" size="small">{{ row.type }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="product_code" label="款号" width="130" />
        <el-table-column prop="product_name" label="品名" min-width="120" />
        <el-table-column prop="color" label="颜色" width="70" />
        <el-table-column prop="size" label="尺码" width="60" />
        <el-table-column label="变动数量" width="100" align="center">
          <template #default="{ row }">
            <span :style="{ color: row.change_quantity > 0 ? '#67c23a' : '#f56c6c', fontWeight: 700 }">
              {{ row.change_quantity > 0 ? '+' : '' }}{{ row.change_quantity }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="before_quantity" label="变动前" width="80" align="center" />
        <el-table-column prop="after_quantity" label="变动后" width="80" align="center" />
        <el-table-column prop="operator" label="操作人" width="80" />
        <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip />
      </el-table>

      <div style="margin-top:16px; display:flex; justify-content:flex-end">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="pageSize" v-model:current-page="page" @current-change="loadData" />
      </div>
    </div>
  </div>`,

  setup() {
    const list = ref([]);
    const total = ref(0);
    const page = ref(1);
    const pageSize = 30;
    const loading = ref(false);
    const filterType = ref('');
    const filterProduct = ref('');

    const loadData = async () => {
      loading.value = true;
      try {
        const params = { page: page.value, pageSize };
        if (filterType.value) params.type = filterType.value;
        if (filterProduct.value) params.productId = filterProduct.value;
        const res = await API.getLogs(params);
        list.value = res.data.list || [];
        total.value = res.data.total;
      } catch (e) {} finally { loading.value = false; }
    };

    onMounted(loadData);

    const handleExport = () => {
      let url = '/api/export/logs';
      const params = [];
      if (filterType.value) params.push('type=' + filterType.value);
      if (params.length) url += '?' + params.join('&');
      exportCsv(url);
    };

    return { list, total, page, pageSize, loading, filterType, filterProduct, loadData, formatTime, handleExport };
  }
};
