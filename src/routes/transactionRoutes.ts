import { Router } from 'express';
import { topup, bonus, spend } from '../controllers/transactionController';

const router = Router();

// POST /api/transactions/topup  - credit a user's wallet (paid purchase)
router.post('/topup', topup);

// POST /api/transactions/bonus  - issue free credits to a user
router.post('/bonus', bonus);

// POST /api/transactions/spend  - deduct credits from a user's wallet
router.post('/spend', spend);

export default router;
