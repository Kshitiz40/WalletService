import { NextFunction, Request, Response } from 'express';
import { creditUserWallet, spendCredits } from '../services/walletService';

// The idempotency key can come from the request body or the header.
// Header is the more standard way (like Stripe does it), but supporting
// both makes it easier to test from REST clients.
function extractIdempotencyKey(req: Request): string | undefined {
  return (
    (req.headers['idempotency-key'] as string) ||
    req.body.idempotencyKey ||
    undefined
  );
}

export async function topup(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, assetTypeId, amount, description } = req.body;
    const idempotencyKey = extractIdempotencyKey(req);

    if (!userId || !assetTypeId || !amount) {
      return res.status(400).json({
        success: false,
        error: 'userId, assetTypeId and amount are required',
      });
    }

    const txn = await creditUserWallet({
      userId: Number(userId),
      assetTypeId: Number(assetTypeId),
      amount: Number(amount),
      type: 'topup',
      idempotencyKey,
      description,
    });

    return res.status(201).json({ success: true, data: txn });
  } catch (err) {
    next(err);
  }
}

export async function bonus(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, assetTypeId, amount, description } = req.body;
    const idempotencyKey = extractIdempotencyKey(req);

    if (!userId || !assetTypeId || !amount) {
      return res.status(400).json({
        success: false,
        error: 'userId, assetTypeId and amount are required',
      });
    }

    const txn = await creditUserWallet({
      userId: Number(userId),
      assetTypeId: Number(assetTypeId),
      amount: Number(amount),
      type: 'bonus',
      idempotencyKey,
      description,
    });

    return res.status(201).json({ success: true, data: txn });
  } catch (err) {
    next(err);
  }
}

export async function spend(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, assetTypeId, amount, description } = req.body;
    const idempotencyKey = extractIdempotencyKey(req);

    if (!userId || !assetTypeId || !amount) {
      return res.status(400).json({
        success: false,
        error: 'userId, assetTypeId and amount are required',
      });
    }

    const txn = await spendCredits({
      userId: Number(userId),
      assetTypeId: Number(assetTypeId),
      amount: Number(amount),
      idempotencyKey,
      description,
    });

    return res.status(201).json({ success: true, data: txn });
  } catch (err) {
    next(err);
  }
}
