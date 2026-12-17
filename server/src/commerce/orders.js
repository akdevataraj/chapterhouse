import { randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Book, GuestSession, Order } from '../models.js';
import {
  Address,
  User,
  Coupon,
  Store,
  PaymentIntent,
  Ledger,
  Refund,
  Shipment,
  ReturnRequest,
  WebhookEvent,
} from './models.js';
import { ApiError, hydrateSession, publicOrder } from '../services.js';
import { accessibleBook, deliveryQuote } from './catalog.js';
import { commerceLock } from './lock.js';
import { config } from '../config.js';
const id = (prefix) => prefix + '-' + randomUUID();
const signature = (cart) =>
  createHash('sha256')
    .update(JSON.stringify(cart.map((i) => [i.bookId, i.quantity]).sort()))
    .digest('hex');
export const ownerFilter = (req) =>
  req.member
    ? { userId: req.member._id }
    : { sessionId: req.sessionId, $or: [{ userId: { $exists: false } }, { userId: null }] };
export async function ownedOrder(req, orderId) {
  const order = await Order.findOne({ _id: orderId, ...ownerFilter(req) });
  if (!order) throw new ApiError(404, 'Order not found for this customer.');
  return order;
}
async function customerAddress(req, input) {
  if (input.addressId) {
    if (!req.member) throw new ApiError(401, 'Sign in to select a saved address.');
    const a = await Address.findOne({ _id: input.addressId, userId: req.member._id }).lean();
    if (!a) throw new ApiError(404, 'Address not found.');
    return a;
  }
  if (!input.address) throw new ApiError(400, 'Enter or select a delivery address.');
  return input.address;
}
export async function quoteCheckout(req, input, editing) {
  const session = await GuestSession.findById(req.sessionId);
  const lines =
    input.items ||
    editing?.items.map((i) => ({ bookId: i.bookId, quantity: i.quantity })) ||
    session.cart;
  if (!lines.length) throw new ApiError(400, 'Your book bag is empty.');
  if (new Set(lines.map((i) => i.bookId)).size !== lines.length)
    throw new ApiError(400, 'Duplicate book lines are not allowed.');
  let storeId;
  const items = [];
  for (const line of lines) {
    const book = await accessibleBook(line.bookId, req.member);
    if (!book) throw new ApiError(404, 'A selected book is unavailable to this membership.');
    const held = editing?.stockReserved
      ? editing.items.find((i) => i.bookId === line.bookId)?.quantity || 0
      : 0;
    if (book.stock + held < line.quantity)
      throw new ApiError(409, 'Not enough stock for ' + book.title);
    if (storeId && storeId !== book.storeId)
      throw new ApiError(400, 'Check out one store at a time.');
    storeId = book.storeId || 'chapterhouse';
    items.push({
      bookId: book._id,
      title: book.title,
      quantity: line.quantity,
      priceCents: book.priceCents,
    });
  }
  const customer = await customerAddress(req, input);
  const subtotalCents = items.reduce((n, i) => n + i.quantity * i.priceCents, 0);
  let discountCents = 0;
  const couponCode = (input.couponCode || '').trim().toUpperCase();
  if (couponCode) {
    const coupon = await Coupon.findOne({ _id: couponCode, active: true });
    if (!coupon || (coupon.expiresAt && coupon.expiresAt <= new Date()))
      throw new ApiError(400, 'Coupon is invalid or expired.');
    if (subtotalCents < coupon.minSubtotalCents)
      throw new ApiError(400, 'Coupon minimum subtotal has not been reached.');
    discountCents = Math.min(
      coupon.maxDiscountCents,
      Math.floor((subtotalCents * coupon.percent) / 100),
    );
  }
  const pointsUsed = input.points || 0;
  const member = req.member ? await User.findById(req.member._id) : null;
  const available = (member?.points || 0) + (editing?.pointsReserved ? editing.pointsUsed : 0);
  if (
    pointsUsed &&
    (!member || pointsUsed > available || pointsUsed > subtotalCents - discountCents)
  )
    throw new ApiError(400, 'Gift points exceed the available balance or merchandise total.');
  const paymentMethod = input.paymentMethod || 'demo_card';
  if (['wallet', 'gift_balance'].includes(paymentMethod) && !member)
    throw new ApiError(401, 'Sign in to pay with a wallet or gift balance.');
  const shipping = await deliveryQuote(
    customer.postalCode,
    input.shippingMethod || 'standard',
    subtotalCents - discountCents,
    storeId,
  );
  return {
    items,
    customer: {
      name: customer.name,
      email: customer.email,
      address: customer.address,
      city: customer.city,
      postalCode: customer.postalCode,
    },
    storeId,
    subtotalCents,
    discountCents,
    couponCode,
    pointsUsed,
    shippingMethod: shipping.method,
    shippingCents: shipping.shippingCents,
    estimatedDelivery: shipping.estimatedDelivery,
    totalCents: subtotalCents - discountCents - pointsUsed + shipping.shippingCents,
    paymentMethod,
    shipping,
    mode: 'demo',
    notice: 'Fictional payment and shipping only. Never enter real card details.',
  };
}
async function adjustBalance(userId, type, amount, orderId, kind) {
  if (!amount) return;
  const field = { wallet: 'walletCents', gift: 'giftCents', points: 'points' }[type];
  const filter = { _id: userId };
  if (amount < 0) filter[field] = { $gte: -amount };
  const result = await User.findOneAndUpdate(
    filter,
    { $inc: { [field]: amount } },
    { returnDocument: 'after' },
  );
  if (!result) throw new ApiError(409, 'Insufficient ' + type + ' balance.');
  await Ledger.create({
    _id: id('LED'),
    userId,
    orderId,
    kind,
    balanceType: type,
    amount,
    note: 'Local simulator ledger. No cash value.',
  });
}
async function reserveStock(items) {
  const reserved = [];
  try {
    for (const line of items) {
      const book = await Book.findOneAndUpdate(
        { _id: line.bookId, stock: { $gte: line.quantity } },
        { $inc: { stock: -line.quantity } },
        { returnDocument: 'after' },
      );
      if (!book) throw new ApiError(409, 'Stock changed for ' + line.title);
      reserved.push(line);
    }
  } catch (error) {
    for (const line of reserved)
      await Book.updateOne({ _id: line.bookId }, { $inc: { stock: line.quantity } });
    throw error;
  }
}
async function releaseHold(order) {
  if (order.stockReserved) {
    for (const line of order.items)
      await Book.updateOne({ _id: line.bookId }, { $inc: { stock: line.quantity } });
    order.stockReserved = false;
  }
  if (order.pointsReserved && order.userId) {
    await adjustBalance(order.userId, 'points', order.pointsUsed, order._id, 'points_release');
    order.pointsReserved = false;
  }
}
async function expirePending() {
  const stale = await Order.find({ status: 'awaiting_payment', holdUntil: { $lte: new Date() } });
  for (const order of stale) {
    await releaseHold(order);
    order.status = 'expired';
    order.paymentStatus = 'failed';
    await order.save();
    await PaymentIntent.updateOne({ orderId: order._id }, { $set: { status: 'cancelled' } });
  }
}
export async function createCheckout(req, input, key) {
  return commerceLock(async () => {
    await expirePending();
    const previous = await Order.findOne({ sessionId: req.sessionId, idempotencyKey: key });
    if (previous) return orderDetail(previous);
    if (await Order.exists({ sessionId: req.sessionId, status: 'awaiting_payment' }))
      throw new ApiError(409, 'Finish or cancel your pending order before starting another.');
    const quote = await quoteCheckout(req, input);
    const session = await GuestSession.findById(req.sessionId);
    const order = new Order({
      _id: id('CH'),
      sessionId: req.sessionId,
      userId: req.member?._id,
      idempotencyKey: key,
      ...quote,
      status: 'awaiting_payment',
      paymentStatus: 'pending',
      holdUntil: new Date(Date.now() + 20 * 60000),
      cartSignature: signature(session.cart),
    });
    await reserveStock(order.items);
    order.stockReserved = true;
    try {
      if (order.pointsUsed) {
        await adjustBalance(order.userId, 'points', -order.pointsUsed, order._id, 'points_reserve');
        order.pointsReserved = true;
      }
      await order.save();
      const intent = await PaymentIntent.create({
        _id: id('PAY'),
        orderId: order._id,
        method: order.paymentMethod,
        amountCents: order.totalCents,
      });
      order.paymentIntentId = intent._id;
      await order.save();
      return orderDetail(order);
    } catch (error) {
      await releaseHold(order);
      if (!order.isNew) {
        order.status = 'failed';
        order.paymentStatus = 'failed';
        await order.save();
      }
      throw error;
    }
  });
}
export async function modifyOrder(req, orderId, input) {
  return commerceLock(async () => {
    await expirePending();
    const order = await ownedOrder(req, orderId);
    if (order.status !== 'awaiting_payment')
      throw new ApiError(409, 'Only an unpaid order can be modified.');
    const quote = await quoteCheckout(req, input, order);
    const oldItems = order.items.map((i) => i.toObject());
    const oldPoints = order.pointsUsed;
    await releaseHold(order);
    try {
      await reserveStock(quote.items);
      order.items = quote.items;
      order.stockReserved = true;
      if (quote.pointsUsed) {
        await adjustBalance(order.userId, 'points', -quote.pointsUsed, order._id, 'points_reserve');
        order.pointsReserved = true;
      }
    } catch (error) {
      if (order.stockReserved) await releaseHold(order);
      await reserveStock(oldItems);
      order.items = oldItems;
      order.stockReserved = true;
      if (oldPoints) {
        await adjustBalance(order.userId, 'points', -oldPoints, order._id, 'points_reserve');
        order.pointsReserved = true;
      }
      await order.save();
      throw error;
    }
    Object.assign(order, quote);
    await order.save();
    await PaymentIntent.updateOne(
      { _id: order.paymentIntentId },
      { $set: { amountCents: order.totalCents, method: order.paymentMethod } },
    );
    return orderDetail(order);
  });
}
export async function orderDetail(order) {
  const plain = order.toObject ? order.toObject() : order;
  const store = await Store.findById(order.storeId || 'chapterhouse').lean();
  const cancelUntil =
    plain.cancelUntil ||
    new Date(new Date(plain.createdAt).getTime() + (store?.policies.cancelHours || 48) * 3600000);
  return {
    ...publicOrder(plain),
    cancelUntil,
    canCancel:
      ['awaiting_payment', 'confirmed'].includes(plain.status) && new Date() <= cancelUntil,
    returnEligible:
      plain.status === 'delivered' &&
      plain.deliveredAt &&
      Date.now() - new Date(plain.deliveredAt).getTime() <=
        (store?.policies.returnDays || 14) * 86400000,
    shipments: await Shipment.find({ orderId: order._id }).lean(),
    refund: await Refund.findOne({ orderId: order._id }).lean(),
    returnRequest: await ReturnRequest.findOne({ orderId: order._id }).lean(),
    payment: await PaymentIntent.findOne({ orderId: order._id }).lean(),
    mode: 'demo',
  };
}
const webhookKey = () =>
  config.paymentWebhookSecret ||
  createHmac('sha256', config.sessionSecret).update('chapterhouse-demo-webhooks').digest('hex');
