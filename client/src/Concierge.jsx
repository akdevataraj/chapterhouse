import { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  ArrowUpRight,
  Plus,
  Check,
  Search,
  LoaderCircle,
  ChevronDown,
  BookOpen,
} from 'lucide-react';
import { Modal } from './Overlays.jsx';
import { api, cover, usd } from './api.js';
const prompts = [
  'A comforting read under $15',
  'A short book for the weekend',
  'Compare Meditations and The Art of War',
  'Something mysterious',
];
const toolLabels = {
  search_catalog: 'Searched the catalog',
  get_book_details: 'Checked book details',
  compare_books: 'Compared books',
  shipping_policy: 'Checked shipping policy',
};
export default function Concierge({ provider, onClose, onBook, onAdd, busy }) {
  const [messages, setMessages] = useState([]),
    [input, setInput] = useState(''),
    [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const bottom = useRef();
  const controller = useRef();
  const inputRef = useRef();
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, pending]);
  useEffect(() => () => controller.current?.abort(), []);
  async function send(text) {
    text = text.trim();
    if (!text || pending) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content })).slice(-6);
    setMessages((v) => [...v, { role: 'user', content: text }]);
    setInput('');
    setError('');
    setPending(true);
    controller.current = new AbortController();
    try {
      const reply = await api('/agent/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text, history }),
        signal: controller.current.signal,
      });
      setMessages((v) => [...v, { role: 'assistant', content: reply.text, ...reply }]);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  }
  return (
    <Modal
      title="Your book concierge"
      eyebrow="LET’S FIND YOUR NEXT CHAPTER"
      onClose={onClose}
      className="drawer concierge-dialog"
    >
      <div className="concierge-mode">
        <span className="online-dot" />
        {provider === 'ollama'
          ? 'Local AI · read-only catalog tools'
          : 'Guided mode · rule-based catalog tools'}
        <span>No paid API needed</span>
      </div>
      <div className="chat-scroll">
        <div className="concierge-welcome">
          <div className="concierge-avatar">
            <Sparkles size={26} strokeWidth={1.3} />
          </div>
          <h3>
            Good books start
            <br />
            with a little curiosity.
          </h3>
          <p>Tell me your mood, a favorite author, or the kind of world you’d like to step into.</p>
        </div>
        {!messages.length && (
          <div className="prompt-list">
            {prompts.map((p) => (
              <button key={p} onClick={() => send(p)}>
                {p}
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={'chat-message ' + m.role}>
            {m.role === 'assistant' && (
              <span className="chat-speaker">
                <Sparkles size={13} /> CHAPTERHOUSE CONCIERGE{' '}
                <span>
                  {m.mode === 'ollama'
                    ? 'LOCAL AI'
                    : m.mode === 'fallback'
                      ? 'GUIDED FALLBACK'
                      : 'GUIDED'}
                </span>
              </span>
            )}
            <p>{m.content}</p>
            {m.notice && <div className="agent-notice">{m.notice}</div>}
            {m.trace?.length > 0 && (
              <details className="tool-trace">
                <summary>
                  <Check size={12} />
                  {m.trace.length} catalog tool{m.trace.length > 1 ? 's' : ''} used{' '}
                  <ChevronDown size={12} />
                </summary>
                <ul>
                  {m.trace.map((t, j) => (
                    <li key={j}>
                      <Search size={11} />
                      {toolLabels[t.tool] || t.tool}
                      {t.count !== undefined ? ' · ' + t.count + ' found' : ''}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {m.books?.length > 0 && (
              <div className="agent-books">
                {m.books.map((b) => (
                  <div className="agent-book" key={b._id}>
                    <button className="agent-book-open" onClick={() => onBook(b)}>
                      <img src={cover(b)} alt={b.title + ' cover'} />
                      <span>
                        <strong>{b.title}</strong>
                        <small>{b.author}</small>
                        <b>{usd(b.priceCents)}</b>
                      </span>
                    </button>
                    <button
                      className="agent-add"
                      aria-label={'Add ' + b.title + ' from concierge'}
                      disabled={busy || !b.stock}
                      onClick={() => onAdd(b)}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {pending && (
          <div className="chat-pending" role="status">
            <LoaderCircle size={16} className="spin" /> Checking the shelves for you…
          </div>
        )}
        {error && (
          <div className="form-error" role="alert">
            {error}{' '}
            <button
              className="small-link"
              onClick={() => {
                const last = messages.filter((m) => m.role === 'user').at(-1);
                if (last) send(last.content);
              }}
            >
              Try again
            </button>
          </div>
        )}
        <div ref={bottom} />
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <div>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="What are you in the mood to read?"
            aria-label="Message the book concierge"
            maxLength={1000}
            disabled={pending}
          />
          <button aria-label="Send message" type="submit" disabled={pending || !input.trim()}>
            {pending ? <LoaderCircle size={17} className="spin" /> : <Send size={17} />}
          </button>
        </div>
        <p>
          <BookOpen size={11} /> Suggestions, not decisions. Only you can place a demo order.
        </p>
      </form>
    </Modal>
  );
}
