import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/db';

// Core of the double-entry ledger system.
// Every transaction produces exactly two entries:
//   - one negative (debit) from the source wallet
//   - one positive (credit) to the destination wallet
//
// A wallet's current balance = SUM of all its ledger entry amounts.
// This means we never store balance directly - it's always derived.
// The upside is a full audit trail of every credit/debit ever made.
class LedgerEntry extends Model {
  declare id: number;
  declare transactionId: number;
  declare walletId: number;
  declare amount: string; // positive = credit, negative = debit. string because DECIMAL
  declare createdAt: Date;
}

LedgerEntry.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    transactionId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'transaction_id',
    },
    walletId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'wallet_id',
    },
    amount: {
      // positive = money coming in, negative = money going out
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'ledger_entries',
    timestamps: true,
    updatedAt: false,
  }
);

export default LedgerEntry;
