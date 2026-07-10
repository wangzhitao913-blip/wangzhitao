const { createApp, ref, computed, onMounted, watch } = Vue;
const { createRouter, createWebHashHistory, useRoute, useRouter } = VueRouter;

// 路由配置
const routes = [
  { path: '/', redirect: '/dashboard' },
  { path: '/login', component: LoginPage, meta: { title: '登录', public: true } },
  { path: '/dashboard', component: DashboardPage, meta: { title: '首页仪表盘' } },
  { path: '/products', component: ProductsPage, meta: { title: '商品管理' } },
  { path: '/stock', component: StockPage, meta: { title: '库存查询' } },
  { path: '/logs', component: LogsPage, meta: { title: '出入库记录' } },
  { path: '/check', component: CheckPage, meta: { title: '盘点管理' } },
  { path: '/alert', component: AlertPage, meta: { title: '缺货预警' } },
  { path: '/users', component: UsersPage, meta: { title: '用户管理' } },
  { path: '/audit', component: AuditPage, meta: { title: '操作日志' } },
];

const router = createRouter({ history: createWebHashHistory(), routes });

// 导航守卫
router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('admin_token');
  if (to.path !== '/login' && !token) {
    next('/login');
  } else if (to.path === '/login' && token) {
    next('/dashboard');
  } else {
    next();
  }
});

// 创建应用
const app = createApp({
  setup() {
    const route = useRoute();
    const routerInstance = useRouter();
    const activeMenu = computed(() => route.path);
    const pageTitle = computed(() => route.meta?.title || '若希服装管理系统');
    const currentTime = ref('');
    const currentUser = ref(JSON.parse(localStorage.getItem('admin_user') || 'null'));

    const isLoginPage = computed(() => route.path === '/login');
    const isAdmin = computed(() => currentUser.value?.role === 'admin');

    const updateTime = () => {
      const now = new Date();
      currentTime.value = now.toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    };

    const onLogout = () => {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
      currentUser.value = null;
      routerInstance.push('/login');
    };

    // 监听登录/登出事件
    window.addEventListener('auth:login', (e) => {
      currentUser.value = e.detail;
    });
    window.addEventListener('auth:logout', () => {
      currentUser.value = null;
      routerInstance.push('/login');
    });

    onMounted(() => {
      updateTime();
      setInterval(updateTime, 60000);
    });

    return { activeMenu, pageTitle, currentTime, currentUser, isLoginPage, isAdmin, onLogout };
  },
  template: document.getElementById('app').innerHTML
});

// 注册 Element Plus
app.use(ElementPlus, { locale: ElementPlusLocaleZhCn });

// 按需注册图标（仅注册实际使用的）
const usedIcons = ['Monitor', 'Goods', 'Box', 'List', 'Document', 'Warning', 'User', 'Search', 'Plus', 'Delete', 'Edit', 'Refresh', 'Upload', 'Setting', 'Clock'];
for (const name of usedIcons) {
  if (ElementPlusIconsVue[name]) {
    app.component(name, ElementPlusIconsVue[name]);
  }
}

app.use(router);
app.mount('#app');
