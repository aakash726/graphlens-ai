import React, { useEffect, useMemo, useRef, useState } from 'react';
import InteractiveDataCard from '../components/InteractiveDataCard.jsx';

function toTitleCase(key) {
  const labelMap = {
    invoiceId: 'Invoice ID',
    totalAmount: 'Amount',
    transactionCurrency: 'Currency',
    soldToParty: 'Customer',
    invoiceDate: 'Date'
  };

  if (labelMap[key]) {
    return labelMap[key];
  }

  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ChatResultTable({ rows = [] }) {
  const columns = useMemo(() => {
    const preferred = ['invoiceId', 'totalAmount', 'transactionCurrency', 'soldToParty', 'invoiceDate'];
    const keys = new Set();
    for (const row of rows) {
      for (const key of Object.keys(row || {})) {
        keys.add(key);
      }
    }

    const remaining = Array.from(keys).filter((key) => !preferred.includes(key)).sort();
    return [...preferred.filter((key) => keys.has(key)), ...remaining];
  }, [rows]);

  if (!rows.length || !columns.length) {
    return null;
  }

  return (
    <div className="chat-table-wrap">
      <table className="chat-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{toTitleCase(column)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`chat-row-${index}`}>
              {columns.map((column) => (
                <td key={`${column}-${index}`}>{row[column] || '-'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function explainRows(rows = []) {
  if (!rows.length) {
    return 'No structured records were returned for this answer.';
  }

  const columns = Object.keys(rows[0] || {});
  const columnNames = columns.slice(0, 5).map(toTitleCase).join(', ');
  return `This answer includes ${rows.length} records. Fields shown: ${columnNames}.`;
}

export default function ChatPanel({ messages, loading, onSubmit }) {
  const [draft, setDraft] = useState('');
  const [animatedText, setAnimatedText] = useState('');
  const [animatedMessageId, setAnimatedMessageId] = useState(null);
  const [expandedExplanations, setExpandedExplanations] = useState({});
  const [collapsedCardIds, setCollapsedCardIds] = useState(() => new Set());
  const [dismissedCardIds, setDismissedCardIds] = useState(() => new Set());
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const chatStreamRef = useRef(null);
  const chatEndRef = useRef(null);

  const toggleCard = (cardId) => {
    setCollapsedCardIds((previous) => {
      const next = new Set(previous);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        next.add(cardId);
      }
      return next;
    });
  };

  const closeCard = (cardId) => {
    setDismissedCardIds((previous) => {
      const next = new Set(previous);
      next.add(cardId);
      return next;
    });
  };

  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant' || !last.content) {
      return;
    }

    setAnimatedMessageId(last.id);
    setAnimatedText('');

    let cursor = 0;
    const timer = setInterval(() => {
      cursor += 2;
      setAnimatedText(last.content.slice(0, cursor));
      if (cursor >= last.content.length) {
        clearInterval(timer);
      }
    }, 10);

    return () => clearInterval(timer);
  }, [messages]);

  useEffect(() => {
    if (!shouldAutoScroll) {
      return;
    }

    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, animatedText, shouldAutoScroll]);

  const onChatScroll = () => {
    const element = chatStreamRef.current;
    if (!element) {
      return;
    }

    const remaining = element.scrollHeight - element.scrollTop - element.clientHeight;
    setShouldAutoScroll(remaining < 80);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const value = draft.trim();
    if (!value) {
      return;
    }
    setDraft('');
    await onSubmit(value);
  };

  return (
    <aside className="chat-sidebar">
      <header className="chat-header">
        <h2>Chat with Graph</h2>
        <p>Order to Cash</p>
      </header>

      <div className="chat-status">
        <span className={`status-dot ${loading ? 'busy' : 'idle'}`} />
        <span>{loading ? 'processing query' : 'awaiting instructions'}</span>
      </div>

      <section className="chat-stream" aria-label="chat messages" ref={chatStreamRef} onScroll={onChatScroll}>
        {messages.map((message) => (
          <article key={message.id || `${message.role}-${message.content}`} className={`message ${message.role}`}>
            <div className="message-identity">
              <div className={`message-avatar ${message.role}`} aria-hidden="true">
                {message.role === 'assistant' ? 'DA' : 'Y'}
              </div>
              <div className="message-meta">
                <span className="message-name">{message.role === 'assistant' ? 'Dodge AI' : 'You'}</span>
                {message.role === 'assistant' ? <span className="message-role">Graph Agent</span> : null}
              </div>
            </div>

            <div className="chat-bubble-content">
              <p>{animatedMessageId === message.id && message.role === 'assistant' ? animatedText : message.content}</p>

              {message.role === 'assistant' && Array.isArray(message.tableRows) && message.tableRows.length > 0 ? (
                <>
                  {!dismissedCardIds.has(`${message.id}-table`) ? (
                    <InteractiveDataCard
                      title="Result Set"
                      subtitle={`${message.tableRows.length} records`}
                      collapsed={collapsedCardIds.has(`${message.id}-table`)}
                      onToggle={() => toggleCard(`${message.id}-table`)}
                      onClose={() => closeCard(`${message.id}-table`)}
                      className="chat-data-card"
                    >
                      <ChatResultTable rows={message.tableRows} />
                      <button
                        type="button"
                        className="explain-answer-button"
                        onClick={() =>
                          setExpandedExplanations((prev) => ({
                            ...prev,
                            [message.id]: !prev[message.id]
                          }))
                        }
                      >
                        Explain answer
                      </button>
                      {expandedExplanations[message.id] ? (
                        <p className="answer-explanation">{explainRows(message.tableRows)}</p>
                      ) : null}
                    </InteractiveDataCard>
                  ) : null}
                </>
              ) : null}
            </div>
          </article>
        ))}
        <div ref={chatEndRef} aria-hidden="true" />
      </section>

      <form className="chat-input" onSubmit={handleSubmit}>
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask about customer orders, invoices, or payment flow"
          disabled={loading}
        />
        <button type="submit" disabled={loading}>
          Send
        </button>
      </form>
    </aside>
  );
}
