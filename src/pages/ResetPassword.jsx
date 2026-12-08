import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const inputCls =
  'w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#888888] focus:outline-none focus:border-[#B4B4B4] shadow-sm';

const MIN_LENGTH = 8;

/**
 * Landing page for the emailed reset link. Supabase signs the user in from the
 * link (detectSessionInUrl), so here we only set the new password.
 */
export default function ResetPassword() {
  const { user, loading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setSaving(true);
    const res = await updatePassword(password);
    setSaving(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setDone(true);
    setTimeout(() => navigate('/dashboard', { replace: true }), 1500);
  };

  let body;
  if (loading) {
    body = <p className="text-xs text-center text-[#555555]">Checking your reset link...</p>;
  } else if (!user) {
    body = (
      <div className="text-center space-y-3">
        <p className="text-sm font-bold text-[#111111]">This reset link is invalid or has expired</p>
        <p className="text-xs text-[#555555]">Reset links work once and expire after a while. Please request a new one.</p>
        <Link to="/forgot-password" className="inline-block btn-luxury px-5 py-2.5 rounded-xl text-xs font-bold">
          Request a new link
        </Link>
      </div>
    );
  } else if (done) {
    body = <p className="text-sm text-center font-bold text-emerald-800">Password updated. Taking you to your dashboard...</p>;
  } else {
    body = (
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {error}
          </p>
        )}
        <label className="block">
          <span className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">New Password</span>
          <input
            type="password"
            required
            autoFocus
            autoComplete="new-password"
            minLength={MIN_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputCls}
          />
        </label>
        <label className="block">
          <span className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Confirm New Password</span>
          <input
            type="password"
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputCls}
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="w-full py-3.5 px-4 rounded-xl text-xs font-bold btn-luxury shadow-md cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save new password'}
        </button>
      </form>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16 sm:py-24">
      <div className="text-center mb-8">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111111] font-editorial">Choose a new password</h1>
        {user?.email && <p className="text-xs text-[#555555] mt-2">For {user.email}</p>}
      </div>
      <div className="glass-panel-luxury p-8 rounded-3xl border border-[#2B2B2B]/15 bg-white shadow-xl">{body}</div>
    </div>
  );
}
