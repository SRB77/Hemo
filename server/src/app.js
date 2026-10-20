import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createAuthenticate } from './middleware/authenticate.js';
import { errorHandler } from './middleware/error-handler.js';
import { createAuthRoutes } from './routes/auth-routes.js';
import { createRequestRoutes } from './routes/request-routes.js';

export function createApp({ authService, requestService, jwtSecret, clientOrigin, showDebugOtp, checkHealth }) {
  const app = express();
  const authenticate = createAuthenticate(jwtSecret);
  app.use(helmet());
  app.use(cors({ origin: clientOrigin }));
  app.use(express.json({ limit: '32kb' }));
  app.get('/api/health', async (_req, res) => {
    try {
      const dependencies = await checkHealth();
      const healthy = Object.values(dependencies).every(Boolean);
      res.status(healthy ? 200 : 503).json({ status: healthy ? 'HEALTHY' : 'DEGRADED', dependencies });
    } catch { res.status(503).json({ status: 'DEGRADED' }); }
  });
  app.use('/api/auth', createAuthRoutes({ authService, authenticate, showDebugOtp }));
  app.use('/api/requests', createRequestRoutes({ requestService, authenticate }));
  app.use((_req, res) => res.status(404).json({ success: false, error: 'Not found' }));
  app.use(errorHandler);
  return app;
}
