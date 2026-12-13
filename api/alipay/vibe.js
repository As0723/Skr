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
    if (!amount) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end('<!doctype html><meta charset="utf-8"><p>付款金额无效，请返回网站重新输入。</p>');
    }

    const subject = String(body.subject || body.note || 'SKR AI 网页应用付款')
      .replace(/[<>"]/g, '')
      .replace(/[\r\n\t]/g, ' ')
      .trim()
      .slice(0, 80) || 'SKR AI 网页应用付款';

    const orderNo = 'SKR' + Date.now().toString().slice(-13) + crypto.randomBytes(3).toString('hex').toUpperCase();
    const siteUrl = (process.env.PUBLIC_SITE_URL || 'https://ls0723.cn').replace(/\/$/, '');
    const notifyUrl = process.env.ALIPAY_NOTIFY_URL || siteUrl + '/api/alipay/notify';
    const returnUrl = siteUrl + '/pay-result.html?out_trade_no=' + encodeURIComponent(orderNo);
    const sdk = getAlipayClient();
    const html = sdk.pageExecute('alipay.trade.page.pay', 'POST', {
      notifyUrl,
      returnUrl,
      bizContent: {
        out_trade_no: orderNo,
        product_code: 'FAST_INSTANT_TRADE_PAY',
        subject,
        total_amount: amount
      }
    });

    if (typeof html !== 'string' || !/<form[\s>]/i.test(html)) {
      throw new Error('Alipay SDK did not return a payment form');
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.end(html);
  } catch (error) {
    console.error('Vibe Pay web checkout creation failed:', error && error.message);
    const status = error && error.code === 'CONFIG_MISSING' ? 503 : 500;
    res.statusCode = status;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(status === 503
      ? '<!doctype html><meta charset="utf-8"><p>支付宝服务端密钥配置尚未完成。</p>'
      : '<!doctype html><meta charset="utf-8"><p>暂时无法创建 Vibe Pay 订单，请返回网站稍后重试。</p>');
  }
};
