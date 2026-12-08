/**
 * How sellers pay for Paid / Premium listings (offline: no card payments).
 *
 * FILL THESE IN with the company's real details before launch. A method whose
 * details are all empty is not shown. If no method is filled in, sellers are
 * told the team will email payment instructions.
 *
 * Prices must match public.plan_price() in supabase/migrations/009_offline_payments.sql.
 */
export const PLAN_PRICES = { Free: 0, Paid: 49, Premium: 129 };

export const PAYMENT_METHODS = [
  {
    key: 'bank_transfer',
    label: 'Bank transfer (ACH / wire)',
    details: [
      ['Account name', ''],
      ['Bank', ''],
      ['Routing number', ''],
      ['Account number', ''],
    ],
  },
  {
    key: 'zelle',
    label: 'Zelle',
    details: [
      ['Send to (email or phone)', ''],
      ['Name shown in Zelle', ''],
    ],
  },
  {
    key: 'check',
    label: 'Check',
    details: [
      ['Payable to', ''],
      ['Mail to', ''],
    ],
  },
];

/** Where sellers can ask payment questions (shown if filled in). */
export const PAYMENT_CONTACT_EMAIL = '';

/** Methods that have at least one detail filled in. */
export const AVAILABLE_PAYMENT_METHODS = PAYMENT_METHODS.map((m) => ({
  ...m,
  details: m.details.filter(([, value]) => String(value).trim()),
})).filter((m) => m.details.length > 0);

export const PAYMENT_METHOD_LABELS = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.key, m.label]));
PAYMENT_METHOD_LABELS.other = 'Other';

export const PAYMENT_STATUS_LABELS = {
  not_required: '',
  awaiting: 'Awaiting payment',
  received: 'Payment received',
  waived: 'Payment waived',
};

export const formatUsd = (n) => `$${Number(n || 0).toFixed(2)}`;

/** Short code sellers put in the payment memo; admins see the same code. */
export const paymentMemo = (listingId) => `TW-${String(listingId || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`;
