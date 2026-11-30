import { useState, useMemo } from 'react';
import { Icon } from '@/components/Icon';
import { NavBar } from '@/components/NavBar';
import { formatPrice } from '@/lib/format';
import { UGANDA_TOP_TOWNS } from '@/lib/locations';

const TOWN = UGANDA_TOP_TOWNS.find((t) => t.slug === 'kampala')?.name ?? 'Kampala';

interface Thread {
  id: string;
  listing: { title: string; slug: string; image: string; rentAmount: number; rentPeriod: string; town: string };
  participant: { displayName: string; avatar?: string };
  lastMessage?: { role: 'you' | 'them'; text: string };
  createdAt: string;
  unread: number;
  active: boolean;
}

interface Message {
  id: string;
  role: 'you' | 'them';
  text: string;
  time: string;
  status: 'sent' | 'delivered' | 'read';
}

const threads: Thread[] = [
  {
    id: 't-1',
    listing: { title: 'Self-contained room near town', slug: 'self-contained-room-near-town', image: 'Golden-Hour Row Houses.png', rentAmount: 450000, rentPeriod: 'month', town: TOWN },
    participant: { displayName: 'Luganda Rentals', avatar: 'assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png' },
    lastMessage: { role: 'them', text: 'The unit at night works. Check your message.' },
    createdAt: 'Sonntag',
    unread: 2,
    active: true,
  },
  {
    id: 't-2',
    listing: { title: 'Single room in Kireka', slug: 'single-room-kireka', image: 'Golden-Hour Hillside Settlement.png', rentAmount: 350000, rentPeriod: 'month', town: TOWN },
    participant: { displayName: 'Jinja Housing Ltd.', avatar: 'assets/Vibrant Urban Market Shops.png' },
    lastMessage: { role: 'you', text: 'Is the room furnished?' },
    createdAt: 'Sonntag',
    unread: 0,
    active: false,
  },
  {
    id: 't-3',
    listing: { title: 'Two-bedroom house around Bwaise', slug: 'two-bedroom-bwaise', image: 'Colorful Self-Contained Urban Home-2.png', rentAmount: 1200000, rentPeriod: 'month', town: TOWN },
    participant: { displayName: 'Mukasa Properties', avatar: 'assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png' },
    lastMessage: { role: 'them', text: 'We can show it this afternoon if you want.' },
    createdAt: 'Samstag',
    unread: 1,
    active: false,
  },
];

const initialMessages: Record<string, Message[]> = {
  't-1': [
    { id: 'm-1', role: 'them', text: 'Hello, I saw your interest in the house. Is this a serious inquiry?', time: 'Sonntag, 23:14', status: 'read' },
    { id: 'm-2', role: 'you', text: 'Yes, I am interested. Is the room self-contained?', time: 'Sonntag, 23:18', status: 'read' },
    { id: 'm-3', role: 'them', text: 'Yes, it is. There is running water and electricity. Deposit is UGX 200,000.', time: 'Sonntag, 23:22', status: 'read' },
    { id: 'm-4', role: 'you', text: 'That works for me. Can I view it tomorrow morning?', time: 'Sonntag, 23:27', status: 'read' },
    { id: 'm-5', role: 'them', text: 'The unit at night works. Check your message.', time: 'Sonntag, 23:30', status: 'delivered' },
  ],
  't-2': [
    { id: 'm-6', role: 'them', text: 'Thanks for your message. The room is a single bed. Would you like to see it?', time: 'Samstag, 18:09', status: 'read' },
    { id: 'm-7', role: 'you', text: 'Is the room furnished?', time: 'Samstag, 18:12', status: 'sent' },
  ],
  't-3': [
    { id: 'm-8', role: 'them', text: 'The house is available. Two bedrooms, one bathroom. Would you be interested?', time: 'Freitag, 15:02', status: 'read' },
    { id: 'm-9', role: 'you', text: 'Yes, what is the rent?', time: 'Freitag, 15:05', status: 'read' },
    { id: 'm-10', role: 'them', text: 'It is UGX 1.2 million per month. Deposit UGX 500,000.', time: 'Freitag, 15:08', status: 'read' },
    { id: 'm-11', role: 'them', text: 'We can show it this afternoon if you want.', time: 'Freitag, 15:12', status: 'read' },
  ],
};

