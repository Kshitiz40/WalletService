import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/db';

export type TxnType = 'topup' | 'bonus' | 'spend';
export type TxnStatus = 'completed' | 'failed';

// The high-level record of each financial event.
// Every transaction also produces two ledger entries (double-entry bookkeeping).
class Transaction extends Model {
  declare id: number;
  declare idempotencyKey: string | null;
  declare type: TxnType;
  declare status: TxnStatus;
  declare amount: string; // DECIMAL comes back as string from pg driver
  declare assetTypeId: number;
  declare fromWalletId: number;
  declare toWalletId: number;
  declare description: string | null;
  declare createdAt: Date;
}

Transaction.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    idempotencyKey: {
      type: DataTypes.STRING(255),
      allowNull: true,
      unique: true,
      field: 'idempotency_key',
    },
    type: {
      type: DataTypes.ENUM('topup', 'bonus', 'spend'),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('completed', 'failed'),
      defaultValue: 'completed',
    },
    amount: {
      type: DataTypes.DECIMAL(18, 2),
      allowNull: false,
    },
    assetTypeId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'asset_type_id',
    },
    fromWalletId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'from_wallet_id',
    },
    toWalletId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'to_wallet_id',
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'transactions',
    timestamps: true,
    updatedAt: false,
  }
);

export default Transaction;
