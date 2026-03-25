import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { Role } from '../types';
import {
  transferCustody,
  receiveAtPharmacy,
  deliverToPatient,
  getCustodyByProduct,
  dispenseProduct,
} from '../controllers/custodyController';

const router = Router();

// PUT /api/custody/transfer — MANUFACTURER, LOGISTICS
router.put(
  '/transfer',
  authenticate,
  authorize(Role.MANUFACTURER, Role.LOGISTICS),
  transferCustody
);

// PUT /api/custody/receive-at-pharmacy — PHARMACY
router.put(
  '/receive-at-pharmacy',
  authenticate,
  authorize(Role.PHARMACY),
  receiveAtPharmacy
);

// PUT /api/custody/deliver-to-patient — PHARMACY
router.put(
  '/deliver-to-patient',
  authenticate,
  authorize(Role.PHARMACY),
  deliverToPatient
);

// POST /api/custody/dispense — PHARMACY
router.post(
  '/dispense',
  authenticate,
  authorize(Role.PHARMACY),
  dispenseProduct
);

// GET /api/custody/:productID — any authenticated role
router.get(
  '/:productID',
  getCustodyByProduct
);

export default router;
