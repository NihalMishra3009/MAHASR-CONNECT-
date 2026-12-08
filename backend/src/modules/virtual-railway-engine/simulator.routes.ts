import {
  simulatorAdvanceSchema,
  simulatorDelaySchema,
  simulatorPlatformChangeSchema,
  simulatorSpeedSchema,
  simulatorStartSchema,
} from '@pravaha/contracts/schemas';
import { Router } from 'express';
import { requireAuth, requireOperations } from '../../middleware/auth';
import { requireIntParam } from '../../middleware/validateParams';
import { trainSimulator } from './trainSimulator';

const router = Router();

router.get('/status/:scheduleId', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const snap = await trainSimulator.getSnapshot(scheduleId);
    if (!snap) {
      res.status(404).json({ error: 'Simulation not found for schedule' });
      return;
    }

    const recentEvents = await trainSimulator.getRecentEvents(scheduleId, 20);

    res.json({
      simulation: snap,
      recentEvents,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:scheduleId/start',
  requireAuth,
  requireOperations,
  requireIntParam('scheduleId'),
  async (req, res, next) => {
    try {
      const scheduleId = parseInt(String(req.params.scheduleId), 10);
      const body = simulatorStartSchema.parse(req.body);
      const simulation = await trainSimulator.startSimulation(scheduleId, body.speedMultiplier);
      res.json({ simulation });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:scheduleId/pause',
  requireAuth,
  requireOperations,
  requireIntParam('scheduleId'),
  async (req, res, next) => {
    try {
      const scheduleId = parseInt(String(req.params.scheduleId), 10);
      const simulation = await trainSimulator.pauseSimulation(scheduleId);
      res.json({ simulation });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:scheduleId/reset',
  requireAuth,
  requireOperations,
  requireIntParam('scheduleId'),
  async (req, res, next) => {
    try {
      const scheduleId = parseInt(String(req.params.scheduleId), 10);
      const simulation = await trainSimulator.resetSimulation(scheduleId);
      res.json({ simulation });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:scheduleId/speed',
  requireAuth,
  requireOperations,
  requireIntParam('scheduleId'),
  async (req, res, next) => {
    try {
      const scheduleId = parseInt(String(req.params.scheduleId), 10);
      const { speedMultiplier } = simulatorSpeedSchema.parse(req.body);
      const simulation = await trainSimulator.setSpeedMultiplier(scheduleId, speedMultiplier);
      res.json({ simulation });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:scheduleId/open-boarding',
  requireAuth,
  requireOperations,
  requireIntParam('scheduleId'),
  async (req, res, next) => {
    try {
      const scheduleId = parseInt(String(req.params.scheduleId), 10);
      const simulation = await trainSimulator.openBoarding(scheduleId, 'OPS_OR_DEMO');
      res.json({ simulation });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:scheduleId/delay',
  requireAuth,
  requireOperations,
  requireIntParam('scheduleId'),
  async (req, res, next) => {
    try {
      const scheduleId = parseInt(String(req.params.scheduleId), 10);
      const body = simulatorDelaySchema.parse(req.body);
      const simulation = await trainSimulator.triggerDelay(
        scheduleId,
        body.delayMinutes,
        body.reason,
        'OPS_OR_DEMO'
      );
      res.json({ simulation });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:scheduleId/platform-change',
  requireAuth,
  requireOperations,
  requireIntParam('scheduleId'),
  async (req, res, next) => {
    try {
      const scheduleId = parseInt(String(req.params.scheduleId), 10);
      const body = simulatorPlatformChangeSchema.parse(req.body);
      const simulation = await trainSimulator.triggerPlatformChange(
        scheduleId,
        body.newPlatform,
        body.newGate,
        'OPS_OR_DEMO'
      );
      res.json({ simulation });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:scheduleId/advance',
  requireAuth,
  requireOperations,
  requireIntParam('scheduleId'),
  async (req, res, next) => {
    try {
      const scheduleId = parseInt(String(req.params.scheduleId), 10);
      const { deltaSimMinutes } = simulatorAdvanceSchema.parse(req.body);
      const simulation = await trainSimulator.advanceSimulation(scheduleId, deltaSimMinutes);
      res.json({ simulation });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
