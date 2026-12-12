'use strict';
const crypto = require('node:crypto');
const QRCode = require('qrcode');
const { callPlatform, getPool, publicClientIp, amountToFen, sendJson } = require('../../lib/xiaodou');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  try {
    const fen = amountToFen(req.body && req.body.amount);
    if (fen === null) return sendJson(res, 400, { error: '请输入 ¥0.01 至 ¥100,000.00，最多两位小数。' });
    const channel = String(req.body && req.body.channel || 'ALIPAY_H5');
    if (!['ALIPAY_H5', 'WECHAT_H5'].includes(channel)) return sendJson(res, 400, { error: '支付渠道无效。' });
    const ip = publicClientIp(req);
    if (!ip) return sendJson(res, 400, { error: '无法取得有效的买家公网 IP，请关闭代理后重试。' });
    const subject = String(req.body && req.body.note || 'SKR 自定义付款').trim().replace(/[<>]/g, '').slice(0, 128) || 'SKR 自定义付款';
    const outTradeNo = 'SKR' + Date.now().toString() + crypto.randomBytes(6).toString('hex').toUpperCase();
    const requestId = crypto.randomUUID();
    const payload = {
      outTradeNo,
      channel,
      amountFen: fen,
      currency: 'CNY',
      subject,
      payerClientIp: ip
    };
    if (process.env.XD_TRADE_SCOPE) payload.tradeScope = process.env.XD_TRADE_SCOPE;
    if (process.env.XD_TIME_EXPIRE_SECONDS) {
      const seconds = Number(process.env.XD_TIME_EXPIRE_SECONDS);
      if (Number.isInteger(seconds) && seconds >= 300 && seconds <= 86400) payload.timeExpireSeconds = seconds;
    }
    const rawPayload = JSON.stringify(payload);
    const db = getPool();
    await db.query(
      'INSERT INTO xiaodou.xd_open_orders (out_trade_no, request_id, request_body, amount_fen, channel) VALUES ($1,$2,$3,$4,$5)',
      [outTradeNo, requestId, rawPayload, fen, channel]
    );
    const result = await callPlatform('POST', '/api/open/v1/payments', payload, requestId);
    const qrCode = typeof result.qrCode === 'string' && result.qrCode.startsWith('https://qr.alipay.com/') ? result.qrCode : null;
    const qrPayload = qrCode || result.payUrl;
    const qrImage = qrPayload ? await QRCode.toDataURL(qrPayload, { width: 280, margin: 2, errorCorrectionLevel: 'M' }) : null;
    await db.query(
      'UPDATE xiaodou.xd_open_orders SET status=$2, open_order_id=$3, expire_at=$4, fee_projection=$5, updated_at=NOW() WHERE out_trade_no=$1',
      [outTradeNo, result.status || 'CREATED', result.openOrderId || null, result.expireAt || null, result.feeProjection ? JSON.stringify(result.feeProjection) : null]
    );
    return sendJson(res, 200, {
      orderNo: outTradeNo,
      amount: (fen / 100).toFixed(2),
      channel,
      status: result.status || 'CREATED',
      payUrl: result.payUrl || null,
      qrCode: qrCode,
      qrImage,
      expireAt: result.expireAt || null,
      feeProjection: result.feeProjection || null
    });
  } catch (error) {
    console.error('Xiaodou create error:', error.code || error.message, error.requestId || '');
    return sendJson(res, error.status || (error.code === 'CONFIG_MISSING' ? 503 : 502), {
      error: error.code === 'CONFIG_MISSING'
        ? '小豆支付配置或数据库尚未完成。'
        : '创建小豆支付订单失败，请稍后重试。',
      code: error.code || 'XD_CREATE_FAILED',
      requestId: error.requestId || null
    });
  }
};
