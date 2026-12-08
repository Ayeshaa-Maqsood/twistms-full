import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { getMyInquiries } from '../lib/supabase';
import PropertyCard from '../components/common/PropertyCard';

// What each inquiry status means from the buyer's side
const STATUS_LABELS = {
  unread: { text: 'Sent', cls: 'bg-gray-100 text-gray-700' },
  contacted: { text: 'Seller is in touch', cls: 'bg-emerald-100 text-emerald-800' },
  closed: { text: 'Closed', cls: 'bg-gray-200 text-gray-600' },
};

const inputCls =
  'w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-3 py-2.5 focus:outline-none focus:border-[#111111]';

function ProfileCard() {
  const { user, profile, updateProfile, isBuyer, isAdmin } = useAuth();
  const [form, setForm] = useState({ full_name: profile?.full_name || '', phone: profile?.phone || '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null); // {text, isError}

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await updateProfile({ full_name: form.full_name.trim(), phone: form.phone.trim() });
    setSaving(false);
    setMsg(res.success ? { text: 'Saved.', isError: false } : { text: res.error, isError: true });
  };

  return (
    <form onSubmit={save} className="p-6 rounded-3xl bg-white border border-[#2B2B2B]/15 shadow-md space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#111111] font-editorial">Your details</h2>
        <p className="text-[11px] text-[#555555]">
          {profile?.email || user?.email} ·{' '}
          <span className="font-bold">{isAdmin ? 'Admin' : isBuyer ? 'Buyer account' : 'Seller account'}</span>
        </p>
      </div>
      <label className="block">
        <span className="block text-[10px] font-mono uppercase font-bold text-[#333333] mb-1">Full name</span>
        <input required maxLength={120} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className={inputCls} />
      </label>
      <label className="block">
        <span className="block text-[10px] font-mono uppercase font-bold text-[#333333] mb-1">Phone</span>
        <input type="tel" maxLength={40} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
      </label>
      <p className="text-[10px] text-[#777777]">Used to fill in your details when you message a seller.</p>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className="btn-luxury px-4 py-2 rounded-xl text-xs font-bold">
          {saving ? 'Saving...' : 'Save'}
        </button>
        {msg && (
          <span role={msg.isError ? 'alert' : 'status'} className={`text-[11px] font-bold ${msg.isError ? 'text-red-700' : 'text-emerald-700'}`}>
            {msg.text}
          </span>
        )}
      </div>
      <p className="text-[11px] text-[#555555] pt-2 border-t">
        <Link to="/reset-password" className="font-bold text-[#111111] underline">Change password</Link>
      </p>
    </form>
  );
}

function SentMessages() {
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true, inquiries: [], error: '' });

  useEffect(() => {
    let alive = true;
    getMyInquiries(user?.id).then((res) => {
      if (alive) setState({ loading: false, inquiries: res.inquiries, error: res.error || '' });
    });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold text-[#111111] font-editorial">Messages you've sent ({state.inquiries.length})</h2>
      {state.loading ? (
        <p className="p-8 text-center text-xs font-mono text-gray-500">Loading...</p>
      ) : state.error ? (
        <p role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
          Couldn't load your messages. {state.error}
        </p>
      ) : state.inquiries.length === 0 ? (
        <p className="p-8 text-center rounded-2xl bg-white border border-[#2B2B2B]/15 text-xs text-[#555555]">
          You haven't messaged any sellers yet. Open a property and use "Send Inquiry to Seller".
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-2xl bg-white border border-[#2B2B2B]/15 overflow-hidden">
          {state.inquiries.map((inq) => {
            const status = STATUS_LABELS[inq.status] || STATUS_LABELS.unread;
            return (
              <li key={inq.id} className="p-4 flex gap-4 text-xs">
                {inq.property_image ? (
                  <img src={inq.property_image} alt="" className="w-16 h-16 rounded-xl object-cover shrink-0" loading="lazy" />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-gray-100 shrink-0" aria-hidden="true" />
                )}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {inq.property_title ? (
                      <Link to={`/property/${inq.property_id}`} className="font-bold text-[#111111] hover:underline truncate">
                        {inq.property_title}
                      </Link>
                    ) : (
                      <span className="font-bold text-[#777777]">Listing no longer available</span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${status.cls}`}>{status.text}</span>
                  </div>
                  {inq.property_location && <p className="text-[11px] text-[#777777]">{inq.property_location}</p>}
                  <p className="text-[#333333] line-clamp-2">{inq.message}</p>
                  <p className="text-[10px] text-[#888888] font-mono">
                    {inq.created_at ? new Date(inq.created_at).toLocaleDateString() : ''}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[10px] text-[#777777]">Sellers reply directly by email or phone using the details you gave them.</p>
    </section>
  );
}

/** Account page for every signed-in user; the home base for buyers. */
export default function Account() {
  const { profile, isBuyer } = useAuth();
  const { favorites } = useFavorites();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div>
        <span className="text-[11px] font-mono uppercase tracking-widest text-[#6E6E6E] font-extrabold">My Account</span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111111] font-editorial">
          Welcome{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="space-y-6">
          <ProfileCard />
          <div className="p-6 rounded-3xl bg-[#1C1C1C] text-white space-y-2">
            {isBuyer ? (
              <>
                <h2 className="text-lg font-bold font-editorial">Selling a property?</h2>
                <p className="text-[11px] text-gray-300">
                  List it from this account. Your first listing turns on the seller dashboard, with views and buyer inquiries.
                </p>
                <Link to="/submit" className="inline-block mt-2 px-4 py-2 rounded-xl bg-[#B4B4B4] text-[#111111] text-xs font-extrabold">
                  + List a property
                </Link>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold font-editorial">Your listings</h2>
                <p className="text-[11px] text-gray-300">Manage listings, views and buyer inquiries.</p>
                <Link to="/dashboard" className="inline-block mt-2 px-4 py-2 rounded-xl bg-[#B4B4B4] text-[#111111] text-xs font-extrabold">
                  Open seller dashboard
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-10">
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-[#111111] font-editorial">Saved properties ({favorites.length})</h2>
            {favorites.length === 0 ? (
              <p className="p-8 text-center rounded-2xl bg-white border border-[#2B2B2B]/15 text-xs text-[#555555]">
                Tap the heart on any property to save it here.{' '}
                <Link to="/search" className="font-bold text-[#111111] underline">Browse properties</Link>
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {favorites.map((p) => (
                  <PropertyCard key={p.id} property={p} />
                ))}
              </div>
            )}
          </section>

          <SentMessages />
        </div>
      </div>
    </div>
  );
}
