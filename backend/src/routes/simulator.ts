import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, requireOperations } from '../middleware/auth';
import { requireIntParam } from '../middleware/validateParams';
import { trainSimulator } from '../services/trainSimulator';

const router = Router();

const startBodySchema = z
  .object({
    speedMultiplier: z.number().int().min(1).max(600).optional(),
  })
  .optional()
  .default({});

router.get('/status/:scheduleId', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const snap = await trainSimulator.getSnapshot(scheduleId);
    if (!snap) {
      res.status(404).json({ error: 'Simulation not found for schedule' });
      return;
    }

    const eventsRes = await query(
      `SELECT id, event_type, payload, triggered_by, created_at
       FROM simulation_events
       WHERE schedule_id = $1
       ORDER BY created_at DESC LIMIT 20`,
      [scheduleId]
    );

    res.json({
      simulation: snap,
      recentEvents: eventsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:scheduleId/start', requireAuth, requireOperations, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const body = startBodySchema.parse(req.body);
    const simulation = await trainSimulator.startSimulation(scheduleId, body.speedMultiplier);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/:scheduleId/pause', requireAuth, requireOperations, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.pauseSimulation(scheduleId);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/:scheduleId/reset', requireAuth, requireOperations, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.resetSimulation(scheduleId);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/:scheduleId/speed', requireAuth, requireOperations, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const { speedMultiplier } = z
      .object({ speedMultiplier: z.number().int().min(1).max(600) })
      .parse(req.body);
    const simulation = await trainSimulator.setSpeedMultiplier(scheduleId, speedMultiplier);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/:scheduleId/open-boarding', requireAuth, requireOperations, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.openBoarding(scheduleId, 'OPS_OR_DEMO');
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/:scheduleId/delay', requireAuth, requireOperations, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const body = z
      .object({
        delayMinutes: z.number().int().min(1).max(180),
        reason: z.string().trim().max(180).optional(),
      })
      .parse(req.body);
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
});

router.post('/:scheduleId/platform-change', requireAuth, requireOperations, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const body = z
      .object({
        newPlatform: z.number().int().min(1).max(6),
        newGate: z.string().trim().max(20).optional(),
      })
      .parse(req.body);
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
});

router.post('/:scheduleId/advance', requireAuth, requireOperations, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const { deltaSimMinutes } = z
      .object({ deltaSimMinutes: z.number().min(0.1).max(300) })
      .parse(req.body);
    const simulation = await trainSimulator.advanceSimulation(scheduleId, deltaSimMinutes);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

export default router;
