import { Router } from 'express';
import { query } from '../db/pool';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id, code, name, short_name, city, state, sequence_order, km_from_mumbai,
              is_underground, latitude, longitude, platform_count, default_boarding_gate_prefix,
              tagline, parking_info, taxi_info, facilities, accessibility_notes
       FROM stations
       ORDER BY sequence_order ASC`
    );

    const stations = result.rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      shortName: r.short_name,
      city: r.city,
      state: r.state,
      sequenceOrder: r.sequence_order,
      kmFromMumbai: Number(r.km_from_mumbai),
      isUnderground: r.is_underground,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      platformCount: r.platform_count,
      defaultBoardingGatePrefix: r.default_boarding_gate_prefix,
      tagline: r.tagline,
      parkingInfo: r.parking_info,
      taxiInfo: r.taxi_info,
      facilities: r.facilities,
      accessibilityNotes: r.accessibility_notes,
    }));

    res.json({
      corridor: 'Mumbai–Ahmedabad High-Speed Rail (MAHSR)',
      totalDistanceKm: 508.2,
      stationCount: stations.length,
      stations,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:code', async (req, res, next) => {
  try {
    const code = req.params.code.toUpperCase();
    const result = await query(
      `SELECT id, code, name, short_name, city, state, sequence_order, km_from_mumbai,
              is_underground, latitude, longitude, platform_count, default_boarding_gate_prefix,
              tagline, parking_info, taxi_info, facilities, accessibility_notes
       FROM stations WHERE code = $1`,
      [code]
    );
    if (result.rowCount === 0) {
      res.status(404).json({ error: `Station ${code} not found on MAHSR corridor` });
      return;
    }
    const r = result.rows[0];
    const platformsRes = await query(
      `SELECT platform_number, boarding_gate, status
       FROM platforms WHERE station_id = $1 ORDER BY platform_number ASC`,
      [r.id]
    );
    res.json({
      station: {
        id: r.id,
        code: r.code,
        name: r.name,
        shortName: r.short_name,
        city: r.city,
        state: r.state,
        sequenceOrder: r.sequence_order,
        kmFromMumbai: Number(r.km_from_mumbai),
        isUnderground: r.is_underground,
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        platformCount: r.platform_count,
        defaultBoardingGatePrefix: r.default_boarding_gate_prefix,
        tagline: r.tagline,
        parkingInfo: r.parking_info,
        taxiInfo: r.taxi_info,
        facilities: r.facilities,
        accessibilityNotes: r.accessibility_notes,
        platforms: platformsRes.rows.map((p) => ({
          platformNumber: p.platform_number,
          boardingGate: p.boarding_gate,
          status: p.status,
        })),
        prototypeNotice:
          'Illustrative station layout prototype for PRAVAHA on the MAHSR corridor. Not an official NHSRCL as-built architectural plan.',
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
