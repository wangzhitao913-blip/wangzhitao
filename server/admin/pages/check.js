const CheckPage = {
  template: `<div>
    <div class="page-card">
      <div class="search-bar">
        <el-button type="success" @click="showCreate = true">创建盘点单</el-button>
        <el-button @click="loadTasks">刷新</el-button>
      </div>

      <!-- 盈亏汇总 -->
      <div v-if="analysis" style="display:flex;gap:16px;margin-bottom:16px;flex-wrap:wrap">
        <el-card shadow="hover" style="flex:1;min-width:140px"><div style="text-align:center"><div style="font-size:24px;font-weight:700;color:#409eff">{{ analysis.totalTasks }}</div><div style="font-size:12px;color:#909399">总盘点次数</div></div></el-card>
        <el-card shadow="hover" style="flex:1;min-width:140px"><div style="text-align:center"><div style="font-size:24px;font-weight:700;color:#e6a23c">{{ analysis.diffSkuCount }}</div><div style="font-size:12px;color:#909399">差异SKU数</div></div></el-card>
        <el-card shadow="hover" style="flex:1;min-width:140px"><div style="text-align:center"><div style="font-size:24px;font-weight:700;color:#67c23a">+{{ analysis.gainQty }}</div><div style="font-size:12px;color:#909399">盘盈数量</div></div></el-card>
        <el-card shadow="hover" style="flex:1;min-width:140px"><div style="text-align:center"><div style="font-size:24px;font-weight:700;color:#f56c6c">-{{ analysis.lossQty }}</div><div style="font-size:12px;color:#909399">盘亏数量</div></div></el-card>
        <el-card shadow="hover" style="flex:1;min-width:140px"><div style="text-align:center"><div style="font-size:24px;font-weight:700;color:#909399">¥{{ analysis.diffAmount }}</div><div style="font-size:12px;color:#909399">差异金额</div></div></el-card>
      </div>

      <el-table :data="tasks" v-loading="loading" stripe border>
        <el-table-column prop="task_no" label="盘点单号" width="160" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === '已完成' ? 'success' : 'warning'" size="small">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="scope" label="范围" width="100" />
        <el-table-column prop="total_items" label="总条目" width="80" align="center" />
        <el-table-column label="已盘点" width="120" align="center">
          <template #default="{ row }">
            <el-progress :percentage="row.total_items > 0 ? Math.round((row.checked_items||0)/row.total_items*100) : 0" :stroke-width="14" :text-inside="true" />
          </template>
        </el-table-column>
        <el-table-column prop="diff_items" label="差异项" width="80" align="center">
          <template #default="{ row }">
            <span :style="{ color: row.diff_items > 0 ? '#f56c6c' : '#67c23a' }">{{ row.diff_items || 0 }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="operator" label="操作人" width="80" />
        <el-table-column prop="created_at" label="创建时间" width="170">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openDetail(row)">查看明细</el-button>
            <el-button size="small" type="success" link @click="exportCsv('/api/export/check/' + row.id)">导出</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- 创建盘点单 -->
    <el-dialog v-model="showCreate" title="创建盘点单" width="400px">
      <el-form label-width="60px">
        <el-form-item label="范围">
          <el-select v-model="newScope" style="width:100%">
            <el-option label="全盘" value="全盘" />
            <el-option label="指定分类" value="指定分类" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreate=false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="handleCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 明细对话框 -->
    <el-dialog v-model="showDetail" title="盘点明细" width="80%" destroy-on-close>
      <div v-if="detailTask" style="margin-bottom:12px">
        <el-tag :type="detailTask.status==='已完成'?'success':'warning'" size="small">{{ detailTask.status }}</el-tag>
        <span style="margin-left:12px;color:#606266">{{ detailTask.task_no }} | 共 {{ detailItems.length }} 项</span>
      </div>
      <el-table :data="detailItems" stripe border size="small" max-height="500">
        <el-table-column prop="product_code" label="款号" width="120" />
        <el-table-column prop="color" label="颜色" width="70" />
        <el-table-column prop="size" label="尺码" width="60" />
        <el-table-column prop="book_quantity" label="账面数" width="80" align="center" />
        <el-table-column label="实盘数" width="120" align="center">
          <template #default="{ row }">
            <el-input-number v-if="detailTask && detailTask.status !== '已完成'" v-model="row._actual" :min="0" size="small" controls-position="right" style="width:90px" />
            <span v-else>{{ row.actual_quantity }}</span>
          </template>
        </el-table-column>
        <el-table-column label="差异" width="80" align="center">
          <template #default="{ row }">
            <span :style="{ color: getDiff(row) > 0 ? '#67c23a' : getDiff(row) < 0 ? '#f56c6c' : '#909399', fontWeight: 700 }">
              {{ getDiff(row) > 0 ? '+' : '' }}{{ getDiff(row) }}
            </span>
          </template>
        </el-table-column>
      </el-table>
      <template #footer v-if="detailTask && detailTask.status !== '已完成'">
        <el-button @click="showDetail=false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmitCheck">提交盘点结果</el-button>
      </template>
    </el-dialog>
  </div>`,

  setup() {
    const tasks = ref([]);
    const loading = ref(false);
    const showCreate = ref(false);
    const creating = ref(false);
    const newScope = ref('全盘');
    const analysis = ref(null);

    const showDetail = ref(false);
    const detailTask = ref(null);
    const detailItems = ref([]);
    const submitting = ref(false);

    const getDiff = (row) => {
      if (row._actual !== undefined && row._actual !== null) return row._actual - row.book_quantity;
      return (row.actual_quantity || 0) - (row.book_quantity || 0);
    };

    const loadTasks = async () => {
      loading.value = true;
      try {
        const res = await API.getCheckTasks({ pageSize: 50 });
        tasks.value = res.data.list || [];
      } catch (e) {} finally { loading.value = false; }
    };

    const handleCreate = async () => {
      creating.value = true;
      try {
        await API.createCheckTask({ productIds: [], scope: newScope.value, operator: '管理员' });
        ElementPlus.ElMessage.success('盘点单创建成功');
        showCreate.value = false;
        loadTasks();
        loadAnalysis(); // 创建后刷新汇总
      } catch (e) {} finally { creating.value = false; }
    };

    const openDetail = async (row) => {
      try {
        const res = await API.getCheckTaskDetail(row.id);
        detailTask.value = res.data.task;
        detailItems.value = (res.data.items || []).map(item => ({
          ...item,
          _actual: item.actual_quantity || undefined
        }));
        showDetail.value = true;
      } catch (e) {}
    };

    const handleSubmitCheck = async () => {
      submitting.value = true;
      try {
        const items = detailItems.value.map(item => ({
          id: item.id,
          sku_id: item.sku_id,
          product_id: item.product_id,
          color: item.color,
          size: item.size,
          book_quantity: item.book_quantity,
          actual_quantity: item._actual !== undefined && item._actual !== null ? item._actual : item.book_quantity
        }));
        await API.submitCheckTask(detailTask.value.id, { items, operator: '管理员' });
        ElementPlus.ElMessage.success('盘点提交成功');
        showDetail.value = false;
        loadTasks();
        loadAnalysis(); // 提交后刷新汇总
      } catch (e) {} finally { submitting.value = false; }
    };

    const loadAnalysis = async () => {
      try {
        const res = await API.getCheckAnalysis();
        analysis.value = res.data;
      } catch (e) {}
    };

    onMounted(() => { loadTasks(); loadAnalysis(); });
    return {
      tasks, loading, showCreate, creating, newScope, analysis, handleCreate,
      showDetail, detailTask, detailItems, submitting, getDiff,
      openDetail, handleSubmitCheck, loadTasks, loadAnalysis, formatTime, exportCsv
    };
  }
};
