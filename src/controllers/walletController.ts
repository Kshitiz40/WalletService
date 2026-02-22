import { NextFunction, Request, Response } from 'express';
import { getUserBalances, getTransactionHistory } from '../services/walletService';

export async function getBalance(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) {
      return res.status(400).json({ success: false, error: 'Invalid user id' });
    }

    // optionally filter by asset type
    const assetTypeId = req.query.assetTypeId
      ? parseInt(req.query.assetTypeId as string, 10)
      : undefined;

    const balances = await getUserBalances(userId, assetTypeId);
    return res.json({ success: true, data: balances });
  } catch (err) {
    next(err);
  }
}

export async function getHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = parseInt(req.params.userId, 10);
    if (isNaN(userId)) {
      return res.status(400).json({ success: false, error: 'Invalid user id' });
    }

    const assetTypeId = req.query.assetTypeId
      ? parseInt(req.query.assetTypeId as string, 10)
      : undefined;

    const history = await getTransactionHistory(userId, assetTypeId);
    return res.json({ success: true, data: history });
  } catch (err) {
    next(err);
  }
}
