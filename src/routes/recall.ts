import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { Role } from '../types';
import { invalidate, issueRecall } from '../controllers/recallController';

const router = Router();

// PUT /api/recall/invalidate — REGULATOR, MANUFACTURER
router.put(
  '/invalidate',
  authenticate,
  authorize(Role.REGULATOR, Role.MANUFACTURER),
  invalidate
);

// PUT /api/recall/batch — REGULATOR, MANUFACTURER
router.put(
  '/batch',
  authenticate,
  authorize(Role.REGULATOR, Role.MANUFACTURER),
  issueRecall
);

export default router;
