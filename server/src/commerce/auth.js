import {
  randomUUID,
  randomBytes,
  scrypt as rawScrypt,
  timingSafeEqual,
  createHash,
} from 'node:crypto';
import { promisify } from 'node:util';
import { User, AuthSession, Ledger } from './models.js';
import { GuestSession, Order, Book } from '../models.js';
import { config } from '../config.js';
import { ApiError } from '../services.js';
const scrypt = promisify(rawScrypt);
const tokenHash = (token) => createHash('sha256').update(token).digest('hex');
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await scrypt(password, salt, 64)).toString('hex');
}
export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const actual = await scrypt(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export const safeMember = (u) =>
  u
    ? {
        _id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        entitlements: u.entitlements,
        walletCents: u.walletCents,
        giftCents: u.giftCents,
        points: u.points,
      }
    : null;
export async function resolveMember(req, res, next) {
  const token = req.signedCookies.chapterhouse_auth;
  if (token && typeof token === 'string') {
    const auth = await AuthSession.findOne({
      _id: tokenHash(token),
      expiresAt: { $gt: new Date() },
    }).lean();
    if (auth) req.member = await User.findById(auth.userId);
  }
  next();
}
export function requireMember(req, res, next) {
  if (!req.member) throw new ApiError(401, 'Please sign in to use this feature.');
  next();
}
export function requireAdmin(req, res, next) {
  if (!req.member) throw new ApiError(401, 'Please sign in.');
  if (req.member.role !== 'admin') throw new ApiError(403, 'Administrator permission is required.');
  next();
}
export function rotateGuestCookie(res) {
  res.cookie('chapterhouse_session', randomUUID(), {
    signed: true,
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
    maxAge: 30 * 86400000,
    path: '/api',
  });
}
export async function createMember({ name, email, password, role = 'customer' }) {
  if (await User.exists({ email }))
    throw new ApiError(409, 'An account with that email already exists.');
  const user = await User.create({
    _id: randomUUID(),
    name,
    email,
    passwordHash: await hashPassword(password),
    role,
    cartSessionId: randomUUID(),
  });
  await GuestSession.create({ _id: user.cartSessionId, cart: [], wishlist: [] });
  await Ledger.insertMany(
    [
      ['wallet', 5000],
      ['gift', 2500],
      ['points', 200],
    ].map(([balanceType, amount]) => ({
      _id: randomUUID(),
      userId: user._id,
      kind: 'demo_welcome',
      balanceType,
      amount,
      note: 'Fictional welcome credit. No cash value.',
    })),
  );
  return user;
}
export async function loginMember(req, res, user) {
  const sourceId = req.guestSessionId || req.sessionId;
  const source = await GuestSession.findById(sourceId);
  const destination = await GuestSession.findById(user.cartSessionId);
  if (source && source._id !== destination._id) {
    for (const line of source.cart) {
      const book = await Book.findById(line.bookId);
      if (!book?.stock) continue;
      const existing = destination.cart.find((i) => i.bookId === line.bookId);
      const quantity = Math.min(5, book.stock, (existing?.quantity || 0) + line.quantity);
      if (existing) existing.quantity = quantity;
      else if (destination.cart.length < 20)
        destination.cart.push({ bookId: line.bookId, quantity });
    }
    destination.wishlist = [...new Set([...destination.wishlist, ...source.wishlist])];
    await destination.save();
    await Order.updateMany(
      { sessionId: sourceId, $or: [{ userId: { $exists: false } }, { userId: null }] },
      { $set: { userId: user._id, sessionId: user.cartSessionId } },
    );
    source.cart = [];
    source.wishlist = [];
    await source.save();
  }
  const previous = req.signedCookies.chapterhouse_auth;
  if (previous) await AuthSession.deleteOne({ _id: tokenHash(previous) });
  const token = randomBytes(32).toString('base64url');
  await AuthSession.create({
    _id: tokenHash(token),
    userId: user._id,
    expiresAt: new Date(Date.now() + 7 * 86400000),
  });
  res.cookie('chapterhouse_auth', token, {
    signed: true,
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
    maxAge: 7 * 86400000,
    path: '/api',
  });
  rotateGuestCookie(res);
  req.member = user;
  req.sessionId = user.cartSessionId;
}
export async function logoutMember(req, res) {
  const token = req.signedCookies.chapterhouse_auth;
  if (token) await AuthSession.deleteOne({ _id: tokenHash(token) });
  res.clearCookie('chapterhouse_auth', {
    path: '/api',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
  });
  rotateGuestCookie(res);
}
