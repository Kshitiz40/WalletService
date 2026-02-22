import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/db';

class User extends Model {
  declare id: number;
  declare username: string;
  declare email: string;
  // system users are things like the treasury account, not real users
  declare isSystem: boolean;
  declare createdAt: Date;
}

User.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    username: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    isSystem: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_system',
    },
  },
  {
    sequelize,
    tableName: 'users',
    timestamps: true,
    updatedAt: false,
  }
);

export default User;
