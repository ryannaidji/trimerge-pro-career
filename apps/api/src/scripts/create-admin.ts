// Create (or promote) an administrator account. Admins cannot self-register.
// Usage:
//   local:  ADMIN_EMAIL=you@x.com ADMIN_PASSWORD='...' npm run create-admin
//   Docker: docker compose exec -e ADMIN_EMAIL=you@x.com -e ADMIN_PASSWORD='...' api node dist/scripts/create-admin.js
// Author: Ryan Naidji
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { env } from '../config/env';
import { closeDatabase, connectDatabase, db } from '../db/client';
import { users } from '../db/schema';
import { findUserByEmail } from '../modules/users/user.queries';

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required');
  }
  if (password.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  }

  await connectDatabase(env.DATABASE_URL);
  const passwordHash = await bcrypt.hash(password, Number(env.BCRYPT_ROUNDS));

  const promoted = {
    passwordHash,
    accountType: 'ADMIN' as const,
    isVerified: true,
    status: 'ACTIVE' as const,
    onboardingCompleted: true,
  };

  // Promote the existing account, or create one (the name is only set for a new account)
  const existing = await findUserByEmail(email);
  const [user] = existing
    ? await db.update(users).set(promoted).where(eq(users.id, existing.id)).returning()
    : await db.insert(users).values({ email, firstName: 'Platform', lastName: 'Admin', ...promoted }).returning();

  console.log(`Admin account ready: ${user!.email}`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
