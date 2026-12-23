import pg from "pg";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required for the analytics quality audit.");
  process.exitCode = 1;
} else {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query(`
      WITH checks AS (
        SELECT 'ambiguous_anonymous_devices' AS check_name, 'warning' AS severity, COUNT(*)::bigint AS affected
        FROM (
          SELECT anon_id
          FROM analytics_events
          WHERE anon_id IS NOT NULL AND user_id IS NOT NULL
          GROUP BY anon_id
          HAVING COUNT(DISTINCT user_id) > 1
        ) ambiguous
        UNION ALL
        SELECT 'future_events', 'critical', COUNT(*) FROM analytics_events WHERE created_at > now() + interval '5 minutes'
        UNION ALL
        SELECT 'blank_event_names', 'critical', COUNT(*) FROM analytics_events WHERE trim(event_name) = ''
        UNION ALL
        SELECT 'orphan_user_links', 'critical', COUNT(*)
        FROM analytics_events events
        LEFT JOIN users ON users.id = events.user_id
        WHERE events.user_id IS NOT NULL AND users.id IS NULL
        UNION ALL
        SELECT 'events_without_any_identity', 'warning', COUNT(*)
        FROM analytics_events
        WHERE user_id IS NULL AND anon_id IS NULL AND session_id IS NULL AND COALESCE(source, '') <> 'cron'
        UNION ALL
        SELECT 'emulator_user_agent_events', 'warning', COUNT(*)
        FROM analytics_events
        WHERE user_agent ~* 'sdk_gphone|emulator|generic_x86|android sdk built'
        UNION ALL
        SELECT 'untagged_traffic_events', 'warning', COUNT(*)
        FROM analytics_events
        WHERE metadata->>'traffic_source' IS NULL AND COALESCE(source, '') <> 'cron'
        UNION ALL
        SELECT 'duplicate_signed_in_action_events', 'warning', COUNT(*) / 2
        FROM analytics_events a
        JOIN analytics_events b
          ON b.event_name = a.event_name
         AND b.user_id = a.user_id
         AND b.id <> a.id
         AND abs(extract(epoch FROM (b.created_at - a.created_at))) < 5
        WHERE a.event_name IN ('decision_created', 'journal_entry_created')
          AND a.user_id IS NOT NULL
          AND (a.metadata ? 'source') <> (b.metadata ? 'source')
      )
      SELECT check_name, severity, affected::int
      FROM checks
      ORDER BY severity, check_name
    `);
    console.log(JSON.stringify({ checkedAt: new Date().toISOString(), checks: rows }, null, 2));
    if (rows.some((row) => row.severity === "critical" && Number(row.affected) > 0)) process.exitCode = 1;
  } finally {
    await client.end();
  }
}
