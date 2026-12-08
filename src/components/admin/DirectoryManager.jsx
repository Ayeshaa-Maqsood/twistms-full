import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  getAgents,
  saveAgent,
  deleteAgent,
  getTestimonials,
  saveTestimonial,
  deleteTestimonial,
} from '../../lib/directory';
import { uploadSiteImage } from '../../lib/media';
import { parseStateList, US_STATES } from '../../config/usStates';

const inputCls =
  'w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#111111]';
const labelCls = 'block text-[10px] font-mono uppercase font-bold text-[#333333] mb-1';

const EMPTY_AGENT = {
  full_name: '', agency: '', license_number: '', statesText: '', phone: '', whatsapp: '', email: '',
  photo_url: '', bio: '', rating: '', reviews_count: '', closed_count: '', sort_order: 0, is_published: true,
};
const EMPTY_TESTIMONIAL = {
  client_name: '', client_role: '', quote: '', rating: 5, photo_url: '', review_date: '', sort_order: 0, is_published: true,
};

const numOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

/** Photo picker that uploads straight away and returns the URL */
function PhotoField({ value, onChange, folder }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setErr('');
    const res = await uploadSiteImage(file, { userId: user?.id, folder });
    setBusy(false);
    if (res.success) onChange(res.url);
    else setErr(res.error);
  };

  return (
    <div>
      <span className={labelCls}>Photo</span>
      <div className="flex items-center gap-3">
        {value ? (
          <img src={value} alt="" className="w-12 h-12 rounded-xl object-cover border border-gray-200" />
        ) : (
          <div className="w-12 h-12 rounded-xl bg-gray-100 border border-dashed border-gray-300" aria-hidden="true" />
        )}
        <label className="px-3 py-2 rounded-lg border border-gray-300 text-[11px] font-bold cursor-pointer hover:bg-gray-50">
          {busy ? 'Uploading...' : value ? 'Replace' : 'Upload'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} disabled={busy} />
        </label>
        {value && !busy && (
          <button type="button" onClick={() => onChange('')} className="text-[11px] text-red-700 font-bold underline">
            Remove
          </button>
        )}
      </div>
      {err && <p className="text-[11px] text-red-700 mt-1">{err}</p>}
    </div>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 overflow-y-auto" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-2xl my-8 bg-white rounded-3xl shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold font-editorial text-[#111111]">{title}</h3>
          <button type="button" onClick={onClose} className="text-sm font-bold text-gray-500 hover:text-black" aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// AGENTS
// ---------------------------------------------------------------------------
function AgentForm({ initial, onSaved, onCancel }) {
  const [form, setForm] = useState(() =>
    initial
      ? {
          ...EMPTY_AGENT,
          ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ''])),
          statesText: (initial.states || []).join(', '),
        }
      : EMPTY_AGENT
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const { codes, invalid } = parseStateList(form.statesText);
    if (invalid.length) {
      setError(`Unknown state(s): ${invalid.join(', ')}. Use two-letter codes like TX or full names like Texas.`);
      return;
    }
    const rating = numOrNull(form.rating);
    if (rating !== null && (rating < 0 || rating > 5)) {
      setError('Rating must be between 0 and 5.');
      return;
    }
    setSaving(true);
    const { statesText: _s, ...rest } = form;
    const res = await saveAgent({
      ...rest,
      id: initial?.id,
      created_at: initial?.created_at,
      full_name: form.full_name.trim(),
      agency: form.agency.trim() || null,
      license_number: form.license_number.trim() || null,
      phone: form.phone.trim() || null,
      whatsapp: form.whatsapp.trim() || null,
      email: form.email.trim() || null,
      bio: form.bio.trim() || null,
      photo_url: form.photo_url || null,
      states: codes,
      rating,
      reviews_count: numOrNull(form.reviews_count),
      closed_count: numOrNull(form.closed_count),
      sort_order: Number(form.sort_order) || 0,
    });
    setSaving(false);
    if (res.success) onSaved();
    else setError(res.error);
  };

  return (
    <form onSubmit={submit} className="space-y-4 text-xs">
      {error && <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold">{error}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label><span className={labelCls}>Full name *</span><input required maxLength={120} value={form.full_name} onChange={set('full_name')} className={inputCls} /></label>
        <label><span className={labelCls}>Agency / brokerage</span><input maxLength={160} value={form.agency} onChange={set('agency')} className={inputCls} /></label>
        <label><span className={labelCls}>License number</span><input maxLength={80} value={form.license_number} onChange={set('license_number')} placeholder="e.g. TX-REB #0789214" className={inputCls} /></label>
        <label><span className={labelCls}>Licensed states</span><input value={form.statesText} onChange={set('statesText')} placeholder="TX, CO or Texas, Colorado" className={inputCls} /></label>
        <label><span className={labelCls}>Phone</span><input maxLength={40} value={form.phone} onChange={set('phone')} className={inputCls} /></label>
        <label><span className={labelCls}>WhatsApp (if different)</span><input maxLength={40} value={form.whatsapp} onChange={set('whatsapp')} placeholder="with country code, e.g. +1 512 555 0199" className={inputCls} /></label>
        <label className="sm:col-span-2"><span className={labelCls}>Email</span><input type="email" maxLength={200} value={form.email} onChange={set('email')} className={inputCls} /></label>
        <label className="sm:col-span-2"><span className={labelCls}>Bio</span><textarea rows={3} maxLength={2000} value={form.bio} onChange={set('bio')} className={inputCls} /></label>
      </div>
      <PhotoField value={form.photo_url} onChange={(url) => setForm((f) => ({ ...f, photo_url: url }))} folder="agents" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label><span className={labelCls}>Rating (0–5)</span><input type="number" step="0.1" min="0" max="5" value={form.rating} onChange={set('rating')} className={inputCls} /></label>
        <label><span className={labelCls}>Reviews</span><input type="number" min="0" value={form.reviews_count} onChange={set('reviews_count')} className={inputCls} /></label>
        <label><span className={labelCls}>Deals closed</span><input type="number" min="0" value={form.closed_count} onChange={set('closed_count')} className={inputCls} /></label>
        <label><span className={labelCls}>Order</span><input type="number" value={form.sort_order} onChange={set('sort_order')} className={inputCls} /></label>
      </div>
      <p className="text-[10px] text-gray-500">Leave rating, reviews and deals empty to hide those stats. Lower "Order" numbers show first.</p>
      <label className="flex items-center gap-2 font-bold">
        <input type="checkbox" checked={form.is_published} onChange={set('is_published')} className="w-4 h-4" />
        Show on the website
      </label>
      <div className="flex justify-end gap-2 pt-2 border-t">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-xl border border-gray-300 font-bold">Cancel</button>
        <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#111111] text-white font-bold">{saving ? 'Saving...' : 'Save agent'}</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// TESTIMONIALS
// ---------------------------------------------------------------------------
function TestimonialForm({ initial, onSaved, onCancel }) {
  const [form, setForm] = useState(() =>
    initial ? { ...EMPTY_TESTIMONIAL, ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ''])) } : EMPTY_TESTIMONIAL
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    const res = await saveTestimonial({
      ...form,
      id: initial?.id,
      created_at: initial?.created_at,
      client_name: form.client_name.trim(),
      client_role: form.client_role.trim() || null,
      quote: form.quote.trim(),
      rating: Number(form.rating) || 5,
      photo_url: form.photo_url || null,
      review_date: form.review_date || null,
      sort_order: Number(form.sort_order) || 0,
    });
    setSaving(false);
    if (res.success) onSaved();
    else setError(res.error);
  };

  return (
    <form onSubmit={submit} className="space-y-4 text-xs">
      {error && <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold">{error}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label><span className={labelCls}>Client name *</span><input required maxLength={120} value={form.client_name} onChange={set('client_name')} className={inputCls} /></label>
        <label><span className={labelCls}>Who they are</span><input maxLength={160} value={form.client_role} onChange={set('client_role')} placeholder="e.g. Buyer • Texas Ranch" className={inputCls} /></label>
        <label className="sm:col-span-2"><span className={labelCls}>Quote *</span><textarea required rows={4} maxLength={1500} value={form.quote} onChange={set('quote')} className={inputCls} /></label>
        <label>
          <span className={labelCls}>Stars</span>
          <select value={form.rating} onChange={set('rating')} className={inputCls}>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}
          </select>
        </label>
        <label><span className={labelCls}>Date of review</span><input type="date" value={form.review_date} onChange={set('review_date')} className={inputCls} /></label>
        <label><span className={labelCls}>Order</span><input type="number" value={form.sort_order} onChange={set('sort_order')} className={inputCls} /></label>
      </div>
      <PhotoField value={form.photo_url} onChange={(url) => setForm((f) => ({ ...f, photo_url: url }))} folder="testimonials" />
      <p className="text-[10px] text-gray-500">Only publish testimonials from real clients who agreed to be quoted. The home page shows the first 3 by "Order".</p>
      <label className="flex items-center gap-2 font-bold">
        <input type="checkbox" checked={form.is_published} onChange={set('is_published')} className="w-4 h-4" />
        Show on the website
      </label>
      <div className="flex justify-end gap-2 pt-2 border-t">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-xl border border-gray-300 font-bold">Cancel</button>
        <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#111111] text-white font-bold">{saving ? 'Saving...' : 'Save testimonial'}</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// LIST SECTION (shared)
// ---------------------------------------------------------------------------
function Section({ title, addLabel, load, remove, save, Form, renderRow }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | row

  async function refresh() {
    setLoading(true);
    const res = await load({ includeHidden: true });
    setRows(res.rows);
    setError(res.error || '');
    setLoading(false);
  }

  useEffect(() => {
    refresh();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePublished = async (row) => {
    const res = await save({ ...row, is_published: !row.is_published });
    if (!res.success) setError(res.error);
    refresh();
  };

  const handleDelete = async (row, label) => {
    if (!window.confirm(`Delete "${label}" permanently?`)) return;
    const res = await remove(row.id);
    if (!res.success) setError(res.error);
    refresh();
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-[#111111] font-editorial">{title} ({rows.length})</h3>
        <button type="button" onClick={() => setEditing('new')} className="btn-luxury px-4 py-2 rounded-xl text-xs font-bold">
          + {addLabel}
        </button>
      </div>
      {error && <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">{error}</p>}
      {loading ? (
        <p className="p-8 text-center text-xs font-mono text-gray-500">Loading...</p>
      ) : rows.length === 0 ? (
        <p className="p-8 text-center rounded-2xl border border-gray-200 bg-white text-xs text-gray-500">None yet.</p>
      ) : (
        <div className="divide-y divide-gray-100 rounded-2xl border border-[#2B2B2B]/15 bg-white overflow-hidden">
          {rows.map((row) => {
            const { label, content } = renderRow(row);
            return (
              <div key={row.id} className={`p-4 flex items-center gap-4 text-xs ${row.is_published ? '' : 'bg-gray-50 opacity-75'}`}>
                <div className="flex-1 min-w-0">{content}</div>
                <button
                  type="button"
                  onClick={() => togglePublished(row)}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${row.is_published ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}
                  title="Click to show/hide on the website"
                >
                  {row.is_published ? '● Published' : 'Hidden'}
                </button>
                <button type="button" onClick={() => setEditing(row)} className="shrink-0 px-2.5 py-1.5 rounded-lg border border-gray-300 font-bold hover:bg-gray-100">Edit</button>
                <button type="button" onClick={() => handleDelete(row, label)} className="shrink-0 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 font-bold hover:bg-red-50">Delete</button>
              </div>
            );
          })}
        </div>
      )}
      {editing && (
        <Modal title={editing === 'new' ? addLabel : `Edit ${addLabel.toLowerCase().replace('add ', '')}`} onClose={() => setEditing(null)}>
          <Form
            initial={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              refresh();
            }}
          />
        </Modal>
      )}
    </section>
  );
}

/** Admin tab: manage the agent directory and home-page testimonials. */
export default function DirectoryManager() {
  return (
    <div className="space-y-10">
      <Section
        title="Agent Directory"
        addLabel="Add agent"
        load={getAgents}
        save={saveAgent}
        remove={deleteAgent}
        Form={AgentForm}
        renderRow={(a) => ({
          label: a.full_name,
          content: (
            <div className="flex items-center gap-3">
              {a.photo_url && <img src={a.photo_url} alt="" className="w-10 h-10 rounded-xl object-cover" />}
              <div className="min-w-0">
                <p className="font-bold text-[#111111] truncate">{a.full_name}</p>
                <p className="text-[11px] text-gray-500 truncate">
                  {[a.agency, (a.states || []).map((s) => US_STATES[s] || s).join(', ')].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
            </div>
          ),
        })}
      />
      <Section
        title="Client Testimonials"
        addLabel="Add testimonial"
        load={getTestimonials}
        save={saveTestimonial}
        remove={deleteTestimonial}
        Form={TestimonialForm}
        renderRow={(t) => ({
          label: t.client_name,
          content: (
            <div className="min-w-0">
              <p className="font-bold text-[#111111] truncate">
                {t.client_name} <span className="text-amber-500">{'★'.repeat(t.rating || 5)}</span>
              </p>
              <p className="text-[11px] text-gray-500 line-clamp-1">"{t.quote}"</p>
            </div>
          ),
        })}
      />
    </div>
  );
}
