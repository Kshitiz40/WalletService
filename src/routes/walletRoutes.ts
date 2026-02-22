import { Router } from 'express';
import { getBalance, getHistory } from '../controllers/walletController';

const router = Router();

// more specific route first, otherwise Express might get confused
// GET /api/wallet/:userId/history  - transaction history for a user
router.get('/:userId/history', getHistory);

// GET /api/wallet/:userId          - get all wallet balances for a user
// GET /api/wallet/:userId?assetTypeId=1  - filter by asset type
router.get('/:userId', getBalance);

export default router;
