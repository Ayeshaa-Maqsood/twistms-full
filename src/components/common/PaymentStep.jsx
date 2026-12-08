import React, { useState } from 'react';
import {
  AVAILABLE_PAYMENT_METHODS,
  PAYMENT_CONTACT_EMAIL,
  formatUsd,
} from '../../config/payments';

/**
 * Paid / Premium plans are paid offline (bank transfer, Zelle, check).
 * No card details are collected. The listing is saved as "awaiting payment";
 * an admin confirms the payment before it can go live.
 */

const inputCls =
  'w-full bg-white text-sm text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#8A8A8A] focus:outline-none focus:border-[#111111] shadow-sm';
const labelCls = 'block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold';

/** The company's payment details (from src/config/payments.js). */
export function PaymentInstructions({ amount, reference }) {
  if (AVAILABLE_PAYMENT_METHODS.length === 0) {
    return (
      <p className="text-xs text-[#333333] leading-relaxed">
        Our team will email you payment instructions for <span className="font-bold">{formatUsd(amount)}</span> within
        one business day.
        {PAYMENT_CONTACT_EMAIL && (
          <>
            {' '}Questions? <a className="underline font-bold" href={`mailto:${PAYMENT_CONTACT_EMAIL}`}>{PAYMENT_CONTACT_EMAIL}</a>
          </>
        )}
      </p>
    );
  }
  return (
    <div className="space-y-3 text-xs">
      <p className="text-[#333333]">
        Pay <span className="font-bold">{formatUsd(amount)}</span> using one of these methods
        {reference && (
          <>
            {' '}and include <span className="font-mono font-bold">{reference}</span> in the memo
          </>
        )}
        :
      </p>
      {AVAILABLE_PAYMENT_METHODS.map((m) => (
        <div key={m.key} className="p-3 rounded-xl bg-[#F6F6F6] border border-[#2B2B2B]/10">
          <p className="font-bold text-[#111111] mb-1">{m.label}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            {m.details.map(([k, v]) => (
              <React.Fragment key={k}>
                <dt className="text-[#666666]">{k}</dt>
                <dd className="font-mono font-semibold text-[#111111] break-all">{v}</dd>
              </React.Fragment>
            ))}
          </dl>
        </div>
      ))}
      {PAYMENT_CONTACT_EMAIL && (
        <p className="text-[11px] text-[#555555]">
          Questions? <a className="underline font-bold" href={`mailto:${PAYMENT_CONTACT_EMAIL}`}>{PAYMENT_CONTACT_EMAIL}</a>
        </p>
      )}
    </div>
  );
}

/** Method + reference inputs, reused on the seller dashboard. */
export function PaymentReferenceFields({ value, onChange, idPrefix = 'pay' }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const methods = [...AVAILABLE_PAYMENT_METHODS, { key: 'other', label: 'Other' }];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label htmlFor={`${idPrefix}-method`} className={labelCls}>How you paid</label>
        <select id={`${idPrefix}-method`} value={value.method} onChange={set('method')} className={inputCls}>
          <option value="">Not paid yet</option>
          {methods.map((m) => (
            <option key={m.key} value={m.key}>{m.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-ref`} className={labelCls}>Confirmation / check number</label>
        <input
          id={`${idPrefix}-ref`}
          maxLength={120}
          value={value.reference}
          onChange={set('reference')}
          placeholder="e.g. Zelle confirmation code"
          className={inputCls}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-note`} className={labelCls}>Note for our team (optional)</label>
        <input
          id={`${idPrefix}-note`}
          maxLength={1000}
          value={value.note}
          onChange={set('note')}
          placeholder="e.g. Paid from my business account, Smith Holdings LLC"
          className={inputCls}
        />
      </div>
    </div>
  );
}

export default function PaymentStep({ plan, listingTitle, email, onBack, onPaid }) {
  const [form, setForm] = useState({ method: '', reference: '', note: '' });
  const [processing, setProcessing] = useState(false);
  const price = formatUsd(plan.price);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (processing) return;
    setProcessing(true);
    const ok = await onPaid({
      method: form.method || null,
      reference: form.reference.trim() || null,
      note: form.note.trim() || null,
      amount: plan.price,
    });
    // Parent returns false if saving the listing failed: let the seller retry
    if (ok === false) setProcessing(false);
  };

  return (
    <div className="space-y-6">
      <h3 className="text-xl font-bold text-[#111111] font-editorial border-b border-[#2B2B2B]/15 pb-3">
        Step 4: Payment
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
        {/* Order summary */}
        <aside className="md:col-span-2 md:order-2 rounded-2xl bg-[#111111] text-white p-6 space-y-5 h-fit">
          <p className="text-[10px] font-mono uppercase tracking-widest text-white/50 font-bold">Order summary</p>
          <div>
            <p className="text-lg font-bold font-editorial">{plan.name}</p>
            <p className="text-xs text-white/60 mt-0.5">{plan.days}-day listing</p>
          </div>
          <div className="text-xs space-y-2 border-t border-white/10 pt-4">
            <div className="flex justify-between gap-3">
              <span className="text-white/60">Listing</span>
              <span className="font-semibold text-right truncate max-w-[60%]">{listingTitle || 'Your property'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/60">Plan</span>
              <span className="font-semibold">{price}</span>
            </div>
          </div>
          <div className="flex justify-between items-baseline border-t border-white/10 pt-4">
            <span className="text-xs text-white/60 font-semibold">Total</span>
            <span className="text-2xl font-extrabold font-editorial">{price}</span>
          </div>
          <ul className="text-[11px] text-white/70 space-y-1.5">
            {plan.perks.map((p) => (
              <li key={p} className="flex gap-2">
                <span aria-hidden="true">✓</span>
                {p}
              </li>
            ))}
          </ul>
          <p className="text-[10px] text-white/45 leading-relaxed">
            Your listing goes live once we've confirmed your payment and reviewed the listing. Your {plan.days} days
            start when the payment is confirmed. We'll contact you at{' '}
            <span className="text-white/70">{email || 'your email'}</span>.
          </p>
        </aside>

        {/* Offline payment */}
        <form onSubmit={handleSubmit} className="md:col-span-3 md:order-1 space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-bold text-[#111111]">How to pay</p>
            <PaymentInstructions amount={plan.price} />
          </div>

          <div className="space-y-2 pt-4 border-t border-[#2B2B2B]/10">
            <p className="text-sm font-bold text-[#111111]">Already paid?</p>
            <p className="text-[11px] text-[#555555]">
              Tell us how, so we can match your payment. You can also add this later from your seller dashboard.
            </p>
            <PaymentReferenceFields value={form} onChange={setForm} />
          </div>

          <button
            type="submit"
            disabled={processing}
            className="btn-luxury w-full py-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-wait"
          >
            {processing ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" aria-hidden="true" />
                Submitting listing…
              </>
            ) : (
              <>Submit listing · pay {price} offline</>
            )}
          </button>

          <p className="text-center text-[11px] text-[#6B6B6B] font-medium">
            No card needed. Nothing is charged on this website.
          </p>

          <button type="button" onClick={onBack} disabled={processing} className="btn-luxury-outline px-5 py-3 rounded-xl text-xs font-bold">
            ← Back to plans
          </button>
        </form>
      </div>
    </div>
  );
}
