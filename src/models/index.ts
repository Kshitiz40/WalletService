import AssetType from './AssetType';
import User from './User';
import Wallet from './Wallet';
import Transaction from './Transaction';
import LedgerEntry from './LedgerEntry';

// set up all the associations in one place
User.hasMany(Wallet, { foreignKey: 'userId', as: 'wallets' });
Wallet.belongsTo(User, { foreignKey: 'userId', as: 'user' });

AssetType.hasMany(Wallet, { foreignKey: 'assetTypeId' });
Wallet.belongsTo(AssetType, { foreignKey: 'assetTypeId', as: 'assetType' });

AssetType.hasMany(Transaction, { foreignKey: 'assetTypeId' });
Transaction.belongsTo(AssetType, { foreignKey: 'assetTypeId', as: 'assetType' });

Wallet.hasMany(LedgerEntry, { foreignKey: 'walletId' });
LedgerEntry.belongsTo(Wallet, { foreignKey: 'walletId', as: 'wallet' });

Transaction.hasMany(LedgerEntry, { foreignKey: 'transactionId', as: 'entries' });
LedgerEntry.belongsTo(Transaction, { foreignKey: 'transactionId', as: 'transaction' });

export { AssetType, User, Wallet, Transaction, LedgerEntry };
