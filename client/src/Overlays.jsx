import { useEffect, useId, useRef, useState } from 'react';
import {
  X,
  Heart,
  ShoppingBag,
  Plus,
  Minus,
  ArrowRight,
  ArrowLeft,
  Star,
  BookOpen,
  Truck,
  ShieldCheck,
  Check,
  Package,
  LoaderCircle,
  Leaf,
  Sparkles,
} from 'lucide-react';
import { api, cover, usd } from './api.js';
export function Modal({ title, eyebrow, children, onClose, className = '' }) {
  const ref = useRef();
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={'modal ' + className}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content">
        <header className="modal-header">
          <div>
            {eyebrow && <span className="eyebrow">{eyebrow}</span>}
            <h2 id={id}>{title}</h2>
          </div>
          <button className="icon-button close-button" aria-label="Close dialog" onClick={onClose}>
            <X size={21} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function BookDialog({ book, saved, onClose, add, toggleSave, busy, extra }) {
  return (
    <Modal
      title="A closer look"
      eyebrow="THE CHAPTERHOUSE EDITIONS"
      onClose={onClose}
      className="book-dialog"
    >
      <div className="book-detail">
        <div className="detail-art" style={{ background: book.coverColor + '2a' }}>
          <img src={cover(book)} alt={book.title + ' cover'} />
        </div>
        <div className="detail-copy">
          <span className="eyebrow">
            {book.genre} · {book.format}
          </span>
          <h3>{book.title}</h3>
          <p className="detail-author">by {book.author}</p>
          <div className="detail-rating">
            <Star size={14} fill="currentColor" />
            {book.rating.toFixed(1)}{' '}
            <span>({book.reviews.toLocaleString()} illustrative ratings)</span>
          </div>
          <p className="description">{book.description}</p>
          <div className="detail-facts">
            <span>
              <strong>{book.pages}</strong> pages
            </span>
            <span>
              <strong>{book.year > 0 ? book.year : Math.abs(book.year) + ' BCE'}</strong> first
              published
            </span>
          </div>
          <div className="tag-list">
            {book.tags.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
          <div className="detail-price">
            <strong>{usd(book.priceCents)}</strong>
            <s>{usd(book.originalPriceCents)}</s>
            <span>Demo edition</span>
          </div>
          <span className="in-stock">
            <span className="online-dot" />
            {book.stock
              ? 'In stock · ' + book.stock + ' copies available'
              : 'Currently out of stock'}
          </span>
          <div className="detail-buttons">
            <button
              className="button primary"
              disabled={busy || !book.stock}
              onClick={() => add(book)}
            >
              <ShoppingBag size={17} /> Add to book bag
            </button>
            <button
              className={'button outline ' + (saved ? 'is-saved' : '')}
              disabled={busy}
              onClick={() => toggleSave(book)}
              aria-label={saved ? 'Remove from reading list' : 'Save to reading list'}
            >
              <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
            </button>
          </div>
          <span className="subtle-note">
            <Truck size={15} /> Final delivery cost and date are shown at checkout.
          </span>
        </div>
      </div>
      {extra}
    </Modal>
  );
}
export function CartDialog({ session, onClose, updateCart, busy, onCheckout, onBrowse }) {
  const count = session.cart.reduce((n, i) => n + i.quantity, 0);
  const remaining = Math.max(0, (session.freeShippingAtCents || 3500) - session.subtotalCents);
  return (
    <Modal
      title={'Your book bag (' + count + ')'}
      eyebrow="A FEW GOOD CHOICES"
      onClose={onClose}
      className="drawer cart-dialog"
    >
      {!count ? (
        <div className="empty-state">
          <ShoppingBag size={40} strokeWidth={1} />
          <h3>Your next chapter is waiting.</h3>
          <p>Let’s find a good book to bring home.</p>
          <button className="button primary" onClick={onBrowse}>
            Explore the shelves <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <>
          <div className="shipping-progress">
            <span>
              <Truck size={16} />
              {remaining
                ? 'You’re ' + usd(remaining) + ' away from free shipping.'
                : 'Your books are coming with free shipping.'}
            </span>
            <div>
              <i
                style={{
                  width:
                    Math.min(
                      100,
                      (session.subtotalCents / (session.freeShippingAtCents || 3500)) * 100,
                    ) + '%',
                }}
              />
            </div>
          </div>
          <div className="cart-items">
            {session.cart.map(({ book, quantity }) => (
              <article className="cart-item" key={book._id}>
                <img src={cover(book)} alt={book.title + ' cover'} />
                <div className="cart-item-copy">
                  <h3>{book.title}</h3>
                  <p>{book.author}</p>
                  <span className="book-genre">{book.format}</span>
                  <div className="quantity-control">
                    <button
                      aria-label={'Decrease quantity of ' + book.title}
                      disabled={busy}
                      onClick={() => updateCart(book, quantity - 1)}
                    >
                      <Minus size={13} />
                    </button>
                    <span aria-label="Quantity">{quantity}</span>
                    <button
                      aria-label={'Increase quantity of ' + book.title}
                      disabled={busy || quantity >= 5 || quantity >= book.stock}
                      onClick={() => updateCart(book, quantity + 1)}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
                <div className="cart-item-end">
                  <strong>{usd(book.priceCents * quantity)}</strong>
                  <button
                    className="small-link"
                    disabled={busy}
                    onClick={() => updateCart(book, 0)}
                  >
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="cart-summary">
            <div>
              <span>Book subtotal</span>
              <strong>{usd(session.subtotalCents)}</strong>
            </div>
            <div>
              <span>Shipping estimate</span>
              <span>{session.shippingCents ? usd(session.shippingCents) : 'On us'}</span>
            </div>
            <div className="total-row">
              <span>Total</span>
              <strong>{usd(session.totalCents)}</strong>
            </div>
            <button className="button primary full-width" disabled={busy} onClick={onCheckout}>
              Continue to demo checkout <ArrowRight size={17} />
            </button>
            <p className="checkout-note">
              <ShieldCheck size={14} /> Demo only. Final ZIP/service shipping is quoted at checkout.
            </p>
            <button className="text-button continue-browsing" onClick={onBrowse}>
              Keep exploring the shelves
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
export function CheckoutDialog({ session, onClose, onSuccess }) {
  const [fields, setFields] = useState({
      name: '',
      email: '',
      address: '',
      city: '',
      postalCode: '',
    }),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const key = useRef(crypto.randomUUID());
  function fill() {
    setFields({
      name: 'Demo Reader',
      email: 'reader@example.com',
      address: '123 Storybook Lane',
      city: 'Booktown',
      postalCode: '10001',
    });
  }
  async function submit(e) {
    e.preventDefault();
    if (!consent || busy) return;
    setBusy(true);
    setError('');
    try {
      const { order } = await api('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': key.current },
        body: JSON.stringify(fields),
      });
      await onSuccess(order);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) key.current = crypto.randomUUID();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Make it your next chapter."
      eyebrow="DEMO CHECKOUT"
      onClose={() => {
        if (!busy) onClose();
      }}
      className="checkout-dialog"
    >
      <div className="demo-notice">
        <ShieldCheck size={20} />
        <div>
          <strong>Just a demo. Not a real purchase.</strong>
          <p>
            No payments are collected and no books will be shipped. Please use fictional details.
          </p>
        </div>
      </div>
      <form onSubmit={submit}>
        <div className="form-intro">
          <h3>Reader details</h3>
          <button type="button" className="small-link" onClick={fill}>
            Use sample details <Sparkles size={13} />
          </button>
        </div>
        <div className="form-grid">
          {[
            ['name', 'Name', 'text', 'A fictional reader', 100],
            ['email', 'Email', 'email', 'reader@example.com', 254],
            ['address', 'Street address', 'text', '123 Storybook Lane', 200],
            ['city', 'City', 'text', 'Booktown', 80],
            ['postalCode', 'Postal code', 'text', '10001', 16],
          ].map(([key, label, type, placeholder, max]) => (
            <label key={key} className={key === 'address' ? 'span-two' : ''}>
              {label}
              <input
                required
                type={type}
                maxLength={max}
                minLength={
                  key === 'name' || key === 'city'
                    ? 2
                    : key === 'address'
                      ? 5
                      : key === 'postalCode'
                        ? 3
                        : undefined
                }
                placeholder={placeholder}
                value={fields[key]}
                onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
                autoComplete="off"
              />
            </label>
          ))}
        </div>
        <div className="order-mini-summary">
          <h3>Your chapter, in a nutshell</h3>
          {session.cart.map(({ book, quantity }) => (
            <div key={book._id}>
              <span>
                {quantity} × {book.title}
              </span>
              <span>{usd(book.priceCents * quantity)}</span>
            </div>
          ))}
          <div>
            <span>Shipping</span>
            <span>{session.shippingCents ? usd(session.shippingCents) : 'Free'}</span>
          </div>
          <div className="total-row">
            <strong>Total · USD</strong>
            <strong>{usd(session.totalCents)}</strong>
          </div>
        </div>
        <label className="consent-label">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            required
          />
          <span>
            I understand this creates a demo order only. There is no real payment or delivery.
          </span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary full-width" type="submit" disabled={busy || !consent}>
          {busy ? (
            <>
              <LoaderCircle size={17} className="spin" /> Saving your demo order…
            </>
          ) : (
            <>
              Place demo order · {usd(session.totalCents)} <ArrowRight size={17} />
            </>
          )}
        </button>
        <button
          type="button"
          className="text-button continue-browsing"
          disabled={busy}
          onClick={onClose}
        >
          <ArrowLeft size={14} /> Back to your bag
        </button>
      </form>
    </Modal>
  );
}
export function SuccessDialog({ order, onClose }) {
  return (
    <Modal
      title="A new chapter, confirmed."
      eyebrow="YOUR DEMO ORDER IS SAVED"
      onClose={onClose}
      className="success-dialog"
    >
      <div className="success-icon">
        <Check size={36} />
      </div>
      <p className="success-message">Thank you for stopping by our little bookshop.</p>
      <div className="order-receipt">
        <div>
          <span>Order reference</span>
          <strong>{order._id}</strong>
        </div>
        <div>
          <span>Status</span>
          <span className="status-pill">Demo confirmed</span>
        </div>
        {order.items.map((i) => (
          <div key={i.bookId}>
            <span>
              {i.quantity} × {i.title}
            </span>
            <span>{usd(i.priceCents * i.quantity)}</span>
          </div>
        ))}
        {order.discountCents > 0 && (
          <div>
            <span>Coupon saving</span>
            <span>−{usd(order.discountCents)}</span>
          </div>
        )}
        {order.pointsUsed > 0 && (
          <div>
            <span>Gift points redeemed</span>
            <span>−{usd(order.pointsUsed)}</span>
          </div>
        )}
        <div>
          <span>Shipping</span>
          <span>{usd(order.shippingCents || 0)}</span>
        </div>
        <div className="total-row">
          <strong>Demo total</strong>
          <strong>{usd(order.totalCents)}</strong>
        </div>
      </div>
      <p className="subtle-note">
        No money was charged. No email is sent. No physical books are shipped. Find this order under
        “Your demo orders” in the footer.
      </p>
      <button className="button primary full-width" onClick={onClose}>
        Back to the bookshop <ArrowRight size={16} />
      </button>
    </Modal>
  );
}
export function OrdersDialog({ onClose }) {
  const [data, setData] = useState(null),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api('/orders')
      .then((d) => {
        if (active) setData(d.orders);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <Modal
      title="Your little library of orders."
      eyebrow="SAVED IN THIS BROWSER SESSION"
      onClose={onClose}
    >
      <p className="subtle-note">
        Demo orders only. Keeping your browser cookie lets you return to these orders.
      </p>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p className="loading-line">
          <LoaderCircle size={18} className="spin" /> Opening your orders…
        </p>
      ) : !data.length ? (
        <div className="empty-state">
          <Package size={36} />
          <h3>No chapters here just yet.</h3>
          <p>Your confirmed demo orders will appear here.</p>
        </div>
      ) : (
        <div className="order-history">
          {data.map((o) => (
            <article key={o._id}>
              <header>
                <strong>{o._id}</strong>
                <span className="status-pill">Demo confirmed</span>
              </header>
              <time>
                {new Date(o.createdAt).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </time>
              {o.items.map((i) => (
                <p key={i.bookId}>
                  {i.quantity} × {i.title}
                </p>
              ))}
              <strong>{usd(o.totalCents)}</strong>
            </article>
          ))}
        </div>
      )}
    </Modal>
  );
}
export function InfoDialog({ type, onClose, shelves }) {
  const titles = {
    about: 'A small bookshop. A big world.',
    shipping: 'Good to know before you go.',
    privacy: 'Your privacy, in plain language.',
    collections: 'Follow your curiosity.',
  };
  return (
    <Modal
      title={titles[type]}
      eyebrow="WELCOME TO CHAPTERHOUSE"
      onClose={onClose}
      className="info-dialog"
    >
      {type === 'about' ? (
        <div className="prose">
          <BookOpen size={37} strokeWidth={1} />
          <p>
            We believe a well-chosen book can change the shape of an afternoon. Chapterhouse brings
            together enduring stories and thoughtful ideas, with a little help finding your next
            read.
          </p>
          <h3>A working MERN demo</h3>
          <p>
            This is an educational, open-source project built with MongoDB, Express, React, and
            Node.js. It is not an operating retailer. Prices, stock, discounts, and reader ratings
            are illustrative, not real customer reviews.
          </p>
          <h3>Made with open resources</h3>
          <p>
            Our classic titles are public-domain works in the United States. All cover illustrations
            and catalog descriptions were created for this project. These are demo print editions;
            book text and e-books are not included. Copyright and translation rights vary by
            country.
          </p>
        </div>
      ) : type === 'shipping' ? (
        <div className="prose">
          <h3>What does shipping cost?</h3>
          <p>
            The demo calculates $3.99 shipping, or free shipping when your book subtotal is $35 or
            more. All prices are USD. Taxes are not modeled.
          </p>
          <h3>Will anything actually be sent?</h3>
          <p>
            No. Checkout creates a MongoDB demo order only. There are no real payments, deliveries,
            confirmation emails, or return claims.
          </p>
          <h3>How does the concierge work?</h3>
          <p>
            By default it is a transparent, rule-based catalog guide—not a language model. Connect a
            local Ollama model to enable AI tool-calling. The concierge can search, compare, and
            read book details. It cannot place orders or change your bag.
          </p>
          <h3>Where is my bag saved?</h3>
          <p>
            Your bag and wishlist are saved in MongoDB and linked to this browser using a signed,
            HTTP-only guest cookie. No account is required.
          </p>
        </div>
      ) : type === 'privacy' ? (
        <div className="prose">
          <h3>What is stored?</h3>
          <p>
            A random guest-session cookie links to your bag, reading list, and demo orders in
            MongoDB. Order details you enter are stored locally in your configured database. Use
            fictional details for testing.
          </p>
          <h3>Where do chat messages go?</h3>
          <p>
            Guided mode processes requests on the Node server without an external AI service. If
            Ollama is enabled, your messages and relevant catalog information are sent to your
            configured Ollama endpoint. The app does not save chat history to MongoDB. No analytics
            or advertising trackers are included.
          </p>
          <h3>Is this production-ready?</h3>
          <p>
            No. This educational demo needs production authentication, privacy retention/deletion
            controls, replica-set order transactions, hardened deployment, and a real payment
            integration before accepting customers or personal data. See the included security
            guide.
          </p>
        </div>
      ) : (
        <div className="collection-options">
          {[
            ['Nature', 'A breath of fresh air', 'For noticing the world around you.'],
            ['Mystery', 'A curious turn of events', 'A puzzle for an unhurried evening.'],
            ['Philosophy', 'A different point of view', 'Big ideas, one page at a time.'],
            ['Fantasy', 'A little room for wonder', 'Follow a rabbit hole somewhere new.'],
            ['Poetry', 'Something to sit with', 'A few words. A different kind of light.'],
            ['Adventure', 'Beyond the familiar', 'A new horizon on every page.'],
          ].map(([g, t, d]) => (
            <button key={g} onClick={() => shelves({ selectedGenre: g })}>
              <span className="eyebrow">{g}</span>
              <h3>{t}</h3>
              <p>{d}</p>
              <ArrowRight size={19} />
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
