import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { Role } from '../types';
import {
  registerGateway,
  activateGateway,
  suspendGateway,
  revokeGateway,
  rotateGatewayKey,
  listGateways,
  getGateway,
} from '../controllers/gatewayController';

const router = Router();

// POST /api/gateways/register — MANUFACTURER, LOGISTICS
router.post('/register', authenticate, authorize(Role.MANUFACTURER, Role.LOGISTICS), registerGateway);

// PUT /api/gateways/activate — MANUFACTURER, LOGISTICS
router.put('/activate', authenticate, authorize(Role.MANUFACTURER, Role.LOGISTICS), activateGateway);

// PUT /api/gateways/suspend — MANUFACTURER, LOGISTICS, REGULATOR
router.put('/suspend', authenticate, authorize(Role.MANUFACTURER, Role.LOGISTICS, Role.REGULATOR), suspendGateway);

// PUT /api/gateways/revoke — MANUFACTURER, LOGISTICS, REGULATOR
router.put('/revoke', authenticate, authorize(Role.MANUFACTURER, Role.LOGISTICS, Role.REGULATOR), revokeGateway);

// PUT /api/gateways/rotate-key — MANUFACTURER, LOGISTICS
router.put('/rotate-key', authenticate, authorize(Role.MANUFACTURER, Role.LOGISTICS), rotateGatewayKey);

// GET /api/gateways — MANUFACTURER, LOGISTICS, REGULATOR
router.get('/', authenticate, authorize(Role.MANUFACTURER, Role.LOGISTICS, Role.REGULATOR), listGateways);

// GET /api/gateways/:deviceID — MANUFACTURER, LOGISTICS, REGULATOR
router.get('/:deviceID', authenticate, authorize(Role.MANUFACTURER, Role.LOGISTICS, Role.REGULATOR), getGateway);

export default router;
