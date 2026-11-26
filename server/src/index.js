import mongoose from 'mongoose';
import { config } from './config.js';
import { connectDatabase, seedCatalog } from './db.js';
import { createApp } from './app.js';
let server;
try {
  await connectDatabase(config.mongoUri);
  const count = await seedCatalog();
  server = createApp().listen(config.port, config.host, () =>
    console.log(
      'Chapterhouse API + built website: http://' +
        config.host +
        ':' +
        config.port +
        ' | ' +
        count +
        ' books | ' +
        config.aiProvider +
        ' concierge | DEMO ONLY',
    ),
  );
  server.on('error', (error) => {
    console.error('Server failed:', error.message);
    mongoose.disconnect().finally(() => process.exit(1));
  });
} catch (error) {
  console.error(
    'Startup failed:',
    error.message,
    '\nStart MongoDB or configure MONGODB_URI in .env.',
  );
  await mongoose.disconnect();
  process.exitCode = 1;
}
async function stop() {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
