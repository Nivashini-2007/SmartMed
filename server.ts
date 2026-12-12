import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import swaggerUi from 'swagger-ui-express';
import { initDatabase } from './server/db';
import { createApiRouter } from './server/routes';
import { openApiSpec } from './server/openapi';
import { runAllSchedulers } from './server/scheduler';

export async function createApp() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/v3/api-docs', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.use('/api', createApiRouter());

  return app;
}

async function startServer() {
  const app = await createApp();
  const port = Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SmartMed server listening on http://0.0.0.0:${port}`);
    const intervalMs = Math.max(15000, Number(process.env.SCHEDULER_INTERVAL_MS || 60000));
    runAllSchedulers().catch((err) => console.error('Initial scheduler tick error:', err));
    setInterval(() => {
      runAllSchedulers().catch((err) => console.error('Scheduler tick error:', err));
    }, intervalMs);
  });
}

if (process.env.VITEST !== 'true') {
  startServer().catch((err) => {
    console.error('Failed to start SmartMed server:', err);
    process.exit(1);
  });
}
