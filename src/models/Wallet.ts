import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/db';

// A wallet ties a user to a specific asset type.
// One user can have multiple wallets (one per asset type).
class Wallet extends Model {
  declare id: number;
  declare userId: number;
  declare assetTypeId: number;
  declare createdAt: Date;
}

Wallet.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'user_id',
    },
    assetTypeId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'asset_type_id',
    },
  },
  {
    sequelize,
    tableName: 'wallets',
    timestamps: true,
    updatedAt: false,
    indexes: [
      {
        // a user can only have one wallet per asset type
        unique: true,
        fields: ['user_id', 'asset_type_id'],
      },
    ],
  }
);

export default Wallet;
