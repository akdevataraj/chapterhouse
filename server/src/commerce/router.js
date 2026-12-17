import { catalog as originalCatalog } from '../catalog.js';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { Book, Order, GuestSession } from '../models.js';
import {
  User,
  Address,
  Store,
  StoreCatalog,
  Coupon,
  Ledger,
  Shipment,
  ReturnRequest,
  PaymentIntent,
} from './models.js';
import { ApiError, hydrateSession } from '../services.js';
import {
  requireMember,
  requireAdmin,
  safeMember,
  createMember,
  verifyPassword,
  loginMember,
  logoutMember,
} from './auth.js';
import { accessFilter, relatedBooks, recommendations, deliveryQuote } from './catalog.js';
import { commerceLock } from './lock.js';
import {
  quoteCheckout,
  createCheckout,
  modifyOrder,
  listOrders,
  ownedOrder,
  orderDetail,
  cancelOrder,
  buyAgain,
  confirmPayment,
  processWebhook,
  requestReturn,
  receiveReturn,
  moveShipment,
} from './orders.js';
export const addressSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.email().max(254),
    address: z.string().trim().min(5).max(200),
    city: z.string().trim().min(2).max(80),
    postalCode: z.string().regex(/^\d{5}(?:-\d{4})?$/),
    country: z.literal('US').optional(),
  })
  .strict();
export const checkoutInput = z
  .object({
    addressId: z.string().max(100).optional(),
    address: addressSchema.optional(),
    shippingMethod: z.enum(['standard', 'express']).default('standard'),
    paymentMethod: z
      .enum(['demo_card', 'demo_bank', 'wallet', 'gift_balance'])
      .default('demo_card'),
    couponCode: z.string().max(30).optional(),
    points: z.number().int().min(0).max(100000).default(0),
    items: z
      .array(
        z
          .object({ bookId: z.string().max(100), quantity: z.number().int().min(1).max(5) })
          .strict(),
      )
      .min(1)
      .max(20)
      .optional(),
  })
  .strict();
const slug = z.string().regex(/^[a-z0-9-]{1,100}$/);
const email = z
  .email()
  .max(254)
  .transform((s) => s.toLowerCase());
const policies = z
  .object({
    shippingCents: z.number().int().min(0).max(10000),
    freeShippingCents: z.number().int().min(0).max(100000),
    cancelHours: z.number().int().min(1).max(48),
    returnDays: z.number().int().min(1).max(60),
  })
  .strict();
