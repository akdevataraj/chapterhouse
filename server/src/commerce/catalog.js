import { Book, Order } from '../models.js';
import { Store, StoreCatalog, Coupon } from './models.js';
import { ApiError } from '../services.js';
export async function seedCommerce() {
  await Store.updateOne(
    { _id: 'chapterhouse' },
    {
      $setOnInsert: {
        name: 'Chapterhouse',
        description: 'Thoughtful books for curious readers.',
        active: true,
        policies: { shippingCents: 399, freeShippingCents: 3500, cancelHours: 48, returnDays: 14 },
      },
    },
    { upsert: true },
  );
  await StoreCatalog.updateOne(
    { _id: 'classics' },
    { $setOnInsert: { storeId: 'chapterhouse', name: 'The Classics', public: true, active: true } },
    { upsert: true },
  );
  await StoreCatalog.updateOne(
    { _id: 'reading-room' },
    {
      $setOnInsert: {
        storeId: 'chapterhouse',
        name: 'Members’ Reading Room',
        public: false,
        active: true,
      },
    },
    { upsert: true },
  );
  await Coupon.updateOne(
    { _id: 'READ10' },
    { $setOnInsert: { percent: 10, minSubtotalCents: 1000, maxDiscountCents: 1000, active: true } },
    { upsert: true },
  );
  const publishers = ['Chapterhouse Classics', 'Riverbank Press', 'Northlight Editions'];
  const books = await Book.collection.find({}).toArray();
  for (let i = 0; i < books.length; i++) {
    const raw = books[i];
    if (raw.metadataVersion === 1) continue;
    await Book.updateOne(
      { _id: raw._id },
      {
        $set: {
          publisher:
            raw.publisher && raw.publisher !== 'Chapterhouse Editions'
              ? raw.publisher
              : publishers[i % 3],
          storeId: raw.storeId || 'chapterhouse',
          catalogId: raw._id === 'frankenstein' ? 'reading-room' : raw.catalogId || 'classics',
          metadataVersion: 1,
        },
      },
    );
  }
  // Successful v1 quick-demo orders already deducted inventory. Backfill only the reservation flag.
  await Order.collection.updateMany(
    {
      status: 'confirmed',
      stockReserved: { $ne: true },
      $or: [{ paymentStatus: { $exists: false } }, { paymentStatus: 'legacy_demo' }],
    },
    { $set: { stockReserved: true, paymentStatus: 'legacy_demo' } },
  );
}
export async function accessFilter(member) {
  const stores = await Store.find({ active: true }).distinct('_id');
  const filter = { active: true, storeId: { $in: stores } };
  if (member?.role !== 'admin')
    filter.$or = [{ public: true }, { _id: { $in: member?.entitlements || [] } }];
  const ids = await StoreCatalog.find(filter).distinct('_id');
  return { catalogId: { $in: ids } };
}
export async function accessibleBook(id, member) {
  return Book.findOne({ _id: id, ...(await accessFilter(member)) }).lean();
}
export async function recommendations(member, limit = 4) {
  let purchased = [],
    genres = [];
  const access = await accessFilter(member);
  if (member) {
    const orders = await Order.find({
      userId: member._id,
      paymentStatus: 'paid',
      status: { $nin: ['cancelled', 'returned', 'payment_failed', 'expired'] },
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    purchased = [...new Set(orders.flatMap((o) => o.items.map((i) => i.bookId)))];
    genres = await Book.find({ _id: { $in: purchased } }).distinct('genre');
  }
  let books = genres.length
    ? await Book.find({
        $and: [access, { genre: { $in: genres }, _id: { $nin: purchased }, stock: { $gt: 0 } }],
      })
        .sort({ rating: -1 })
        .limit(limit)
        .lean()
    : [];
  const basedOnHistory = books.length > 0;
  if (books.length < limit)
    books.push(
      ...(await Book.find({
        $and: [
          access,
          { _id: { $nin: [...purchased, ...books.map((b) => b._id)] }, stock: { $gt: 0 } },
        ],
      })
        .sort({ rating: -1, reviews: -1 })
        .limit(limit - books.length)
        .lean()),
    );
  return {
    books,
    source: basedOnHistory ? 'order_history' : 'popular',
    reason: basedOnHistory
      ? 'Based on genres in your paid order history.'
      : 'Popular books; complete a paid demo order for personalized suggestions.',
  };
}
export async function relatedBooks(id, member) {
  const book = await accessibleBook(id, member);
  if (!book) throw new ApiError(404, 'Book not found or unavailable to this membership.');
  const access = await accessFilter(member);
  const related = await Book.find({
    $and: [access, { _id: { $ne: id }, genre: book.genre, stock: { $gt: 0 } }],
  })
    .sort({ rating: -1 })
    .limit(3)
    .lean();
  const upsell = await Book.find({
    $and: [
      access,
      {
        _id: { $ne: id },
        genre: book.genre,
        priceCents: { $gt: book.priceCents },
        stock: { $gt: 0 },
      },
    ],
  })
    .sort({ priceCents: 1 })
    .limit(2)
    .lean();
  const crossSell = await Book.find({
    $and: [
      access,
      {
        _id: { $nin: [id, ...related.map((b) => b._id), ...upsell.map((b) => b._id)] },
        genre: { $ne: book.genre },
        stock: { $gt: 0 },
      },
    ],
  })
    .sort({ rating: -1 })
    .limit(2)
    .lean();
  return { related, upsell, crossSell };
}
export function businessDate(days, now = new Date()) {
  const date = new Date(now);
  date.setUTCHours(17, 0, 0, 0);
  let n = 0;
  while (n < days) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (![0, 6].includes(date.getUTCDay())) n++;
  }
  return date;
}
export async function deliveryQuote(
  postalCode = '10001',
  method = 'standard',
  subtotalCents = 0,
  storeId = 'chapterhouse',
) {
  if (!/^\d{5}(?:-\d{4})?$/.test(postalCode))
    throw new ApiError(400, 'Use a five-digit US ZIP code for this delivery simulator.');
  const store = await Store.findOne({ _id: storeId, active: true }).lean();
  if (!store) throw new ApiError(404, 'Store is unavailable.');
  const region =
    Number(postalCode[0]) >= 8 ? 'West' : Number(postalCode[0]) <= 3 ? 'East' : 'Central';
  const days = method === 'express' ? 2 : region === 'West' ? 5 : region === 'East' ? 3 : 4;
  const base =
    store.policies.shippingCents + (region === 'West' ? 200 : region === 'Central' ? 100 : 0);
  return {
    region,
    method,
    businessDays: days,
    estimatedDelivery: businessDate(days),
    shippingCents:
      method === 'express'
        ? base + 799
        : subtotalCents >= store.policies.freeShippingCents
          ? 0
          : base,
    freeShippingAtCents: store.policies.freeShippingCents,
    provider: 'chapterhouse-demo-carrier',
    notice:
      'Illustrative US delivery estimate. Weekends excluded; holidays not modeled. No real carrier booking.',
  };
}
