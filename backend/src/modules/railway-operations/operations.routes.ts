import {
  announcementSchema,
  gateScanSchema,
  platformAssignSchema,
  simulatorAdvanceSchema,
  simulatorDelaySchema,
  simulatorSpeedSchema,
  simulatorStartSchema,
} from '@pravaha/contracts/schemas';
import { Router } from 'express';
import { requireAuth, requireOperations } from '../../middleware/auth';
import { requireIntParam, requireUuidParam } from '../../middleware/validateParams';
import { trainSimulator } from '../virtual-railway-engine';
import { announcementsService } from './announcements.service';
import { fleetService } from './fleet.service';
import { gateControlService } from './gateControl.service';
import { opsRegistryService } from './opsRegistry.service';
import { platformDispatchService } from './platformDispatch.service';

const router = Router();
router.use(requireAuth, requireOperations);

router.get('/overview', async (_req, res, next) => {
  try {
    const overview = await fleetService.getOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

router.get('/trains', async (_req, res, next) => {
  try {
    const trains = await fleetService.listTrains();
    res.json({ trains });
  } catch (err) {
    next(err);
  }
});

router.get('/trains/:scheduleId', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const train = await fleetService.getTrainDetail(scheduleId);
    if (!train) {
      res.status(404).json({ error: 'Train schedule not found' });
      return;
    }
    res.json({ train });
  } catch (err) {
    next(err);
  }
});

router.get('/platforms', async (req, res, next) => {
  try {
    const stationCode = typeof req.query.stationCode === 'string' ? req.query.stationCode : undefined;
    const data = await platformDispatchService.getPlatforms(stationCode);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/platforms/assign', async (req, res, next) => {
  try {
    const body = platformAssignSchema.parse(req.body);
    const result = await platformDispatchService.assignPlatform(body, req.user!.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/bookings', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawScheduleId = req.query.scheduleId !== undefined ? String(req.query.scheduleId).trim() : '';
    if (rawScheduleId && !/^[1-9]\d*$/.test(rawScheduleId)) {
      res.status(400).json({ error: 'Invalid scheduleId query parameter', code: 'INVALID_PARAMETER' });
      return;
    }
    const scheduleId = rawScheduleId ? parseInt(rawScheduleId, 10) : null;
    const originCode = typeof req.query.originCode === 'string' ? req.query.originCode.trim().toUpperCase() : '';
    const destinationCode =
      typeof req.query.destinationCode === 'string' ? req.query.destinationCode.trim().toUpperCase() : '';
    const journeyState =
      typeof req.query.journeyState === 'string' ? req.query.journeyState.trim().toUpperCase() : '';
    const boardingStatus =
      typeof req.query.boardingStatus === 'string' ? req.query.boardingStatus.trim().toUpperCase() : '';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(5, parseInt(String(req.query.limit || '20'), 10) || 20));
    const sortByKey = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'created_at';
    const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc';

    const data = await opsRegistryService.searchBookings({
      q,
      scheduleId,
      originCode,
      destinationCode,
      journeyState,
      boardingStatus,
      sortByKey,
      sortDir,
      page,
      limit,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/bookings/:id', requireUuidParam('id'), async (req, res, next) => {
  try {
    const booking = await opsRegistryService.getBookingDetail(String(req.params.id));
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

router.post('/gate/scan', async (req, res, next) => {
  try {
    const body = gateScanSchema.parse(req.body);
    const result = await gateControlService.scanGateTicket(body, req.user!.userId);
    res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.get('/announcements', async (_req, res, next) => {
  try {
    const announcements = await announcementsService.listAnnouncements();
    res.json({ announcements });
  } catch (err) {
    next(err);
  }
});

router.post('/announcements', async (req, res, next) => {
  try {
    const body = announcementSchema.parse(req.body);
    const announcement = await announcementsService.createAnnouncement(body, req.user!.userId);
    res.status(201).json({ announcement });
  } catch (err) {
    next(err);
  }
});

router.get('/analytics', async (_req, res, next) => {
  try {
    const analytics = await opsRegistryService.getAnalytics();
    res.json(analytics);
  } catch (err) {
    next(err);
  }
});

router.get('/events', async (req, res, next) => {
  try {
    const rawScheduleId = req.query.scheduleId !== undefined ? String(req.query.scheduleId).trim() : '';
    if (rawScheduleId && !/^[1-9]\d*$/.test(rawScheduleId)) {
      res.status(400).json({ error: 'Invalid scheduleId query parameter', code: 'INVALID_PARAMETER' });
      return;
    }
    const scheduleId = rawScheduleId ? parseInt(rawScheduleId, 10) : null;
    const eventType = typeof req.query.eventType === 'string' ? req.query.eventType.trim() : '';
    const events = await fleetService.listEvents(scheduleId, eventType);
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

// Role-protected Operations Simulator Endpoints
router.post('/simulator/:scheduleId/start', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const body = simulatorStartSchema.parse(req.body);
    const simulation = await trainSimulator.startSimulation(scheduleId, body.speedMultiplier);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/pause', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.pauseSimulation(scheduleId);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/reset', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.resetSimulation(scheduleId);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/speed', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const { speedMultiplier } = simulatorSpeedSchema.parse(req.body);
    const simulation = await trainSimulator.setSpeedMultiplier(scheduleId, speedMultiplier);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/open-boarding', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.openBoarding(scheduleId, `OPERATOR:${req.user!.userId}`);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/delay', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const body = simulatorDelaySchema.parse(req.body);
    const simulation = await trainSimulator.triggerDelay(
      scheduleId,
      body.delayMinutes,
      body.reason,
      `OPERATOR:${req.user!.userId}`
    );
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/advance', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const { deltaSimMinutes } = simulatorAdvanceSchema.parse(req.body);
    const simulation = await trainSimulator.advanceSimulation(scheduleId, deltaSimMinutes);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/trigger-approach', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const updated = await trainSimulator.triggerApproach(scheduleId);
    if (!updated) {
      res.status(404).json({ error: 'Schedule simulation not found' });
      return;
    }
    res.json({ simulation: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
