import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { pool } from './db/pool';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth';
import bookingsRoutes from './routes/bookings';
import docsRoutes from './routes/docs';
import notificationsRoutes from './routes/notifications';
import operationsRoutes from './routes/operations';
import simulatorRoutes from './routes/simulator';
import stationsRoutes from './routes/stations';
import ticketsRoutes from './routes/tickets';
import trainsRoutes from './routes/trains';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({
        status: 'ok',
        service: 'mahsr-connect-backend',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: 'mahsr-connect-backend',
        database: 'disconnected',
      });
    }
  });

  app.use('/api/docs', docsRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/stations', stationsRoutes);
  app.use('/api/trains', trainsRoutes);
  app.use('/api/bookings', bookingsRoutes);
  app.use('/api/tickets', ticketsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/operations', operationsRoutes);
  app.use('/api/simulator', simulatorRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  app.use(errorHandler);

  return app;
}
