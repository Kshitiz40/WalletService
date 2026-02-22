-- =============================================================================
-- Wallet Service - Seed Script
-- =============================================================================
-- This script creates all tables and inserts the initial data.
-- Run this if you want to set up the database manually without using Node.
--
-- Usage:
--   psql -U <user> -d <database> -f seed.sql
--
-- If you're using the Node.js app, you can just run `npm run seed` instead -
-- it does the same thing but through Sequelize.
-- =============================================================================


-- ── drop tables (in reverse FK order so constraints don't complain) ───────────

DROP TABLE IF EXISTS ledger_entries CASCADE;
DROP TABLE IF EXISTS transactions CASCADE;
DROP TABLE IF EXISTS wallets CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS asset_types CASCADE;


-- ── create tables ─────────────────────────────────────────────────────────────

CREATE TABLE asset_types (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(100) NOT NULL UNIQUE,
    symbol     VARCHAR(20)  NOT NULL,
    created_at TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id         SERIAL PRIMARY KEY,
    username   VARCHAR(100) NOT NULL UNIQUE,
    email      VARCHAR(255) NOT NULL UNIQUE,
    is_system  BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE TABLE wallets (
    id            SERIAL PRIMARY KEY,
    user_id       INTEGER   NOT NULL REFERENCES users(id),
    asset_type_id INTEGER   NOT NULL REFERENCES asset_types(id),
    created_at    TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, asset_type_id)
);

CREATE TABLE transactions (
    id               SERIAL PRIMARY KEY,
    idempotency_key  VARCHAR(255) UNIQUE,
    type             VARCHAR(20)     NOT NULL CHECK (type IN ('topup', 'bonus', 'spend')),
    status           VARCHAR(20)     NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed')),
    amount           NUMERIC(18, 2)  NOT NULL,
    asset_type_id    INTEGER         NOT NULL REFERENCES asset_types(id),
    from_wallet_id   INTEGER         NOT NULL REFERENCES wallets(id),
    to_wallet_id     INTEGER         NOT NULL REFERENCES wallets(id),
    description      TEXT,
    created_at       TIMESTAMP       NOT NULL DEFAULT NOW()
);

-- Index to speed up idempotency lookups on every write request
CREATE INDEX idx_transactions_idempotency_key ON transactions(idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE TABLE ledger_entries (
    id             SERIAL PRIMARY KEY,
    transaction_id INTEGER        NOT NULL REFERENCES transactions(id),
    wallet_id      INTEGER        NOT NULL REFERENCES wallets(id),
    -- positive = credit (money in), negative = debit (money out)
    amount         NUMERIC(18, 2) NOT NULL,
    created_at     TIMESTAMP      NOT NULL DEFAULT NOW()
);

-- This index makes the balance SUM query fast even with millions of entries
CREATE INDEX idx_ledger_entries_wallet_id ON ledger_entries(wallet_id);


-- ── seed data ─────────────────────────────────────────────────────────────────

-- 1. asset types
INSERT INTO asset_types (name, symbol) VALUES
    ('Gold Coins',     'GC'),
    ('Loyalty Points', 'LP');

-- 2. system (treasury) user
INSERT INTO users (username, email, is_system) VALUES
    ('system_treasury', 'treasury@system.internal', TRUE);

-- 3. regular users
INSERT INTO users (username, email, is_system) VALUES
    ('alice', 'alice@example.com', FALSE),
    ('bob',   'bob@example.com',   FALSE);

-- 4. wallets (system treasury gets one per asset type)
INSERT INTO wallets (user_id, asset_type_id)
SELECT u.id, at.id
FROM users u, asset_types at
WHERE u.username = 'system_treasury';

-- wallets for alice
INSERT INTO wallets (user_id, asset_type_id)
SELECT u.id, at.id
FROM users u, asset_types at
WHERE u.username = 'alice';

-- wallets for bob
INSERT INTO wallets (user_id, asset_type_id)
SELECT u.id, at.id
FROM users u, asset_types at
WHERE u.username = 'bob';

-- 5. initial balances via bonus transactions
--    alice gets 1000 Gold Coins
INSERT INTO transactions (type, status, amount, asset_type_id, from_wallet_id, to_wallet_id, description)
SELECT
    'bonus', 'completed', 1000,
    (SELECT id FROM asset_types WHERE symbol = 'GC'),
    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'system_treasury' AND at.symbol = 'GC'),
    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'alice' AND at.symbol = 'GC'),
    'Seed: initial balance for alice';

INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
VALUES
    -- debit treasury
    (
        (SELECT id FROM transactions WHERE description = 'Seed: initial balance for alice' AND amount = 1000),
        (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'system_treasury' AND at.symbol = 'GC'),
        -1000
    ),
    -- credit alice
    (
        (SELECT id FROM transactions WHERE description = 'Seed: initial balance for alice' AND amount = 1000),
        (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'alice' AND at.symbol = 'GC'),
        1000
    );

--    alice gets 500 Loyalty Points
INSERT INTO transactions (type, status, amount, asset_type_id, from_wallet_id, to_wallet_id, description)
SELECT
    'bonus', 'completed', 500,
    (SELECT id FROM asset_types WHERE symbol = 'LP'),
    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'system_treasury' AND at.symbol = 'LP'),
    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'alice' AND at.symbol = 'LP'),
    'Seed: initial LP balance for alice';

INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
VALUES
    (
        (SELECT id FROM transactions WHERE description = 'Seed: initial LP balance for alice'),
        (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'system_treasury' AND at.symbol = 'LP'),
        -500
    ),
    (
        (SELECT id FROM transactions WHERE description = 'Seed: initial LP balance for alice'),
        (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'alice' AND at.symbol = 'LP'),
        500
    );

--    bob gets 750 Gold Coins
INSERT INTO transactions (type, status, amount, asset_type_id, from_wallet_id, to_wallet_id, description)
SELECT
    'bonus', 'completed', 750,
    (SELECT id FROM asset_types WHERE symbol = 'GC'),
    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'system_treasury' AND at.symbol = 'GC'),
    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'bob' AND at.symbol = 'GC'),
    'Seed: initial balance for bob';

INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
VALUES
    (
        (SELECT id FROM transactions WHERE description = 'Seed: initial balance for bob'),
        (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'system_treasury' AND at.symbol = 'GC'),
        -750
    ),
    (
        (SELECT id FROM transactions WHERE description = 'Seed: initial balance for bob'),
        (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'bob' AND at.symbol = 'GC'),
        750
    );

--    bob gets 250 Loyalty Points
INSERT INTO transactions (type, status, amount, asset_type_id, from_wallet_id, to_wallet_id, description)
SELECT
    'bonus', 'completed', 250,
    (SELECT id FROM asset_types WHERE symbol = 'LP'),
    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'system_treasury' AND at.symbol = 'LP'),
    (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'bob' AND at.symbol = 'LP'),
    'Seed: initial LP balance for bob';

INSERT INTO ledger_entries (transaction_id, wallet_id, amount)
VALUES
    (
        (SELECT id FROM transactions WHERE description = 'Seed: initial LP balance for bob'),
        (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'system_treasury' AND at.symbol = 'LP'),
        -250
    ),
    (
        (SELECT id FROM transactions WHERE description = 'Seed: initial LP balance for bob'),
        (SELECT w.id FROM wallets w JOIN users u ON u.id = w.user_id JOIN asset_types at ON at.id = w.asset_type_id WHERE u.username = 'bob' AND at.symbol = 'LP'),
        250
    );


-- quick sanity check - this should show alice=1000, bob=750 for Gold Coins
SELECT
    u.username,
    at.symbol,
    SUM(le.amount) AS balance
FROM ledger_entries le
JOIN wallets w ON w.id = le.wallet_id
JOIN users u ON u.id = w.user_id
JOIN asset_types at ON at.id = w.asset_type_id
WHERE u.is_system = FALSE
GROUP BY u.username, at.symbol
ORDER BY u.username, at.symbol;
