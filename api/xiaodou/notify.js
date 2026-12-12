'use strict';
const { config, getPool, sendJson, verifyWebhook, webhookHeaders, readRawBody } = require('../../lib/xiaodou');

module.exports.config = { api: { bodyParser: false } };
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'POST');
    res.end('failure');
    return;
  }
  let client;
  try {
    const rawBody = await readRawBody(req);
    const headers = req.headers || {};
    const h = webhookHeaders(headers);
    if (!verifyWebhook(headers, rawBody)) {
      res.statusCode = 400;
      res.end('failure');
      return;
    }
    const payload = JSON.parse(rawBody.toString('utf8'));
    const c = config();
    if (payload.eventId !== h.eventId || payload.eventType !== h.eventType || payload.appId !== c.appId ||
        !/^wev_[a-f0-9]{24}$/.test(payload.eventId || '') ||
        !['PAYMENT_SUCCEEDED','PAYMENT_CLOSED','PAYMENT_FAILED','REFUND_SUCCEEDED','REFUND_FAILED'].includes(payload.eventType)) {
      res.statusCode = 400;
      res.end('failure');
      return;
    }
    client = await getPool().connect();
    await client.query('BEGIN');
    const inserted = await client.query(
      'INSERT INTO xd_processed_events (event_id,event_type,out_trade_no,payload) VALUES ($1,$2,$3,$4) ON CONFLICT (event_id) DO NOTHING RETURNING event_id',
      [payload.eventId, payload.eventType, payload.outTradeNo, JSON.stringify(payload)]
    );
    if (inserted.rowCount) {
      if (payload.eventType.startsWith('PAYMENT_')) {
        const next = payload.eventType === 'PAYMENT_SUCCEEDED' ? 'SUCCEEDED'
          : payload.eventType === 'PAYMENT_CLOSED' ? 'CLOSED' : 'FAILED';
        const updated = await client.query(
          `UPDATE xd_open_orders
             SET status = CASE WHEN $2='SUCCEEDED' THEN 'SUCCEEDED'
                               WHEN status='SUCCEEDED' THEN status
                               ELSE $2 END,
                 last_event_id=$3, updated_at=NOW()
           WHERE out_trade_no=$1`,
          [payload.outTradeNo, next, payload.eventId]
        );
        if (!updated.rowCount) throw new Error('Webhook references an unknown local order');
      }
    }
    await client.query('COMMIT');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('success');
  } catch (error) {
    if (client) {
      try { await client.query('ROLLBACK'); } catch (_) {}
    }
    console.error('Xiaodou webhook error:', error.code || error.message);
    res.statusCode = 500;
    res.end('failure');
  } finally {
    if (client) client.release();
  }
};
