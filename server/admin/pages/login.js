const LoginPage = {
  template: `
    <div class="login-page">
      <div class="login-card">
        <div class="login-logo">🏭 服装仓库管理</div>
        <p class="login-subtitle">请登录管理后台</p>
        <el-form @submit.prevent="onLogin" label-position="top">
          <el-form-item>
            <el-input v-model="form.username" placeholder="用户名" size="large" clearable
              @keyup.enter="onLogin">
              <template #prefix><el-icon><User /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-form-item>
            <el-input v-model="form.password" type="password" placeholder="密码" size="large"
              show-password @keyup.enter="onLogin">
              <template #prefix><el-icon><Lock /></el-icon></template>
            </el-input>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="onLogin" :loading="loading" size="large" style="width:100%">
              登 录
            </el-button>
          </el-form-item>
        </el-form>
      </div>
    </div>
  `,
  setup() {
    const form = ref({ username: '', password: '' });
    const loading = ref(false);
    const router = VueRouter.useRouter();

    const onLogin = async () => {
      if (!form.value.username || !form.value.password) {
        ElementPlus.ElMessage.warning('请输入用户名和密码');
        return;
      }
      loading.value = true;
      try {
        const res = await API.login({ username: form.value.username, password: form.value.password });
        localStorage.setItem('admin_token', res.data.token);
        localStorage.setItem('admin_user', JSON.stringify(res.data.user));
        window.dispatchEvent(new CustomEvent('auth:login', { detail: res.data.user }));
        ElementPlus.ElMessage.success('登录成功');
        router.push('/dashboard');
      } catch (err) {
        // error handled by interceptor
      } finally {
        loading.value = false;
      }
    };

    return { form, loading, onLogin };
  }
};
