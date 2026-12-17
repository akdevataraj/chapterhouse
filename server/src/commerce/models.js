import mongoose from 'mongoose';
const { Schema } = mongoose;
const options = { timestamps: true, versionKey: false };
export const User = mongoose.model(
  'User',
  new Schema(
    {
      _id: String,
      name: { type: String, required: true },
      email: { type: String, required: true, unique: true },
      passwordHash: { type: String, required: true, select: false },
      role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
      entitlements: { type: [String], default: ['classics', 'reading-room'] },
      cartSessionId: { type: String, required: true },
      walletCents: { type: Number, min: 0, default: 5000 },
      giftCents: { type: Number, min: 0, default: 2500 },
      points: { type: Number, min: 0, default: 200 },
    },
    options,
  ),
);
const auth = new Schema(
  {
    _id: String,
    userId: { type: String, index: true, required: true },
    expiresAt: { type: Date, required: true },
  },
  options,
);
auth.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const AuthSession = mongoose.model('AuthSession', auth);
export const Address = mongoose.model(
  'Address',
  new Schema(
    {
      _id: String,
      userId: { type: String, required: true, index: true },
      label: String,
      name: String,
      email: String,
      address: String,
      city: String,
      postalCode: String,
      country: { type: String, default: 'US' },
      isDefault: Boolean,
    },
    options,
  ),
);
export const Store = mongoose.model(
  'Store',
  new Schema(
    {
      _id: String,
      name: { type: String, required: true },
      description: String,
      active: { type: Boolean, default: true },
      policies: {
        shippingCents: { type: Number, default: 399 },
        freeShippingCents: { type: Number, default: 3500 },
        cancelHours: { type: Number, default: 48 },
        returnDays: { type: Number, default: 14 },
      },
    },
    options,
  ),
);
export const StoreCatalog = mongoose.model(
  'StoreCatalog',
  new Schema(
    {
      _id: String,
      storeId: { type: String, required: true, index: true },
      name: String,
      public: { type: Boolean, default: true },
      active: { type: Boolean, default: true },
    },
    options,
  ),
);
export const Coupon = mongoose.model(
  'Coupon',
  new Schema(
    {
      _id: String,
      percent: { type: Number, min: 1, max: 50 },
      minSubtotalCents: { type: Number, default: 0 },
      maxDiscountCents: { type: Number, default: 1000 },
      active: { type: Boolean, default: true },
      expiresAt: Date,
    },
    options,
  ),
);
export const PaymentIntent = mongoose.model(
  'PaymentIntent',
  new Schema(
    {
      _id: String,
      orderId: { type: String, required: true, unique: true },
      method: String,
      amountCents: Number,
      currency: { type: String, default: 'USD' },
      provider: { type: String, default: 'chapterhouse-sandbox' },
      status: {
        type: String,
        enum: ['created', 'succeeded', 'failed', 'refunded', 'cancelled'],
        default: 'created',
      },
    },
    options,
  ),
);
export const Ledger = mongoose.model(
  'Ledger',
  new Schema(
    {
      _id: String,
      userId: { type: String, index: true },
      orderId: String,
      kind: String,
      amount: Number,
      balanceType: { type: String, enum: ['wallet', 'gift', 'points'] },
      note: String,
    },
    options,
  ),
);
export const Refund = mongoose.model(
  'Refund',
  new Schema(
    {
      _id: String,
      orderId: { type: String, unique: true },
      paymentIntentId: String,
      method: String,
      amountCents: Number,
      reason: String,
      status: { type: String, default: 'completed' },
      provider: { type: String, default: 'chapterhouse-sandbox' },
    },
    options,
  ),
);
export const Shipment = mongoose.model(
  'Shipment',
  new Schema(
    {
      _id: String,
      orderId: { type: String, required: true, index: true },
      kind: { type: String, enum: ['outbound', 'return'] },
      status: {
        type: String,
        enum: ['ready', 'shipped', 'delivered', 'cancelled', 'received'],
        default: 'ready',
      },
      trackingCode: String,
      estimatedDelivery: Date,
      address: Schema.Types.Mixed,
      provider: { type: String, default: 'chapterhouse-demo-carrier' },
    },
    options,
  ),
);
export const ReturnRequest = mongoose.model(
  'ReturnRequest',
  new Schema(
    {
      _id: String,
      orderId: { type: String, required: true, unique: true },
      userId: String,
      sessionId: String,
      reason: String,
      status: { type: String, enum: ['requested', 'completed'], default: 'requested' },
      shipmentId: String,
    },
    options,
  ),
);
export const WebhookEvent = mongoose.model(
  'WebhookEvent',
  new Schema({ _id: String, intentId: String, type: String, result: Schema.Types.Mixed }, options),
);
