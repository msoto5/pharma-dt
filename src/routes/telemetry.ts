import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { Role } from '../types';
import { updateTelemetry } from '../controllers/telemetryController';

const router = Router();

// PUT /api/telemetry/update — MANUFACTURER, LOGISTICS
router.put(
  '/update',
  authenticate,
  authorize(Role.MANUFACTURER, Role.LOGISTICS),
  updateTelemetry
);

export default router;
