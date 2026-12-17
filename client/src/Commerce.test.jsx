import App from './App.jsx';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, within, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CommerceBar,
  ProductExtras,
  AccountDialog,
  CommerceCheckout,
  CommerceOrders,
  AdminDialog,
  Recommendations,
} from './Commerce.jsx';
import { api } from './api.js';
import { catalog } from '../../server/src/catalog.js';
vi.mock('./api.js', async (original) => ({ ...(await original()), api: vi.fn() }));
const member = {
  _id: 'u1',
  name: 'Demo Reader',
  email: 'reader@example.com',
  role: 'customer',
  entitlements: ['classics', 'reading-room'],
  walletCents: 5000,
  giftCents: 2500,
  points: 200,
};
const book = {
  ...catalog[0],
  publisher: 'Chapterhouse Classics',
  storeId: 'chapterhouse',
  catalogId: 'classics',
};
const address = {
  _id: 'a1',
  label: 'Home',
  name: member.name,
  email: member.email,
  address: '123 Storybook Lane',
  city: 'Booktown',
  postalCode: '10001',
  isDefault: true,
};
const quote = {
  items: [{ bookId: book._id, title: book.title, quantity: 1, priceCents: 1299 }],
  subtotalCents: 1299,
  discountCents: 129,
  pointsUsed: 100,
  shippingCents: 399,
  totalCents: 1469,
  estimatedDelivery: '2026-12-21T17:00:00.000Z',
};
const pending = {
  ...quote,
  _id: 'CH-TEST',
  createdAt: '2026-12-16T12:00:00.000Z',
  holdUntil: '2026-12-16T12:20:00.000Z',
  cancelUntil: '2026-12-18T12:00:00.000Z',
  canCancel: true,
  paymentIntentId: 'PAY-TEST',
  paymentMethod: 'wallet',
  paymentStatus: 'pending',
  status: 'awaiting_payment',
  customer: Object.fromEntries(
    ['name', 'email', 'address', 'city', 'postalCode'].map((k) => [k, address[k]]),
  ),
  shippingMethod: 'standard',
  shipments: [],
};
let orders, overview;
beforeEach(() => {
  api.mockReset();
  orders = [];
  overview = {
    stores: [
      {
        _id: 'chapterhouse',
        name: 'Chapterhouse',
        active: true,
        description: 'Demo',
        policies: { shippingCents: 399, freeShippingCents: 3500, cancelHours: 48, returnDays: 14 },
      },
    ],
    catalogs: [
      { _id: 'classics', storeId: 'chapterhouse', name: 'Classics', public: true, active: true },
    ],
    books: [book],
    members: [member],
    coupons: [],
    orders: [],
    returns: [],
  };
  api.mockImplementation(async (url, opts = {}) => {
    if (url === '/addresses')
      return opts.method === 'POST' ? { address } : { addresses: [address] };
    if (url.startsWith('/addresses/')) return { address };
    if (url === '/wallet') return { member, ledger: [] };
    if (url === '/auth/register' || url === '/auth/login') return { member };
    if (url === '/auth/logout') return { signedOut: true };
    if (url === '/checkout/quote') return quote;
    if (url === '/checkout/orders') return { order: pending };
    if (url.startsWith('/payments/'))
      return { order: { ...pending, status: 'confirmed', paymentStatus: 'paid' } };
    if (url === '/account/orders') return { orders };
    if (url.startsWith('/account/orders/')) return { order: pending, cart: [] };
    if (url === '/admin/overview') return overview;
    if (url.startsWith('/admin/')) return {};
    if (url.includes('/related')) return { upsell: [catalog[3]], crossSell: [catalog[6]] };
    if (url.includes('/delivery'))
      return {
        estimatedDelivery: '2026-12-21T17:00:00.000Z',
        region: 'East',
        businessDays: 3,
        shippingCents: 399,
        notice: 'Demo estimate; no carrier booking.',
      };
    if (url === '/recommendations')
      return {
        source: 'order_history',
        reason: 'Based on genres in your paid order history.',
        books: [book],
      };
    throw new Error('Unexpected API ' + url);
  });
});
afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});
describe('Complete commerce journey components (simulated DOM)', () => {
  it('exposes member/store/catalog/brand navigation and signs out explicitly', async () => {
    const user = userEvent.setup(),
      onFilters = vi.fn(),
      onChanged = vi.fn();
    render(
      <CommerceBar
        data={{
          member,
          stores: overview.stores,
          catalogs: [{ ...overview.catalogs[0], accessible: true }],
          brands: ['Chapterhouse Classics'],
        }}
        filters={{ storeId: '', catalogId: '', brand: '' }}
        onFilters={onFilters}
        onAccount={vi.fn()}
        onOrders={vi.fn()}
        onAdmin={vi.fn()}
        onChanged={onChanged}
      />,
    );
    await user.selectOptions(screen.getByLabelText('Browse brands'), 'Chapterhouse Classics');
    expect(onFilters).toHaveBeenCalledWith(
      expect.objectContaining({ brand: 'Chapterhouse Classics' }),
    );
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'Swagger API ↗' })).toHaveAttribute(
      'href',
      '/api-docs/',
    );
  });
  it('registers using a password without client-supplied roles', async () => {
    const user = userEvent.setup(),
      onChanged = vi.fn();
    render(<AccountDialog member={null} onClose={vi.fn()} onChanged={onChanged} />);
    await user.click(screen.getByRole('button', { name: 'Create an account' }));
    await user.type(screen.getByLabelText('Name'), 'Demo Reader');
    await user.type(screen.getByLabelText('Email'), 'reader@example.com');
    await user.type(screen.getByLabelText('Password'), 'long-demo-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    const call = api.mock.calls.find(([url]) => url === '/auth/register');
    expect(JSON.parse(call[1].body)).toEqual({
      name: 'Demo Reader',
      email: 'reader@example.com',
      password: 'long-demo-password',
    });
  });
  it('shows wallet, gift points and supports editing a saved address', async () => {
    const user = userEvent.setup();
    render(<AccountDialog member={member} onClose={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText('Wallet, gift balance & points')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Edit', exact: true }));
    const street = screen.getByLabelText('Street address');
    await user.clear(street);
    await user.type(street, '456 New Fictional Lane');
    await user.click(screen.getByRole('button', { name: 'Save address' }));
    await waitFor(() =>
      expect(
        api.mock.calls.some(([url, opts]) => url === '/addresses/a1' && opts.method === 'PUT'),
      ).toBe(true),
    );
  });
  it('shows product delivery and both related/upsell and cross-sell sections', async () => {
    const user = userEvent.setup(),
      onBook = vi.fn();
    render(<ProductExtras book={book} onBook={onBook} />);
    expect(await screen.findByText('Related & recommended upgrades')).toBeInTheDocument();
    expect(screen.getByText('A different shelf · cross-sell picks')).toBeInTheDocument();
    expect(screen.getByText(/East · 3 business days/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Delivery ZIP code'));
    await user.type(screen.getByLabelText('Delivery ZIP code'), '90001');
    await user.click(screen.getByRole('button', { name: 'Check ZIP' }));
    await waitFor(() =>
      expect(api.mock.calls.some(([url]) => url.includes('postalCode=90001'))).toBe(true),
    );
  });
  it('selects an address/payment/points, then explicitly approves the demo payment', async () => {
    const user = userEvent.setup(),
      onSuccess = vi.fn(),
      onChanged = vi.fn();
    render(
      <CommerceCheckout
        session={{ cart: [{ book, quantity: 1 }] }}
        member={member}
        onClose={vi.fn()}
        onSuccess={onSuccess}
        onChanged={onChanged}
        onOrders={vi.fn()}
      />,
    );
    await user.selectOptions(await screen.findByLabelText('Select a saved delivery address'), 'a1');
    await user.selectOptions(screen.getByLabelText('Payment option'), 'wallet');
    await user.type(screen.getByLabelText('Coupon code (try READ10)'), 'READ10');
    await user.clear(screen.getByLabelText(/Redeem gift points/));
    await user.type(screen.getByLabelText(/Redeem gift points/), '100');
    expect(screen.getByRole('button', { name: /Review payment/ })).toBeDisabled();
    await user.click(screen.getByRole('checkbox'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Review payment/ })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: /Review payment/ }));
    expect(await screen.findByRole('button', { name: 'Approve demo payment' })).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Approve demo payment' }));
    await waitFor(() =>
      expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ paymentStatus: 'paid' })),
    );
    const create = api.mock.calls.find(([url]) => url === '/checkout/orders');
    expect(JSON.parse(create[1].body)).toMatchObject({
      addressId: 'a1',
      paymentMethod: 'wallet',
      couponCode: 'READ10',
      points: 100,
    });
    expect(create[1].headers['Idempotency-Key']).toBeTruthy();
  });
  it('exposes buy-again and eligible cancellation from order history', async () => {
    orders = [{ ...pending, status: 'confirmed', paymentStatus: 'paid', shipments: [] }];
    const user = userEvent.setup(),
      onBag = vi.fn();
    render(<CommerceOrders onClose={vi.fn()} onChanged={vi.fn()} onBag={onBag} />);
    await user.click(await screen.findByRole('button', { name: 'Buy again' }));
    await waitFor(() => expect(onBag).toHaveBeenCalled());
    expect(api.mock.calls.some(([url]) => url.endsWith('/buy-again'))).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Cancel order' }));
    await waitFor(() => expect(api.mock.calls.some(([url]) => url.endsWith('/cancel'))).toBe(true));
  });
  it('allows unpaid-order modifications and delivered-order return requests', async () => {
    orders = [
      pending,
      {
        ...pending,
        _id: 'CH-DELIVERED',
        status: 'delivered',
        paymentStatus: 'paid',
        canCancel: false,
        returnEligible: true,
      },
    ];
    const user = userEvent.setup();
    render(<CommerceOrders onClose={vi.fn()} onChanged={vi.fn()} onBag={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Modify unpaid order' }));
    await user.click(screen.getByRole('button', { name: 'Save order changes' }));
    await waitFor(() =>
      expect(
        api.mock.calls.some(
          ([url, opts]) => url === '/account/orders/CH-TEST' && opts.method === 'PATCH',
        ),
      ).toBe(true),
    );
    await user.type(screen.getByLabelText('Return reason'), 'This is a fictional return.');
    await user.click(screen.getByRole('button', { name: 'Request return & return shipment' }));
    await waitFor(() =>
      expect(api.mock.calls.some(([url]) => url.endsWith('/CH-DELIVERED/returns'))).toBe(true),
    );
  });
  it('admin creates store policy configuration using a real form', async () => {
    const user = userEvent.setup();
    render(<AdminDialog onClose={vi.fn()} onChanged={vi.fn()} />);
    await screen.findByText('Store administration');
    await user.type(await screen.findByLabelText('Store ID (lowercase slug)'), 'second-store');
    await user.type(screen.getByLabelText('Store name'), 'Second Store');
    await user.click(screen.getByRole('button', { name: 'Save store' }));
    await waitFor(() =>
      expect(
        api.mock.calls.some(([url, opts]) => url === '/admin/stores' && opts.method === 'POST'),
      ).toBe(true),
    );
    const call = api.mock.calls.find(
      ([url, opts]) => url === '/admin/stores' && opts.method === 'POST',
    );
    expect(JSON.parse(call[1].body).policies.cancelHours).toBe(48);
  });
  it('admin can dispatch shipments and receive returns for refund', async () => {
    overview.orders = [
      {
        ...pending,
        status: 'confirmed',
        paymentStatus: 'paid',
        shipments: [{ _id: 's1', kind: 'outbound', status: 'ready', trackingCode: 'DEMO-1' }],
      },
    ];
    overview.returns = [
      { _id: 'ret1', orderId: 'CH-TEST', reason: 'Test return', status: 'requested' },
    ];
    const user = userEvent.setup();
    render(<AdminDialog onClose={vi.fn()} onChanged={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Fulfillment', exact: true }));
    await user.click(screen.getByRole('button', { name: 'Dispatch demo shipment' }));
    await waitFor(() =>
      expect(api.mock.calls.some(([url]) => url === '/admin/shipments/s1/advance')).toBe(true),
    );
    await user.click(screen.getByRole('button', { name: 'Returns', exact: true }));
    await user.click(screen.getByRole('button', { name: 'Receive return & issue demo refund' }));
    await waitFor(() =>
      expect(api.mock.calls.some(([url]) => url === '/admin/returns/ret1/receive')).toBe(true),
    );
  });
  it('labels purchase-history recommendations and adds selected books', async () => {
    const user = userEvent.setup(),
      onAdd = vi.fn();
    render(<Recommendations revision={1} onBook={vi.fn()} onAdd={onAdd} />);
    expect(await screen.findByText('Chosen from your reading history.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add to bag' }));
    expect(onAdd).toHaveBeenCalledWith(book);
  });
});

it('integrates the complete commerce navigation and checkout into the existing storefront', async () => {
  const user = userEvent.setup();
  let cart = [];
  const fallback = api.getMockImplementation();
  api.mockImplementation(async (url, opts = {}) => {
    if (url === '/books') return { books: catalog };
    if (url === '/session')
      return {
        cart,
        wishlist: [],
        subtotalCents: cart.length ? 1299 : 0,
        shippingCents: cart.length ? 399 : 0,
        totalCents: cart.length ? 1698 : 0,
      };
    if (url === '/health') return { aiProvider: 'guided' };
    if (url === '/commerce/bootstrap')
      return {
        member: null,
        stores: overview.stores,
        catalogs: [{ ...overview.catalogs[0], accessible: true }],
        brands: ['Chapterhouse Classics'],
      };
    if (url.startsWith('/cart/')) {
      cart = [{ book, quantity: 1 }];
      return { cart, wishlist: [], subtotalCents: 1299, shippingCents: 399, totalCents: 1698 };
    }
    return fallback(url, opts);
  });
  render(<App />);
  await user.click(
    await screen.findByRole('button', { name: 'Add Pride and Prejudice to bag', exact: true }),
  );
  expect(await screen.findByRole('button', { name: 'Sign in / Register' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Open book bag, 1 items' }));
  await user.click(screen.getByRole('button', { name: 'Continue to demo checkout' }));
  expect(
    await screen.findByRole('heading', { name: 'Your next chapter · checkout' }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Payment option')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Place demo order/ })).not.toBeInTheDocument();
});
