import { Router } from 'express';
import { catalogService } from './catalog.service';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const data = await catalogService.listStations();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/:code', async (req, res, next) => {
  try {
    const station = await catalogService.getStationByCode(String(req.params.code));
    res.json({ station });
  } catch (err) {
    next(err);
  }
});

export default router;
