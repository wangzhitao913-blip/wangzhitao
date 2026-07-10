const api = require('../../../utils/api');
const { createStockPage } = require('../../../utils/stock-shared');

const base = createStockPage({
  type: 'out',
  storageKey: 'recentOutProducts',
  skuListApi: api.getOutSkuList,
  submitApi: api.submitStockOut,
  submitLabel: '出库'
});

Page(base);