export const signPaymentEvent = (raw) =>
  createHmac('sha256', webhookKey()).update(raw).digest('hex');
export function verifyPaymentSignature(raw, provided) {
  const expected = Buffer.from(signPaymentEvent(raw));
  const actual = Buffer.from(provided || '');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
async function applyEvent(event) {
  const previous = await WebhookEvent.findById(event.id);
  if (previous) {
    if (previous.intentId !== event.intentId)
      throw new ApiError(409, 'Webhook event ID was reused for another payment.');
    const existingIntent = await PaymentIntent.findById(event.intentId);
    return {
      order: await orderDetail(await Order.findById(existingIntent.orderId)),
      idempotent: true,
    };
  }
  const intent = await PaymentIntent.findById(event.intentId);
  if (!intent) throw new ApiError(404, 'Payment intent not found.');
  const order = await Order.findById(intent.orderId);
  if (event.amountCents !== intent.amountCents || event.currency !== 'USD')
    throw new ApiError(400, 'Payment amount or currency mismatch.');
  if (intent.status !== 'created') return { order: await orderDetail(order), idempotent: true };
  if (order.status !== 'awaiting_payment' || order.holdUntil <= new Date()) {
    await expirePending();
    throw new ApiError(409, 'Order is not payable or its stock hold expired.');
  }
  let approved = event.outcome === 'approved';
  if (approved && ['wallet', 'gift_balance'].includes(intent.method)) {
    try {
      await adjustBalance(
        order.userId,
        intent.method === 'wallet' ? 'wallet' : 'gift',
        -intent.amountCents,
        order._id,
        'payment',
      );
    } catch (error) {
      if (error.status !== 409) throw error;
      approved = false;
    }
  }
  if (!approved) {
    await releaseHold(order);
    order.status = 'payment_failed';
    order.paymentStatus = 'failed';
    intent.status = 'failed';
  } else {
    intent.status = 'succeeded';
    order.status = 'confirmed';
    order.paymentStatus = 'paid';
    order.paidAt = new Date();
    const store = await Store.findById(order.storeId);
    order.cancelUntil = new Date(
      order.createdAt.getTime() + (store?.policies.cancelHours || 48) * 3600000,
    );
    await Shipment.create({
      _id: id('SHP'),
      orderId: order._id,
      kind: 'outbound',
      status: 'ready',
      trackingCode: id('DEMO'),
      estimatedDelivery: order.estimatedDelivery,
      address: order.customer,
    });
    const cart = await GuestSession.findById(order.sessionId);
    if (cart && signature(cart.cart) === order.cartSignature) {
      cart.cart = [];
      await cart.save();
    }
  }
  await intent.save();
  await order.save();
  const result = { order: await orderDetail(order), idempotent: false };
  await WebhookEvent.create({
    _id: event.id,
    intentId: intent._id,
    type: approved ? 'payment.succeeded' : 'payment.failed',
    result,
  });
  return result;
}
export async function confirmPayment(req, intentId, outcome) {
  return commerceLock(async () => {
    const intent = await PaymentIntent.findById(intentId);
    if (!intent) throw new ApiError(404, 'Payment intent not found.');
    await ownedOrder(req, intent.orderId);
    return applyEvent({
      id: 'demo-confirm-' + intentId,
      intentId,
      amountCents: intent.amountCents,
      currency: 'USD',
      outcome,
    });
  });
}
export async function processWebhook(raw, signatureHeader, event) {
  if (!verifyPaymentSignature(raw, signatureHeader))
    throw new ApiError(401, 'Invalid payment webhook signature.');
  return commerceLock(() => applyEvent(event));
}
async function refundOrder(order, reason) {
  let refund = await Refund.findOne({ orderId: order._id });
  if (refund) return refund;
  if (order.paymentStatus !== 'paid') throw new ApiError(409, 'Only a paid order can be refunded.');
  if (['wallet', 'gift_balance'].includes(order.paymentMethod))
    await adjustBalance(
      order.userId,
      order.paymentMethod === 'wallet' ? 'wallet' : 'gift',
      order.totalCents,
      order._id,
      'refund',
    );
  await releaseHold(order);
  refund = await Refund.create({
    _id: id('REF'),
    orderId: order._id,
    paymentIntentId: order.paymentIntentId,
    method: order.paymentMethod,
    amountCents: order.totalCents,
    reason,
  });
  await PaymentIntent.updateOne({ _id: order.paymentIntentId }, { $set: { status: 'refunded' } });
  order.paymentStatus = 'refunded';
  order.refundedAt = new Date();
  return refund;
}
export async function cancelOrder(req, orderId) {
  return commerceLock(async () => {
    const order = await ownedOrder(req, orderId);
    if (order.status === 'cancelled') return orderDetail(order);
    if (!['awaiting_payment', 'confirmed'].includes(order.status))
      throw new ApiError(409, 'Only unpaid or confirmed unshipped orders may be cancelled.');
    const store = await Store.findById(order.storeId);
    const deadline =
      order.cancelUntil ||
      new Date(order.createdAt.getTime() + (store?.policies.cancelHours || 48) * 3600000);
    if (new Date() > deadline)
      throw new ApiError(409, 'The cancellation window has closed (48 hours by default).');
    if (order.paymentStatus === 'paid') await refundOrder(order, 'customer_cancellation');
    else {
      await releaseHold(order);
      await PaymentIntent.updateOne({ orderId: order._id }, { $set: { status: 'cancelled' } });
      order.paymentStatus = 'failed';
    }
    order.status = 'cancelled';
    await order.save();
    await Shipment.updateMany({ orderId: order._id }, { $set: { status: 'cancelled' } });
    return orderDetail(order);
  });
}
export async function buyAgain(req, orderId) {
  return commerceLock(async () => {
    const order = await ownedOrder(req, orderId);
    if (order.status === 'awaiting_payment')
      throw new ApiError(409, 'Finish or cancel the pending order before buying again.');
    const cart = await GuestSession.findById(req.sessionId);
    for (const line of order.items) {
      const book = await accessibleBook(line.bookId, req.member);
      const current = cart.cart.find((i) => i.bookId === line.bookId);
      const quantity = (current?.quantity || 0) + line.quantity;
      if (!book || book.stock < quantity || quantity > 5)
        throw new ApiError(
          409,
          'Cannot reorder ' + line.title + ': stock, membership, or quantity limit changed.',
        );
    }
    for (const line of order.items) {
      const current = cart.cart.find((i) => i.bookId === line.bookId);
      if (current) current.quantity += line.quantity;
      else cart.cart.push({ bookId: line.bookId, quantity: line.quantity });
    }
    if (cart.cart.length > 20) throw new ApiError(400, 'Your bag can hold 20 different titles.');
    await cart.save();
    return hydrateSession(cart, req.member);
  });
}
export async function requestReturn(req, orderId, reason) {
  return commerceLock(async () => {
    const order = await ownedOrder(req, orderId);
    const previous = await ReturnRequest.findOne({ orderId });
    if (previous) return { returnRequest: previous, order: await orderDetail(order) };
    if (order.status !== 'delivered')
      throw new ApiError(409, 'Returns can be requested after delivery.');
    const store = await Store.findById(order.storeId);
    if (Date.now() - order.deliveredAt.getTime() > (store?.policies.returnDays || 14) * 86400000)
      throw new ApiError(409, 'The return window has closed.');
    const shipment = await Shipment.create({
      _id: id('SHP'),
      orderId,
      kind: 'return',
      status: 'ready',
      trackingCode: id('RETURN'),
      address: {
        name: 'Chapterhouse Returns',
        address: '100 Fictional Warehouse Road',
        city: 'Booktown',
        postalCode: '10001',
      },
    });
    const result = await ReturnRequest.create({
      _id: id('RET'),
      orderId,
      userId: order.userId,
      sessionId: order.sessionId,
      reason,
      status: 'requested',
      shipmentId: shipment._id,
    });
    order.status = 'return_requested';
    await order.save();
    return { returnRequest: result, order: await orderDetail(order) };
  });
}
export async function receiveReturn(returnId) {
  return commerceLock(async () => {
    const ret = await ReturnRequest.findById(returnId);
    if (!ret) throw new ApiError(404, 'Return not found.');
    const order = await Order.findById(ret.orderId);
    if (ret.status !== 'completed') {
      await refundOrder(order, 'returned_goods');
      order.status = 'returned';
      await order.save();
      ret.status = 'completed';
      await ret.save();
      await Shipment.updateOne({ _id: ret.shipmentId }, { $set: { status: 'received' } });
    }
    return { returnRequest: ret, order: await orderDetail(order) };
  });
}
export async function moveShipment(shipmentId, status) {
  return commerceLock(async () => {
    const shipment = await Shipment.findById(shipmentId);
    if (!shipment) throw new ApiError(404, 'Shipment not found.');
    const order = await Order.findById(shipment.orderId);
    if (
      shipment.kind !== 'outbound' ||
      !(
        (shipment.status === 'ready' && status === 'shipped') ||
        (shipment.status === 'shipped' && status === 'delivered')
      )
    )
      throw new ApiError(409, 'Invalid shipment transition.');
    if (order.paymentStatus !== 'paid' || !['confirmed', 'shipped'].includes(order.status))
      throw new ApiError(409, 'Order is not eligible for shipment.');
    shipment.status = status;
    await shipment.save();
    order.status = status;
    if (status === 'delivered') order.deliveredAt = new Date();
    await order.save();
    return orderDetail(order);
  });
}
export async function listOrders(req) {
  return commerceLock(async () => {
    await expirePending();
    const orders = await Order.find(ownerFilter(req)).sort({ createdAt: -1 }).limit(50);
    return Promise.all(orders.map(orderDetail));
  });
}
