import { Store } from './commerce/models.js';
import { accessFilter } from './commerce/catalog.js';
import { Book, GuestSession, Order } from './models.js';
import { randomUUID } from 'node:crypto';
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const escapeRegex = (value) =>
  Array.from(value)
    .map((c) => ('\\^$.*+?()[]{}|'.includes(c) ? '\\' + c : c))
    .join('');
export function moneyTotals(cart) {
  const subtotalCents = cart.reduce((sum, item) => sum + item.book.priceCents * item.quantity, 0);
  const shippingCents = subtotalCents === 0 || subtotalCents >= 3500 ? 0 : 399;
  return {
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
    freeShippingAtCents: 3500,
  };
}
export async function hydrateSession(session, member) {
  const ids = [...new Set([...session.cart.map((i) => i.bookId), ...session.wishlist])];
  const books = await Book.find({ _id: { $in: ids }, ...(await accessFilter(member)) }).lean();
  const byId = new Map(books.map((b) => [b._id, b]));
  const cart = session.cart
    .filter((i) => byId.has(i.bookId))
    .map((i) => ({ book: byId.get(i.bookId), quantity: i.quantity }));
  const preview = moneyTotals(cart);
  const storeIds = [...new Set(cart.map((line) => line.book.storeId || 'chapterhouse'))];
  if (storeIds.length === 1) {
    const store = await Store.findById(storeIds[0]).lean();
    if (store) {
      preview.freeShippingAtCents = store.policies.freeShippingCents;
      preview.shippingCents =
        preview.subtotalCents === 0 || preview.subtotalCents >= preview.freeShippingAtCents
          ? 0
          : store.policies.shippingCents;
      preview.totalCents = preview.subtotalCents + preview.shippingCents;
    }
  }
  return {
    cart,
    wishlist: session.wishlist.filter((id) => byId.has(id)).map((id) => byId.get(id)),
    ...preview,
    shippingIsEstimate: true,
    mixedStores: storeIds.length > 1,
  };
}
export async function findBooks({
  q = '',
  genre = '',
  sort = 'featured',
  maxPrice,
  limit = 100,
  newOnly = false,
  member,
  storeId,
  catalogId,
  brand,
} = {}) {
  const filter = await accessFilter(member);
  if (storeId) filter.storeId = storeId;
  if (catalogId) filter.catalogId = catalogId;
  if (brand) filter.publisher = brand;
  if (q.trim())
    filter.$and = q
      .trim()
      .split(/\s+/)
      .slice(0, 8)
      .map((word) => ({
        $or: ['title', 'author', 'tags', 'description'].map((key) => ({
          [key]: { $regex: escapeRegex(word), $options: 'i' },
        })),
      }));
  if (genre) filter.genre = { $regex: '^' + escapeRegex(genre) + '$', $options: 'i' };
  if (maxPrice !== undefined) filter.priceCents = { $lte: Math.round(maxPrice * 100) };
  if (newOnly) filter.newArrival = true;
  const sorts = {
    featured: { featured: -1, rating: -1, title: 1 },
    'price-asc': { priceCents: 1, title: 1 },
    'price-desc': { priceCents: -1, title: 1 },
    rating: { rating: -1, reviews: -1 },
    title: { title: 1 },
  };
  return Book.find(filter)
    .sort(sorts[sort] || sorts.featured)
    .limit(limit)
    .lean();
}
const locks = new Map();
// Serializes guest cart/checkout writes in this single-process demo. See production notes.
export async function sessionLock(id, fn) {
  const previous = locks.get(id) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const tail = previous.catch(() => {}).then(() => gate);
  locks.set(id, tail);
  await previous.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(id) === tail) locks.delete(id);
  }
}
export async function checkout(sessionId, customer, idempotencyKey, member) {
  return sessionLock(sessionId, async () => {
    const existing = await Order.findOne({ sessionId, idempotencyKey }).lean();
    if (existing) {
      if (existing.status === 'confirmed') return existing;
      throw new ApiError(
        409,
        'This checkout is already processing or failed. Refresh your bag and try again.',
      );
    }
    const session = await GuestSession.findById(sessionId);
    const hydrated = await hydrateSession(session, member);
    if (!hydrated.cart.length) throw new ApiError(400, 'Your book bag is empty.');
    const order = await Order.create({
      _id: 'CH-' + randomUUID().slice(0, 8).toUpperCase(),
      sessionId,
      idempotencyKey,
      customer,
      items: hydrated.cart.map(({ book, quantity }) => ({
        bookId: book._id,
        title: book.title,
        quantity,
        priceCents: book.priceCents,
      })),
      ...moneyTotals(hydrated.cart),
      status: 'processing',
    });
    const reserved = [];
    try {
      for (const item of order.items) {
        const book = await Book.findOneAndUpdate(
          { _id: item.bookId, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { returnDocument: 'after' },
        );
        if (!book)
          throw new ApiError(
            409,
            item.title + ' no longer has enough stock. Please update your bag.',
          );
        reserved.push(item);
      }
    } catch (error) {
      for (const item of reserved)
        await Book.updateOne({ _id: item.bookId }, { $inc: { stock: item.quantity } });
      order.status = 'failed';
      await order.save();
      throw error;
    }
    // Persist confirmation before clearing cart; duplicate requests return the same order.
    order.stockReserved = true;
    order.status = 'confirmed';
    await order.save();
    session.cart = [];
    await session.save();
    return order.toObject();
  });
}
export function publicOrder(order) {
  const { sessionId, idempotencyKey, ...safe } = order;
  return safe;
}
