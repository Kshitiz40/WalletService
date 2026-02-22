# Wallet Service

An internal wallet service for managing virtual in-app credits (e.g. Gold Coins, Loyalty Points). Built with Node.js, TypeScript, Express, PostgreSQL and Sequelize.

---

## Tech Stack & Why

| Layer | Choice | Reason |
|---|---|---|
| Language | Node.js + TypeScript | Familiar, fast to iterate on, great ecosystem for REST APIs |
| Framework | Express | Lightweight and straightforward - no magic |
| Database | PostgreSQL | Best-in-class support for ACID transactions and row-level locking (`SELECT FOR UPDATE`), which is critical for this kind of financial service |
| ORM | Sequelize | Works well with TypeScript, handles transactions cleanly, and the `lock: true` option maps directly to `SELECT FOR UPDATE` |

---

## Running Locally

### Prerequisites
- Node.js 18+
- A running PostgreSQL instance

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd wallet-service
npm install
```

### 2. Set up your environment

```bash
cp .env.example .env
```

Edit `.env` and fill in your `DATABASE_URL`:
```
DATABASE_URL=postgresql://user:password@localhost:5432/wallet_db
PORT=3000
NODE_ENV=development
```

### 3. Create the database

```bash
psql -U postgres -c "CREATE DATABASE wallet_db;"
```

### 4. Run the seed

**Option A – Node.js (recommended):**
```bash
npm run seed
```
This creates the tables via Sequelize and inserts the initial data.

**Option B – Raw SQL:**
```bash
psql -U <user> -d wallet_db -f seed.sql
```
This does the same thing but entirely through SQL. Useful if you don't want to run Node locally.

### 5. Start the server

```bash
# development (auto-reloads on save)
npm run dev

# production build
npm run build
npm start
```

The server starts on `http://localhost:3000`.

---

## Deploying to Render

1. Push your code to a GitHub repo.
2. On Render, create a new **PostgreSQL** database and copy the `Internal Database URL`.
3. Create a new **Web Service** pointing to your repo.
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
4. Add an environment variable:
   - `DATABASE_URL` → paste the Render internal database URL
   - `NODE_ENV` → `production`
5. On first deploy, run the seed by temporarily changing the start command to `npm run build && node dist/seed.js`, then switch it back. Or you can SSH into the service and run `node dist/seed.js` manually.

---

## API Endpoints

### Health check
```
GET /health
```

### Wallet

#### Get balance(s) for a user
```
GET /api/wallet/:userId
GET /api/wallet/:userId?assetTypeId=1
```
Response:
```json
{
  "success": true,
  "data": [
    { "walletId": 3, "assetType": { "id": 1, "name": "Gold Coins", "symbol": "GC" }, "balance": 1000 }
  ]
}
```

#### Get transaction history for a user
```
GET /api/wallet/:userId/history
GET /api/wallet/:userId/history?assetTypeId=1
```

### Transactions

All three endpoints accept the same request shape:
```json
{
  "userId": 2,
  "assetTypeId": 1,
  "amount": 100,
  "description": "optional",
  "idempotencyKey": "optional-uuid-here"
}
```

Idempotency key can also be passed as a header: `Idempotency-Key: <your-key>`

#### Top-up (user purchases credits)
```
POST /api/transactions/topup
```

#### Bonus (system issues free credits)
```
POST /api/transactions/bonus
```

#### Spend (user spends credits in-app)
```
POST /api/transactions/spend
```

---

## Concurrency Strategy

The main risk in a wallet system is two requests reading the same balance at the same time and both deciding there's enough to spend. Classic race condition.

**How we handle it:**

1. **Row-level locking (`SELECT FOR UPDATE`)**
   Before reading the balance or writing any ledger entries, we lock the relevant wallet rows inside a PostgreSQL transaction. Other transactions trying to touch the same wallet block until we commit or rollback. This is done via Sequelize's `lock: true` option.

2. **Lock ordering to prevent deadlocks**
   When a transaction needs to lock multiple wallets (always two - source and destination), we sort them by `id` and always acquire locks in ascending order. This ensures two concurrent transactions can never end up waiting on each other in a circle. For example, if Transaction A needs wallets [5, 2] and Transaction B needs wallets [2, 5], both will try to lock wallet 2 first. One will get it, the other will wait, and we avoid the deadlock.

3. **Idempotency**
   Every write endpoint accepts an optional `Idempotency-Key`. If a client sends the same request twice (e.g. on a network retry), the second request returns the original response without processing anything. Enforcement has two layers:
   - Fast path: check if the key exists before starting the transaction
   - Safety net: the `idempotency_key` column has a `UNIQUE` constraint, so even if two identical requests race through simultaneously, the database will reject the second insert and we return the already-created record

4. **ACID transactions**
   All balance reads and ledger writes happen inside a single PostgreSQL transaction. Either everything commits or nothing does - no partial states.

---

## Ledger Architecture

Instead of maintaining a `balance` column on the wallet, the balance is always **derived** by summing all ledger entries for that wallet.

Every transaction creates exactly **two ledger entries** - one debit (negative amount) from the source wallet and one credit (positive amount) to the destination wallet. This is double-entry bookkeeping.

For example, when alice spends 100 Gold Coins:
```
ledger_entries:
  wallet_id = alice's wallet,   amount = -100  (debit)
  wallet_id = system treasury,  amount = +100  (credit)
```

alice's balance = SUM of all her ledger entries = previous_total - 100

The benefit is a complete, tamper-evident audit trail. You can reconstruct the exact balance at any point in time, and it's easy to spot if something's off because all debits and credits should cancel out system-wide.

---

## Initial Seed Data

After running the seed:

| User | Gold Coins | Loyalty Points |
|---|---|---|
| alice | 1000 | 500 |
| bob | 750 | 250 |
| system_treasury | (system account) | (system account) |

The `system_treasury` user owns the source wallets. When users receive top-ups or bonuses, those credits flow from the treasury. When users spend, credits flow back to it.
