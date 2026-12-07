const { getAlipayClient, required } = require('../../lib/alipay');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end('failure');
    return;
  }

  try {
    const params = req.body && typeof req.body === 'object' ? req.body : {};
    const sdk = getAlipayClient();
    const validSignature = sdk.checkNotifySignV2(params);
    const appIdMatches = String(params.app_id || '') === required('ALIPAY_APP_ID');
    const amount = Number(params.total_amount);
    const validOrder = /^SKR\\d{13}[A-Z0-9]{6}$/.test(String(params.out_trade_no || ''));

    if (!validSignature || !appIdMatches || !validOrder || !Number.isFinite(amount) || amount <= 0) {
      console.warn('Rejected Alipay notification: signature or order fields invalid');
      res.statusCode = 400;
      res.end('failure');
      return;
    }

    if (params.trade_status === 'TRADE_SUCCESS' || params.trade_status === 'TRADE_FINISHED') {
      console.info('Verified Alipay payment notification:', {
        out_trade_no: params.out_trade_no,
        trade_no: params.trade_no,
        total_amount: params.total_amount
      });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('success');
  } catch (error) {
    console.error('Alipay notification verification failed:', error.code || error.message);
    res.statusCode = 500;
    res.end('failure');
  }
};
