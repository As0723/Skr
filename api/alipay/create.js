const crypto = require('crypto');
const { getAlipayClient, required, sendJson } = require('../../lib/alipay');
const { readJsonBody } = require('../../lib/request-body');

function amountToCents(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const raw = String(value).trim();
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw)) return null;
  const [yuan, fraction = ''] = raw.split('.');
  const cents = Number(yuan) * 100 + Number((fraction + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 10000000) return null;
  return cents;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const cents = amountToCents(body.amount);
    if (cents === null) {
      return sendJson(res, 400, { error: '请输入 0.01 至 100000.00 元，最多两位小数。' });
    }

    const amount = (cents / 100).toFixed(2);
    const note = String(body.note || '自定义付款').trim().replace(/[<>]/g, '').slice(0, 40) || '自定义付款';
    const orderNo = `SKR${Date.now()}${crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}`;
    const notifyUrl = process.env.ALIPAY_NOTIFY_URL || 'https://ls0723.cn/api/alipay/notify';

    const sdk = getAlipayClient();
    const result = await sdk.curl('POST', '/v3/alipay/trade/precreate', {
      body: {
        notify_url: notifyUrl,
        out_trade_no: orderNo,
        total_amount: amount,
        subject: note,
        timeout_express: '15m'
      }
    });

    const data = result && result.data ? result.data : result;
    if (!data || String(data.code) !== '10000' || !data.qr_code) {
      console.error('Alipay precreate rejected:', {
        code: data && data.code,
        sub_code: data && data.sub_code,
        sub_msg: data && data.sub_msg
      });
      return sendJson(res, 502, {
        error: '支付宝暂时无法创建订单，请检查当面付权限和应用配置。',
        alipayCode: data && data.sub_code ? String(data.sub_code) : undefined
      });
    }

    return sendJson(res, 200, {
      orderNo,
      amount,
      subject: note,
      qrCode: data.qr_code,
      expiresIn: 900
    });
  } catch (error) {
    console.error('Alipay create order error:', error.code || error.message);
    const missing = error.code === 'CONFIG_MISSING';
    return sendJson(res, missing ? 503 : 502, {
      error: missing
        ? '收银台服务器尚未配置支付宝密钥，请完成 Vercel 环境变量配置。'
        : '创建支付宝订单失败，请稍后重试。'
    });
  }
};
