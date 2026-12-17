import mongoose from 'mongoose';
const { Schema } = mongoose;
const bookSchema = new Schema(
  {
    _id: String,
    title: { type: String, required: true },
    author: String,
    publisher: { type: String, default: 'Chapterhouse Editions' },
    storeId: { type: String, default: 'chapterhouse' },
    catalogId: { type: String, default: 'classics' },
    coverId: String,
    metadataVersion: { type: Number, default: 0 },
    genre: String,
    priceCents: { type: Number, min: 0, required: true },
    originalPriceCents: Number,
    rating: Number,
    reviews: Number,
    pages: Number,
    year: Number,
    description: String,
    tags: [String],
    coverColor: String,
    coverInk: String,
    coverStyle: String,
    stock: { type: Number, min: 0, default: 0 },
    format: String,
    featured: Boolean,
    newArrival: Boolean,
  },
  { versionKey: false },
);
bookSchema.index({ genre: 1, priceCents: 1 });
export const Book = mongoose.model('Book', bookSchema);
const sessionSchema = new Schema(
  {
    _id: String,
    cart: [
      {
        _id: false,
        bookId: { type: String, required: true },
        quantity: { type: Number, min: 1, max: 5, required: true },
      },
    ],
    wishlist: [String],
  },
  { timestamps: true, optimisticConcurrency: true },
);
export const GuestSession = mongoose.model('GuestSession', sessionSchema);
const orderSchema = new Schema(
  {
    _id: String,
    sessionId: { type: String, required: true, index: true },
    idempotencyKey: { type: String, required: true },
    items: [{ _id: false, bookId: String, title: String, quantity: Number, priceCents: Number }],
    subtotalCents: Number,
    shippingCents: Number,
    totalCents: Number,
    customer: { name: String, email: String, address: String, city: String, postalCode: String },
    userId: { type: String, index: true },
    storeId: { type: String, default: 'chapterhouse' },
    paymentStatus: {
      type: String,
      default: 'legacy_demo',
      enum: ['legacy_demo', 'pending', 'paid', 'failed', 'refunded'],
    },
    paymentMethod: String,
    paymentIntentId: String,
    couponCode: String,
    discountCents: { type: Number, default: 0 },
    pointsUsed: { type: Number, default: 0 },
    shippingMethod: String,
    estimatedDelivery: Date,
    cancelUntil: Date,
    holdUntil: Date,
    paidAt: Date,
    deliveredAt: Date,
    refundedAt: Date,
    stockReserved: { type: Boolean, default: false },
    pointsReserved: { type: Boolean, default: false },
    cartSignature: String,
    status: {
      type: String,
      enum: [
        'processing',
        'confirmed',
        'failed',
        'awaiting_payment',
        'payment_failed',
        'cancelled',
        'shipped',
        'delivered',
        'return_requested',
        'returned',
        'expired',
      ],
      default: 'processing',
    },
  },
  { timestamps: true, versionKey: false },
);
orderSchema.index({ sessionId: 1, idempotencyKey: 1 }, { unique: true });
export const Order = mongoose.model('Order', orderSchema);
