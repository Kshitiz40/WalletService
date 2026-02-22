import express from 'express';
import walletRoutes from './routes/walletRoutes';
import transactionRoutes from './routes/transactionRoutes';
import { errorHandler } from './middleware/errorHandler';

const app = express();

app.use(express.json());

// simple health check so Render knows the service is up
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/wallet', walletRoutes);
app.use('/api/transactions', transactionRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// global error handler - must be last
app.use(errorHandler);

export default app;
