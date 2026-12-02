-- Apply once to an existing GoodBurn D1 database before deploying per-request contract routing.
ALTER TABLE requests ADD COLUMN onchain_contract_address TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_requests_contract_bill_unique ON requests(chain_id, onchain_contract_address, onchain_bill_id) WHERE onchain_contract_address IS NOT NULL AND onchain_bill_id IS NOT NULL;
