import mongoose from 'mongoose';
import { config } from './config.js';
import { connectDatabase, seedCatalog } from './db.js';
try {
  await connectDatabase(config.mongoUri);
  console.log('Catalog ready:', await seedCatalog(), 'books. Existing data preserved.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
