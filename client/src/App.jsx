import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Search,
  ShoppingBag,
  Heart,
  ArrowUpRight,
  ArrowRight,
  Sparkles,
  Star,
  Truck,
  Leaf,
  Plus,
  Check,
  SlidersHorizontal,
  LoaderCircle,
  Package,
  Menu,
} from 'lucide-react';
import { api, cover, usd } from './api.js';
import {
  BookDialog,
  CartDialog,
  CheckoutDialog,
  InfoDialog,
  OrdersDialog,
  SuccessDialog,
} from './Overlays.jsx';
import Concierge from './Concierge.jsx';
import {
  CommerceBar,
  Recommendations,
  ProductExtras,
  AccountDialog,
  CommerceCheckout,
  CommerceOrders,
  AdminDialog,
} from './Commerce.jsx';
const genres = [
  'All books',
  'Fiction',
  'Mystery',
  'Fantasy',
  'Philosophy',
  'Nature',
  'Poetry',
  'Adventure',
  'Science fiction',
  'Essays',
];
export default function App() {
  const [books, setBooks] = useState([]),
    [session, setSession] = useState({
      cart: [],
      wishlist: [],
      subtotalCents: 0,
      shippingCents: 0,
      totalCents: 0,
    }),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState('');
  const [q, setQ] = useState(''),
    [genre, setGenre] = useState('All books'),
    [sort, setSort] = useState('featured'),
    [limit, setLimit] = useState(8),
    [view, setView] = useState('all');
  const [overlay, setOverlay] = useState(null),
    [concierge, setConcierge] = useState(false),
    [busy, setBusy] = useState(''),
    [toast, setToast] = useState(null),
    [provider, setProvider] = useState('guided');
  const [commerce, setCommerce] = useState(null),
    [commerceTick, setCommerceTick] = useState(0),
    [commerceView, setCommerceView] = useState(null),
    [commerceFilters, setCommerceFilters] = useState({ storeId: '', catalogId: '', brand: '' });
  async function refreshCommerce() {
    try {
      const data = await api('/commerce/bootstrap');
      setCommerce(data);
      setCommerceTick((n) => n + 1);
    } catch {
      /* Compatibility with older API deployments: original storefront remains available. */
    }
  }
  async function refreshAll() {
    await Promise.all([load(), refreshCommerce()]);
  }
  const searchRef = useRef();
  const toastTimer = useRef();
  async function load() {
    setLoading(true);
    setLoadError('');
    try {
      const [data, state, health] = await Promise.all([
        api('/books'),
        api('/session'),
        api('/health'),
      ]);
      setBooks(data.books);
      setSession(state);
      setProvider(health.aiProvider);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load().then(refreshCommerce);
    return () => clearTimeout(toastTimer.current);
  }, []);
  useEffect(() => {
    setLimit(8);
  }, [q, genre, sort, view, commerceFilters]);
  function notify(text, error = false) {
    clearTimeout(toastTimer.current);
    setToast({ text, error });
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  }
  const savedIds = new Set(session.wishlist.map((b) => b._id));
  const count = session.cart.reduce((sum, i) => sum + i.quantity, 0);
  async function updateCart(book, quantity) {
    if (busy) return;
    setBusy('cart-' + book._id);
    try {
      setSession(
        await api('/cart/' + book._id, { method: 'PUT', body: JSON.stringify({ quantity }) }),
      );
      if (quantity) notify('A good choice. Your book bag is updated.');
    } catch (error) {
      notify(error.message, true);
    } finally {
      setBusy('');
    }
  }
  async function add(book) {
    const current = session.cart.find((i) => i.book._id === book._id)?.quantity || 0;
    if (current >= 5) return notify('A maximum of 5 copies per title.', true);
    return updateCart(book, current + 1);
  }
  async function toggleSave(book) {
    if (busy) return;
    setBusy('save-' + book._id);
    try {
      setSession(
        await api('/wishlist/' + book._id, {
          method: 'PUT',
          body: JSON.stringify({ saved: !savedIds.has(book._id) }),
        }),
      );
      notify(
        savedIds.has(book._id) ? 'Removed from your reading list.' : 'Saved for another chapter.',
      );
    } catch (error) {
      notify(error.message, true);
    } finally {
      setBusy('');
    }
  }
  function shelves({ selectedGenre = 'All books', selectedView = 'all', focus = false } = {}) {
    setCommerceFilters({ storeId: '', catalogId: '', brand: '' });
    setGenre(selectedGenre);
    setView(selectedView);
    setQ('');
    setOverlay(null);
    setTimeout(() => {
      document.getElementById('shelves')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (focus) searchRef.current?.focus({ preventScroll: true });
    }, 30);
  }
  const filtered = useMemo(() => {
    let result = books.filter(
      (b) =>
        (genre === 'All books' || b.genre === genre) &&
        (!commerceFilters.storeId || b.storeId === commerceFilters.storeId) &&
        (!commerceFilters.catalogId || b.catalogId === commerceFilters.catalogId) &&
        (!commerceFilters.brand || b.publisher === commerceFilters.brand) &&
        (view !== 'saved' || session.wishlist.some((s) => s._id === b._id)) &&
        (view !== 'new' || b.newArrival) &&
        (!q.trim() ||
          q
            .toLowerCase()
            .trim()
            .split(/\s+/)
            .every((word) =>
              [b.title, b.author, b.genre, ...b.tags].join(' ').toLowerCase().includes(word),
            )),
    );
    if (sort === 'price-asc') result.sort((a, b) => a.priceCents - b.priceCents);
    if (sort === 'price-desc') result.sort((a, b) => b.priceCents - a.priceCents);
    if (sort === 'rating') result.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
    if (sort === 'title') result.sort((a, b) => a.title.localeCompare(b.title));
    return result;
  }, [books, genre, view, session.wishlist, q, sort, commerceFilters]);
  const selectBook = (b) => setOverlay({ type: 'book', book: b });
  return (
    <>
      <div className="announcement">
        <span>
          <Leaf size={13} /> A little less scrolling. A little more reading.
        </span>
        <span>
          Shipping quoted before you pay <ArrowUpRight size={13} />
        </span>
      </div>
      <header className="header">
        <div className="nav-wrap">
          <a
            className="brand"
            href="#"
            aria-label="Chapterhouse home"
            onClick={(e) => {
              e.preventDefault();
              shelves();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="brand-icon">
              <BookOpen size={24} strokeWidth={1.4} />
            </span>
            <span>
              chapterhouse<span className="brand-period">.</span>
            </span>
          </a>
          <nav aria-label="Main navigation">
            <button
              className={view === 'all' ? 'nav-link active' : 'nav-link'}
              onClick={() => shelves()}
            >
              Discover
            </button>
            <button className="nav-link" onClick={() => setOverlay({ type: 'collections' })}>
              Collections
            </button>
            <button
              className={view === 'new' ? 'nav-link active' : 'nav-link'}
              onClick={() => shelves({ selectedView: 'new' })}
            >
              New to the shelves <span className="new-dot" />
            </button>
            <button className="nav-link" onClick={() => setOverlay({ type: 'about' })}>
              Our story
            </button>
          </nav>
          <div className="nav-actions">
            <button
              className="icon-button search-shortcut"
              aria-label="Search books"
              onClick={() => shelves({ focus: true })}
            >
              <Search size={20} />
            </button>
            <button
              className={'icon-button ' + (view === 'saved' ? 'selected' : '')}
              aria-label={'Reading list, ' + session.wishlist.length + ' saved books'}
              onClick={() => shelves({ selectedView: 'saved' })}
            >
              <Heart size={20} />
              {session.wishlist.length > 0 && (
                <span className="tiny-count">{session.wishlist.length}</span>
              )}
            </button>
            <span className="nav-divider" />
            <button
              className="bag-button"
              onClick={() => setOverlay({ type: 'cart' })}
              aria-label={'Open book bag, ' + count + ' items'}
            >
              <ShoppingBag size={19} />
              <span className="bag-label">Book bag</span>
              <span className="bag-count">{count}</span>
            </button>
            <button
              className="icon-button mobile-menu"
              aria-label="Open collections"
              onClick={() => setOverlay({ type: 'collections' })}
            >
              <Menu size={21} />
            </button>
          </div>
        </div>
      </header>
      {commerce && (
        <CommerceBar
          data={commerce}
          filters={commerceFilters}
          onFilters={setCommerceFilters}
          onAccount={() => setCommerceView('account')}
          onOrders={() => setOverlay({ type: 'orders' })}
          onAdmin={() => setCommerceView('admin')}
          onChanged={refreshAll}
        />
      )}
      <main>
        <section className="hero">
          <div className="hero-inner">
            <div className="hero-copy">
              <span className="eyebrow">
                <span className="little-line" /> A HOME FOR CURIOUS MINDS
              </span>
              <h1>
                Between the covers,
                <br />a world <em>awaits.</em>
              </h1>
              <p>
                Stories to get lost in. Ideas to carry with you.
                <br className="desktop-break" /> Discover a thoughtfully chosen collection of books
                <br className="desktop-break" /> for wherever life finds you.
              </p>
              <div className="hero-buttons">
                <button className="button primary" onClick={() => shelves()}>
                  Explore the shelves <ArrowUpRight size={18} />
                </button>
                <button className="text-button" onClick={() => setConcierge(true)}>
                  <Sparkles size={17} /> Find my next read
                </button>
              </div>
              <div className="hero-social">
                <div className="reader-avatars" aria-hidden="true">
                  <span>J</span>
                  <span>M</span>
                  <span>A</span>
                  <span>K</span>
                </div>
                <span>
                  <span className="little-stars">★★★★★</span>
                  <br />
                  Made for the love of reading
                </span>
              </div>
            </div>
            <div
              className="hero-art"
              aria-label="Original Chapterhouse editions of Meditations, Pride and Prejudice, and The Secret Garden"
            >
              <div className="hero-orbit orbit-one" />
              <div className="hero-orbit orbit-two" />
              <span className="hero-note">
                Old souls.
                <br />
                New adventures.
                <svg width="55" height="40" viewBox="0 0 55 40" fill="none">
                  <path
                    d="M3 3q34-2 37 28m-10-4 11 7 7-13"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                </svg>
              </span>
              <img
                className="hero-book hero-book-left"
                src="/covers/meditations.svg"
                alt="Meditations cover"
              />
              <img
                className="hero-book hero-book-right"
                src="/covers/the-secret-garden.svg"
                alt="The Secret Garden cover"
              />
              <img
                className="hero-book hero-book-front"
                src="/covers/pride-and-prejudice.svg"
                alt="Pride and Prejudice cover"
              />
              <div className="hero-seal">
                <Sparkles size={19} />
                <span>
                  A GOOD BOOK.
                  <br />A FRESH START.
                </span>
                <span className="seal-star">✦</span>
              </div>
              <span className="hero-art-caption">THE CHAPTERHOUSE CLASSICS COLLECTION</span>
            </div>
          </div>
        </section>
        <section className="promise-strip" aria-label="Our promises">
          <div>
            <BookOpen size={20} />
            <span>Timeless stories, fresh perspectives</span>
          </div>
          <div>
            <Leaf size={20} />
            <span>Thoughtfully chosen, always</span>
          </div>
          <div>
            <Sparkles size={20} />
            <span>A concierge for your curiosity</span>
          </div>
          <div>
            <Truck size={21} />
            <span>Clear delivery estimates</span>
          </div>
        </section>
        {commerce && <Recommendations revision={commerceTick} onBook={selectBook} onAdd={add} />}
        <section className="catalog-section section-wrap" id="shelves">
          <div className="section-heading">
            <div>
              <span className="eyebrow">GOOD BOOKS. GREAT COMPANY.</span>
              <h2>
                {view === 'saved'
                  ? 'Your someday-soon shelf.'
                  : view === 'new'
                    ? 'New to our little bookshop.'
                    : 'Your next chapter starts here.'}
              </h2>
            </div>
            <span className="collection-note">
              Handpicked, not endless.
              <br />
              <em>There’s something here for you.</em>
            </span>
          </div>
          <div className="catalog-toolbar">
            <div className="search-field">
              <Search size={18} />
              <input
                ref={searchRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search a title, author, or a little inspiration…"
                aria-label="Search the collection"
              />
              {q && (
                <button aria-label="Clear search" onClick={() => setQ('')}>
                  ×
                </button>
              )}
            </div>
            <div className="sort-field">
              <SlidersHorizontal size={15} />
              <select
                aria-label="Sort books"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="featured">Our favorites</option>
                <option value="rating">Top rated</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
                <option value="title">Title: A–Z</option>
              </select>
            </div>
          </div>
          <div className="category-row" role="group" aria-label="Book genres">
            {genres.map((g) => (
              <button
                key={g}
                className={'category-chip ' + (genre === g ? 'is-active' : '')}
                onClick={() => setGenre(g)}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="results-meta">
            <span>
              {loading
                ? 'Opening the bookshop…'
                : filtered.length +
                  ' books' +
                  (genre !== 'All books' ? ' in ' + genre.toLowerCase() : ' to discover')}
              {view === 'saved' && ' · Your reading list'}
            </span>
            {(view !== 'all' || q || genre !== 'All books') && (
              <button className="small-link" onClick={() => shelves()}>
                Reset collection <ArrowRight size={13} />
              </button>
            )}
          </div>
          {loadError ? (
            <div className="empty-state error-state">
              <BookOpen size={32} />
              <h3>The bookshop couldn’t open.</h3>
              <p>{loadError}</p>
              <p>Check that the API and MongoDB are running.</p>
              <button className="button primary" onClick={load}>
                Try again
              </button>
            </div>
          ) : loading ? (
            <div className="book-grid">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="skeleton">
                  <div />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <BookOpen size={36} />
              <h3>
                {view === 'saved'
                  ? 'A little room for future favorites.'
                  : 'No books on this shelf just yet.'}
              </h3>
              <p>
                {view === 'saved'
                  ? 'Tap a heart on any book to save it here.'
                  : 'Try another title, author, or genre. Your next read is out there.'}
              </p>
              <button className="button outline" onClick={() => shelves()}>
                Browse all books <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <>
              <div className="book-grid">
                {filtered.slice(0, limit).map((book, i) => (
                  <article
                    className="book-card"
                    key={book._id}
                    style={{ '--cover-bg': book.coverColor }}
                  >
                    <div className="book-art">
                      <button
                        className="book-cover-button"
                        onClick={() => selectBook(book)}
                        aria-label={'View ' + book.title}
                      >
                        <img
                          src={cover(book)}
                          alt={book.title + ' — original Chapterhouse edition'}
                          loading={i < 4 ? 'eager' : 'lazy'}
                        />
                      </button>
                      {book.newArrival && <span className="book-badge">A fresh find</span>}
                      <button
                        className={'save-button ' + (savedIds.has(book._id) ? 'saved' : '')}
                        aria-label={(savedIds.has(book._id) ? 'Unsave ' : 'Save ') + book.title}
                        aria-pressed={savedIds.has(book._id)}
                        disabled={!!busy}
                        onClick={() => toggleSave(book)}
                      >
                        <Heart size={17} fill={savedIds.has(book._id) ? 'currentColor' : 'none'} />
                      </button>
                      <button className="quick-view" onClick={() => selectBook(book)}>
                        Take a closer look <ArrowUpRight size={14} />
                      </button>
                    </div>
                    <div className="book-meta">
                      <span className="book-genre">{book.genre}</span>
                      <span className="rating">
                        <Star size={11} fill="currentColor" />
                        {book.rating.toFixed(1)}
                      </span>
                    </div>
                    <h3>
                      <button onClick={() => selectBook(book)}>{book.title}</button>
                    </h3>
                    <p className="author">{book.author}</p>
                    <div className="book-bottom">
                      <div>
                        <strong>{usd(book.priceCents)}</strong>{' '}
                        <s>{usd(book.originalPriceCents)}</s>
                      </div>
                      <button
                        className="add-button"
                        aria-label={'Add ' + book.title + ' to bag'}
                        disabled={!!busy || !book.stock}
                        onClick={() => add(book)}
                      >
                        {busy === 'cart-' + book._id ? (
                          <LoaderCircle className="spin" size={15} />
                        ) : (
                          <Plus size={15} />
                        )}
                        <span>{book.stock ? 'Add to bag' : 'Sold out'}</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="load-more">
                <span>
                  Showing {Math.min(limit, filtered.length)} of {filtered.length} carefully chosen
                  books
                </span>
                {limit < filtered.length && (
                  <button className="button outline" onClick={() => setLimit((v) => v + 8)}>
                    A few more good books <ArrowDownIcon />
                  </button>
                )}
              </div>
            </>
          )}
        </section>
        <section className="concierge-banner section-wrap">
          <div className="banner-symbol">
            <Sparkles size={41} strokeWidth={1} />
            <span>YOUR READING COMPANION</span>
          </div>
          <div className="banner-copy">
            <span className="eyebrow">A LITTLE GUIDANCE GOES A LONG WAY</span>
            <h2>“What should I read next?”</h2>
            <p>
              Tell our book concierge what’s on your mind.
              <br />
              Find a book that feels like it was waiting for you.
            </p>
          </div>
          <button className="button cream" onClick={() => setConcierge(true)}>
            Let’s find your book <ArrowUpRight size={18} />
          </button>
        </section>
        <section className="collections-section section-wrap">
          <div className="section-heading">
            <div>
              <span className="eyebrow">FOLLOW YOUR CURIOSITY</span>
              <h2>A shelf for every state of mind.</h2>
            </div>
            <button className="text-button" onClick={() => setOverlay({ type: 'collections' })}>
              Explore collections <ArrowUpRight size={16} />
            </button>
          </div>
          <div className="collection-grid">
            <button
              className="collection-card collection-nature"
              onClick={() => shelves({ selectedGenre: 'Nature' })}
            >
              <span className="collection-illustration">
                <Leaf size={74} strokeWidth={0.7} />
              </span>
              <span className="eyebrow">SLOW DOWN & LOOK CLOSER</span>
              <h3>A breath of fresh air</h3>
              <span>
                Nature & the art of noticing <ArrowUpRight size={17} />
              </span>
            </button>
            <button
              className="collection-card collection-mystery"
              onClick={() => shelves({ selectedGenre: 'Mystery' })}
            >
              <span className="collection-illustration">
                <Search size={74} strokeWidth={0.7} />
              </span>
              <span className="eyebrow">JUST ONE MORE CHAPTER</span>
              <h3>A curious turn of events</h3>
              <span>
                Mysteries worth staying up for <ArrowUpRight size={17} />
              </span>
            </button>
            <button
              className="collection-card collection-philosophy"
              onClick={() => shelves({ selectedGenre: 'Philosophy' })}
            >
              <span className="collection-illustration">
                <BookOpen size={74} strokeWidth={0.7} />
              </span>
              <span className="eyebrow">MAKE ROOM FOR BIG IDEAS</span>
              <h3>A different point of view</h3>
              <span>
                Philosophy for everyday life <ArrowUpRight size={17} />
              </span>
            </button>
          </div>
        </section>
        <section className="reading-quote">
          <BookOpen size={25} strokeWidth={1} />
          <blockquote>
            A good book doesn’t just fill a shelf.
            <br />
            It opens a door.
          </blockquote>
          <span>A SMALL BOOKSHOP. A WORLD OF POSSIBILITY.</span>
        </section>
      </main>
      <footer>
        <div className="footer-main section-wrap">
          <div>
            <a className="brand" href="#">
              <BookOpen size={25} strokeWidth={1.4} />
              <span>chapterhouse.</span>
            </a>
            <p>For the stories that stay with you.</p>
          </div>
          <div className="footer-links">
            <button onClick={() => setOverlay({ type: 'about' })}>Our story</button>
            <button onClick={() => setOverlay({ type: 'shipping' })}>Shipping & FAQs</button>
            <button onClick={() => setOverlay({ type: 'orders' })}>Your demo orders</button>
            <button onClick={() => setOverlay({ type: 'privacy' })}>Privacy</button>
          </div>
        </div>
        <div className="footer-bottom section-wrap">
          <span>© {new Date().getFullYear()} Chapterhouse · Made with curiosity.</span>
          <span className="demo-tag">DEMO BOOKSHOP · NO REAL PAYMENTS</span>
          <span>USD $ · English</span>
        </div>
      </footer>
      <button
        className="concierge-fab"
        onClick={() => setConcierge(true)}
        aria-label="Open book concierge"
      >
        <Sparkles size={20} />
        <span>Ask your book concierge</span>
        <span className="online-dot" />
      </button>
      {toast && (
        <div
          className={'toast ' + (toast.error ? 'toast-error' : '')}
          role={toast.error ? 'alert' : 'status'}
        >
          {toast.error ? <span>!</span> : <Check size={17} />} {toast.text}
        </div>
      )}
      {overlay?.type === 'book' && (
        <BookDialog
          book={overlay.book}
          extra={commerce ? <ProductExtras book={overlay.book} onBook={selectBook} /> : null}
          saved={savedIds.has(overlay.book._id)}
          onClose={() => setOverlay(null)}
          add={add}
          toggleSave={toggleSave}
          busy={!!busy}
        />
      )}
      {overlay?.type === 'cart' && (
        <CartDialog
          session={session}
          onClose={() => setOverlay(null)}
          updateCart={updateCart}
          busy={!!busy}
          onCheckout={() => setOverlay({ type: 'checkout' })}
          onBrowse={() => shelves()}
        />
      )}
      {overlay?.type === 'checkout' &&
        (commerce ? (
          <CommerceCheckout
            session={session}
            member={commerce.member}
            onClose={() => setOverlay({ type: 'cart' })}
            onOrders={() => setOverlay({ type: 'orders' })}
            onChanged={refreshAll}
            onSuccess={async (order) => {
              setOverlay({ type: 'success', order });
              await refreshAll();
            }}
          />
        ) : (
          <CheckoutDialog
            session={session}
            onClose={() => setOverlay({ type: 'cart' })}
            onSuccess={async (order) => {
              setOverlay({ type: 'success', order });
              try {
                setSession(await api('/session'));
                setBooks((await api('/books')).books);
              } catch {
                notify('Order saved. Refresh the page to update your bag.', true);
              }
            }}
          />
        ))}
      {overlay?.type === 'success' && (
        <SuccessDialog order={overlay.order} onClose={() => setOverlay(null)} />
      )}
      {overlay?.type === 'orders' &&
        (commerce ? (
          <CommerceOrders
            onClose={() => setOverlay(null)}
            onChanged={refreshAll}
            onBag={() => setOverlay({ type: 'cart' })}
          />
        ) : (
          <OrdersDialog onClose={() => setOverlay(null)} />
        ))}
      {commerceView === 'account' && (
        <AccountDialog
          member={commerce?.member}
          onClose={() => setCommerceView(null)}
          onChanged={refreshAll}
        />
      )}
      {commerceView === 'admin' && commerce?.member?.role === 'admin' && (
        <AdminDialog onClose={() => setCommerceView(null)} onChanged={refreshAll} />
      )}
      {['about', 'shipping', 'privacy', 'collections'].includes(overlay?.type) && (
        <InfoDialog type={overlay.type} onClose={() => setOverlay(null)} shelves={shelves} />
      )}
      {concierge && (
        <Concierge
          provider={provider}
          onClose={() => setConcierge(false)}
          onBook={(book) => {
            setConcierge(false);
            selectBook(book);
          }}
          onAdd={add}
          busy={!!busy}
        />
      )}
    </>
  );
}
function ArrowDownIcon() {
  return <ArrowRight className="rotate-down" size={16} />;
}
