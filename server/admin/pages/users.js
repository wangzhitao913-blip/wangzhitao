const UsersPage = {
  template: `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <div style="display:flex;gap:12px">
          <el-input v-model="keyword" placeholder="搜索用户名/昵称" clearable style="width:240px"
            @keyup.enter="loadUsers" @clear="loadUsers">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
          <el-select v-model="statusFilter" placeholder="状态筛选" clearable style="width:120px" @change="loadUsers">
            <el-option label="正常" value="active" />
            <el-option label="禁用" value="disabled" />
          </el-select>
          <el-button type="primary" @click="loadUsers"><el-icon><Search /></el-icon>搜索</el-button>
        </div>
        <el-button type="primary" @click="openAdd"><el-icon><Plus /></el-icon>新增用户</el-button>
      </div>

      <el-table :data="users" v-loading="loading" border stripe>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="username" label="用户名" width="120" />
        <el-table-column prop="nickname" label="昵称" width="120" />
        <el-table-column prop="phone" label="手机号" width="130">
          <template #default="{ row }">{{ row.phone || '-' }}</template>
        </el-table-column>
        <el-table-column label="角色" width="100">
          <template #default="{ row }">
            <el-tag :type="row.role === 'admin' ? 'danger' : 'success'" size="small">
              {{ row.role === 'admin' ? '管理员' : '操作员' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80">
          <template #default="{ row }">
            <el-tag :type="row.status === 'active' ? 'success' : 'info'" size="small">
              {{ row.status === 'active' ? '正常' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="last_login_at" label="最后登录" width="170">
          <template #default="{ row }">{{ row.last_login_at || '从未登录' }}</template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="170" />
        <el-table-column label="操作" min-width="280" fixed="right">
          <template #default="{ row }">
            <el-button size="small" @click="openEdit(row)">编辑</el-button>
            <el-button size="small" type="warning" @click="openResetPwd(row)">重置密码</el-button>
            <el-button size="small" :type="row.status === 'active' ? 'warning' : 'success'"
              @click="toggleStatus(row)">
              {{ row.status === 'active' ? '禁用' : '启用' }}
            </el-button>
            <el-button size="small" type="danger" @click="deleteUser(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top:16px;display:flex;justify-content:flex-end">
        <el-pagination background layout="total, prev, pager, next" :total="total"
          :page-size="pageSize" v-model:current-page="page" @current-change="loadUsers" />
      </div>

      <!-- 新增/编辑对话框 -->
      <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑用户' : '新增用户'" width="480px" destroy-on-close>
        <el-form :model="form" label-width="80px">
          <el-form-item label="用户名" required>
            <el-input v-model="form.username" :disabled="isEdit" placeholder="3-50位字母数字下划线" />
          </el-form-item>
          <el-form-item label="密码" required v-if="!isEdit">
            <el-input v-model="form.password" type="password" show-password placeholder="不少于6位" />
          </el-form-item>
          <el-form-item label="昵称">
            <el-input v-model="form.nickname" placeholder="显示昵称" />
          </el-form-item>
          <el-form-item label="手机号">
            <el-input v-model="form.phone" placeholder="手机号" />
          </el-form-item>
          <el-form-item label="角色">
            <el-select v-model="form.role" style="width:100%">
              <el-option label="管理员" value="admin" />
              <el-option label="操作员" value="operator" />
            </el-select>
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" @click="submitForm" :loading="submitting">确定</el-button>
        </template>
      </el-dialog>

      <!-- 重置密码对话框 -->
      <el-dialog v-model="resetPwdVisible" title="重置密码" width="400px" destroy-on-close>
        <el-form :model="resetPwdForm" label-width="80px">
          <el-form-item label="用户">
            <el-input :value="resetPwdForm.username" disabled />
          </el-form-item>
          <el-form-item label="新密码" required>
            <el-input v-model="resetPwdForm.newPassword" type="password" show-password placeholder="不少于6位" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="resetPwdVisible = false">取消</el-button>
          <el-button type="primary" @click="submitResetPwd" :loading="submitting">确定</el-button>
        </template>
      </el-dialog>
    </div>
  `,
  setup() {
    const users = ref([]);
    const loading = ref(false);
    const total = ref(0);
    const page = ref(1);
    const pageSize = ref(20);
    const keyword = ref('');
    const statusFilter = ref('');

    const dialogVisible = ref(false);
    const isEdit = ref(false);
    const editId = ref(null);
    const form = ref({ username: '', password: '', nickname: '', phone: '', role: 'operator' });
    const submitting = ref(false);

    const resetPwdVisible = ref(false);
    const resetPwdForm = ref({ id: null, username: '', newPassword: '' });

    const currentUser = JSON.parse(localStorage.getItem('admin_user') || '{}');

    const loadUsers = async () => {
      loading.value = true;
      try {
        const res = await API.getUsers({
          page: page.value,
          pageSize: pageSize.value,
          keyword: keyword.value,
          status: statusFilter.value,
        });
        users.value = res.data.list;
        total.value = res.data.total;
      } catch (err) { /* handled */ } finally {
        loading.value = false;
      }
    };

    const openAdd = () => {
      isEdit.value = false;
      editId.value = null;
      form.value = { username: '', password: '', nickname: '', phone: '', role: 'operator' };
      dialogVisible.value = true;
    };

    const openEdit = (row) => {
      isEdit.value = true;
      editId.value = row.id;
      form.value = { username: row.username, nickname: row.nickname, phone: row.phone || '', role: row.role };
      dialogVisible.value = true;
    };

    const submitForm = async () => {
      if (!isEdit.value && (!form.value.username || !form.value.password)) {
        ElementPlus.ElMessage.warning('请填写用户名和密码');
        return;
      }
      submitting.value = true;
      try {
        if (isEdit.value) {
          await API.updateUser(editId.value, {
            nickname: form.value.nickname,
            phone: form.value.phone,
            role: form.value.role,
          });
          ElementPlus.ElMessage.success('用户更新成功');
        } else {
          await API.addUser(form.value);
          ElementPlus.ElMessage.success('用户创建成功');
        }
        dialogVisible.value = false;
        loadUsers();
      } catch (err) { /* handled */ } finally {
        submitting.value = false;
      }
    };

    const toggleStatus = async (row) => {
      const newStatus = row.status === 'active' ? 'disabled' : 'active';
      const label = newStatus === 'active' ? '启用' : '禁用';
      try {
        await ElementPlus.ElMessageBox.confirm('确定要' + label + '用户 "' + escapeHtml(row.username) + '" 吗？', '确认操作');
        await API.updateUserStatus(row.id, { status: newStatus });
        ElementPlus.ElMessage.success(`用户已${label}`);
        loadUsers();
      } catch (err) { /* cancelled or error */ }
    };

    const deleteUser = async (row) => {
      try {
        await ElementPlus.ElMessageBox.confirm('确定要删除用户 "' + escapeHtml(row.username) + '" 吗？此操作不可恢复。', '确认删除', { type: 'warning' });
        await API.deleteUser(row.id);
        ElementPlus.ElMessage.success('用户已删除');
        loadUsers();
      } catch (err) { /* cancelled or error */ }
    };

    const openResetPwd = (row) => {
      resetPwdForm.value = { id: row.id, username: row.username, newPassword: '' };
      resetPwdVisible.value = true;
    };

    const submitResetPwd = async () => {
      if (!resetPwdForm.value.newPassword || resetPwdForm.value.newPassword.length < 6) {
        ElementPlus.ElMessage.warning('密码长度不能少于6位');
        return;
      }
      submitting.value = true;
      try {
        await API.resetUserPassword(resetPwdForm.value.id, { newPassword: resetPwdForm.value.newPassword });
        ElementPlus.ElMessage.success('密码重置成功');
        resetPwdVisible.value = false;
      } catch (err) { /* handled */ } finally {
        submitting.value = false;
      }
    };

    onMounted(() => loadUsers());

    return {
      users, loading, total, page, pageSize, keyword, statusFilter,
      dialogVisible, isEdit, form, submitting,
      resetPwdVisible, resetPwdForm,
      loadUsers, openAdd, openEdit, submitForm,
      toggleStatus, deleteUser, openResetPwd, submitResetPwd,
    };
  }
};
