const api = require('../../../utils/api');
const { createStockPage } = require('../../../utils/stock-shared');

const base = createStockPage({
  type: 'in',
  storageKey: 'recentInProducts',
  skuListApi: api.getInSkuList,
  submitApi: api.submitStockIn,
  submitLabel: '入库'
});

Page(base);