export function MessagesPage() {
  const [threadsDraft, setThreadsDraft] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<Record<string, boolean>>({});
  const [currentThread, setCurrentThread] = useState<Thread | null>(null);

  const activeThread = useMemo(() => {
    if (currentThread) return currentThread;
    return threads.find((t) => t.active) ?? threads[0] ?? null;
  }, [currentThread, threads]);

  const messages = activeThread ? (initialMessages[activeThread.id] ?? []) : [];

  function sendTo(threadId: string, text: string) {
    if (!text.trim()) return;
    setSending((s) => ({ ...s, [threadId]: true }));
    setTimeout(() => {
      setThreadsDraft((d) => ({ ...d, [threadId]: '' }));
      setSending((s) => ({ ...s, [threadId]: false }));
    }, 600);
  }

  const draft = activeThread ? threadsDraft[activeThread.id] : '';
  const isSending = activeThread ? sending[activeThread.id] : false;

  return (
    <>
      <NavBar />
      <div className="messaging-shell" data-what="messaging">
        <aside className="threads-panel" data-what="public" aria-label="Conversations">
          <div className="threads-header">
            <h1 className="panel-title">Messages</h1>
            <span className="panel-sub" data-what="label">{threads.length} conversations</span>
          </div>
          <ul className="threads-list" data-what="list">
            {threads.map((t) => (
              <li key={t.id} className={`thread-item ${activeThread?.id === t.id ? 'active' : ''}`} data-what={`thread-${t.id}`} onClick={() => setCurrentThread(t)}>
                <div className="thread-avatar" data-what="avatar">
                  <img src={`assets/${t.participant.avatar}`} alt={t.participant.displayName} width={44} height={44} loading="lazy" />
                </div>
                <div className="thread-body">
                  <div className="thread-top">
                    <span className="thread-name">{t.participant.displayName}</span>
                    <span className="thread-time">{t.createdAt}</span>
                  </div>
                  <p className="thread-preview" data-what="preview">
                    {t.listing.title} — {t.lastMessage?.text ?? 'No message yet'}
                  </p>
                  <div className="thread-status" data-what="label">
                    {t.unread > 0 && <span className="unread-badge">{t.unread}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="threads-empty" data-what="empty" hidden={threads.length > 0}>
            <Icon name="message" size={32} aria-hidden="true" />
            <p>No conversations yet</p>
            <span>Message landlords or agents from a listing to start a chat.</span>
          </div>
        </aside>

        <div className="chat-panel" data-what={activeThread ? `chat-${activeThread.id}` : 'chat-empty'}>
          {activeThread ? (
            <>
              <header className="chat-header">
                <button className="back-btn" onClick={() => setCurrentThread(null)} aria-label="Back to conversations">
                  <Icon name="chevronLeft" size={20} aria-hidden="true" />
                </button>
                <div className="chat-participant">
                  <img src={`assets/${activeThread.participant.avatar}`} alt={activeThread.participant.displayName} width={44} height={44} loading="lazy" className="chat-avatar" />
                  <div>
                    <span className="chat-name">{activeThread.participant.displayName}</span>
                    <span className="chat-listing">
                      <Icon name="home" size={12} aria-hidden="true" />
                      {activeThread.listing.title}
                    </span>
                  </div>
                </div>
                <button className="chat-action" aria-label="View listing">
                  <Icon name="externalLink" size={18} aria-hidden="true" />
                </button>
              </header>

              <div className="chat-messages" data-what="messages" aria-label="Conversation">
                {messages.map((m) => (
                  <div key={m.id} className={`message ${m.role === 'you' ? 'message-you' : 'message-them'}`} data-what="message">
                    <div className="message-bubble">
                      <p>{m.text}</p>
                    </div>
                    <div className="message-meta">
                      <span>{m.time}</span>
                      <span className="message-status" data-what="status">
                        {m.role === 'you' && (
                          <Icon name={m.status === 'read' ? 'check' : m.status === 'delivered' ? 'checkCheck' : 'clock'} size={12} aria-label={m.status} />
                        )}
                      </span>
                    </div>
                  </div>
                ))}
                {isSending ? <div className="message-sending" data-what="sending"><span className="sending-dot"></span>Sending…</div> : null}
              </div>

              <form className="chat-composer" data-what="composer" onSubmit={(e) => { e.preventDefault(); sendTo(activeThread.id, draft); }}>
                <textarea
                  className="message-input"
                  data-what="input"
                  placeholder="Type a message…"
                  value={draft}
                  onChange={(e) => setThreadsDraft((d) => ({ ...d, [activeThread.id]: e.target.value }))}
                  autoFocus
                />
                <div className="composer-actions" data-what="actions">
                  <button className="composer-btn" type="button" aria-label="Attach"><Icon name="attach" size={18} aria-hidden="true" /></button>
                  <button className="composer-btn send" type="button" disabled={isSending || !draft.trim()} aria-label="Send">
                    <Icon name="send" size={18} aria-hidden="true" />
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="chat-empty" data-what="empty">
              <Icon name="message" size={40} aria-hidden="true" />
              <h2>No conversation selected</h2>
              <p>Pick a conversation from the left, or go to a listing and contact the landlord or agent.</p>
              <button className="btn btn-secondary" type="button" data-what="cta">Go to rentals</button>
            </div>
          )}
        </div>
      </div>
      <style>{`
        .messaging-shell {
          display: grid;
          grid-template-columns: 1fr;
          gap: 0;
          height: calc(100vh - 64px - 56px);
          padding-top: var(--space-5);
          padding-bottom: var(--space-5);
        }
        @media (min-width: 720px) {
          .messaging-shell {
            grid-template-columns: 380px 1fr;
          }
        }
        .threads-panel {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: var(--shadow-sm);
        }
        .threads-header {
          padding: var(--space-4);
          border-bottom: 1px solid var(--color-border);
          display: flex;
          align-items: baseline;
          justify-content: space-between;
        }
        .panel-title {
          font-size: 1.1rem;
          margin: 0;
        }
        .panel-sub {
          font-size: 0.75rem;
          color: var(--color-muted);
        }
        .threads-list {
          list-style: none;
          margin: 0;
          padding: var(--space-2);
          flex: 1;
          overflow-y: auto;
        }
        .thread-item {
          display: flex;
          gap: var(--space-3);
          padding: var(--space-3);
          border-radius: var(--radius);
          cursor: pointer;
          transition: background 120ms ease;
          border: none;
          background: transparent;
          width: 100%;
          text-align: left;
          font-family: inherit;
          color: inherit;
        }
        .thread-item:hover {
          background: rgba(11,110,79,0.06);
        }
        .thread-item.active {
          background: rgba(11,110,79,0.12);
        }
        .thread-avatar {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          overflow: hidden;
          flex-shrink: 0;
          background: var(--color-bg);
        }
        .thread-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .thread-body {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
        }
        .thread-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: var(--space-2);
        }
        .thread-name {
          font-weight: 600;
          font-size: 0.9rem;
          color: var(--color-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .thread-time {
          font-size: 0.7rem;
          color: var(--color-muted);
        }
        .thread-preview {
          font-size: 0.8rem;
          color: var(--color-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin: 0;
        }
        .thread-status {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: var(--space-1);
        }
        .unread-badge {
          background: var(--color-primary);
          color: white;
          font-size: 0.6rem;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: var(--radius-pill);
          margin-left: auto;
        }
        .threads-empty {
          padding: var(--space-8) var(--space-5);
          text-align: center;
          color: var(--color-muted);
          font-size: 0.85rem;
        }
        .threads-empty p {
          margin: var(--space-2) 0;
          color: var(--color-ink);
        }
        .threads-empty span {
          display: block;
        }
        .chat-panel {
          background: white;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          display: flex;
          flex-direction: column;
          min-height: 480px;
          box-shadow: var(--shadow-sm);
          overflow: hidden;
        }
        .chat-header {
          padding: var(--space-3) var(--space-4);
          border-bottom: 1px solid var(--color-border);
          display: flex;
          align-items: center;
          gap: var(--space-3);
          background: rgba(11,110,79,0.04);
        }
        .back-btn {
          background: transparent;
          border: none;
          cursor: pointer;
          color: var(--color-muted);
          display: none;
        }
        @media (min-width: 720px) {
          .back-btn {
            display: inline-flex;
          }
        }
        .chat-participant {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          flex: 1;
          min-width: 0;
        }
        .chat-avatar {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          object-fit: cover;
          flex-shrink: 0;
          background: var(--color-bg);
        }
        .chat-name {
          font-weight: 600;
          font-size: 0.95rem;
          color: var(--color-ink);
          display: block;
        }
        .chat-listing {
          font-size: 0.75rem;
          color: var(--color-muted);
          display: flex;
          align-items: center;
          gap: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .chat-action {
          background: transparent;
          border: none;
          cursor: pointer;
          color: var(--color-muted);
          padding: var(--space-1);
        }
        .chat-messages {
          flex: 1;
          overflow-y: auto;
          padding: var(--space-4) var(--space-3);
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
          background: var(--color-bg);
        }
        .message {
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
          max-width: 80%;
        }
        .message-you {
          align-self: flex-end;
        }
        .message-them {
          align-self: flex-start;
        }
        .message-bubble {
          background: white;
          border-radius: var(--radius-pill) var(--radius-pill) var(--radius-pill) var(--radius-pill);
          padding: var(--space-3) var(--space-4);
          box-shadow: var(--shadow-sm);
          min-width: 80px;
        }
        .message-you .message-bubble {
          background: var(--color-primary);
          color: white;
          border-radius: var(--radius-pill) var(--radius-pill) var(--radius-pill) var(--radius-pill);
        }
        .message-them .message-bubble {
          background: white;
          border: 1px solid var(--color-border);
        }
        .message-meta {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: var(--space-2);
          font-size: 0.65rem;
          color: var(--color-muted);
          padding: 0 var(--space-2);
        }
        .message-you .message-meta {
          justify-content: flex-end;
        }
        .message-them .message-meta {
          padding-left: var(--space-2);
        }
        .message-status {
          display: flex;
          align-items: center;
          gap: 2px;
        }
        .message-status .icon {
          color: var(--color-primary);
        }
        .message-sending {
          font-size: 0.75rem;
          color: var(--color-muted);
          padding-left: var(--space-2);
          min-width: 80px;
          text-align: left;
        }
        .sending-dot {
          display: inline-block;
          width: 6px;
          height: 6px;
          background: var(--color-primary);
          border-radius: 50%;
          margin-right: var(--space-2);
          animation: pulse 1s ease infinite;
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
        .chat-composer {
          padding: var(--space-3) var(--space-4);
          border-top: 1px solid var(--color-border);
          background: white;
          display: flex;
          gap: var(--space-2);
          align-items: flex-end;
        }
        .message-input {
          flex: 1;
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          padding: var(--space-3) var(--space-4);
          font-size: 0.9rem;
          font-family: inherit;
          resize: none;
          min-height: 44px;
          max-height: 120px;
          background: white;
          outline: none;
        }
        .message-input:focus {
          border-color: var(--color-primary);
          box-shadow: 0 0 0 3px rgba(11,110,79,0.12);
        }
        .composer-actions {
          display: flex;
          align-items: center;
          gap: var(--space-1);
          flex-shrink: 0;
        }
        .composer-btn {
          background: transparent;
          border: 1px solid var(--color-border);
          border-radius: var(--radius);
          padding: var(--space-2);
          cursor: pointer;
          color: var(--color-muted);
          transition: background 120ms ease, color 120ms ease;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .composer-btn:hover {
          background: var(--color-bg);
          color: var(--color-ink);
        }
        .composer-btn.send {
          background: var(--color-primary);
          color: white;
          border-color: var(--color-primary);
        }
        .composer-btn.send:hover {
          background: var(--color-primary-dark);
        }
        .composer-btn.send:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .chat-empty {
          padding: var(--space-10) var(--space-5);
          text-align: center;
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-3);
          color: var(--color-muted);
        }
        .chat-empty h2 {
          margin: 0;
          color: var(--color-ink);
          font-size: 1.2rem;
        }
        .chat-empty p {
          margin: 0;
          max-width: 300px;
        }
      `}</style>
    </>
  );
}
