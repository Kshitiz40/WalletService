import { Op, Transaction as SequelizeTxn } from 'sequelize';
import sequelize from '../config/db';
import { AssetType, LedgerEntry, Transaction, User, Wallet } from '../models';

// ─── types ────────────────────────────────────────────────────────────────────

interface CreditParams {
  userId: number;
  assetTypeId: number;
  amount: number;
  type: 'topup' | 'bonus';
  idempotencyKey?: string;
  description?: string;
}

interface SpendParams {
  userId: number;
  assetTypeId: number;
  amount: number;
  idempotencyKey?: string;
  description?: string;
}

// ─── helpers ──────────────────────────────────────────────────────────────────

// Get a wallet's current balance by summing all its ledger entries.
// We do this inside the DB transaction and after locking the wallet row,
// so the balance we read is always accurate (no stale reads).
async function getWalletBalance(walletId: number, t?: SequelizeTxn): Promise<number> {
  const result = await LedgerEntry.sum('amount', {
    where: { walletId },
    transaction: t,
  });
  // Sequelize returns null if there are no rows, and the pg driver
  // returns DECIMAL as a string, so Number() handles both cases
  return Number(result) || 0;
}

// Fetch the system (treasury) wallet for a given asset type.
// The treasury is the source of all credits given to users.
async function getSystemWallet(assetTypeId: number, t?: SequelizeTxn): Promise<Wallet> {
  const systemUser = await User.findOne({
    where: { isSystem: true },
    transaction: t,
  });

  if (!systemUser) {
    throw new Error('System user not found - make sure you ran the seed script');
  }

  const wallet = await Wallet.findOne({
    where: { userId: systemUser.id, assetTypeId },
    transaction: t,
  });

  if (!wallet) {
    throw new Error(`No system wallet found for asset type id ${assetTypeId}`);
  }

  return wallet;
}

// Lock two wallet rows inside a transaction, always in ascending ID order.
// This is the key deadlock prevention technique - if every transaction
// acquires locks in the same order, circular waits can't happen.
async function lockWallets(ids: number[], t: SequelizeTxn): Promise<void> {
  const sorted = [...ids].sort((a, b) => a - b);
  await Wallet.findAll({
    where: { id: { [Op.in]: sorted } },
    lock: true, // SELECT ... FOR UPDATE
    transaction: t,
    order: [['id', 'ASC']],
  });
}

// Get or create the user's wallet for a given asset type.
// We do this outside the locked section to avoid unnecessary contention.
async function getOrCreateUserWallet(
  userId: number,
  assetTypeId: number,
  t: SequelizeTxn
): Promise<Wallet> {
  const [wallet] = await Wallet.findOrCreate({
    where: { userId, assetTypeId },
    transaction: t,
  });
  return wallet;
}

// ─── idempotency check ────────────────────────────────────────────────────────

// Returns an existing transaction if the idempotency key was already used.
// This prevents double-processing when clients retry on network failures.
async function checkIdempotency(key: string): Promise<Transaction | null> {
  return Transaction.findOne({ where: { idempotencyKey: key } });
}

// ─── public service functions ─────────────────────────────────────────────────

// Shared logic for topup and bonus - both just credit a user's wallet
// from the system treasury. The only difference is the transaction type label.
export async function creditUserWallet(params: CreditParams): Promise<Transaction> {
  const { userId, assetTypeId, amount, type, idempotencyKey, description } = params;

  if (!isFinite(amount) || amount <= 0) {
    throw new Error('Amount must be a positive number');
  }

  // fast path: if we've seen this idempotency key before, return early
  if (idempotencyKey) {
    const existing = await checkIdempotency(idempotencyKey);
    if (existing) return existing;
  }

  try {
    return await sequelize.transaction(async (t) => {
      const systemWallet = await getSystemWallet(assetTypeId, t);
      const userWallet = await getOrCreateUserWallet(userId, assetTypeId, t);

      // lock both wallets in ascending ID order (deadlock prevention)
      await lockWallets([systemWallet.id, userWallet.id], t);

      const defaultDesc = type === 'topup' ? 'Wallet top-up' : 'Bonus credits';
      const txn = await Transaction.create(
        {
          idempotencyKey: idempotencyKey || null,
          type,
          status: 'completed',
          amount,
          assetTypeId,
          fromWalletId: systemWallet.id,
          toWalletId: userWallet.id,
          description: description || defaultDesc,
        },
        { transaction: t }
      );

      // Double-entry: debit the treasury, credit the user
      await LedgerEntry.bulkCreate(
        [
          {
            transactionId: txn.id,
            walletId: systemWallet.id,
            amount: -amount, // going out of treasury
          },
          {
            transactionId: txn.id,
            walletId: userWallet.id,
            amount: amount, // coming in to user
          },
        ],
        { transaction: t }
      );

      return txn;
    });
  } catch (err: any) {
    // If two identical requests race past the idempotency check above,
    // the DB unique constraint will catch the second one here.
    if (err.name === 'SequelizeUniqueConstraintError' && idempotencyKey) {
      const existing = await checkIdempotency(idempotencyKey);
      if (existing) return existing;
    }
    throw err;
  }
}

