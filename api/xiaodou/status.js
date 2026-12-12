'use strict';
const { callPlatform, getPool, sendJson } = require('../../lib/xiaodou');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const orderNo = String(req.query && req.query.out_trade_no || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(orderNo)) return sendJson(res, 400, { error: '订单编号无效。' });
  try {
    const db = getPool();
    const local = await db.query('SELECT out_trade_no, amount_fen, status FROM xiaodou.xd_open_orders WHERE out_trade_no=$1', [orderNo]);
    if (!local.rowCount) return sendJson(res, 404, { error: '订单不存在。' });
    const result = await callPlatform('GET', '/api/open/v1/payments/' + encodeURIComponent(orderNo));
    const status = String(result.status || 'UNKNOWN');
    await db.query(
      'UPDATE xiaodou.xd_open_orders SET status=$2, open_order_id=COALESCE($3,open_order_id), expire_at=COALESCE($4,expire_at), fee_projection=COALESCE($5,fee_projection), updated_at=NOW() WHERE out_trade_no=$1',
      [orderNo, status, result.openOrderId || null, result.expireAt || null, result.feeProjection ? JSON.stringify(result.feeProjection) : null]
    );
    return sendJson(res, 200, {
      orderNo,
      status,
      paid: status === 'SUCCEEDED',
      amount: (Number(result.amountFen || local.rows[0].amount_fen) / 100).toFixed(2),
      expireAt: result.expireAt || null,
      nextAction: result.nextAction || null
    });
  } catch (error) {
    console.error('Xiaodou status error:', error.code || error.message, error.requestId || '');
    return sendJson(res, error.status || 502, { error: '查询小豆支付订单失败。', code: error.code || 'XD_QUERY_FAILED' });
  }
};
