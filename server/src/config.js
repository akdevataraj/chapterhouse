import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
export const config = {
  port: Number(process.env.PORT || 4001),
  host: process.env.HOST || '127.0.0.1',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/chapterhouse_demo',
  sessionSecret: process.env.SESSION_SECRET || 'chapterhouse-development-only-secret-change-me',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5173',
  aiProvider: process.env.AI_PROVIDER || 'guided',
  ollamaUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
  ollamaModel: process.env.OLLAMA_MODEL || 'qwen3:8b',
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET,
  production: process.env.NODE_ENV === 'production',
};
if (
  config.production &&
  (config.sessionSecret.length < 32 || /replace-with|development-only/.test(config.sessionSecret))
)
  throw new Error('Set a strong SESSION_SECRET (32+ characters) before production.');
if (!['guided', 'ollama'].includes(config.aiProvider))
  throw new Error('AI_PROVIDER must be guided or ollama.');
