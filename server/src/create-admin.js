import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { config } from './config.js';
import { connectDatabase, seedCatalog } from './db.js';
import { createMember } from './commerce/auth.js';
import { User } from './commerce/models.js';
const index = process.argv.indexOf('--email');
const email = (
  index >= 0 ? process.argv[index + 1] : process.env.ADMIN_EMAIL || 'admin@chapterhouse.test'
).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Supply a valid --email address.');
try {
  await connectDatabase(config.mongoUri);
  await seedCatalog();
  if (await User.exists({ email }))
    throw new Error(
      'This account already exists. No role/password changes were made. Use a new admin email or an existing administrator.',
    );
  const password = process.env.ADMIN_PASSWORD || randomBytes(18).toString('base64url');
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must contain at least 12 characters.');
  await createMember({ name: 'Store Administrator', email, password, role: 'admin' });
  console.log(
    'Local DEMO administrator created. Save this password privately; it will not be printed again.\nEmail: ' +
      email +
      '\nPassword: ' +
      password +
      '\nSign in using the Account button. No credentials are included in the ZIP.',
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
