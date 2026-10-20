import mongoose from 'mongoose';
import Redis from 'ioredis';
import { readEnvironment } from './config/environment.js';
import { createApp } from './app.js';
import { User } from './models/user.js';
import { EmergencyRequest } from './models/emergency-request.js';
import { createOtpService } from './services/otp-service.js';
import { createAuthService } from './services/auth-service.js';
import { createRequestService } from './services/request-service.js';

const env = readEnvironment();
const redis = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
redis.on('error', (error) => console.error('Redis error:', error.message));
await Promise.all([mongoose.connect(env.MONGO_URI), redis.connect()]);
await User.init();
const otpService = createOtpService({ redis, secret: env.JWT_SECRET });
const app = createApp({
  authService: createAuthService({ otpService, users: User, secret: env.JWT_SECRET }),
  requestService: createRequestService({ requests: EmergencyRequest }),
  jwtSecret: env.JWT_SECRET,
  clientOrigin: env.CLIENT_ORIGIN,
  showDebugOtp: env.NODE_ENV === 'development',
  checkHealth: async () => ({ mongodb: mongoose.connection.readyState === 1, redis: await redis.ping() === 'PONG' }),
});
const server = app.listen(env.PORT, env.HOST, () => console.log(`API listening on ${env.HOST}:${env.PORT} (${env.NODE_ENV})`));
let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close(async () => { await Promise.allSettled([mongoose.disconnect(), redis.quit()]); process.exit(0); });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
