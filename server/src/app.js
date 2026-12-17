import { commerceRouter } from './commerce/router.js';
import { resolveMember } from './commerce/auth.js';
import { accessibleBook } from './commerce/catalog.js';
import { mountSwagger } from './commerce/openapi.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { z } from 'zod';
import { config } from './config.js';
import { Book, GuestSession, Order } from './models.js';
import {
  findBooks,
  hydrateSession,
  sessionLock,
  checkout,
  publicOrder,
  ApiError,
} from './services.js';
import { conciergeReply } from './agent/concierge.js';
const slug = z.string().regex(/^[a-z0-9-]{1,100}$/);
const checkoutSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.email().max(254),
    address: z.string().trim().min(5).max(200),
    city: z.string().trim().min(2).max(80),
    postalCode: z.string().trim().min(3).max(16),
  })
  .strict();
export function createApp({ testing = false } = {}) {
  const app = express();
  app.disable('x-powered-by');
  const origins = new Set([config.clientOrigin, 'http://' + config.host + ':' + config.port]);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          upgradeInsecureRequests: config.production ? [] : null,
        },
      },
    }),
  );
  app.use(
    cors({
      origin(origin, cb) {
        cb(null, !origin || origins.has(origin));
      },
      credentials: true,
    }),
  );
  app.use('/api', (req, res, next) => {
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.headers.origin &&
      !origins.has(req.headers.origin)
    )
      return res.status(403).json({ error: 'This request origin is not allowed.' });
    next();
  });
  app.use(
    express.json({
      limit: '16kb',
      verify(req, res, buffer) {
        req.rawBody = Buffer.from(buffer);
      },
    }),
  );
  app.use(cookieParser(config.sessionSecret));
  if (!testing)
    app.use(
      '/api',
      rateLimit({
        windowMs: 60000,
        limit: 180,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { error: 'Too many requests. Please try again in a minute.' },
      }),
    );
  app.get('/api/health', (req, res) =>
    res.json({
      status: 'ok',
      database: Book.db.readyState === 1 ? 'connected' : 'disconnected',
      aiProvider: config.aiProvider,
      storeMode: 'demo',
      currency: 'USD',
    }),
  );
  mountSwagger(app);
  app.use('/api', resolveMember);
  app.get('/api/books', async (req, res) => {
    const query = z
      .object({
        q: z.string().max(200).optional(),
        genre: z.string().max(50).optional(),
        sort: z.enum(['featured', 'price-asc', 'price-desc', 'rating', 'title']).optional(),
        maxPrice: z.coerce.number().min(0).max(1000).optional(),
        newOnly: z.enum(['true', 'false']).optional(),
        storeId: z.string().max(100).optional(),
        catalogId: z.string().max(100).optional(),
        brand: z.string().max(100).optional(),
      })
      .parse(req.query);
    const books = await findBooks({
      ...query,
      newOnly: query.newOnly === 'true',
      member: req.member,
    });
    res.json({ books, total: books.length });
  });
  app.get('/api/books/:id', async (req, res) => {
    const id = slug.parse(req.params.id);
    const book = await accessibleBook(id, req.member);
    if (!book) throw new ApiError(404, 'This book is not in our collection.');
    res.json({ book });
  });
  app.use('/api', async (req, res, next) => {
    let id = req.signedCookies.chapterhouse_session;
    if (!id || !z.uuid().safeParse(id).success) {
      id = randomUUID();
      res.cookie('chapterhouse_session', id, {
        signed: true,
        httpOnly: true,
        sameSite: 'lax',
        secure: config.production,
        maxAge: 30 * 24 * 60 * 60 * 1000,
        path: '/api',
      });
    }
    await GuestSession.updateOne(
      { _id: id },
      { $setOnInsert: { cart: [], wishlist: [] } },
      { upsert: true },
    );
    req.guestSessionId = id;
    req.sessionId = req.member?.cartSessionId || id;
    next();
  });
  app.use('/api', commerceRouter({ testing }));
  app.get('/api/session', async (req, res) =>
    res.json(await hydrateSession(await GuestSession.findById(req.sessionId), req.member)),
  );
  app.put('/api/cart/:id', async (req, res) => {
    const bookId = slug.parse(req.params.id);
    const { quantity } = z
      .object({ quantity: z.number().int().min(0).max(5) })
      .strict()
      .parse(req.body);
    const data = await sessionLock(req.sessionId, async () => {
      const book =
        quantity === 0 ? await Book.findById(bookId) : await accessibleBook(bookId, req.member);
      if (!book) throw new ApiError(404, 'Book not found.');
      if (quantity > book.stock) throw new ApiError(409, 'There are not enough copies available.');
      const session = await GuestSession.findById(req.sessionId);
      const index = session.cart.findIndex((i) => i.bookId === bookId);
      if (quantity === 0) {
        session.cart = session.cart.filter((i) => i.bookId !== bookId);
      } else if (index >= 0) {
        session.cart[index].quantity = quantity;
      } else {
        if (session.cart.length >= 20)
          throw new ApiError(400, 'Your bag can hold up to 20 different titles.');
        session.cart.push({ bookId, quantity });
      }
      await session.save();
      return hydrateSession(session, req.member);
    });
    res.json(data);
  });
  app.put('/api/wishlist/:id', async (req, res) => {
    const bookId = slug.parse(req.params.id);
    const { saved } = z.object({ saved: z.boolean() }).strict().parse(req.body);
    if (!(saved ? await accessibleBook(bookId, req.member) : await Book.exists({ _id: bookId })))
      throw new ApiError(404, 'Book not found.');
    const data = await sessionLock(req.sessionId, async () => {
      const session = await GuestSession.findById(req.sessionId);
      session.wishlist = session.wishlist.filter((id) => id !== bookId);
      if (saved) session.wishlist.push(bookId);
      await session.save();
      return hydrateSession(session);
    });
    res.json(data);
  });
  const checkoutLimiter = testing
    ? (req, res, next) => next()
    : rateLimit({
        windowMs: 60000,
        limit: 8,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { error: 'Please wait a minute before placing another demo order.' },
      });
  app.post('/api/orders', checkoutLimiter, async (req, res) => {
    const customer = checkoutSchema.parse(req.body);
    const key = z.uuid().parse(req.get('Idempotency-Key'));
    const currentCart = await GuestSession.findById(req.sessionId);
    for (const line of currentCart.cart)
      if (!(await accessibleBook(line.bookId, req.member)))
        throw new ApiError(404, 'A book is no longer accessible to this membership.');
    const order = await checkout(req.sessionId, customer, key, req.member);
    if (req.member) await Order.updateOne({ _id: order._id }, { $set: { userId: req.member._id } });
    res.status(201).json({ order: publicOrder(order) });
  });
  app.get('/api/orders', async (req, res) => {
    const orders = await Order.find({ sessionId: req.sessionId, status: 'confirmed' })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    res.json({ orders: orders.map(publicOrder) });
  });
  app.get('/api/orders/:id', async (req, res) => {
    const order = await Order.findOne({
      _id: req.params.id.slice(0, 32),
      sessionId: req.sessionId,
      status: 'confirmed',
    }).lean();
    if (!order) throw new ApiError(404, 'Order not found in this browser session.');
    res.json({ order: publicOrder(order) });
  });
  const agentLimiter = testing
    ? (req, res, next) => next()
    : rateLimit({
        windowMs: 60000,
        limit: 12,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { error: 'Your concierge needs a short break. Try again in a minute.' },
      });
  app.post('/api/agent/chat', agentLimiter, async (req, res) => {
    const body = z
      .object({
        message: z.string().trim().min(1).max(1000),
        history: z
          .array(
            z
              .object({ role: z.enum(['user', 'assistant']), content: z.string().max(5000) })
              .strict(),
          )
          .max(6)
          .optional(),
      })
      .strict()
      .parse(req.body);
    res.json(await conciergeReply(body.message, body.history || [], { member: req.member }));
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  if (existsSync(dist + 'index.html')) {
    app.use(express.static(dist, { maxAge: config.production ? '1h' : 0 }));
    app.use((req, res, next) => {
      if (req.method === 'GET' && req.accepts('html')) return res.sendFile(dist + 'index.html');
      next();
    });
  }
  app.use((req, res) =>
    res
      .status(404)
      .json({ error: 'Not found. Build the React client or use the Vite dev server.' }),
  );
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === 11000)
      return res.status(409).json({ error: 'A record with this identifier already exists.' });
    if (error instanceof z.ZodError)
      return res.status(400).json({
        error: error.issues.map((i) => (i.path.join('.') || 'Input') + ': ' + i.message).join('; '),
      });
    if (error.type === 'entity.parse.failed')
      return res.status(400).json({ error: 'Invalid JSON request.' });
    if (error.type === 'entity.too.large')
      return res.status(413).json({ error: 'Request is too large.' });
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('[API error]', error.message);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  return app;
}
