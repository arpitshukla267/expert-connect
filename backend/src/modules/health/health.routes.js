import { Router } from 'express';
import { dbReady } from '../../config/db.js';

const router = Router();
router.get('/health', (_req, res) => res.json({ status: 'ok' })); // liveness: the process is up
router.get('/ready', (_req, res) => (dbReady() ? res.json({ status: 'ready' }) : res.status(503).json({ status: 'unavailable' }))); // readiness: DB reachable
export default router;
