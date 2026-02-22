/**
 * Seed script - run with: npm run seed
 *
 * This sets up the initial database state:
 *   - Asset types (Gold Coins, Loyalty Points)
 *   - A system (treasury) user + wallets
 *   - Two regular users with starting balances
 *
 * Safe to run multiple times - it uses findOrCreate so it won't duplicate data.
 */

import dotenv from 'dotenv';
dotenv.config();

import sequelize from './config/db';
import { AssetType, LedgerEntry, Transaction, User, Wallet } from './models/index';

async function seed() {
  try {
    await sequelize.authenticate();
    console.log('Connected to database');

    await sequelize.sync({ force: false });
    console.log('Tables ready');

    // ── 1. asset types ────────────────────────────────────────────────────────

    const [goldCoins] = await AssetType.findOrCreate({
      where: { name: 'Gold Coins' },
      defaults: { name: 'Gold Coins', symbol: 'GC' },
    });

    const [loyaltyPoints] = await AssetType.findOrCreate({
      where: { name: 'Loyalty Points' },
      defaults: { name: 'Loyalty Points', symbol: 'LP' },
    });

    console.log('Asset types ready');

    // ── 2. system user + treasury wallets ─────────────────────────────────────

    const [systemUser] = await User.findOrCreate({
      where: { username: 'system_treasury' },
      defaults: {
        username: 'system_treasury',
        email: 'treasury@system.internal',
        isSystem: true,
      },
    });

    const [sysTreasuryGC] = await Wallet.findOrCreate({
      where: { userId: systemUser.id, assetTypeId: goldCoins.id },
    });

    const [sysTreasuryLP] = await Wallet.findOrCreate({
      where: { userId: systemUser.id, assetTypeId: loyaltyPoints.id },
    });

    console.log('System wallets ready');

    // ── 3. regular users ──────────────────────────────────────────────────────

    const [alice] = await User.findOrCreate({
      where: { username: 'alice' },
      defaults: { username: 'alice', email: 'alice@example.com', isSystem: false },
    });

    const [bob] = await User.findOrCreate({
      where: { username: 'bob' },
      defaults: { username: 'bob', email: 'bob@example.com', isSystem: false },
    });

    // wallets for alice
    const [aliceGCWallet] = await Wallet.findOrCreate({
      where: { userId: alice.id, assetTypeId: goldCoins.id },
    });
    const [aliceLPWallet] = await Wallet.findOrCreate({
      where: { userId: alice.id, assetTypeId: loyaltyPoints.id },
    });

    // wallets for bob
    const [bobGCWallet] = await Wallet.findOrCreate({
      where: { userId: bob.id, assetTypeId: goldCoins.id },
    });
    const [bobLPWallet] = await Wallet.findOrCreate({
      where: { userId: bob.id, assetTypeId: loyaltyPoints.id },
    });

    console.log('User wallets ready');

    // ── 4. initial balances ───────────────────────────────────────────────────
    // Give users their starting balance via bonus transactions.
    // The treasury goes negative (that's fine - it's the source of all credits,
    // and system wallets aren't balance-constrained the same way user wallets are).

    async function grantInitialBalance(
      fromWalletId: number,
      toWalletId: number,
      assetTypeId: number,
      amount: number,
      username: string,
      assetName: string
    ) {
      // check if there's already a seed transaction for this wallet
      // to keep this idempotent
      const alreadySeeded = await Transaction.findOne({
        where: {
          toWalletId,
          fromWalletId,
          description: `Seed: initial balance for ${username}`,
        },
      });

      if (alreadySeeded) {
        console.log(`  Skipping ${username} ${assetName} - already seeded`);
        return;
      }

      await sequelize.transaction(async (t) => {
        const txn = await Transaction.create(
          {
            type: 'bonus',
            status: 'completed',
            amount,
            assetTypeId,
            fromWalletId,
            toWalletId,
            description: `Seed: initial balance for ${username}`,
          },
          { transaction: t }
        );

        await LedgerEntry.bulkCreate(
          [
            { transactionId: txn.id, walletId: fromWalletId, amount: -amount },
            { transactionId: txn.id, walletId: toWalletId, amount: amount },
          ],
          { transaction: t }
        );
      });

      console.log(`  Granted ${amount} ${assetName} to ${username}`);
    }

    await grantInitialBalance(
      sysTreasuryGC.id, aliceGCWallet.id, goldCoins.id, 1000, 'alice', 'Gold Coins'
    );
    await grantInitialBalance(
      sysTreasuryLP.id, aliceLPWallet.id, loyaltyPoints.id, 500, 'alice', 'Loyalty Points'
    );
    await grantInitialBalance(
      sysTreasuryGC.id, bobGCWallet.id, goldCoins.id, 750, 'bob', 'Gold Coins'
    );
    await grantInitialBalance(
      sysTreasuryLP.id, bobLPWallet.id, loyaltyPoints.id, 250, 'bob', 'Loyalty Points'
    );

    console.log('\nSeed complete!');
    console.log('Users created:');
    console.log(`  alice (id: ${alice.id}) - 1000 GC, 500 LP`);
    console.log(`  bob   (id: ${bob.id}) - 750 GC, 250 LP`);
    console.log(`  system_treasury (id: ${systemUser.id}) - system account`);

    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
}

seed();
