CREATE SCHEMA IF NOT EXISTS xiaodou;
REVOKE ALL ON SCHEMA xiaodou FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA xiaodou TO postgres;

CREATE TABLE IF NOT EXISTS xiaodou.xd_open_orders (
  out_trade_no TEXT PRIMARY KEY,
  request_id UUID NOT NULL,
  request_body TEXT NOT NULL,
  amount_fen INTEGER NOT NULL CHECK (amount_fen > 0),
  channel TEXT NOT NULL CHECK (channel IN ('ALIPAY_H5','WECHAT_H5')),
  status TEXT NOT NULL DEFAULT 'CREATE_PENDING',
  open_order_id TEXT,
  expire_at TIMESTAMPTZ,
  fee_projection JSONB,
  last_event_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS xiaodou.xd_open_orders_status_idx ON xiaodou.xd_open_orders(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS xiaodou.xd_processed_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  out_trade_no TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS xiaodou.xd_processed_events_order_idx ON xiaodou.xd_processed_events(out_trade_no, received_at DESC);

-- Tables are only accessed by the trusted server connection.
-- RLS blocks browser/API roles; do not add anon/authenticated policies here.
ALTER TABLE xiaodou.xd_open_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE xiaodou.xd_processed_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE xiaodou.xd_open_orders FROM anon, authenticated;
REVOKE ALL ON TABLE xiaodou.xd_processed_events FROM anon, authenticated;
