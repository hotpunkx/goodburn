-- BillSwipe / GoodBurn Cloudflare D1 (SQLite) Schema
-- Bootstrap a new D1 database with this current schema, then use
-- `wrangler d1 migrations apply DB --remote` for future schema changes.
-- Do not run this snapshot over an existing database; use the versioned migrations.

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  chain_id INTEGER NOT NULL DEFAULT 84532,
  onchain_bill_id TEXT,
  onchain_contract_address TEXT,
  tx_hash TEXT,
  requester_address TEXT NOT NULL,
  payout_address TEXT NOT NULL,
  payout_mode TEXT NOT NULL DEFAULT 'direct',
  external_url TEXT,
  tracking_token_hash TEXT,
  title TEXT NOT NULL,
  pitch TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_usdc TEXT NOT NULL,
  funded_usdc TEXT NOT NULL DEFAULT '0',
  deadline INTEGER NOT NULL,
  image_key TEXT,
  image_url TEXT,
  applicant_type TEXT DEFAULT 'Individual',
  organization TEXT,
  contact_email TEXT,
  funds_use TEXT,
  urgent INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Open',
  fulfillment_status TEXT NOT NULL DEFAULT 'awaiting_donor',
  verification_status TEXT NOT NULL DEFAULT 'pending_review',
  paid_by TEXT,
  donor_tx_hash TEXT,
  paid_at INTEGER,
  fulfillment_proof TEXT,
  admin_note TEXT,
  verified_by TEXT,
  verified_at INTEGER,
  verify_provider TEXT,
  verify_token_hash TEXT,
  verify_traits TEXT,
  payout_preference TEXT NOT NULL DEFAULT 'any',
  preferred_payout_token TEXT,
  preferred_payout_symbol TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_requests_chain_status ON requests(chain_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_fulfillment ON requests(chain_id, fulfillment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_requester ON requests(requester_address);
CREATE INDEX IF NOT EXISTS idx_requests_onchain_id ON requests(chain_id, onchain_bill_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_requests_contract_bill_unique ON requests(chain_id, onchain_contract_address, onchain_bill_id) WHERE onchain_contract_address IS NOT NULL AND onchain_bill_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_requests_donor_tx ON requests(donor_tx_hash);

CREATE TABLE IF NOT EXISTS media_objects (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploader_address TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  address TEXT PRIMARY KEY,
  moniker TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  social_handle TEXT NOT NULL DEFAULT '',
  verify_provider TEXT,
  verify_token_hash TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bookmarks (
  address TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (address, bill_id)
);

CREATE TABLE IF NOT EXISTS admin_nonces (
  nonce TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS indexed_bills (
  chain_id INTEGER NOT NULL,
  bill_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (chain_id, bill_id)
);

CREATE TABLE IF NOT EXISTS indexed_activity (
  chain_id INTEGER NOT NULL,
  activity_key TEXT NOT NULL,
  timestamp_num INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  PRIMARY KEY (chain_id, activity_key)
);
CREATE INDEX IF NOT EXISTS idx_indexed_activity_recent ON indexed_activity(chain_id, timestamp_num DESC);

CREATE TABLE IF NOT EXISTS indexer_state (
  chain_id INTEGER PRIMARY KEY,
  last_block TEXT NOT NULL DEFAULT '0',
  ready INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS request_payment_events (
  chain_id INTEGER NOT NULL,
  tx_hash TEXT NOT NULL,
  log_index TEXT NOT NULL,
  request_id TEXT NOT NULL,
  write_id TEXT NOT NULL,
  PRIMARY KEY (chain_id, tx_hash, log_index)
);

-- The schema snapshot above already includes migrations 0002-0004. Record them so
-- Wrangler only applies migrations added after this bootstrap.
CREATE TABLE IF NOT EXISTS d1_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0002_request_contract.sql');
INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0003_request_payment_events.sql');
INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0004_request_tracking.sql');
