CREATE TABLE IF NOT EXISTS request_payment_events (
  chain_id INTEGER NOT NULL,
  tx_hash TEXT NOT NULL,
  log_index TEXT NOT NULL,
  request_id TEXT NOT NULL,
  write_id TEXT NOT NULL,
  PRIMARY KEY (chain_id, tx_hash, log_index)
);
