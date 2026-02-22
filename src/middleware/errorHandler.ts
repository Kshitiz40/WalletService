import { NextFunction, Request, Response } from 'express';

// catches anything thrown in controllers so we don't need try/catch everywhere
export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction) {
  console.error('[ERROR]', err.message);

  // known business logic errors get a 400
  const clientErrors = [
    'Insufficient balance',
    'Amount must be a positive number',
    'Wallet not found',
    'No system wallet found',
    'System user not found',
  ];

  const isClientError = clientErrors.some((msg) => err.message?.startsWith(msg));

  if (isClientError) {
    return res.status(400).json({ success: false, error: err.message });
  }

  // sequelize validation errors
  if (err.name === 'SequelizeValidationError') {
    return res.status(400).json({ success: false, error: err.message });
  }

  // default
  return res.status(500).json({ success: false, error: 'Something went wrong on our end' });
}
