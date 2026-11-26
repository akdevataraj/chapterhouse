import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';
import { catalog } from '../../server/src/catalog.js';
import { api } from './api.js';
vi.mock('./api.js', async (original) => ({ ...(await original()), api: vi.fn() }));
let state;
function totals() {
  state.subtotalCents = state.cart.reduce((n, i) => n + i.book.priceCents * i.quantity, 0);
  state.shippingCents = !state.subtotalCents || state.subtotalCents >= 3500 ? 0 : 399;
  state.totalCents = state.subtotalCents + state.shippingCents;
  return structuredClone(state);
}
beforeEach(() => {
  state = { cart: [], wishlist: [], subtotalCents: 0, shippingCents: 0, totalCents: 0 };
  api.mockReset();
  api.mockImplementation(async (url, opts = {}) => {
    if (url === '/books') return { books: structuredClone(catalog) };
    if (url === '/session') return totals();
    if (url === '/health') return { aiProvider: 'guided' };
    if (url.startsWith('/cart/')) {
      const id = url.split('/').at(-1),
        { quantity } = JSON.parse(opts.body);
      state.cart = state.cart.filter((i) => i.book._id !== id);
      if (quantity) state.cart.push({ book: catalog.find((b) => b._id === id), quantity });
      return totals();
    }
    if (url.startsWith('/wishlist/')) {
      const id = url.split('/').at(-1),
        { saved } = JSON.parse(opts.body);
      state.wishlist = state.wishlist.filter((b) => b._id !== id);
      if (saved) state.wishlist.push(catalog.find((b) => b._id === id));
      return totals();
    }
    if (url === '/agent/chat')
      return {
        text: 'A thoughtful place to start: Meditations.',
        books: [catalog[3]],
        trace: [{ tool: 'search_catalog', args: { maxPrice: 15 }, count: 1 }],
        mode: 'guided',
      };
    if (url === '/orders' && opts.method === 'POST') {
      const order = {
        _id: 'CH-TEST1234',
        status: 'confirmed',
        totalCents: state.totalCents,
        items: state.cart.map((i) => ({
          bookId: i.book._id,
          title: i.book.title,
          quantity: i.quantity,
          priceCents: i.book.priceCents,
        })),
      };
      state.cart = [];
      totals();
      return { order };
    }
    if (url === '/orders') return { orders: [] };
    throw new Error('Unexpected mock API route ' + url);
  });
});
afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});
async function openShop() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('heading', { name: 'Pride and Prejudice', level: 3 });
  return user;
}
describe('Chapterhouse React UI in a simulated DOM (not Chrome)', () => {
  it('renders the storefront and only the first eight titles', async () => {
    await openShop();
    expect(screen.getByRole('heading', { name: /Between the covers/ })).toBeInTheDocument();
    expect(document.querySelectorAll('.book-card')).toHaveLength(8);
    expect(screen.getByText('24 books to discover')).toBeInTheDocument();
  });
  it('filters by genre and searches multiple words', async () => {
    const user = await openShop();
    await user.click(screen.getByRole('button', { name: 'Mystery', exact: true }));
    expect(document.querySelectorAll('.book-card')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'All books', exact: true }));
    await user.type(screen.getByRole('textbox', { name: 'Search the collection' }), 'Jane Austen');
    expect(document.querySelectorAll('.book-card')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Persuasion', level: 3 })).toBeInTheDocument();
  });
  it('saves a title and shows it in the reading list', async () => {
    const user = await openShop();
    await user.click(screen.getByRole('button', { name: 'Save Pride and Prejudice', exact: true }));
    await user.click(await screen.findByRole('button', { name: 'Reading list, 1 saved books' }));
    expect(document.querySelectorAll('.book-card')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Your someday-soon shelf.' })).toBeInTheDocument();
  });
  it('opens book details, adds to the bag, and updates quantity', async () => {
    const user = await openShop();
    await user.click(screen.getByRole('button', { name: 'View Pride and Prejudice', exact: true }));
    let dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Pride and Prejudice' }),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add to book bag' }));
    await user.click(within(dialog).getByRole('button', { name: 'Close dialog' }));
    await user.click(screen.getByRole('button', { name: 'Open book bag, 1 items' }));
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('$16.98')).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: 'Increase quantity of Pride and Prejudice' }),
    );
    await waitFor(() => expect(state.cart[0].quantity).toBe(2));
    expect(
      await within(dialog).findByRole('heading', { name: 'Your book bag (2)' }),
    ).toBeInTheDocument();
  });
  it('places a clearly labeled demo order only after explicit consent', async () => {
    const user = await openShop();
    await user.click(
      screen.getByRole('button', { name: 'Add Pride and Prejudice to bag', exact: true }),
    );
    await user.click(await screen.findByRole('button', { name: 'Open book bag, 1 items' }));
    await user.click(screen.getByRole('button', { name: 'Continue to demo checkout' }));
    let dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /Place demo order/ })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Use sample details' }));
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: /Place demo order/ }));
    expect(
      await screen.findByRole('heading', { name: 'A new chapter, confirmed.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('CH-TEST1234')).toBeInTheDocument();
    expect(state.cart).toHaveLength(0);
  });
  it('discloses guided mode and shows agent tool traces and real catalog cards', async () => {
    const user = await openShop();
    await user.click(screen.getByRole('button', { name: 'Open book concierge' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Guided mode · rule-based catalog tools')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'A comforting read under $15' }));
    expect(
      await within(dialog).findByText('A thoughtful place to start: Meditations.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('1 catalog tool used')).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Add Meditations from concierge' }),
    ).toBeInTheDocument();
  });
  it('shows helpful recovery text when the API is unavailable', async () => {
    api.mockRejectedValue(new Error('API unavailable'));
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: 'The bookshop couldn’t open.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
