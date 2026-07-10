const AuditPage = {
  template: `<div>
    <div class="page-card">
      <div class="search-bar" style="flex-wrap:wrap;gap:8px">
        <el-select v-model="filters.action" placeholder="操作类型" clearable style="width:140px" @change="loadData">
          <el-option label="登录" value="login" />
          <el-option label="注册" value="register" />
          <el-option label="创建" value="create" />
          <el-option label="更新" value="update" />
          <el-option label="删除" value="delete" />
          <el-option label="入库" value="stock_in" />
          <el-option label="出库" value="stock_out" />
          <el-option label="盘点" value="check" />
        </el-select>
        <el-select v-model="filters.resource" placeholder="资源类型" clearable style="width:120px" @change="loadData">
          <el-option label="用户" value="user" />
          <el-option label="商品" value="product" />
          <el-option label="库存" value="stock" />
          <el-option label="盘点" value="check" />
        </el-select>
        <el-date-picker v-model="dateRange" type="daterange" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" @change="onDateChange" style="width:260px" />
        <el-button type="primary" @click="loadData"><el-icon><Search /></el-icon>搜索</el-button>
        <el-button @click="resetFilters">重置</el-button>
      </div>

      <el-table :data="list" v-loading="loading" border stripe>
        <el-table-column prop="created_at" label="时间" width="170" />
        <el-table-column prop="username" label="操作人" width="100" />
        <el-table-column label="操作类型" width="90">
          <template #default="{ row }">
            <el-tag :type="actionTagType(row.action)" size="small">{{ actionLabel(row.action) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="资源" width="80">
          <template #default="{ row }">{{ resourceLabel(row.resource) }}</template>
        </el-table-column>
        <el-table-column prop="detail" label="详情" min-width="200" show-overflow-tooltip />
        <el-table-column prop="ip" label="IP" width="130" />
      </el-table>

      <div style="margin-top:16px;display:flex;justify-content:flex-end">
        <el-pagination background layout="total, prev, pager, next" :total="total"
          :page-size="pageSize" v-model:current-page="page" @current-change="loadData" />
      </div>
    </div>
  </div>`,

  setup() {
    const list = ref([]);
    const loading = ref(false);
    const total = ref(0);
    const page = ref(1);
    const pageSize = 20;
    const filters = ref({ action: '', resource: '' });
    const dateRange = ref(null);

    const actionMap = {
      login: '登录', register: '注册', create: '创建', update: '更新',
      delete: '删除', stock_in: '入库', stock_out: '出库', check: '盘点'
    };
    const resourceMap = { user: '用户', product: '商品', stock: '库存', check: '盘点' };
    const actionLabel = (a) => actionMap[a] || a;
    const resourceLabel = (r) => resourceMap[r] || r || '-';
    const actionTagType = (a) => {
      if (['delete'].includes(a)) return 'danger';
      if (['stock_in'].includes(a)) return 'success';
      if (['stock_out'].includes(a)) return 'warning';
      if (['login', 'register'].includes(a)) return 'info';
      return 'primary';
    };

    const onDateChange = () => { page.value = 1; loadData(); };

    const resetFilters = () => {
      filters.value = { action: '', resource: '' };
      dateRange.value = null;
      page.value = 1;
      loadData();
    };

    const loadData = async () => {
      loading.value = true;
      try {
        const params = { page: page.value, pageSize, ...filters.value };
        if (dateRange.value && dateRange.value[0]) {
          params.startDate = dateRange.value[0];
          params.endDate = dateRange.value[1];
        }
        const res = await API.getAuditLogs(params);
        list.value = res.data.list;
        total.value = res.data.total;
      } catch (e) {} finally { loading.value = false; }
    };

    onMounted(loadData);

    return {
      list, loading, total, page, pageSize, filters, dateRange, loadData,
      actionLabel, resourceLabel, actionTagType, onDateChange, resetFilters
    };
  }
};
