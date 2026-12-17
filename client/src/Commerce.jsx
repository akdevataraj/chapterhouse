import { useEffect, useRef, useState } from 'react';
import { api, cover, usd } from './api.js';
import { Modal } from './Overlays.jsx';
import './commerce.css';
const date = (value) =>
  value
    ? new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : '—';
function useData(url, revision = '') {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    if (!url) {
      setData(null);
      return;
    }
    api(url)
      .then((value) => {
        if (live) {
          setData(value);
          setError('');
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [url, revision, tick]);
  return { data, error, reload: () => setTick((n) => n + 1) };
}
function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  return {
    busy,
    error,
    message,
    run: async (fn) => {
      if (busy) return;
      setBusy(true);
      setError('');
      setMessage('');
      try {
        return await fn(setMessage);
      } catch (e) {
        setError(e.message);
      } finally {
        setBusy(false);
      }
    },
  };
}
function Notice({ action }) {
  return (
    <>
      {action.error && (
        <p className="form-error" role="alert">
          {action.error}
        </p>
      )}
      {action.message && (
        <p className="commerce-success" role="status">
          {action.message}
        </p>
      )}
    </>
  );
}
function Field({ label, children, ...props }) {
  return (
    <label className="commerce-field">
      {label}
      {children || <input {...props} />}
    </label>
  );
}
function DemoNotice() {
  return (
    <p className="commerce-notice">
      <strong>LOCAL COMMERCE SIMULATOR</strong> · Payments, balances and carriers are fictional. No
      real card details, money transfers or shipments.
    </p>
  );
}
export function CommerceBar({ data, filters, onFilters, onAccount, onOrders, onAdmin, onChanged }) {
  const action = useAction();
  return (
    <section className="commerce-bar section-wrap">
      <div className="commerce-bar-top">
        <span>
          {data.member ? 'Hello, ' + data.member.name : 'Welcome, guest'}{' '}
          <small>· local demo</small>
        </span>
        <div>
          <button onClick={onAccount}>
            {data.member ? 'Account & addresses' : 'Sign in / Register'}
          </button>
          <button onClick={onOrders}>Orders & tracking</button>
          {data.member?.role === 'admin' && <button onClick={onAdmin}>Store administration</button>}
          {data.member && (
            <button
              disabled={action.busy}
              onClick={() =>
                action.run(async () => {
                  await api('/auth/logout', { method: 'POST', body: '{}' });
                  await onChanged();
                })
              }
            >
              Sign out
            </button>
          )}
          <a href="/api-docs/" target="_blank" rel="noreferrer">
            Swagger API ↗
          </a>
        </div>
      </div>
      <div className="commerce-filters">
        <Field label="Store">
          <select
            aria-label="Select store"
            value={filters.storeId}
            onChange={(e) => onFilters({ ...filters, storeId: e.target.value, catalogId: '' })}
          >
            <option value="">All stores</option>
            {data.stores.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Catalog">
          <select
            aria-label="Select catalog"
            value={filters.catalogId}
            onChange={(e) => onFilters({ ...filters, catalogId: e.target.value })}
          >
            <option value="">All entitled catalogs</option>
            {data.catalogs
              .filter((c) => !filters.storeId || c.storeId === filters.storeId)
              .map((c) => (
                <option key={c._id} value={c._id} disabled={!c.accessible}>
                  {c.name}
                  {c.accessible ? '' : ' · sign in / entitlement required'}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Brand / publisher">
          <select
            aria-label="Browse brands"
            value={filters.brand}
            onChange={(e) => onFilters({ ...filters, brand: e.target.value })}
          >
            <option value="">All publishers</option>
            {data.brands.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </Field>
        <p>
          {data.member
            ? usd(data.member.walletCents) +
              ' demo wallet · ' +
              usd(data.member.giftCents) +
              ' gift · ' +
              data.member.points +
              ' points'
            : 'Members unlock the Reading Room, saved addresses and demo wallet benefits.'}
        </p>
      </div>
      <Notice action={action} />
    </section>
  );
}
export function Recommendations({ revision, onBook, onAdd }) {
  const { data } = useData('/recommendations', revision);
  if (!data?.books.length) return null;
  return (
    <section className="section-wrap commerce-recommendations">
      <span className="eyebrow">
        {data.source === 'order_history'
          ? 'YOUR PURCHASE HISTORY, THOUGHTFULLY USED'
          : 'A FEW GOOD PLACES TO START'}
      </span>
      <h2>
        {data.source === 'order_history'
          ? 'Chosen from your reading history.'
          : 'On the reading table.'}
      </h2>
      <p>{data.reason}</p>
      <div className="commerce-related-grid">
        {data.books.map((b) => (
          <div className="commerce-mini-book" key={b._id}>
            <button onClick={() => onBook(b)}>
              <img src={cover(b)} alt={b.title + ' cover'} />
              <span>
                <strong>{b.title}</strong>
                <small>{b.publisher}</small>
                <b>{usd(b.priceCents)}</b>
              </span>
            </button>
            <button className="small-link" onClick={() => onAdd(b)}>
              Add to bag
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
export function ProductExtras({ book, onBook }) {
  const [zip, setZip] = useState('10001'),
    [postalCode, setPostal] = useState('10001');
  const related = useData('/books/' + book._id + '/related');
  const delivery = useData(
    '/books/' + book._id + '/delivery?postalCode=' + encodeURIComponent(postalCode),
  );
  return (
    <div className="product-extras">
      <div className="commerce-delivery">
        <strong>Tentative delivery</strong>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPostal(zip);
          }}
        >
          <input
            aria-label="Delivery ZIP code"
            value={zip}
            onChange={(e) => setZip(e.target.value)}
            pattern="[0-9]{5}"
            maxLength={5}
            required
          />
          <button className="small-link">Check ZIP</button>
        </form>
        {delivery.data && (
          <p>
            <b>
              {new Date(delivery.data.estimatedDelivery).toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </b>{' '}
            · {delivery.data.region} · {delivery.data.businessDays} business days ·{' '}
            {usd(delivery.data.shippingCents)} shipping
            <br />
            <small>{delivery.data.notice}</small>
          </p>
        )}
        {delivery.error && <p role="alert">{delivery.error}</p>}
      </div>
      {[
        ['Related & recommended upgrades', related.data?.related || related.data?.upsell],
        ['Higher-priced alternatives', related.data?.upsell],
        ['A different shelf · cross-sell picks', related.data?.crossSell],
      ].map(
        ([title, books]) =>
          books?.length > 0 && (
            <section key={title}>
              <h3>{title}</h3>
              <div className="commerce-related-grid">
                {books.map((b) => (
                  <button className="commerce-mini-book" key={b._id} onClick={() => onBook(b)}>
                    <img src={cover(b)} alt={b.title + ' cover'} />
                    <span>
                      <strong>{b.title}</strong>
                      <small>{b.publisher}</small>
                      <b>{usd(b.priceCents)}</b>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ),
      )}
    </div>
  );
}
export function AccountDialog({ member, onClose, onChanged }) {
  const [register, setRegister] = useState(false),
    [name, setName] = useState(''),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState('');
  const action = useAction();
  return (
    <Modal
      title={member ? 'Your account & reading benefits' : 'Welcome to Chapterhouse'}
      eyebrow="MEMBER DOMAIN"
      onClose={onClose}
      className="commerce-dialog"
    >
      <DemoNotice />
      {!member ? (
        <>
          <div className="commerce-tabs">
            <button className={!register ? 'active' : ''} onClick={() => setRegister(false)}>
              Sign in
            </button>
            <button className={register ? 'active' : ''} onClick={() => setRegister(true)}>
              Create an account
            </button>
          </div>
          <form
            className="commerce-form"
            onSubmit={(e) => {
              e.preventDefault();
              action.run(async () => {
                await api(register ? '/auth/register' : '/auth/login', {
                  method: 'POST',
                  body: JSON.stringify({ ...(register ? { name } : {}), email, password }),
                });
                setPassword('');
                await onChanged();
              });
            }}
          >
            {register && (
              <Field
                label="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
              />
            )}
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />
            <Field
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={register ? 10 : 1}
              maxLength={128}
              required
              autoComplete={register ? 'new-password' : 'current-password'}
            />
            {register && (
              <p>
                Use fictional details. New accounts receive $50 demo wallet credit, $25 demo gift
                balance and 200 gift points (1 point = 1 cent). These have no cash value.
              </p>
            )}
            <Notice action={action} />
            <button className="button primary" disabled={action.busy}>
              {action.busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
            </button>
          </form>
        </>
      ) : (
        <>
          <p>
            <strong>{member.name}</strong> · {member.email} ·{' '}
            <span className="status-pill">{member.role}</span>
          </p>
          <p className="subtle-note">
            Catalog entitlements: {member.entitlements.join(', ') || 'Public catalogs only'}.
            Signing out invalidates this login and starts a fresh guest session.
          </p>
          <WalletPanel member={member} />
          <AddressBook member={member} onChanged={onChanged} />
        </>
      )}
    </Modal>
  );
}
function WalletPanel({ member }) {
  const { data, error } = useData(
    '/wallet',
    JSON.stringify([member.walletCents, member.giftCents, member.points]),
  );
  return (
    <section className="commerce-panel">
      <h3>Wallet, gift balance & points</h3>
      <div className="commerce-balances">
        <span>
          <b>{usd(member.walletCents)}</b>Demo wallet
        </span>
        <span>
          <b>{usd(member.giftCents)}</b>Gift balance
        </span>
        <span>
          <b>{member.points}</b>Gift points
        </span>
      </div>
      <details>
        <summary>View balance ledger</summary>
        {error && <p role="alert">{error}</p>}
        {data?.ledger.map((l) => (
          <div className="commerce-ledger" key={l._id}>
            <span>
              {l.kind.replaceAll('_', ' ')} · {l.balanceType}
            </span>
            <strong>
              {l.amount > 0 ? '+' : ''}
              {l.balanceType === 'points' ? l.amount : usd(l.amount)}
            </strong>
          </div>
        ))}
      </details>
    </section>
  );
}
const emptyAddress = {
  label: 'Home',
  name: '',
  email: '',
  address: '',
  city: '',
  postalCode: '10001',
  isDefault: false,
};
function AddressBook({ member, onChanged }) {
  const { data, error, reload } = useData('/addresses');
  const [fields, setFields] = useState({ ...emptyAddress, name: member.name, email: member.email }),
    [editing, setEditing] = useState('');
  const action = useAction();
  function edit(a) {
    setEditing(a._id);
    setFields(
      Object.fromEntries(Object.keys(emptyAddress).map((k) => [k, a[k] ?? emptyAddress[k]])),
    );
  }
  return (
    <section className="commerce-panel">
      <h3>Saved delivery addresses</h3>
      {error && <p role="alert">{error}</p>}
      <div className="commerce-addresses">
        {data?.addresses.map((a) => (
          <article key={a._id}>
            <strong>
              {a.label}
              {a.isDefault ? ' · Default' : ''}
            </strong>
            <p>
              {a.name}
              <br />
              {a.address}, {a.city} {a.postalCode}
            </p>
            <button className="small-link" onClick={() => edit(a)}>
              Edit
            </button>
            <button
              className="small-link"
              disabled={action.busy}
              onClick={() =>
                action.run(async () => {
                  await api('/addresses/' + a._id, { method: 'DELETE' });
                  reload();
                })
              }
            >
              Remove
            </button>
          </article>
        ))}
      </div>
      <form
        className="commerce-form"
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            await api('/addresses' + (editing ? '/' + editing : ''), {
              method: editing ? 'PUT' : 'POST',
              body: JSON.stringify(fields),
            });
            setEditing('');
            setFields({ ...emptyAddress, name: member.name, email: member.email });
            reload();
            await onChanged();
          });
        }}
      >
        <h4>{editing ? 'Edit address' : 'Add an address'}</h4>
        <AddressFields fields={fields} setFields={setFields} labelField />
        <label>
          <input
            type="checkbox"
            checked={fields.isDefault}
            onChange={(e) => setFields({ ...fields, isDefault: e.target.checked })}
          />{' '}
          Use as default
        </label>
        <Notice action={action} />
        <div className="commerce-actions">
          <button className="button primary" disabled={action.busy}>
            Save address
          </button>
          {editing && (
            <button
              type="button"
              className="button outline"
              onClick={() => {
                setEditing('');
                setFields({ ...emptyAddress, name: member.name, email: member.email });
              }}
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
function AddressFields({ fields, setFields, labelField = false }) {
  return (
    <div className="commerce-form-grid">
      {[
        ...(labelField ? [['label', 'Label', 'text']] : []),
        ['name', 'Recipient name', 'text'],
        ['email', 'Receipt email (not sent)', 'email'],
        ['address', 'Street address', 'text'],
        ['city', 'City', 'text'],
        ['postalCode', 'US ZIP code', 'text'],
      ].map(([key, label, type]) => (
        <Field
          key={key}
          label={label}
          type={type}
          value={fields[key] || ''}
          onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
          required
          minLength={key === 'name' || key === 'city' ? 2 : key === 'address' ? 5 : undefined}
          maxLength={key === 'postalCode' ? 5 : key === 'address' ? 200 : 100}
          pattern={key === 'postalCode' ? '[0-9]{5}' : undefined}
        />
      ))}
    </div>
  );
}
function QuoteSummary({ quote }) {
  return (
    <div className="commerce-totals">
      <div>
        <span>Books</span>
        <b>{usd(quote.subtotalCents)}</b>
      </div>
      <div>
        <span>Coupon saving</span>
        <b>−{usd(quote.discountCents || 0)}</b>
      </div>
      <div>
        <span>Gift points</span>
        <b>−{usd(quote.pointsUsed || 0)}</b>
      </div>
      <div>
        <span>Shipping</span>
        <b>{usd(quote.shippingCents)}</b>
      </div>
      <div className="total-row">
        <span>Total · USD</span>
        <b>{usd(quote.totalCents)}</b>
      </div>
      <p>Tentative delivery: {date(quote.estimatedDelivery)}</p>
    </div>
  );
}
export function CommerceCheckout({ session, member, onClose, onSuccess, onChanged, onOrders }) {
  const addresses = useData(member ? '/addresses' : null);
  const [selected, setSelected] = useState(''),
    [fields, setFields] = useState({
      name: member?.name || '',
      email: member?.email || '',
      address: '',
      city: '',
      postalCode: '10001',
    }),
    [shippingMethod, setShipping] = useState('standard'),
    [paymentMethod, setPayment] = useState('demo_card'),
    [couponCode, setCoupon] = useState(''),
    [points, setPoints] = useState(0),
    [consent, setConsent] = useState(false),
    [quote, setQuote] = useState(null),
    [quoteError, setQuoteError] = useState(''),
    [order, setOrder] = useState(null);
  const action = useAction();
  const key = useRef(crypto.randomUUID());
  const input = {
    ...(selected ? { addressId: selected } : { address: fields }),
    shippingMethod,
    paymentMethod,
    couponCode,
    points,
  };
  const inputKey = JSON.stringify(input);
  useEffect(() => {
    let live = true;
    setQuote(null);
    if (
      !selected &&
      (!fields.name ||
        !fields.email ||
        fields.address.length < 5 ||
        fields.city.length < 2 ||
        !/^\d{5}$/.test(fields.postalCode))
    )
      return;
    const timer = setTimeout(
      () =>
        api('/checkout/quote', { method: 'POST', body: inputKey })
          .then((v) => {
            if (live) {
              setQuote(v);
              setQuoteError('');
            }
          })
          .catch((e) => {
            if (live) setQuoteError(e.message);
          }),
      350,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [inputKey]);
  async function pay(outcome) {
    await action.run(async () => {
      const result = await api('/payments/' + order.paymentIntentId + '/confirm', {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      });
      setOrder(result.order);
      await onChanged();
      if (result.order.paymentStatus === 'paid') await onSuccess(result.order);
    });
  }
  return (
    <Modal
      title={order ? 'Confirm your demo payment' : 'Your next chapter · checkout'}
      eyebrow="ORDER & PAYMENT DOMAIN"
      onClose={() => {
        if (!action.busy) onClose();
      }}
      className="commerce-dialog"
    >
      <DemoNotice />
      {!order ? (
        <form
          className="commerce-form"
          onSubmit={(e) => {
            e.preventDefault();
            action.run(async () => {
              const data = await api('/checkout/orders', {
                method: 'POST',
                headers: { 'Idempotency-Key': key.current },
                body: inputKey,
              });
              setOrder(data.order);
            });
          }}
        >
          {addresses.data?.addresses.length > 0 && (
            <Field label="Select a saved delivery address">
              <select value={selected} onChange={(e) => setSelected(e.target.value)}>
                <option value="">Enter a different address</option>
                {addresses.data.addresses.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.label} · {a.address}, {a.postalCode}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {!selected && (
            <>
              <button
                type="button"
                className="small-link"
                onClick={() =>
                  setFields({
                    name: 'Demo Reader',
                    email: 'reader@example.com',
                    address: '123 Storybook Lane',
                    city: 'Booktown',
                    postalCode: '10001',
                  })
                }
              >
                Use sample details
              </button>
              <AddressFields fields={fields} setFields={setFields} />
            </>
          )}
          <div className="commerce-form-grid">
            <Field label="Shipping service">
              <select value={shippingMethod} onChange={(e) => setShipping(e.target.value)}>
                <option value="standard">Standard · 3–5 business days</option>
                <option value="express">Express · 2 business days</option>
              </select>
            </Field>
            <Field label="Payment option">
              <select value={paymentMethod} onChange={(e) => setPayment(e.target.value)}>
                <option value="demo_card">Demo card · no card number required</option>
                <option value="demo_bank">Demo bank transfer</option>
                <option value="wallet" disabled={!member}>
                  Demo wallet {member ? usd(member.walletCents) : '· sign in'}
                </option>
                <option value="gift_balance" disabled={!member}>
                  Gift balance {member ? usd(member.giftCents) : '· sign in'}
                </option>
              </select>
            </Field>
            <Field
              label="Coupon code (try READ10)"
              value={couponCode}
              onChange={(e) => setCoupon(e.target.value.toUpperCase())}
              maxLength={30}
            />
            <Field
              label={'Redeem gift points · ' + (member?.points || 0) + ' available'}
              type="number"
              value={points}
              min={0}
              max={member?.points || 0}
              disabled={!member}
              onChange={(e) => setPoints(Math.max(0, Number(e.target.value)))}
            />
          </div>
          {quote ? (
            <QuoteSummary quote={quote} />
          ) : (
            <p className="subtle-note">
              {quoteError || 'Complete a valid address to calculate shipping and total.'}
            </p>
          )}
          <label className="consent-label">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              required
            />
            <span>
              I understand that payment and shipping are simulated. No real money or delivery is
              involved.
            </span>
          </label>
          <Notice action={action} />
          <button
            className="button primary full-width"
            disabled={!quote || !consent || action.busy}
          >
            Review payment · {usd(quote?.totalCents || 0)}
          </button>
          <button type="button" className="text-button" onClick={onOrders}>
            Resume an existing pending order
          </button>
        </form>
      ) : (
        <>
          <div className="commerce-panel">
            <h3>{order._id}</h3>
            <p>
              Status: <b>{order.status.replaceAll('_', ' ')}</b> · Payment:{' '}
              <b>{order.paymentStatus}</b>
            </p>
            {order.items.map((i) => (
              <p key={i.bookId}>
                {i.quantity} × {i.title}
              </p>
            ))}
            <QuoteSummary quote={order} />
            <p>
              Payment method: {order.paymentMethod.replaceAll('_', ' ')}
              <br />
              Stock hold expires: {date(order.holdUntil)}
            </p>
          </div>
          <Notice action={action} />
          {order.status === 'awaiting_payment' ? (
            <div className="commerce-actions">
              <button
                className="button primary"
                disabled={action.busy}
                onClick={() => pay('approved')}
              >
                Approve demo payment
              </button>
              <button
                className="button outline"
                disabled={action.busy}
                onClick={() => pay('declined')}
              >
                Simulate decline
              </button>
              <button
                className="small-link"
                disabled={action.busy}
                onClick={() =>
                  action.run(async () => {
                    await api('/account/orders/' + order._id + '/cancel', {
                      method: 'POST',
                      body: '{}',
                    });
                    await onChanged();
                    onClose();
                  })
                }
              >
                Cancel unpaid order
              </button>
            </div>
          ) : (
            <>
              <p>
                No real money was charged. Failed/declined payments release stock and reserved
                points.
              </p>
              <button className="button outline" onClick={onOrders}>
                View orders / try again
              </button>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
export function CommerceOrders({ onClose, onChanged, onBag }) {
  const { data, error, reload } = useData('/account/orders');
  const action = useAction();
  async function refresh() {
    reload();
    await onChanged();
  }
  return (
    <Modal
      title="Your orders & shipments"
      eyebrow="ORDER HISTORY · BUY AGAIN · AFTER-SALES"
      onClose={onClose}
      className="commerce-dialog"
    >
      <DemoNotice />
      <button className="small-link" onClick={reload}>
        Refresh order status
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Notice action={action} />
      {!data ? (
        <p>Loading your order history…</p>
      ) : !data.orders.length ? (
        <div className="empty-state">
          <h3>Your next chapter is waiting.</h3>
          <p>Confirmed, pending, cancelled and returned orders appear here.</p>
        </div>
      ) : (
        data.orders.map((order) => (
          <OrderCard
            key={order._id}
            order={order}
            action={action}
            refresh={refresh}
            onBag={onBag}
          />
        ))
      )}
    </Modal>
  );
}
function OrderCard({ order, action, refresh, onBag }) {
  const [editing, setEditing] = useState(false),
    [reason, setReason] = useState('');
  async function post(path, body = {}) {
    return action.run(async () => {
      await api(path, { method: 'POST', body: JSON.stringify(body) });
      await refresh();
    });
  }
  return (
    <article className="commerce-order">
      <header>
        <div>
          <strong>{order._id}</strong>
          <small>{date(order.createdAt)}</small>
        </div>
        <span className="status-pill">{order.status.replaceAll('_', ' ')}</span>
      </header>
      <p>
        Payment: <b>{order.paymentStatus}</b> ·{' '}
        {order.paymentMethod?.replaceAll('_', ' ') || 'legacy demo'} ·{' '}
        <strong>{usd(order.totalCents)}</strong>
      </p>
      {order.items.map((i) => (
        <div className="commerce-line" key={i.bookId}>
          <span>
            {i.quantity} × {i.title}
          </span>
          <b>{usd(i.priceCents * i.quantity)}</b>
        </div>
      ))}
      <p className="subtle-note">
        Deliver to: {order.customer?.address}, {order.customer?.city} {order.customer?.postalCode}
      </p>
      {order.cancelUntil && (
        <p className="subtle-note">
          Cancellation deadline: {date(order.cancelUntil)} · only before dispatch.
        </p>
      )}
      {order.shipments.map((s) => (
        <div className="commerce-tracking" key={s._id}>
          <b>
            {s.kind === 'return' ? 'Return shipment' : 'Outbound shipment'} · {s.status}
          </b>
          <span>{s.trackingCode}</span>
          {s.estimatedDelivery && <small>Tentative delivery: {date(s.estimatedDelivery)}</small>}
        </div>
      ))}
      {order.refund && (
        <p className="commerce-success">
          Demo refund {order.refund._id}: {usd(order.refund.amountCents)} returned to{' '}
          {order.refund.method.replaceAll('_', ' ')}. Redeemed points restored.
        </p>
      )}
      <div className="commerce-actions">
        {order.status !== 'awaiting_payment' && (
          <button
            className="button outline"
            disabled={action.busy}
            onClick={() =>
              action.run(async () => {
                await api('/account/orders/' + order._id + '/buy-again', {
                  method: 'POST',
                  body: '{}',
                });
                await refresh();
                onBag();
              })
            }
          >
            Buy again
          </button>
        )}
        {order.canCancel && (
          <button
            className="button outline"
            disabled={action.busy}
            onClick={() => post('/account/orders/' + order._id + '/cancel')}
          >
            Cancel order
          </button>
        )}
        {order.status === 'awaiting_payment' && (
          <>
            <button className="button outline" onClick={() => setEditing(!editing)}>
              Modify unpaid order
            </button>
            <button
              className="button primary"
              disabled={action.busy}
              onClick={() =>
                post('/payments/' + order.paymentIntentId + '/confirm', { outcome: 'approved' })
              }
            >
              Complete demo payment
            </button>
          </>
        )}
      </div>
      {editing && (
        <ModifyOrder
          order={order}
          action={action}
          onSaved={async () => {
            setEditing(false);
            await refresh();
          }}
        />
      )}
      {order.returnEligible && (
        <form
          className="commerce-return-form"
          onSubmit={(e) => {
            e.preventDefault();
            post('/account/orders/' + order._id + '/returns', { reason });
          }}
        >
          <Field
            label="Return reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            minLength={5}
            maxLength={500}
            required
          />
          <button className="button outline" disabled={action.busy}>
            Request return & return shipment
          </button>
        </form>
      )}
      {order.returnRequest && (
        <p className="subtle-note">
          Return {order.returnRequest._id}: {order.returnRequest.status}. The administrator receives
          the demo parcel before issuing its refund.
        </p>
      )}
    </article>
  );
}
function ModifyOrder({ order, action, onSaved }) {
  const [items, setItems] = useState(
      order.items.map((i) => ({ bookId: i.bookId, quantity: i.quantity })),
    ),
    [address, setAddress] = useState({ ...order.customer }),
    [method, setMethod] = useState(order.shippingMethod || 'standard');
  return (
    <form
      className="commerce-form commerce-panel"
      onSubmit={(e) => {
        e.preventDefault();
        action.run(async () => {
          await api('/account/orders/' + order._id, {
            method: 'PATCH',
            body: JSON.stringify({
              items,
              address,
              shippingMethod: method,
              paymentMethod: order.paymentMethod,
              couponCode: order.couponCode || '',
              points: order.pointsUsed || 0,
            }),
          });
          await onSaved();
        });
      }}
    >
      <h3>Modify this unpaid order</h3>
      {items.map((i, index) => (
        <Field
          key={i.bookId}
          label={order.items.find((b) => b.bookId === i.bookId).title}
          type="number"
          min={1}
          max={5}
          value={i.quantity}
          onChange={(e) =>
            setItems(
              items.map((line, j) =>
                j === index ? { ...line, quantity: Number(e.target.value) } : line,
              ),
            )
          }
          required
        />
      ))}
      <AddressFields fields={address} setFields={setAddress} />
      <Field label="Shipping">
        <select value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="standard">Standard</option>
          <option value="express">Express</option>
        </select>
      </Field>
      <button className="button primary" disabled={action.busy}>
        Save order changes
      </button>
    </form>
  );
}

function ResourceEditor({ title, initial, fields, onSave, busy }) {
  const [values, setValues] = useState(initial);
  return (
    <form
      className="commerce-form commerce-panel"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(values);
      }}
    >
      <h3>{title}</h3>
      <div className="commerce-form-grid">
        {fields.map((f) => (
          <Field key={f.name} label={f.label || f.name}>
            {f.type === 'checkbox' ? (
              <input
                type="checkbox"
                checked={!!values[f.name]}
                onChange={(e) => setValues({ ...values, [f.name]: e.target.checked })}
              />
            ) : f.options ? (
              <select
                value={values[f.name] ?? ''}
                onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
              >
                {f.options.map((o) => (
                  <option
                    key={typeof o === 'string' ? o : o.value}
                    value={typeof o === 'string' ? o : o.value}
                  >
                    {typeof o === 'string' ? o : o.label}
                  </option>
                ))}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea
                value={values[f.name] ?? ''}
                onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                required
              />
            ) : (
              <input
                type={f.type || 'text'}
                value={values[f.name] ?? ''}
                onChange={(e) =>
                  setValues({
                    ...values,
                    [f.name]: f.type === 'number' ? Number(e.target.value) : e.target.value,
                  })
                }
                required={!f.optional}
                min={f.min}
                max={f.max}
                pattern={f.pattern}
              />
            )}
          </Field>
        ))}
      </div>
      <button className="button primary" disabled={busy}>
        Save {title.toLowerCase()}
      </button>
    </form>
  );
}
export function AdminDialog({ onClose, onChanged }) {
  const { data, error, reload } = useData('/admin/overview');
  const [tab, setTab] = useState('Stores'),
    [selected, setSelected] = useState('');
  const action = useAction();
  async function save(url, method, payload) {
    return action.run(async (msg) => {
      await api(url, { method, body: JSON.stringify(payload) });
      reload();
      await onChanged();
      setSelected('');
      msg('Saved. Server-side permissions and validation applied.');
    });
  }
  if (!data)
    return (
      <Modal title="Store administration" onClose={onClose}>
        <p>{error || 'Loading administrator workspace…'}</p>
      </Modal>
    );
  const store = data.stores.find((s) => s._id === selected),
    catalog = data.catalogs.find((c) => c._id === selected),
    book = data.books.find((b) => b._id === selected),
    coupon = data.coupons.find((c) => c._id === selected),
    member = data.members.find((m) => m._id === selected);
  const stores = data.stores.map((s) => ({ value: s._id, label: s.name })),
    catalogs = data.catalogs.map((c) => ({ value: c._id, label: c.name }));
  return (
    <Modal
      title="Store administration"
      eyebrow="ROLE-PROTECTED MEMBER · STORE · CATALOG · ORDER · PAYMENT · SHIPPING"
      onClose={onClose}
      className="commerce-admin"
    >
      <DemoNotice />
      <div className="commerce-tabs">
        {['Stores', 'Catalogs', 'Books', 'Members', 'Coupons', 'Fulfillment', 'Returns'].map(
          (t) => (
            <button
              key={t}
              className={t === tab ? 'active' : ''}
              onClick={() => {
                setTab(t);
                setSelected('');
              }}
            >
              {t}
            </button>
          ),
        )}
      </div>
      <Notice action={action} />
      {['Stores', 'Catalogs', 'Books', 'Members', 'Coupons'].includes(tab) && (
        <Field label={'Choose ' + tab.toLowerCase()}>
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">{tab === 'Members' ? 'Choose a member' : 'Create new'}</option>
            {data[tab.toLowerCase()].map((x) => (
              <option key={x._id} value={x._id}>
                {x.name || x.title || x._id}
                {tab === 'Members' ? ' · ' + x.email : ''}
              </option>
            ))}
          </select>
        </Field>
      )}
      {tab === 'Stores' && (
        <ResourceEditor
          key={'store' + selected}
          title="Store"
          busy={action.busy}
          initial={{
            _id: store?._id || '',
            name: store?.name || '',
            description: store?.description || '',
            active: store?.active ?? true,
            shippingCents: store?.policies.shippingCents ?? 399,
            freeShippingCents: store?.policies.freeShippingCents ?? 3500,
            cancelHours: store?.policies.cancelHours ?? 48,
            returnDays: store?.policies.returnDays ?? 14,
          }}
          fields={[
            ...(!store
              ? [{ name: '_id', label: 'Store ID (lowercase slug)', pattern: '[a-z0-9-]+' }]
              : []),
            { name: 'name', label: 'Store name' },
            { name: 'description', optional: true },
            { name: 'active', type: 'checkbox' },
            ...['shippingCents', 'freeShippingCents', 'cancelHours', 'returnDays'].map((name) => ({
              name,
              type: 'number',
              min: 0,
            })),
          ]}
          onSave={(v) => {
            const { _id, shippingCents, freeShippingCents, cancelHours, returnDays, ...rest } = v;
            save('/admin/stores' + (store ? '/' + store._id : ''), store ? 'PUT' : 'POST', {
              ...(!store ? { _id } : {}),
              ...rest,
              policies: { shippingCents, freeShippingCents, cancelHours, returnDays },
            });
          }}
        />
      )}
      {tab === 'Catalogs' && (
        <ResourceEditor
          key={'catalog' + selected}
          title="Catalog"
          busy={action.busy}
          initial={{
            _id: catalog?._id || '',
            name: catalog?.name || '',
            storeId: catalog?.storeId || data.stores[0]?._id,
            public: catalog?.public ?? true,
            active: catalog?.active ?? true,
          }}
          fields={[
            ...(!catalog ? [{ name: '_id', label: 'Catalog ID', pattern: '[a-z0-9-]+' }] : []),
            { name: 'name' },
            { name: 'storeId', label: 'Store', options: stores },
            {
              name: 'public',
              label: 'Public catalog (otherwise explicit member entitlement)',
              type: 'checkbox',
            },
            { name: 'active', type: 'checkbox' },
          ]}
          onSave={(v) => {
            const { _id, ...rest } = v;
            save('/admin/catalogs' + (catalog ? '/' + catalog._id : ''), catalog ? 'PUT' : 'POST', {
              ...(!catalog ? { _id } : {}),
              ...rest,
            });
          }}
        />
      )}
      {tab === 'Books' && (
        <ResourceEditor
          key={'book' + selected}
          title="Book"
          busy={action.busy}
          initial={{
            _id: book?._id || '',
            title: book?.title || '',
            author: book?.author || '',
            publisher: book?.publisher || '',
            genre: book?.genre || 'Fiction',
            storeId: book?.storeId || data.stores[0]?._id,
            catalogId: book?.catalogId || data.catalogs[0]?._id,
            priceCents: book?.priceCents ?? 1299,
            stock: book?.stock ?? 25,
            pages: book?.pages ?? 200,
            year: book?.year ?? new Date().getFullYear(),
            description: book?.description || '',
            coverId: book?.coverId || book?._id || 'meditations',
          }}
          fields={[
            ...(!book ? [{ name: '_id', label: 'Book ID', pattern: '[a-z0-9-]+' }] : []),
            ...['title', 'author', 'publisher', 'genre'].map((name) => ({ name })),
            { name: 'storeId', label: 'Store', options: stores },
            { name: 'catalogId', label: 'Catalog (must belong to store)', options: catalogs },
            ...['priceCents', 'stock', 'pages', 'year'].map((name) => ({
              name,
              type: 'number',
              min: 0,
            })),
            { name: 'description', type: 'textarea' },
            {
              name: 'coverId',
              label: 'Original cover template',
              options: data.books
                .filter((b) => !b.coverId || b.coverId === b._id)
                .map((b) => ({ value: b._id, label: b.title })),
            },
          ]}
          onSave={(v) => {
            const { _id, ...rest } = v;
            save('/admin/books' + (book ? '/' + book._id : ''), book ? 'PUT' : 'POST', {
              ...(!book ? { _id } : {}),
              ...rest,
            });
          }}
        />
      )}
      {tab === 'Members' && member && (
        <ResourceEditor
          key={'member' + selected}
          title="Member permissions"
          busy={action.busy}
          initial={{ role: member.role, entitlements: member.entitlements.join(',') }}
          fields={[
            { name: 'role', options: ['customer', 'admin'] },
            {
              name: 'entitlements',
              label: 'Entitled catalog IDs, comma separated',
              optional: true,
            },
          ]}
          onSave={(v) =>
            save('/admin/members/' + member._id, 'PATCH', {
              role: v.role,
              entitlements: [
                ...new Set(
                  v.entitlements
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                ),
              ],
            })
          }
        />
      )}
      {tab === 'Coupons' && (
        <ResourceEditor
          key={'coupon' + selected}
          title="Coupon"
          busy={action.busy}
          initial={{
            _id: coupon?._id || '',
            percent: coupon?.percent ?? 10,
            minSubtotalCents: coupon?.minSubtotalCents ?? 1000,
            maxDiscountCents: coupon?.maxDiscountCents ?? 1000,
            active: coupon?.active ?? true,
          }}
          fields={[
            { name: '_id', label: 'Coupon code (uppercase)', pattern: '[A-Z0-9]{3,30}' },
            ...['percent', 'minSubtotalCents', 'maxDiscountCents'].map((name) => ({
              name,
              type: 'number',
              min: 0,
            })),
            { name: 'active', type: 'checkbox' },
          ]}
          onSave={(v) => {
            const { _id, ...rest } = v;
            save('/admin/coupons/' + _id, 'PUT', rest);
          }}
        />
      )}
      {tab === 'Fulfillment' && (
        <>
          <p>
            Advance the fictional carrier only after a successful demo payment. Dispatch prevents
            customer cancellation.
          </p>
          {data.orders.map((o) => (
            <article className="commerce-order" key={o._id}>
              <h3>{o._id}</h3>
              <p>
                {o.customer?.name} · {o.status} · payment {o.paymentStatus} · {usd(o.totalCents)}
              </p>
              {o.shipments
                .filter((s) => s.kind === 'outbound')
                .map((s) => (
                  <div key={s._id} className="commerce-tracking">
                    <span>
                      {s.trackingCode} · {s.status}
                    </span>
                    {['ready', 'shipped'].includes(s.status) && (
                      <button
                        className="button outline"
                        disabled={action.busy}
                        onClick={() =>
                          action.run(async () => {
                            await api('/admin/shipments/' + s._id + '/advance', {
                              method: 'POST',
                              body: JSON.stringify({
                                status: s.status === 'ready' ? 'shipped' : 'delivered',
                              }),
                            });
                            reload();
                            await onChanged();
                          })
                        }
                      >
                        {s.status === 'ready' ? 'Dispatch demo shipment' : 'Mark delivered'}
                      </button>
                    )}
                  </div>
                ))}
            </article>
          ))}
        </>
      )}
      {tab === 'Returns' && (
        <>
          {!data.returns.length && <p>No returns requested.</p>}
          {data.returns.map((ret) => (
            <article className="commerce-order" key={ret._id}>
              <h3>{ret._id}</h3>
              <p>
                Order {ret.orderId}
                <br />
                {ret.reason}
                <br />
                Status: {ret.status}
              </p>
              {ret.status === 'requested' && (
                <button
                  className="button primary"
                  disabled={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      await api('/admin/returns/' + ret._id + '/receive', {
                        method: 'POST',
                        body: '{}',
                      });
                      reload();
                      await onChanged();
                    })
                  }
                >
                  Receive return & issue demo refund
                </button>
              )}
            </article>
          ))}
        </>
      )}
    </Modal>
  );
}