export function commerceRouter({ testing = false } = {}) {
  const r = Router();
  const loginLimit = testing
    ? (req, res, next) => next()
    : rateLimit({
        windowMs: 15 * 60000,
        limit: 15,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
      });
  r.get('/commerce/bootstrap', async (req, res) => {
    const stores = await Store.find({ active: true }).lean();
    const catalogs = await StoreCatalog.find({
      active: true,
      storeId: { $in: stores.map((s) => s._id) },
    }).lean();
    const visible = await Book.find(await accessFilter(req.member)).lean();
    const brands = [...new Set(visible.map((b) => b.publisher).filter(Boolean))].sort();
    res.json({
      mode: 'demo',
      member: safeMember(req.member),
      stores,
      catalogs: catalogs.map((c) => ({
        ...c,
        accessible:
          req.member?.role === 'admin' ||
          c.public ||
          req.member?.entitlements.includes(c._id) ||
          false,
      })),
      brands,
      paymentMethods: ['demo_card', 'demo_bank', 'wallet', 'gift_balance'],
      notice:
        'Local payment and carrier simulators. No real money or shipments. New accounts receive fictional demo credits.',
    });
  });
  r.get('/auth/me', (req, res) => res.json({ member: safeMember(req.member) }));
  r.post('/auth/register', loginLimit, async (req, res) => {
    const input = z
      .object({
        name: z.string().trim().min(2).max(100),
        email,
        password: z.string().min(10).max(128),
      })
      .strict()
      .parse(req.body);
    await commerceLock(async () => {
      const user = await createMember(input);
      await loginMember(req, res, user);
      res.status(201).json({
        member: safeMember(user),
        session: await hydrateSession(await GuestSession.findById(user.cartSessionId), user),
      });
    });
  });
  r.post('/auth/login', loginLimit, async (req, res) => {
    const input = z
      .object({ email, password: z.string().min(1).max(128) })
      .strict()
      .parse(req.body);
    await commerceLock(async () => {
      const user = await User.findOne({ email: input.email }).select('+passwordHash');
      if (!user || !(await verifyPassword(input.password, user.passwordHash)))
        throw new ApiError(401, 'Email or password is incorrect.');
      await loginMember(req, res, user);
      res.json({
        member: safeMember(user),
        session: await hydrateSession(await GuestSession.findById(user.cartSessionId), user),
      });
    });
  });
  r.post('/auth/logout', async (req, res) => {
    await logoutMember(req, res);
    res.json({ signedOut: true });
  });
  r.get('/addresses', requireMember, async (req, res) =>
    res.json({
      addresses: await Address.find({ userId: req.member._id })
        .sort({ isDefault: -1, createdAt: 1 })
        .lean(),
    }),
  );
  const addressInput = addressSchema.extend({
    label: z.string().trim().max(50).default('Home'),
    isDefault: z.boolean().default(false),
  });
  r.post('/addresses', requireMember, async (req, res) => {
    const data = addressInput.parse(req.body);
    await commerceLock(async () => {
      const count = await Address.countDocuments({ userId: req.member._id });
      if (count >= 10) throw new ApiError(400, 'You can save up to 10 addresses.');
      if (data.isDefault)
        await Address.updateMany({ userId: req.member._id }, { $set: { isDefault: false } });
      res.status(201).json({
        address: await Address.create({
          _id: randomUUID(),
          userId: req.member._id,
          ...data,
          isDefault: data.isDefault || count === 0,
        }),
      });
    });
  });
  r.put('/addresses/:id', requireMember, async (req, res) => {
    const data = addressInput.parse(req.body);
    await commerceLock(async () => {
      const a = await Address.findOne({ _id: req.params.id, userId: req.member._id });
      if (!a) throw new ApiError(404, 'Address not found.');
      if (data.isDefault)
        await Address.updateMany({ userId: req.member._id }, { $set: { isDefault: false } });
      Object.assign(a, data);
      await a.save();
      res.json({ address: a });
    });
  });
  r.delete('/addresses/:id', requireMember, async (req, res) => {
    const result = await Address.deleteOne({ _id: req.params.id, userId: req.member._id });
    if (!result.deletedCount) throw new ApiError(404, 'Address not found.');
    res.json({ deleted: true });
  });
  r.get('/brands', async (req, res) =>
    res.json({ brands: await Book.find(await accessFilter(req.member)).distinct('publisher') }),
  );
  r.get('/catalogs', async (req, res) => {
    const filter = await accessFilter(req.member);
    const ids = await Book.find(filter).distinct('catalogId');
    res.json({ catalogs: await StoreCatalog.find({ _id: { $in: ids }, active: true }).lean() });
  });
  r.get('/books/:id/related', async (req, res) =>
    res.json(await relatedBooks(req.params.id, req.member)),
  );
  r.get('/books/:id/delivery', async (req, res) => {
    const b = await Book.findOne({
      _id: req.params.id,
      ...(await accessFilter(req.member)),
    }).lean();
    if (!b) throw new ApiError(404, 'Book not found.');
    res.json(
      await deliveryQuote(
        req.query.postalCode || '10001',
        req.query.method === 'express' ? 'express' : 'standard',
        b.priceCents,
        b.storeId,
      ),
    );
  });
  r.get('/recommendations', async (req, res) => res.json(await recommendations(req.member)));
  r.get('/shipping/quote', async (req, res) =>
    res.json(
      await deliveryQuote(
        req.query.postalCode || '10001',
        req.query.method === 'express' ? 'express' : 'standard',
        0,
        req.query.storeId || 'chapterhouse',
      ),
    ),
  );
  r.get('/wallet', requireMember, async (req, res) =>
    res.json({
      member: safeMember(await User.findById(req.member._id)),
      ledger: await Ledger.find({ userId: req.member._id })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      mode: 'demo',
      notice: 'All balances are fictional; no cash value or withdrawals.',
    }),
  );
  r.post('/checkout/quote', async (req, res) =>
    res.json(await quoteCheckout(req, checkoutInput.parse(req.body))),
  );
  r.post('/checkout/orders', async (req, res) => {
    const key = z.uuid().parse(req.get('Idempotency-Key'));
    res.status(201).json({ order: await createCheckout(req, checkoutInput.parse(req.body), key) });
  });
  r.get('/account/orders', async (req, res) => res.json({ orders: await listOrders(req) }));
  r.get('/account/orders/:id', async (req, res) =>
    res.json({ order: await orderDetail(await ownedOrder(req, req.params.id)) }),
  );
  r.patch('/account/orders/:id', async (req, res) => {
    const existing = await ownedOrder(req, req.params.id);
    const input = checkoutInput.parse({
      address: existing.customer,
      shippingMethod: existing.shippingMethod,
      paymentMethod: existing.paymentMethod,
      couponCode: existing.couponCode || '',
      points: existing.pointsUsed || 0,
      ...req.body,
    });
    res.json({ order: await modifyOrder(req, req.params.id, input) });
  });
  r.post('/account/orders/:id/buy-again', async (req, res) =>
    res.json(await buyAgain(req, req.params.id)),
  );
  r.post('/account/orders/:id/cancel', async (req, res) =>
    res.json({ order: await cancelOrder(req, req.params.id) }),
  );
  r.post('/account/orders/:id/returns', async (req, res) => {
    const { reason } = z
      .object({ reason: z.string().trim().min(5).max(500) })
      .strict()
      .parse(req.body);
    res.status(201).json(await requestReturn(req, req.params.id, reason));
  });
  r.post('/payments/:id/confirm', async (req, res) => {
    const { outcome } = z
      .object({ outcome: z.enum(['approved', 'declined']) })
      .strict()
      .parse(req.body);
    res.json(await confirmPayment(req, req.params.id, outcome));
  });
  r.post('/payments/webhook', async (req, res) => {
    const data = z
      .object({
        id: z.string().min(1).max(100),
        intentId: z.string().max(100),
        amountCents: z.number().int().min(0),
        currency: z.literal('USD'),
        outcome: z.enum(['approved', 'declined']),
      })
      .strict()
      .parse(req.body);
    res.json(
      await processWebhook(
        req.rawBody || Buffer.from(JSON.stringify(req.body)),
        req.get('X-Payment-Signature'),
        data,
      ),
    );
  });
  r.get('/shipments/:id', async (req, res) => {
    const shipment = await Shipment.findById(req.params.id).lean();
    if (!shipment) throw new ApiError(404, 'Shipment not found.');
    await ownedOrder(req, shipment.orderId);
    res.json({ shipment });
  });
  r.use('/admin', requireAdmin);
  r.get('/admin/overview', async (req, res) =>
    res.json({
      stores: await Store.find().lean(),
      catalogs: await StoreCatalog.find().lean(),
      books: await Book.find().sort({ title: 1 }).lean(),
      coupons: await Coupon.find().lean(),
      members: (await User.find().lean()).map(safeMember),
      orders: await Promise.all(
        (await Order.find().sort({ createdAt: -1 }).limit(100)).map(orderDetail),
      ),
      returns: await ReturnRequest.find().sort({ createdAt: -1 }).lean(),
    }),
  );
  const storeInput = z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().max(500).default(''),
    active: z.boolean().default(true),
    policies,
  });
  r.post('/admin/stores', async (req, res) => {
    const { _id, ...data } = storeInput.extend({ _id: slug }).strict().parse(req.body);
    if (await Store.exists({ _id })) throw new ApiError(409, 'Store ID already exists.');
    res.status(201).json({ store: await Store.create({ _id, ...data }) });
  });
  r.put('/admin/stores/:id', async (req, res) => {
    const data = storeInput.strict().parse(req.body);
    const store = await Store.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { returnDocument: 'after' },
    );
    if (!store) throw new ApiError(404, 'Store not found.');
    res.json({ store });
  });
  const catalogInput = z.object({
    storeId: slug,
    name: z.string().trim().min(2).max(100),
    public: z.boolean(),
    active: z.boolean().default(true),
  });
  r.post('/admin/catalogs', async (req, res) => {
    const data = catalogInput.extend({ _id: slug }).strict().parse(req.body);
    if (!(await Store.exists({ _id: data.storeId })))
      throw new ApiError(400, 'Store does not exist.');
    if (await StoreCatalog.exists({ _id: data._id })) throw new ApiError(409, 'Catalog ID exists.');
    res.status(201).json({ catalog: await StoreCatalog.create(data) });
  });
  r.put('/admin/catalogs/:id', async (req, res) => {
    const data = catalogInput.strict().parse(req.body);
    if (!(await Store.exists({ _id: data.storeId })))
      throw new ApiError(400, 'Store does not exist.');
    if (await Book.exists({ catalogId: req.params.id, storeId: { $ne: data.storeId } }))
      throw new ApiError(409, 'A populated catalog cannot move stores.');
    const catalog = await StoreCatalog.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { returnDocument: 'after' },
    );
    if (!catalog) throw new ApiError(404, 'Catalog not found.');
    res.json({ catalog });
  });
  const bookInput = z.object({
    title: z.string().trim().min(1).max(160),
    author: z.string().trim().min(1).max(120),
    genre: z.string().trim().min(1).max(50),
    publisher: z.string().trim().min(1).max(100),
    storeId: slug,
    catalogId: slug,
    priceCents: z.number().int().min(0).max(100000),
    stock: z.number().int().min(0).max(100000),
    description: z.string().min(10).max(2000),
    pages: z.number().int().min(1).max(10000),
    year: z.number().int().min(-1000).max(3000).default(new Date().getFullYear()),
    coverId: slug.optional(),
  });
  async function saveBook(req, res, create) {
    const input = (create ? bookInput.extend({ _id: slug }) : bookInput).strict().parse(req.body);
    const cat = await StoreCatalog.findOne({ _id: input.catalogId, storeId: input.storeId });
    if (!cat) throw new ApiError(400, 'Catalog must belong to the selected store.');
    if (input.coverId && !originalCatalog.some((book) => book._id === input.coverId))
      throw new ApiError(400, 'Choose an existing cover template.');
    if (create) {
      if (await Book.exists({ _id: input._id })) throw new ApiError(409, 'Book ID exists.');
      res.status(201).json({
        book: await Book.create({
          ...input,
          coverId: input.coverId || 'meditations',
          format: 'Paperback',
          rating: 0,
          reviews: 0,
          originalPriceCents: input.priceCents,
          metadataVersion: 1,
        }),
      });
    } else {
      const book = await Book.findByIdAndUpdate(
        req.params.id,
        { $set: input },
        { returnDocument: 'after' },
      );
      if (!book) throw new ApiError(404, 'Book not found.');
      res.json({ book });
    }
  }
  r.post('/admin/books', (req, res) => saveBook(req, res, true));
  r.put('/admin/books/:id', (req, res) => saveBook(req, res, false));
  const couponInput = z.object({
    percent: z.number().int().min(1).max(50),
    minSubtotalCents: z.number().int().min(0).max(100000),
    maxDiscountCents: z.number().int().min(0).max(100000),
    active: z.boolean(),
    expiresAt: z.iso.datetime().optional(),
  });
  r.put('/admin/coupons/:code', async (req, res) => {
    const code = z
      .string()
      .regex(/^[A-Z0-9]{3,30}$/)
      .parse(req.params.code);
    const data = couponInput.strict().parse(req.body);
    res.json({
      coupon: await Coupon.findOneAndUpdate(
        { _id: code },
        { $set: data },
        { upsert: true, returnDocument: 'after' },
      ),
    });
  });
  r.patch('/admin/members/:id', async (req, res) => {
    const data = z
      .object({ role: z.enum(['customer', 'admin']), entitlements: z.array(slug).max(30) })
      .strict()
      .parse(req.body);
    await commerceLock(async () => {
      const member = await User.findById(req.params.id);
      if (!member) throw new ApiError(404, 'Member not found.');
      if (
        member.role === 'admin' &&
        data.role !== 'admin' &&
        (await User.countDocuments({ role: 'admin' })) < 2
      )
        throw new ApiError(409, 'The last administrator cannot be demoted.');
      if (
        (await StoreCatalog.countDocuments({ _id: { $in: data.entitlements } })) !==
        new Set(data.entitlements).size
      )
        throw new ApiError(400, 'An entitlement catalog does not exist.');
      Object.assign(member, data);
      await member.save();
      res.json({ member: safeMember(member) });
    });
  });
  r.post('/admin/shipments/:id/advance', async (req, res) => {
    const { status } = z
      .object({ status: z.enum(['shipped', 'delivered']) })
      .strict()
      .parse(req.body);
    res.json({ order: await moveShipment(req.params.id, status) });
  });
  r.post('/admin/returns/:id/receive', async (req, res) =>
    res.json(await receiveReturn(req.params.id)),
  );
  return r;
}
