// Server entrypoint
import { env } from './config/env';
import { connectDatabase } from './db/client';
import app from './app';
import { backfillJobCoordinates } from './modules/jobs/job.service';

async function startServer() {
  try {
    // Connects to PostgreSQL and applies pending schema migrations (apps/api/drizzle)
    await connectDatabase(env.DATABASE_URL);
    // Jobs saved before the distance filter get their coordinates once (docs/job-search-filters.md)
    backfillJobCoordinates()
      .then((n) => n && console.log(`Located ${n} job(s) for the distance filter`))
      .catch((err) => console.error('Job location backfill failed:', err));
    app.listen(env.PORT, () => {
      console.log(`🚀 API running on port ${env.PORT} [${env.NODE_ENV}]`);
    });
  } catch (err) {
    console.error('❌ Startup error:', err);
    process.exit(1);
  }
}

startServer();
