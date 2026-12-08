import http from 'http';
import { createApp } from './app';
import { assertSecureProductionConfig, env } from './config/env';
import { pool } from './db/pool';
import { runMigrations } from './db/migrate';
import { seedDatabase } from './db/seed';
import { initSocketServer } from './realtime/socketServer';
import { trainSimulator } from './modules/virtual-railway-engine';

async function bootstrap() {
  assertSecureProductionConfig();
  await runMigrations();
  await seedDatabase();

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);
  trainSimulator.startLoop();

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`[MAHSR Backend] Listening on http://0.0.0.0:${env.port}`);
    console.log(`[MAHSR Backend] API docs available at http://localhost:${env.port}/api/docs`);
  });

  const shutdown = async () => {
    console.log('[MAHSR Backend] Shutting down gracefully...');
    trainSimulator.stopLoop();
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[MAHSR Backend] Fatal startup error:', err);
  process.exit(1);
});
