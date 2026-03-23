import React, { useState } from 'react';

export default function ChatWindow({ onSubmit, loading, messages }) {
  const [input, setInput] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const question = input.trim();
    if (!question) {
      return;
    }
    setInput('');
    await onSubmit(question);
  };

  return (
    <section className="chat-panel card">
      <h2>Query Assistant</h2>
      <div className="chat-log">
        {messages.map((m, idx) => (
          <div key={`${m.role}-${idx}`} className={`chat-bubble ${m.role}`}>
            <p>{m.content}</p>
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="chat-form">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about orders, deliveries, invoices, payments..."
          disabled={loading}
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Running...' : 'Send'}
        </button>
      </form>
    </section>
  );
}
