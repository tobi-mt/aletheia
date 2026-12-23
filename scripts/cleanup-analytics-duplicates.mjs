import pg from "pg";

// Removes client-side duplicates of signed-in action events that the server routes already record.
// A client row is only selected when an equivalent server row (same user/event, no metadata.source,
// no session id) exists within 10 seconds. Dry-run by default; --apply backs up rows first.
const CANDIDATES_SQL = `
  SELECT a.id
  FROM analytics_events a
  WHERE a.event_name IN ('decision_created', 'journal_entry_created')
    AND a.user_id IS NOT NULL
    AND (a.metadata ? 'source')
    AND a.session_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM analytics_events b
      WHERE b.event_name = a.event_name
        AND b.user_id = a.user_id
        AND b.id <> a.id
        AND NOT (b.metadata ? 'source')
        AND b.session_id IS NULL
        AND abs(extract(epoch FROM (b.created_at - a.created_at))) < 10
    )
`;

const COLUMNS = [
  "id",
  "user_id",
  "anon_id",
  "session_id",
  "event_name",
  "path",
  "referrer",
  "source",
  "metadata",
  "user_agent",
  "created_at",
];

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const revert = args.has("--revert");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}
if (apply && revert) {
  console.error("Choose either --apply or --revert, not both.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  if (revert) {
    const result = await client.query(`
      INSERT INTO analytics_events (${COLUMNS.join(", ")})
      SELECT ${COLUMNS.join(", ")}
      FROM analytics_events_dedupe_backup
      ON CONFLICT (id) DO NOTHING
    `);
    console.log(JSON.stringify({ mode: "revert", restored: result.rowCount }, null, 2));
  } else {
    const summary = await client.query(`
      WITH candidates AS (${CANDIDATES_SQL})
      SELECT a.event_name,
             count(*)::int AS rows,
             min(a.created_at)::text AS first_created_at,
             max(a.created_at)::text AS last_created_at
      FROM analytics_events a
      JOIN candidates c ON c.id = a.id
      GROUP BY a.event_name
      ORDER BY a.event_name
    `);
    const total = summary.rows.reduce((sum, row) => sum + Number(row.rows), 0);
    const sample = await client.query(`
      WITH candidates AS (${CANDIDATES_SQL})
      SELECT a.event_name, a.created_at::text, a.metadata->>'source' AS client_source
      FROM analytics_events a
      JOIN candidates c ON c.id = a.id
      ORDER BY a.created_at DESC
      LIMIT 5
    `);

    if (!apply) {
      console.log(JSON.stringify({
        mode: "dry-run",
        total_rows_to_delete: total,
        by_event: summary.rows,
        newest_sample: sample.rows,
        hint: "Re-run with --apply to back up and delete these duplicate client rows.",
      }, null, 2));
    } else {
      await client.query("BEGIN");
      await client.query(`
        CREATE TABLE IF NOT EXISTS analytics_events_dedupe_backup (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          anon_id TEXT,
          session_id TEXT,
          event_name TEXT,
          path TEXT,
          referrer TEXT,
          source TEXT,
          metadata JSONB,
          user_agent TEXT,
          created_at TIMESTAMPTZ
        )
      `);
      const backup = await client.query(`
        WITH candidates AS (${CANDIDATES_SQL})
        INSERT INTO analytics_events_dedupe_backup (${COLUMNS.join(", ")})
        SELECT ${COLUMNS.map((column) => `a.${column}`).join(", ")}
        FROM analytics_events a
        JOIN candidates c ON c.id = a.id
        ON CONFLICT (id) DO NOTHING
      `);
      const deleted = await client.query(`
        WITH candidates AS (${CANDIDATES_SQL})
        DELETE FROM analytics_events a
        USING candidates c
        WHERE a.id = c.id
        RETURNING a.id
      `);
      const remaining = await client.query(`
        WITH candidates AS (${CANDIDATES_SQL})
        SELECT count(*)::int AS rows FROM candidates
      `);
      if (Number(remaining.rows[0]?.rows ?? 0) !== 0) {
        throw new Error(`Expected 0 duplicate candidates after delete, found ${remaining.rows[0]?.rows}`);
      }
      await client.query("COMMIT");
      console.log(JSON.stringify({
        mode: "apply",
        backed_up: backup.rowCount,
        deleted: deleted.rowCount,
        remaining_candidates: Number(remaining.rows[0]?.rows ?? 0),
      }, null, 2));
    }
  }
} catch (error) {
  if (apply) {
    await client.query("ROLLBACK").catch(() => undefined);
  }
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end();
}
