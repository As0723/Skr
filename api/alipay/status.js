const { getAlipayClient, sendJson } = require('../../lib/alipay');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const orderNo = String(req.query && req.query.out_trade_no || '');
  if (!/^SKR\d{13}[A-Z0-9]{6}$/.test(orderNo)) {
    return sendJson(res, 400, { error: '订单编号无效。' });
  }

  try {
    const sdk = getAlipayClient();
    const result = await sdk.curl('POST', '/v3/alipay/trade/query', {
      body: { out_trade_no: orderNo }
    });
    const data = result && result.data ? result.data : result;
    const tradeStatus = data && data.trade_status;
    const appIdMatches = String(data && data.app_id || '') === String(process.env.ALIPAY_APP_ID || '');
    const orderMatches = String(data && data.out_trade_no || '') === orderNo;

    if (String(data && data.code) !== '10000' || !appIdMatches || !orderMatches) {
      const notFound = data && data.sub_code === 'ACQ.TRADE_NOT_EXIST';
      return sendJson(res, 200, {
        status: notFound ? 'WAIT_BUYER_PAY' : 'UNKNOWN',
        paid: false,
        message: notFound ? '等待扫码支付' : '暂时无法核实订单，请稍后重试'
      });
    }

    const paid = tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED';
    return sendJson(res, 200, {
      status: tradeStatus || 'UNKNOWN',
      paid,
      tradeNo: data.trade_no || null,
      amount: data.total_amount || null
    });
  } catch (error) {
    console.error('Alipay status query error:', error.code || error.message);
    return sendJson(res, 502, { error: '查询支付状态失败，请稍后重试。' });
  }
};
