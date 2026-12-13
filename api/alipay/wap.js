const crypto = require('crypto');
const { getAlipayClient, sendJson } = require('../../lib/alipay');
const { readJsonBody } = require('../../lib/request-body');

function parseAmount(value) {
  const raw = String(value ?? '').trim();
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0.01 || amount > 100000) return null;
  return amount.toFixed(2);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const amount = parseAmount(body.amount);
    if (!amount) return sendJson(res, 400, { error: '请输入 0.01 至 100000.00 元，最多两位小数。' });

    const note = String(body.note || '').trim().replace(/[<>]/g, '').slice(0, 80);
    const orderNo = 'SKR' + Date.now().toString().slice(-13) + crypto.randomBytes(3).toString('hex').toUpperCase();
    const siteUrl = (process.env.PUBLIC_SITE_URL || 'https://ls0723.cn').replace(/\/$/, '');
    const notifyUrl = process.env.ALIPAY_NOTIFY_URL || siteUrl + '/api/alipay/notify';
    const returnUrl = siteUrl + '/pay-result.html?out_trade_no=' + encodeURIComponent(orderNo);
    const sdk = getAlipayClient();
    const paymentUrl = sdk.pageExecute('alipay.trade.wap.pay', 'GET', {
      notifyUrl,
      returnUrl,
      bizContent: {
        out_trade_no: orderNo,
        product_code: 'QUICK_WAP_WAY',
        subject: note || 'SKR 网站付款',
        total_amount: amount,
        quit_url: returnUrl
      }
    });

    if (typeof paymentUrl !== 'string' || !paymentUrl.startsWith('https://')) {
      throw new Error('Alipay SDK did not return a valid payment URL');
    }
    return sendJson(res, 200, { paymentUrl, orderNo, amount });
  } catch (error) {
    console.error('Alipay WAP payment creation failed:', error && error.message);
    const status = error && error.code === 'CONFIG_MISSING' ? 503 : 500;
    return sendJson(res, status, { error: status === 503 ? '支付宝服务端配置尚未完成。' : '暂时无法创建手机支付订单，请稍后重试。' });
  }
};
