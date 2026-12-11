// Server entrypoint
import { env } from './config/env';
import { connectDatabase } from './db/client';
import app from './app';

async function startServer() {
  try {
    // Connects to PostgreSQL and applies pending schema migrations (apps/api/drizzle)
    await connectDatabase(env.DATABASE_URL);
    app.listen(env.PORT, () => {
      console.log(`🚀 API running on port ${env.PORT} [${env.NODE_ENV}]`);
    });
  } catch (err) {
    console.error('❌ Startup error:', err);
    process.exit(1);
  }
}

startServer();
