import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { config } from './config';
import { openApiDocument } from './docs/openapi';

// Route imports
import authRoutes from './routes/auth';
import medicineRoutes from './routes/medicine';
import custodyRoutes from './routes/custody';
import telemetryRoutes from './routes/telemetry';
import recallRoutes from './routes/recall';
import queryRoutes from './routes/query';
import gatewayRoutes from './routes/gateway';

const app = express();

// ── Security Middleware ──

// H1 — Helmet sets secure HTTP headers
app.use(helmet());

// C1 — Restrict CORS to allowed origins
app.use(cors({
  origin: config.allowedOrigins,
  credentials: true,
}));

// H2 — Sanitize MongoDB operator injection ($ and .)
app.use(mongoSanitize());

// H8 — Limit JSON body size to 1 MB
app.use(express.json({ limit: '1mb' }));

// C3 — Rate limiting (disabled in test to avoid flaky test failures)
const isTest = config.nodeEnv === 'test';

if (!isTest) {
  const generalLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later' },
  });
  app.use(generalLimiter);
}

// C3 / M2 — Auth rate limiter: 15 req/min per IP
const authLimiter = isTest
  ? ((_req: any, _res: any, next: any) => next())
  : rateLimit({
      windowMs: 60 * 1000,
      max: 15,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many authentication attempts, please try again later' },
    });

// C3 — Telemetry rate limiter: 300 req/min per IP (higher for IoT)
const telemetryLimiter = isTest
  ? ((_req: any, _res: any, next: any) => next())
  : rateLimit({
      windowMs: 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many telemetry requests, please try again later' },
    });

// ── Health Check ──
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Runtime-generated OpenAPI documentation
app.get('/api/docs.json', (_req, res) => {
  res.json(openApiDocument);
});
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

// ── API Routes ──
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/medicine', medicineRoutes);
app.use('/api/custody', custodyRoutes);
app.use('/api/telemetry', telemetryLimiter, telemetryRoutes);
app.use('/api/recall', recallRoutes);
app.use('/api/query', queryRoutes);
app.use('/api/gateways', gatewayRoutes);

// ── 404 Handler ──
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ── Error Handler ──
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

export default app;
