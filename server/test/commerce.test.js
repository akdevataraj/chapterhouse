import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, seedCatalog } from '../src/db.js';
import { Book, GuestSession, Order } from '../src/models.js';
import {
  User,
  AuthSession,
  Address,
  Store,
  StoreCatalog,
  Coupon,
  PaymentIntent,
  Ledger,
  Refund,
  Shipment,
  ReturnRequest,
} from '../src/commerce/models.js';
import { createMember } from '../src/commerce/auth.js';
import { signPaymentEvent } from '../src/commerce/orders.js';
const app = createApp({ testing: true });
const dbName = 'chapterhouse_commerce_test_' + process.pid + '_' + Date.now();
const password = 'Local-demo-test-password-2026!';
const address = {
  name: 'Test Reader',
  email: 'reader@example.com',
  address: '123 Fictional Lane',
  city: 'Booktown',
  postalCode: '10001',
};
before(async () => {
  await connectDatabase('mongodb://127.0.0.1:27017/' + dbName);
});
beforeEach(async () => {
  for (const collection of await mongoose.connection.db.collections())
    await collection.deleteMany({});
  await seedCatalog();
});
after(async () => {
  if (mongoose.connection.name !== dbName || !dbName.startsWith('chapterhouse_commerce_test_'))
    throw new Error('Unsafe database cleanup target.');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
async function customer(email = 'reader@example.com', agent = request.agent(app)) {
  const r = await agent
    .post('/api/auth/register')
    .send({ name: 'Test Reader', email, password })
    .expect(201);
  return { agent, member: r.body.member };
}
async function admin() {
  await createMember({
    name: 'Administrator',
    email: 'admin@example.com',
    password,
    role: 'admin',
  });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: 'admin@example.com', password }).expect(200);
  return agent;
}
async function order(agent, extra = {}, key = randomUUID()) {
  await agent.get('/api/session').expect(200);
  await agent.put('/api/cart/pride-and-prejudice').send({ quantity: 1 }).expect(200);
  return (
    await agent
      .post('/api/checkout/orders')
      .set('Idempotency-Key', key)
      .send({ address, ...extra })
      .expect(201)
  ).body.order;
}
async function paid(agent, extra = {}) {
  const o = await order(agent, extra);
  return (
    await agent
      .post('/api/payments/' + o.paymentIntentId + '/confirm')
      .send({ outcome: 'approved' })
      .expect(200)
  ).body.order;
}
function cancel(agent, o) {
  return agent.post('/api/account/orders/' + o._id + '/cancel').send({});
}
async function deliver(adminAgent, o) {
  const shipment = o.shipments.find((s) => s.kind === 'outbound');
  await adminAgent
    .post('/api/admin/shipments/' + shipment._id + '/advance')
    .send({ status: 'shipped' })
    .expect(200);
  await adminAgent
    .post('/api/admin/shipments/' + shipment._id + '/advance')
    .send({ status: 'delivered' })
    .expect(200);
}
test('customer registration hashes passwords, hides secrets and rejects role escalation', async () => {
  const { agent, member } = await customer();
  assert.equal(member.role, 'customer');
  assert.equal(member.walletCents, 5000);
  assert.equal(member.points, 200);
  assert.equal(member.passwordHash, undefined);
  const db = await User.findById(member._id).select('+passwordHash');
  assert.notEqual(db.passwordHash, password);
  assert.match(db.passwordHash, /^[a-f0-9]{32}:/);
  assert.equal((await agent.get('/api/auth/me')).body.member._id, member._id);
  await request(app)
    .post('/api/auth/register')
    .send({ name: 'Bad Role', email: 'bad@example.com', password, role: 'admin' })
    .expect(400);
});
test('login/logout revokes the current server session and enforces roles', async () => {
  const { agent } = await customer();
  await request(app)
    .post('/api/auth/login')
    .send({ email: 'reader@example.com', password: 'wrong' })
    .expect(401);
  await agent.get('/api/admin/overview').expect(403);
  assert.equal(await AuthSession.countDocuments(), 1);
  await agent.post('/api/auth/logout').send({}).expect(200);
  assert.equal(await AuthSession.countDocuments(), 0);
  assert.equal((await agent.get('/api/auth/me')).body.member, null);
  await agent.get('/api/wallet').expect(401);
  await agent.get('/api/addresses').expect(401);
});
test('login adopts only the current guest bag/orders and logout does not leak them', async () => {
  const guest = request.agent(app);
  const initial = await guest.get('/api/session');
  const oldCookie = initial.headers['set-cookie'][0].split(';')[0];
  await guest.put('/api/cart/meditations').send({ quantity: 1 });
  const legacy = await guest
    .post('/api/orders')
    .set('Idempotency-Key', randomUUID())
    .send(address)
    .expect(201);
  await guest.put('/api/cart/meditations').send({ quantity: 2 });
  await customer('reader@example.com', guest);
  assert.equal((await guest.get('/api/session')).body.cart[0].quantity, 2);
  assert.equal((await guest.get('/api/account/orders')).body.orders.length, 1);
  await guest.post('/api/auth/logout').send({});
  assert.equal((await guest.get('/api/session')).body.cart.length, 0);
  assert.equal((await guest.get('/api/account/orders')).body.orders.length, 0);
  await request(app)
    .get('/api/orders/' + legacy.body.order._id)
    .set('Cookie', oldCookie)
    .expect(404);
});
test('account bag and history persist across independently signed-in browsers', async () => {
  const { agent } = await customer();
  await agent.put('/api/cart/meditations').send({ quantity: 2 });
  const second = request.agent(app);
  await second.post('/api/auth/login').send({ email: 'reader@example.com', password }).expect(200);
  assert.equal((await second.get('/api/session')).body.cart[0].quantity, 2);
  await agent.post('/api/auth/logout').send({});
  assert.ok((await second.get('/api/auth/me')).body.member);
});
test('catalog entitlement is enforced in browsing, details, basket and agent tools', async () => {
  await request(app).get('/api/books/frankenstein').expect(404);
  await request(app).put('/api/cart/frankenstein').send({ quantity: 1 }).expect(404);
  const { agent, member } = await customer();
  await agent.get('/api/books/frankenstein').expect(200);
  await User.updateOne({ _id: member._id }, { $set: { entitlements: ['classics'] } });
  await agent.get('/api/books/frankenstein').expect(404);
  const chat = await agent
    .post('/api/agent/chat')
    .send({ message: 'Tell me about Frankenstein' })
    .expect(200);
  assert.ok(chat.body.books.every((b) => b._id !== 'frankenstein'));
});
test('publisher brands and entitled catalogs are browsable', async () => {
  const brands = (await request(app).get('/api/brands')).body.brands;
  assert.equal(brands.length, 3);
  const r = await request(app).get('/api/books').query({ brand: brands[0] }).expect(200);
  assert.ok(r.body.books.length);
  assert.ok(r.body.books.every((b) => b.publisher === brands[0]));
  const cats = (await request(app).get('/api/catalogs')).body.catalogs;
  assert.ok(cats.every((c) => c.public));
});
test('product detail has related, upsell/cross-sell and ZIP-based weekday delivery estimates', async () => {
  const related = (await request(app).get('/api/books/meditations/related').expect(200)).body;
  assert.ok(related.related.length);
  assert.ok(related.upsell.every((b) => b.priceCents > 999));
  assert.ok(related.crossSell.length);
  assert.ok([...related.upsell, ...related.crossSell].every((b) => b._id !== 'meditations'));
  const east = (await request(app).get('/api/books/meditations/delivery?postalCode=10001')).body;
  const west = (await request(app).get('/api/books/meditations/delivery?postalCode=90001')).body;
  assert.equal(east.businessDays, 3);
  assert.equal(west.businessDays, 5);
  assert.ok(![0, 6].includes(new Date(west.estimatedDelivery).getUTCDay()));
  await request(app).get('/api/shipping/quote?postalCode=bad').expect(400);
});
test('address CRUD and saved-address checkout enforce ownership', async () => {
  const { agent } = await customer();
  const other = (await customer('other@example.com')).agent;
  const result = await agent
    .post('/api/addresses')
    .send({ ...address, label: 'Home', isDefault: true })
    .expect(201);
  const a = result.body.address;
  assert.equal((await agent.get('/api/addresses')).body.addresses.length, 1);
  await other
    .put('/api/addresses/' + a._id)
    .send({ ...address, label: 'Work', isDefault: false })
    .expect(404);
  await agent
    .put('/api/addresses/' + a._id)
    .send({ ...address, label: 'Work', isDefault: true })
    .expect(200);
  await agent.put('/api/cart/meditations').send({ quantity: 1 });
  await agent.post('/api/checkout/quote').send({ addressId: a._id }).expect(200);
  await other.post('/api/checkout/quote').send({ addressId: a._id }).expect(400);
  await agent.delete('/api/addresses/' + a._id).expect(200);
});
test('quote uses server prices and applies coupon/points before calculating total', async () => {
  const { agent } = await customer();
  await agent.put('/api/cart/pride-and-prejudice').send({ quantity: 1 });
  const q = (
    await agent
      .post('/api/checkout/quote')
      .send({ address, couponCode: 'READ10', points: 100 })
      .expect(200)
  ).body;
  assert.equal(q.subtotalCents, 1299);
  assert.equal(q.discountCents, 129);
  assert.equal(q.pointsUsed, 100);
  assert.equal(q.totalCents, 1469);
  await agent.post('/api/checkout/quote').send({ address, totalCents: 1 }).expect(400);
  await agent.post('/api/checkout/quote').send({ address, couponCode: 'INVALID' }).expect(400);
  await agent.post('/api/checkout/quote').send({ address, points: 99999 }).expect(400);
});
test('unpaid checkout reserves stock/points without claiming payment confirmation', async () => {
  const { agent, member } = await customer();
  const stock = (await Book.findById('pride-and-prejudice')).stock;
  const o = await order(agent, { points: 100 });
  assert.equal(o.status, 'awaiting_payment');
  assert.equal(o.paymentStatus, 'pending');
  assert.equal(o.shipments.length, 0);
  assert.equal((await Book.findById('pride-and-prejudice')).stock, stock - 1);
  assert.equal((await User.findById(member._id)).points, 100);
  assert.equal((await agent.get('/api/session')).body.cart.length, 1);
});
test('approved demo payment confirms order once, creates shipment and clears unchanged bag', async () => {
  const { agent } = await customer();
  const o = await paid(agent);
  assert.equal(o.paymentStatus, 'paid');
  assert.equal(o.status, 'confirmed');
  assert.equal(o.shipments[0].status, 'ready');
  assert.ok(o.cancelUntil);
  assert.equal((await agent.get('/api/session')).body.cart.length, 0);
  await agent
    .post('/api/payments/' + o.paymentIntentId + '/confirm')
    .send({ outcome: 'approved' })
    .expect(200);
  assert.equal(await Shipment.countDocuments(), 1);
});
test('wallet payment and cancellation refund exactly once including gift points', async () => {
  const { agent, member } = await customer();
  const stock = (await Book.findById('pride-and-prejudice')).stock;
  const o = await paid(agent, { paymentMethod: 'wallet', points: 100 });
  assert.equal((await User.findById(member._id)).walletCents, 5000 - o.totalCents);
  await agent.post('/api/payments/' + o.paymentIntentId + '/confirm').send({ outcome: 'approved' });
  assert.equal(await Ledger.countDocuments({ kind: 'payment' }), 1);
  await cancel(agent, o).expect(200);
  await cancel(agent, o).expect(200);
  const u = await User.findById(member._id);
  assert.equal(u.walletCents, 5000);
  assert.equal(u.points, 200);
  assert.equal(await Refund.countDocuments(), 1);
  assert.equal((await Book.findById('pride-and-prejudice')).stock, stock);
  const replay = await agent
    .post('/api/payments/' + o.paymentIntentId + '/confirm')
    .send({ outcome: 'approved' });
  assert.equal(replay.body.order.status, 'cancelled');
});
test('gift-balance method debits its own ledger, not wallet', async () => {
  const { agent, member } = await customer();
  const o = await paid(agent, { paymentMethod: 'gift_balance' });
  const u = await User.findById(member._id);
  assert.equal(u.giftCents, 2500 - o.totalCents);
  assert.equal(u.walletCents, 5000);
  assert.equal(
    (await agent.get('/api/wallet')).body.ledger.filter((l) => l.kind === 'payment')[0].balanceType,
    'gift',
  );
});
test('declined payment releases stock and reserved points and keeps bag', async () => {
  const { agent, member } = await customer();
  const stock = (await Book.findById('pride-and-prejudice')).stock;
  const o = await order(agent, { points: 100 });
  const r = await agent
    .post('/api/payments/' + o.paymentIntentId + '/confirm')
    .send({ outcome: 'declined' })
    .expect(200);
  assert.equal(r.body.order.status, 'payment_failed');
  assert.equal((await User.findById(member._id)).points, 200);
  assert.equal((await Book.findById('pride-and-prejudice')).stock, stock);
  assert.equal((await agent.get('/api/session')).body.cart.length, 1);
});
test('insufficient wallet balance fails safely without a negative balance', async () => {
  const { agent, member } = await customer();
  await User.updateOne({ _id: member._id }, { $set: { walletCents: 1 } });
  const o = await paid(agent, { paymentMethod: 'wallet' });
  assert.equal(o.paymentStatus, 'failed');
  assert.equal((await User.findById(member._id)).walletCents, 1);
  assert.equal(await Ledger.countDocuments({ kind: 'payment' }), 0);
});
test('payment webhook verifies raw-byte HMAC, amount and replay idempotency', async () => {
  const { agent } = await customer();
  const o = await order(agent);
  const event = {
    id: randomUUID(),
    intentId: o.paymentIntentId,
    amountCents: o.totalCents,
    currency: 'USD',
    outcome: 'approved',
  };
  const body = JSON.stringify(event);
  await request(app)
    .post('/api/payments/webhook')
    .set('X-Payment-Signature', 'bad')
    .send(event)
    .expect(401);
  const bad = JSON.stringify({ ...event, amountCents: 1 });
  await request(app)
    .post('/api/payments/webhook')
    .set('Content-Type', 'application/json')
    .set('X-Payment-Signature', signPaymentEvent(bad))
    .send(bad)
    .expect(400);
  await request(app)
    .post('/api/payments/webhook')
    .set('Content-Type', 'application/json')
    .set('X-Payment-Signature', signPaymentEvent(body))
    .send(body)
    .expect(200);
  await request(app)
    .post('/api/payments/webhook')
    .set('Content-Type', 'application/json')
    .set('X-Payment-Signature', signPaymentEvent(body))
    .send(body)
    .expect(200);
  assert.equal(await Shipment.countDocuments(), 1);
});
test('server rejects cancellation after 48 hours without refund or restock', async () => {
  const { agent } = await customer();
  const o = await paid(agent);
  await Order.updateOne({ _id: o._id }, { $set: { cancelUntil: new Date(Date.now() - 1000) } });
  await cancel(agent, o).expect(409);
  assert.equal(await Refund.countDocuments(), 0);
  assert.equal((await Order.findById(o._id)).paymentStatus, 'paid');
});
test('shipped orders cannot be cancelled even within the 48-hour window', async () => {
  const { agent } = await customer();
  const root = await admin();
  const o = await paid(agent);
  await root
    .post('/api/admin/shipments/' + o.shipments[0]._id + '/advance')
    .send({ status: 'shipped' })
    .expect(200);
  await cancel(agent, o).expect(409);
  await agent
    .post('/api/admin/shipments/' + o.shipments[0]._id + '/advance')
    .send({ status: 'delivered' })
    .expect(403);
});
test('delivered-order return creates return shipment; admin receipt refunds/restocks once', async () => {
  const { agent, member } = await customer();
  const root = await admin();
  const stock = (await Book.findById('pride-and-prejudice')).stock;
  const o = await paid(agent, { paymentMethod: 'wallet', points: 100 });
  await agent
    .post('/api/account/orders/' + o._id + '/returns')
    .send({ reason: 'Demo return request' })
    .expect(409);
  await deliver(root, o);
  const ret = (
    await agent
      .post('/api/account/orders/' + o._id + '/returns')
      .send({ reason: 'Demo return request' })
      .expect(201)
  ).body;
  assert.equal(ret.order.shipments.filter((s) => s.kind === 'return').length, 1);
  await root
    .post('/api/admin/returns/' + ret.returnRequest._id + '/receive')
    .send({})
    .expect(200);
  await root
    .post('/api/admin/returns/' + ret.returnRequest._id + '/receive')
    .send({})
    .expect(200);
  assert.equal((await Order.findById(o._id)).status, 'returned');
  assert.equal((await User.findById(member._id)).walletCents, 5000);
  assert.equal((await User.findById(member._id)).points, 200);
  assert.equal((await Book.findById('pride-and-prejudice')).stock, stock);
  assert.equal(await Refund.countDocuments(), 1);
});
test('return deadline is enforced from deliveredAt', async () => {
  const { agent } = await customer();
  const root = await admin();
  const o = await paid(agent);
  await deliver(root, o);
  await Order.updateOne(
    { _id: o._id },
    { $set: { deliveredAt: new Date(Date.now() - 15 * 86400000) } },
  );
  await agent
    .post('/api/account/orders/' + o._id + '/returns')
    .send({ reason: 'Too late for this return' })
    .expect(409);
});
test('buy again validates fresh prices, stock and customer ownership', async () => {
  const { agent } = await customer();
  const o = await paid(agent);
  await Book.updateOne({ _id: 'pride-and-prejudice' }, { $set: { priceCents: 1599 } });
  const r = await agent
    .post('/api/account/orders/' + o._id + '/buy-again')
    .send({})
    .expect(200);
  assert.equal(r.body.cart[0].book.priceCents, 1599);
  await Book.updateOne({ _id: 'pride-and-prejudice' }, { $set: { stock: 0 } });
  await agent
    .post('/api/account/orders/' + o._id + '/buy-again')
    .send({})
    .expect(409);
  const other = (await customer('other@example.com')).agent;
  await other
    .post('/api/account/orders/' + o._id + '/buy-again')
    .send({})
    .expect(404);
});
test('history recommendations use paid purchases, not chat history or another account', async () => {
  const { agent } = await customer();
  await paid(agent);
  const r = (await agent.get('/api/recommendations')).body;
  assert.equal(r.source, 'order_history');
  assert.ok(r.books.every((b) => b._id !== 'pride-and-prejudice'));
  const chat = await agent
    .post('/api/agent/chat')
    .send({ message: 'Suggest something from my purchase history' })
    .expect(200);
  assert.equal(chat.body.trace[0].tool, 'get_reading_recommendations');
  const other = (await customer('other@example.com')).agent;
  assert.equal((await other.get('/api/recommendations')).body.source, 'popular');
});
test('unpaid order can be modified and reprices payment intent; paid order cannot', async () => {
  const { agent, member } = await customer();
  const o = await order(agent, { points: 100 });
  const r = await agent
    .patch('/api/account/orders/' + o._id)
    .send({
      address: { ...address, postalCode: '90001' },
      items: [{ bookId: 'pride-and-prejudice', quantity: 2 }],
      points: 100,
      shippingMethod: 'express',
    })
    .expect(200);
  assert.equal(r.body.order.items[0].quantity, 2);
  assert.equal(
    (await PaymentIntent.findById(o.paymentIntentId)).amountCents,
    r.body.order.totalCents,
  );
  assert.equal((await User.findById(member._id)).points, 100);
  await agent
    .post('/api/payments/' + o.paymentIntentId + '/confirm')
    .send({ outcome: 'approved' })
    .expect(200);
  await agent
    .patch('/api/account/orders/' + o._id)
    .send({ address })
    .expect(409);
});
test('pending cancellation and expiration release holds and do not create fake refunds', async () => {
  const { agent, member } = await customer();
  let o = await order(agent, { points: 100 });
  await cancel(agent, o).expect(200);
  assert.equal(await Refund.countDocuments(), 0);
  assert.equal((await User.findById(member._id)).points, 200);
  o = await order(agent, { points: 100 });
  await Order.updateOne({ _id: o._id }, { $set: { holdUntil: new Date(Date.now() - 1000) } });
  const list = (await agent.get('/api/account/orders')).body.orders;
  assert.equal(list.find((x) => x._id === o._id).status, 'expired');
  assert.equal((await User.findById(member._id)).points, 200);
});
test('concurrent checkout retries create one pending order and one stock hold', async () => {
  const { agent } = await customer();
  await agent.put('/api/cart/pride-and-prejudice').send({ quantity: 1 });
  const key = randomUUID();
  const [a, b] = await Promise.all([
    agent.post('/api/checkout/orders').set('Idempotency-Key', key).send({ address }),
    agent.post('/api/checkout/orders').set('Idempotency-Key', key).send({ address }),
  ]);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.equal(a.body.order._id, b.body.order._id);
  assert.equal(await PaymentIntent.countDocuments(), 1);
  await agent
    .post('/api/checkout/orders')
    .set('Idempotency-Key', randomUUID())
    .send({ address })
    .expect(409);
});
test('admin creates and edits stores, catalogs, products and coupons', async () => {
  const root = await admin();
  const p = { shippingCents: 499, freeShippingCents: 4000, cancelHours: 48, returnDays: 14 };
  await root
    .post('/api/admin/stores')
    .send({
      _id: 'test-store',
      name: 'Second Store',
      description: 'A second fictional store',
      active: true,
      policies: p,
    })
    .expect(201);
  await root
    .put('/api/admin/stores/test-store')
    .send({
      name: 'Updated Store',
      description: 'Updated',
      active: true,
      policies: { ...p, shippingCents: 599 },
    })
    .expect(200);
  await root
    .post('/api/admin/catalogs')
    .send({
      _id: 'test-catalog',
      name: 'Test Catalog',
      storeId: 'test-store',
      public: true,
      active: true,
    })
    .expect(201);
  const product = {
    _id: 'test-book',
    title: 'Test Demo Book',
    author: 'Demo Author',
    genre: 'Fiction',
    publisher: 'Test Brand',
    storeId: 'test-store',
    catalogId: 'test-catalog',
    priceCents: 1200,
    stock: 10,
    description: 'An original fictional test product.',
    pages: 100,
    coverId: 'meditations',
  };
  await root.post('/api/admin/books').send(product).expect(201);
  const { _id, ...edit } = product;
  await root
    .put('/api/admin/books/test-book')
    .send({ ...edit, stock: 11 })
    .expect(200);
  assert.equal((await request(app).get('/api/books?brand=Test%20Brand')).body.books.length, 1);
  await root
    .put('/api/admin/coupons/SAVE20')
    .send({ percent: 20, minSubtotalCents: 0, maxDiscountCents: 500, active: true })
    .expect(200);
  assert.equal((await Coupon.findById('SAVE20')).percent, 20);
  await root
    .put('/api/admin/stores/test-store')
    .send({ name: 'Updated Store', description: 'Updated', active: false, policies: p })
    .expect(200);
  await request(app).get('/api/books/test-book').expect(404);
});
test('admin assigns explicit catalog entitlements and protects the final administrator', async () => {
  const root = await admin();
  const { agent, member } = await customer();
  await root
    .patch('/api/admin/members/' + member._id)
    .send({ role: 'customer', entitlements: ['classics'] })
    .expect(200);
  await agent.get('/api/books/frankenstein').expect(404);
  await root
    .patch('/api/admin/members/' + member._id)
    .send({ role: 'customer', entitlements: ['classics', 'reading-room'] })
    .expect(200);
  await agent.get('/api/books/frankenstein').expect(200);
  const administrator = await User.findOne({ role: 'admin' });
  await root
    .patch('/api/admin/members/' + administrator._id)
    .send({ role: 'customer', entitlements: ['classics'] })
    .expect(409);
});
test('order/payment/shipment data never crosses customer ownership', async () => {
  const a = (await customer()).agent,
    b = (await customer('other@example.com')).agent;
  const o = await paid(a);
  await b.get('/api/account/orders/' + o._id).expect(404);
  await b.get('/api/shipments/' + o.shipments[0]._id).expect(404);
  await b
    .post('/api/payments/' + o.paymentIntentId + '/confirm')
    .send({ outcome: 'approved' })
    .expect(404);
  await b
    .post('/api/account/orders/' + o._id + '/cancel')
    .send({})
    .expect(404);
  assert.equal((await b.get('/api/account/orders')).body.orders.length, 0);
});
test('Swagger UI/spec are real, offline assets with all six domain APIs', async () => {
  const spec = (await request(app).get('/api/openapi.json').expect(200)).body;
  assert.equal(spec.openapi, '3.0.3');
  for (const p of [
    '/auth/login',
    '/admin/stores',
    '/books/{id}/related',
    '/checkout/orders',
    '/payments/webhook',
    '/shipments/{id}',
  ])
    assert.ok(spec.paths[p], p);
  const ui = await request(app).get('/api-docs/').expect(200);
  assert.match(ui.text, /swagger-ui-bundle\.js/);
  assert.doesNotMatch(ui.text, /https?:\/\/cdn/);
  await request(app).get('/api-docs/init.js').expect(200);
});
test('cross-origin authentication attempts remain rejected', async () => {
  await request(app)
    .post('/api/auth/register')
    .set('Origin', 'https://untrusted.example')
    .send({ name: 'Attacker', email: 'bad@example.com', password })
    .expect(403);
  assert.equal(await User.countDocuments(), 0);
});

test('legacy quick-demo cancellation also restores its deducted inventory without inventing payment', async () => {
  const agent = request.agent(app);
  await agent.get('/api/session');
  const stock = (await Book.findById('meditations')).stock;
  await agent.put('/api/cart/meditations').send({ quantity: 1 });
  const o = (
    await agent.post('/api/orders').set('Idempotency-Key', randomUUID()).send(address).expect(201)
  ).body.order;
  assert.equal(o.paymentStatus, 'legacy_demo');
  assert.equal(o.stockReserved, true);
  await agent
    .post('/api/account/orders/' + o._id + '/cancel')
    .send({})
    .expect(200);
  assert.equal((await Book.findById('meditations')).stock, stock);
  assert.equal(await Refund.countDocuments(), 0);
});
