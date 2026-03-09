import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { Role } from '../types';
import { initMedicine } from '../controllers/medicineController';

const router = Router();

// POST /api/medicine/init — MANUFACTURER only
router.post('/init', authenticate, authorize(Role.MANUFACTURER), initMedicine);

export default router;
