import mongoose from 'mongoose';
import { Book, Order } from './models.js';
import { catalog } from './catalog.js';
export async function connectDatabase(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 7000 });
  await Order.init();
}
export async function seedCatalog() {
  // Non-destructive: existing inventory, customer sessions, and orders are preserved.
  await Book.bulkWrite(
    catalog.map((book) => ({
      updateOne: { filter: { _id: book._id }, update: { $setOnInsert: book }, upsert: true },
    })),
  );
  return Book.countDocuments();
}
