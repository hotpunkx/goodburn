-- Base Verify social/attribute verification metadata on requests and profiles
ALTER TABLE requests ADD COLUMN verify_provider TEXT;
ALTER TABLE requests ADD COLUMN verify_token_hash TEXT;
ALTER TABLE requests ADD COLUMN verify_traits TEXT;

ALTER TABLE profiles ADD COLUMN verify_provider TEXT;
ALTER TABLE profiles ADD COLUMN verify_token_hash TEXT;