export async function spendCredits(params: SpendParams): Promise<Transaction> {
  const { userId, assetTypeId, amount, idempotencyKey, description } = params;

  if (!isFinite(amount) || amount <= 0) {
    throw new Error('Amount must be a positive number');
  }

  if (idempotencyKey) {
    const existing = await checkIdempotency(idempotencyKey);
    if (existing) return existing;
  }

  try {
    return await sequelize.transaction(async (t) => {
      const systemWallet = await getSystemWallet(assetTypeId, t);

      const userWallet = await Wallet.findOne({
        where: { userId, assetTypeId },
        transaction: t,
      });

      if (!userWallet) {
        throw new Error('Wallet not found for this user and asset type');
      }

      // lock in ascending ID order - same rule as creditUserWallet
      await lockWallets([systemWallet.id, userWallet.id], t);

      // calculate balance AFTER acquiring the lock so we're working
      // with a consistent snapshot that no other transaction can change
      const balance = await getWalletBalance(userWallet.id, t);

      if (balance < amount) {
        throw new Error(
          `Insufficient balance. You have ${balance}, but tried to spend ${amount}`
        );
      }

      const txn = await Transaction.create(
        {
          idempotencyKey: idempotencyKey || null,
          type: 'spend',
          status: 'completed',
          amount,
          assetTypeId,
          fromWalletId: userWallet.id,
          toWalletId: systemWallet.id,
          description: description || 'Credits spent',
        },
        { transaction: t }
      );

      // Double-entry: debit the user, credit the system
      await LedgerEntry.bulkCreate(
        [
          {
            transactionId: txn.id,
            walletId: userWallet.id,
            amount: -amount, // going out of user wallet
          },
          {
            transactionId: txn.id,
            walletId: systemWallet.id,
            amount: amount, // back to treasury
          },
        ],
        { transaction: t }
      );

      return txn;
    });
  } catch (err: any) {
    if (err.name === 'SequelizeUniqueConstraintError' && idempotencyKey) {
      const existing = await checkIdempotency(idempotencyKey);
      if (existing) return existing;
    }
    throw err;
  }
}

export async function getUserBalances(userId: number, assetTypeId?: number) {
  const wallets = await Wallet.findAll({
    where: assetTypeId ? { userId, assetTypeId } : { userId },
    include: [{ model: AssetType, as: 'assetType' }],
  });

  if (wallets.length === 0) return [];

  const results = await Promise.all(
    wallets.map(async (w) => {
      const balance = await getWalletBalance(w.id);
      return {
        walletId: w.id,
        assetType: (w as any).assetType,
        balance,
      };
    })
  );

  return results;
}

export async function getTransactionHistory(userId: number, assetTypeId?: number) {
  const wallets = await Wallet.findAll({
    where: assetTypeId ? { userId, assetTypeId } : { userId },
  });
  const walletIds = wallets.map((w) => w.id);

  if (walletIds.length === 0) return [];

  const txns = await Transaction.findAll({
    where: {
      [Op.or]: [
        { fromWalletId: { [Op.in]: walletIds } },
        { toWalletId: { [Op.in]: walletIds } },
      ],
    },
    include: [{ model: AssetType, as: 'assetType' }],
    order: [['createdAt', 'DESC']],
  });

  return txns;
}
