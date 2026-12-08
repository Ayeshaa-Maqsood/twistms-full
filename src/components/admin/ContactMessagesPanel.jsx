import React, { useEffect, useState } from 'react';
import { getContactMessages, updateContactMessageStatus } from '../../lib/supabase';

const STATUS_STYLES = {
  new: 'bg-amber-100 text-amber-800',
  replied: 'bg-emerald-100 text-emerald-800',
  closed: 'bg-gray-200 text-gray-700',
};

const NEXT_STATUS = { new: 'replied', replied: 'closed', closed: 'new' };

/** Admin tab: messages sent from the Contact page (table contact_messages). */
export default function ContactMessagesPanel() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    const res = await getContactMessages();
    setMessages(res.messages);
    setError(res.error || '');
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const cycleStatus = async (msg) => {
    const next = NEXT_STATUS[msg.status] || 'new';
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, status: next } : m)));
    const res = await updateContactMessageStatus(msg.id, next);
    if (!res.success) {
      setError(res.error);
      load();
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-xl font-bold text-[#111111] font-editorial">Contact Page Messages</h3>

      {error && (
        <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
          {error}
        </p>
      )}

      {loading ? (
        <div className="p-12 text-center text-xs text-[#888888] font-mono">Loading messages...</div>
      ) : messages.length === 0 ? (
        <div className="p-12 text-center rounded-3xl border border-gray-200 bg-white text-xs text-gray-500">
          No contact messages yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {messages.map((msg) => (
            <div key={msg.id} className="p-5 rounded-2xl bg-white border border-[#2B2B2B]/15 shadow-sm space-y-3 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="font-bold text-[#111111] text-sm truncate">{msg.name}</h4>
                  <p className="text-[11px] text-gray-500 truncate">
                    {msg.email} · {msg.phone || 'No phone'}
                  </p>
                  <p className="text-[10px] text-gray-500 font-mono mt-0.5">
                    {msg.topic === 'escrow' ? 'Escrow & deed coordination' : 'General inquiry'}
                    {msg.sender_role ? ` · ${msg.sender_role}` : ''}
                    {msg.created_at ? ` · ${new Date(msg.created_at).toLocaleString()}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => cycleStatus(msg)}
                  title="Click to change status"
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold cursor-pointer ${STATUS_STYLES[msg.status] || STATUS_STYLES.new}`}
                >
                  {msg.status === 'new' ? '● New' : msg.status === 'replied' ? '✓ Replied' : 'Closed'}
                </button>
              </div>
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-gray-800 leading-relaxed font-medium whitespace-pre-wrap break-words">
                {msg.message}
              </div>
              <div className="flex justify-end pt-1 border-t">
                <a
                  href={`mailto:${msg.email}?subject=${encodeURIComponent('Re: your message to TwistMS')}`}
                  className="text-black font-bold hover:underline text-[11px]"
                >
                  Reply by email →
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
