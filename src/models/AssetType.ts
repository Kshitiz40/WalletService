import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/db';

// Represents a type of virtual currency (e.g. "Gold Coins", "Loyalty Points")
class AssetType extends Model {
  declare id: number;
  declare name: string;
  declare symbol: string;
  declare createdAt: Date;
}

AssetType.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    symbol: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'asset_types',
    timestamps: true,
    updatedAt: false,
  }
);

export default AssetType;
