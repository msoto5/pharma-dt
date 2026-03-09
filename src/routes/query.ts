import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { queryProvenance } from '../controllers/queryController';

const router = Router();

// GET /api/query/provenance/:productID — ANY authenticated role
router.get('/provenance/:productID', authenticate, queryProvenance);

export default router;
