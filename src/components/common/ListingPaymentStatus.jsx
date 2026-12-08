import React, { useState } from 'react';
import { submitPaymentReference } from '../../lib/supabase';
import { PaymentInstructions, PaymentReferenceFields } from './PaymentStep';
import { PAYMENT_METHOD_LABELS, formatUsd, paymentMemo } from '../../config/payments';

/**
 * Seller dashboard: payment state of a Paid/Premium listing, with a form to
 * tell the team how it was paid (offline payments, migration 009).
 */
export default function ListingPaymentStatus({ listing, onSaved }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    method: listing.payment_method || '',
    reference: listing.payment_reference || '',
    note: listing.payment_note || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (listing.payment_status === 'received' || listing.payment_status === 'waived') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
        ✓ {listing.payment_status === 'received' ? 'Payment received' : 'Payment waived'}
      </span>
    );
  }
  if (listing.payment_status !== 'awaiting') return null;

  const save = async (e) => {
    e.preventDefault();
    if (!form.reference.trim() && !form.method) {
      setError('Choose how you paid or enter a confirmation number.');
      return;
    }
    setSaving(true);
    setError('');
    const res = await submitPaymentReference(listing.id, form);
    setSaving(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setOpen(false);
    onSaved?.();
  };

  return (
    <div className="space-y-1 max-w-[220px]">
      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
        Awaiting payment · {formatUsd(listing.payment_amount)}
      </span>
      {listing.payment_reference ? (
        <p className="text-[10px] text-[#555555]">
          You sent: {PAYMENT_METHOD_LABELS[listing.payment_method] || 'payment'} ref{' '}
          <span className="font-mono font-bold">{listing.payment_reference}</span>. We'll confirm it soon.
        </p>
      ) : (
        <p className="text-[10px] text-[#555555]">It goes live after we confirm your payment.</p>
      )}
      <button type="button" onClick={() => setOpen(true)} className="text-[10px] font-bold text-[#111111] underline">
        {listing.payment_reference ? 'Update payment details' : 'How to pay / I have paid'}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" aria-label="Payment details">
          <form onSubmit={save} className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto text-left whitespace-normal">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold font-editorial text-[#111111]">Pay for “{listing.title}”</h3>
                <p className="text-[11px] text-[#555555]">{listing.plan} plan · {formatUsd(listing.payment_amount)}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-sm font-bold text-gray-500 hover:text-black" aria-label="Close">✕</button>
            </div>
            <PaymentInstructions amount={listing.payment_amount} reference={paymentMemo(listing.id)} />
            <div className="pt-3 border-t space-y-2">
              <p className="text-sm font-bold text-[#111111]">Already paid? Tell us how</p>
              <PaymentReferenceFields value={form} onChange={setForm} idPrefix={`pay-${listing.id}`} />
            </div>
            {error && <p role="alert" className="text-xs text-red-700 font-semibold">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-bold">Close</button>
              <button type="submit" disabled={saving} className="btn-luxury px-4 py-2 rounded-xl text-xs font-bold">
                {saving ? 'Saving...' : 'Send payment details'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
