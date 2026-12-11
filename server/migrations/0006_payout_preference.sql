-- Requester payout asset preference: 'any' (accept donor's stock or USDC) vs 'chosen' (auto-trade into preferred token)
ALTER TABLE requests ADD COLUMN payout_preference TEXT NOT NULL DEFAULT 'any';
ALTER TABLE requests ADD COLUMN preferred_payout_token TEXT;
ALTER TABLE requests ADD COLUMN preferred_payout_symbol TEXT;
