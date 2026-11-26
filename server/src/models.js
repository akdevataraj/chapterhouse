import mongoose from 'mongoose';
const { Schema } = mongoose;
const bookSchema = new Schema(
  {
    _id: String,
    title: { type: String, required: true },
    author: String,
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
    status: { type: String, enum: ['processing', 'confirmed', 'failed'], default: 'processing' },
  },
  { timestamps: true, versionKey: false },
);
orderSchema.index({ sessionId: 1, idempotencyKey: 1 }, { unique: true });
export const Order = mongoose.model('Order', orderSchema);
