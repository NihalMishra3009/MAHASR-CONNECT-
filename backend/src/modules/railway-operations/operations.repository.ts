import { query } from '../../db/pool';

export class OperationsRepository {
  async fetchOverviewRows() {
    const [trainsRes, bookingsStatsRes, platformsSummaryRes, eventsRes] = await Promise.all([
      query<{
        schedule_id: number;
        train_id: number;
        train_number: string;
        train_name: string;
        service_type: string;
        direction: string;
        departure_time_ist: string;
        arrival_time_ist: string;
        duration_minutes: number;
        origin_code: string;
        origin_name: string;
        dest_code: string;
        dest_name: string;
        origin_platform: number;
        origin_gate: string;
        is_running: boolean;
        speed_multiplier: number;
        progress_ratio: string;
        current_km: string;
        current_speed_kmh: number;
        current_station_code: string | null;
        next_station_code: string | null;
        eta_next_station_min: string;
        eta_destination_min: string;
        delay_minutes: number;
        active_platform: number;
        boarding_status: string;
        phase: string;
        sim_updated_at: Date;
      }>(
        `SELECT
           s.id as schedule_id, t.id as train_id, t.train_number, t.train_name, t.service_type, t.direction,
           s.departure_time_ist, s.arrival_time_ist, s.duration_minutes,
           r.origin_station_code as origin_code, orig.name as origin_name,
           r.destination_station_code as dest_code, dest.name as dest_name,
           ts_orig.default_platform as origin_platform, ts_orig.default_gate as origin_gate,
           ss.is_running, ss.speed_multiplier, ss.progress_ratio, ss.current_km, ss.current_speed_kmh,
           ss.current_station_code, ss.next_station_code, ss.eta_next_station_min, ss.eta_destination_min,
           ss.delay_minutes, ss.active_platform, ss.boarding_status, ss.phase, ss.updated_at as sim_updated_at
         FROM schedules s
         JOIN trains t ON t.id = s.train_id
         JOIN routes r ON r.id = t.route_id
         JOIN stations orig ON orig.code = r.origin_station_code
         JOIN stations dest ON dest.code = r.destination_station_code
         LEFT JOIN train_stops ts_orig ON ts_orig.schedule_id = s.id AND ts_orig.station_id = orig.id
         LEFT JOIN simulation_states ss ON ss.schedule_id = s.id
         ORDER BY s.departure_time_ist ASC`
      ),
      query<{
        total_bookings: string;
        active_bookings: string;
        completed_bookings: string;
        onboard_bookings: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE journey_state != 'CANCELLED') as total_bookings,
           COUNT(*) FILTER (WHERE journey_state NOT IN ('COMPLETED', 'CANCELLED')) as active_bookings,
           COUNT(*) FILTER (WHERE journey_state = 'COMPLETED') as completed_bookings,
           COUNT(*) FILTER (WHERE journey_state IN ('ONBOARD', 'ARRIVING')) as onboard_bookings
         FROM bookings`
      ),
      query<{ total_platforms: string; occupied_platforms: string }>(
        `SELECT
           COUNT(*) as total_platforms,
           COUNT(*) FILTER (
             WHERE EXISTS (
               SELECT 1 FROM train_stops ts
               JOIN simulation_states ss ON ss.schedule_id = ts.schedule_id
               WHERE ts.station_id = p.station_id
                 AND ts.default_platform = p.platform_number
                 AND ss.phase IN ('BOARDING', 'EN_ROUTE', 'APPROACHING')
             )
           ) as occupied_platforms
         FROM platforms p`
      ),
      query(
        `SELECT se.id, se.schedule_id, se.train_id, t.train_number, t.train_name,
                se.event_type, se.payload, se.triggered_by, se.created_at
         FROM simulation_events se
         JOIN trains t ON t.id = se.train_id
         ORDER BY se.created_at DESC
         LIMIT 25`
      ),
    ]);
    return { trainsRes, bookingsStatsRes, platformsSummaryRes, eventsRes };
  }

  async fetchTrainsSummaryRows() {
    const res = await query(
      `SELECT
         s.id as schedule_id, t.id as train_id, t.train_number, t.train_name, t.service_type,
         t.direction, t.total_coaches, t.max_speed_kmh,
         s.departure_time_ist, s.arrival_time_ist, s.duration_minutes,
         r.origin_station_code as origin_code, orig.name as origin_name,
         r.destination_station_code as dest_code, dest.name as dest_name,
         ts_orig.default_platform as origin_platform, ts_orig.default_gate as origin_gate,
         ss.is_running, ss.speed_multiplier, ss.elapsed_sim_minutes, ss.progress_ratio,
         ss.current_km, ss.current_speed_kmh, ss.current_station_code, ss.next_station_code,
         ss.eta_next_station_min, ss.eta_destination_min, ss.delay_minutes,
         ss.active_platform, ss.boarding_status, ss.phase, ss.updated_at as sim_updated_at,
         (SELECT COUNT(*) FROM bookings b WHERE b.schedule_id = s.id AND b.journey_state != 'CANCELLED') as booking_count,
         (SELECT COUNT(*) FROM train_stops ts WHERE ts.schedule_id = s.id) as stops_count
       FROM schedules s
       JOIN trains t ON t.id = s.train_id
       JOIN routes r ON r.id = t.route_id
       JOIN stations orig ON orig.code = r.origin_station_code
       JOIN stations dest ON dest.code = r.destination_station_code
       LEFT JOIN train_stops ts_orig ON ts_orig.schedule_id = s.id AND ts_orig.station_id = orig.id
       LEFT JOIN simulation_states ss ON ss.schedule_id = s.id
       ORDER BY s.departure_time_ist ASC`
    );
    return res.rows;
  }

  async fetchScheduleDetail(scheduleId: number) {
    const schedRes = await query(
      `SELECT s.*, t.train_number, t.train_name, t.service_type, t.direction, t.max_speed_kmh, t.total_coaches,
              r.name as route_name, r.total_distance_km, r.origin_station_code, r.destination_station_code
       FROM schedules s
       JOIN trains t ON t.id = s.train_id
       JOIN routes r ON r.id = t.route_id
       WHERE s.id = $1`,
      [scheduleId]
    );
    if (schedRes.rowCount === 0) return null;
    const s = schedRes.rows[0];

    const [stopsRes, coachesRes, bookingStatsRes, eventsRes] = await Promise.all([
      query(
        `SELECT ts.stop_sequence, st.id as station_id, st.code, st.name, st.short_name, st.city,
                st.is_underground, ts.scheduled_arrival, ts.scheduled_departure,
                ts.arrival_offset_min, ts.departure_offset_min, ts.default_platform, ts.default_gate,
                ts.halt_minutes, ts.distance_km
         FROM train_stops ts
         JOIN stations st ON st.id = ts.station_id
         WHERE ts.schedule_id = $1
         ORDER BY ts.stop_sequence ASC`,
        [scheduleId]
      ),
      query(
        `SELECT c.id, c.coach_code, c.coach_class, c.seat_count, c.layout_type, c.position_index,
                COUNT(p.id) FILTER (WHERE b.id IS NOT NULL AND b.journey_state != 'CANCELLED') as occupied_count
         FROM coaches c
         LEFT JOIN seats se ON se.coach_id = c.id
         LEFT JOIN passengers p ON p.seat_id = se.id
         LEFT JOIN bookings b ON b.id = p.booking_id AND b.schedule_id = $2
         WHERE c.train_id = $1
         GROUP BY c.id
         ORDER BY c.position_index ASC`,
        [s.train_id, scheduleId]
      ),
      query(
        `SELECT journey_state, COUNT(*) as cnt
         FROM bookings WHERE schedule_id = $1
         GROUP BY journey_state`,
        [scheduleId]
      ),
      query(
        `SELECT id, event_type, payload, triggered_by, created_at
         FROM simulation_events
         WHERE schedule_id = $1
         ORDER BY created_at DESC LIMIT 20`,
        [scheduleId]
      ),
    ]);

    return {
      schedule: s,
      stops: stopsRes.rows,
      coaches: coachesRes.rows,
      bookingStats: bookingStatsRes.rows,
      events: eventsRes.rows,
    };
  }

  async fetchEvents(scheduleId: number | null, eventType: string) {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (scheduleId !== null) {
      params.push(scheduleId);
      clauses.push(`se.schedule_id = $${params.length}`);
    }
    if (eventType && eventType !== 'ALL') {
      params.push(eventType);
      clauses.push(`se.event_type = $${params.length}`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await query(
      `SELECT se.id, se.schedule_id, se.train_id, t.train_number, t.train_name,
              se.event_type, se.payload, se.triggered_by, se.created_at
       FROM simulation_events se
       JOIN trains t ON t.id = se.train_id
       ${where}
       ORDER BY se.created_at DESC
       LIMIT 100`,
      params
    );
    return res.rows;
  }

  async fetchAnalyticsAggregations() {
    return Promise.all([
      query<{ journey_state: string; count: string }>(
        `SELECT journey_state, COUNT(*) as count FROM bookings GROUP BY journey_state`
      ),
      query<{ total_records: string; non_cancelled_count: string; total_revenue_inr: string }>(
        `SELECT
           COUNT(*) as total_records,
           COUNT(*) FILTER (WHERE journey_state != 'CANCELLED') as non_cancelled_count,
           COALESCE(SUM(total_fare_inr) FILTER (WHERE journey_state != 'CANCELLED'), 0) as total_revenue_inr
         FROM bookings`
      ),
      query<{ event_type: string; count: string }>(
        `SELECT event_type, COUNT(*) as count FROM simulation_events GROUP BY event_type`
      ),
    ]);
  }
}

export const operationsRepository = new OperationsRepository();
