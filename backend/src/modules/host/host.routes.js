import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler, send } from '../../utils/http.js';
import {
  buildHostDashboard,
  claimPoolSession,
  getHostMeetings,
  getSessionsPool,
  setupSharedGoogleIntegration,
  updateAssignmentStatus,
} from './host.service.js';

const router = Router();

// Host dashboard view with assignments, stats, shared Google integration status and session pool
router.get(
  '/host/dashboard',
  requireAuth('HOST'),
  asyncHandler(async (req, res) => {
    send(res, await buildHostDashboard(req.user));
  }),
);

// Sessions pool view (common across all hosts)
router.get(
  '/host/pool',
  requireAuth('HOST'),
  asyncHandler(async (req, res) => {
    send(res, await getSessionsPool(req.user));
  }),
);

// Claim and join a session from the pool
router.post(
  '/host/pool/join',
  requireAuth('HOST'),
  asyncHandler(async (req, res) => {
    const { bookingId } = req.body;
    send(res, await claimPoolSession(req.user, bookingId));
  }),
);

// Update status of an assignment (e.g. JOINED, COMPLETED)
router.post(
  '/host/assignments/:id/status',
  requireAuth('HOST'),
  asyncHandler(async (req, res) => {
    const { status, notes } = req.body;
    send(res, await updateAssignmentStatus(req.user, req.params.id, { status, notes }));
  }),
);

// Alternative path matching generic pattern
router.post(
  '/host/assignment',
  requireAuth('HOST'),
  asyncHandler(async (req, res) => {
    const { assignmentId, status, notes } = req.body;
    send(res, await updateAssignmentStatus(req.user, assignmentId, { status, notes }));
  }),
);

// Connect / setup shared Google Meet & Calendar integration by host
router.post(
  '/host/google/setup',
  requireAuth('HOST'),
  asyncHandler(async (req, res) => {
    send(res, await setupSharedGoogleIntegration(req.user, req.body));
  }),
);

router.get(
  '/host/meetings',
  requireAuth('HOST'),
  asyncHandler(async (req, res) => {
    send(res, await getHostMeetings(req.user.id));
  }),
);

export default router;
