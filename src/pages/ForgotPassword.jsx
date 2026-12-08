import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ScrollReveal from '../components/common/ScrollReveal';

const inputCls =
  'w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#888888] focus:outline-none focus:border-[#B4B4B4] shadow-sm';

export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    const res = await requestPasswordReset(email.trim());
    setSending(false);
    if (res.success) setSent(true);
    else setError(res.error);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16 sm:py-24">
      <ScrollReveal direction="down">
        <div className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111111] font-editorial">Reset your password</h1>
          <p className="text-xs text-[#555555] mt-2">
            Enter the email you signed up with and we'll send you a link to choose a new password.
          </p>
        </div>
      </ScrollReveal>

      <div className="glass-panel-luxury p-8 rounded-3xl border border-[#2B2B2B]/15 bg-white shadow-xl space-y-5">
        {sent ? (
          <div className="text-center space-y-3">
            <p className="text-sm font-bold text-[#111111]">Check your inbox</p>
            <p className="text-xs text-[#555555]">
              If an account exists for <span className="font-bold">{email}</span>, a reset link is on its way.
              The link works once and expires after a while.
            </p>
            <Link to="/login" className="inline-block text-xs font-bold underline text-[#111111]">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {error}
              </p>
            )}
            <label className="block">
              <span className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Email Address</span>
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@agency.com"
                className={inputCls}
              />
            </label>
            <button
              type="submit"
              disabled={sending}
              className="w-full py-3.5 px-4 rounded-xl text-xs font-bold btn-luxury shadow-md cursor-pointer"
            >
              {sending ? 'Sending...' : 'Send reset link'}
            </button>
            <p className="text-center text-xs text-[#555555]">
              Remembered it?{' '}
              <Link to="/login" className="font-bold text-[#111111] underline">Sign in</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
