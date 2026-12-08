import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ScrollReveal from '../components/common/ScrollReveal';

const ACCOUNT_TYPES = [
  { key: 'buyer', title: "I'm buying", text: 'Save homes, message sellers and keep track of your enquiries. Always free.' },
  { key: 'seller', title: "I'm selling", text: 'List properties, see views and manage buyer enquiries in your seller dashboard.' },
];

export default function Register() {
  const [searchParams] = useSearchParams();
  const [accountType, setAccountType] = useState(searchParams.get('type') === 'buyer' ? 'buyer' : 'seller');
  const isBuyer = accountType === 'buyer';
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    agencyName: '',
    plan: 'Free', // Free, Paid, Premium
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePlanSelect = (planKey) => {
    setFormData((prev) => ({ ...prev, plan: planKey }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await signUp({
        email: formData.email,
        password: formData.password,
        fullName: formData.fullName,
        phone: formData.phone,
        role: accountType,
        plan: isBuyer ? 'Free' : formData.plan,
      });
      if (res?.needsEmailConfirmation) {
        setAwaitingConfirmation(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      // Sellers who picked a paid plan go straight to listing a property on it
      navigate(isBuyer ? '/account' : formData.plan === 'Free' ? '/dashboard' : `/submit?plan=${formData.plan}`);
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-14 sm:py-20 space-y-8">
      <ScrollReveal direction="down">
        <div className="text-center space-y-2">
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#6E6E6E] font-extrabold">
            Join TwistMS Syndicate
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111111] font-editorial">
            {isBuyer ? 'Create Your Buyer Account' : 'Create Seller Account & Choose Plan'}
          </h1>
          <p className="text-xs text-[#555555] max-w-xl mx-auto">
            {isBuyer
              ? 'Save properties across devices and keep every message you send to sellers in one place.'
              : 'Free listings stay live for 45 days. Paid and Premium listings last longer and are paid by bank transfer, Zelle or check.'}
          </p>
        </div>
      </ScrollReveal>

      <ScrollReveal direction="up" delay={50}>
        <div className="glass-panel-luxury p-8 sm:p-10 rounded-3xl border border-[#2B2B2B]/15 bg-white shadow-xl">
          {awaitingConfirmation ? (
            <div className="text-center py-8 space-y-3">
              <h2 className="text-2xl font-extrabold text-[#111111] font-editorial">Check your email</h2>
              <p className="text-xs text-[#555555] max-w-sm mx-auto leading-relaxed">
                We sent a confirmation link to <span className="font-bold text-[#111111]">{formData.email}</span>.
                Click it to activate your account, then sign in. If you don't see it, check your spam folder.
              </p>
              <Link to="/login" className="inline-block mt-2 btn-luxury px-5 py-2.5 rounded-xl text-xs font-bold">
                Go to sign in
              </Link>
            </div>
          ) : (
          <>
          {error && (
            <div role="alert" className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                <span>⚠️</span>
                <span>Registration Alert</span>
              </div>
              <p className="leading-relaxed">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Account type */}
            <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <legend className="sr-only">Account type</legend>
              {ACCOUNT_TYPES.map((t) => (
                <label
                  key={t.key}
                  className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                    accountType === t.key
                      ? 'border-[#111111] bg-[#FAFAFA] shadow-md'
                      : 'border-[#2B2B2B]/15 bg-white hover:border-[#888888]'
                  }`}
                >
                  <input
                    type="radio"
                    name="accountType"
                    value={t.key}
                    checked={accountType === t.key}
                    onChange={() => setAccountType(t.key)}
                    className="sr-only"
                  />
                  <span className="block font-bold text-sm text-[#111111] font-editorial">{t.title}</span>
                  <span className="block text-[11px] text-[#555555] mt-1 leading-relaxed">{t.text}</span>
                </label>
              ))}
            </fieldset>

            {/* Account Credentials */}
            <div className="space-y-4">
              <h2 className="text-sm font-mono uppercase font-bold text-[#111111] tracking-wider border-b border-[#2B2B2B]/10 pb-2">
                1. {isBuyer ? 'Your Details' : 'Seller Identity & Profile'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    name="fullName"
                    required
                    value={formData.fullName}
                    onChange={handleChange}
                    placeholder="e.g. Julian Montgomery"
                    className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#888888] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    name="email"
                    required
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="julian@luxuryrealty.com"
                    className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#888888] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">
                    Direct Phone Number
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+1 (512) 555-0188"
                    className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#888888] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">
                    Create Password *
                  </label>
                  <input
                    type="password"
                    name="password"
                    required
                    minLength={6}
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="At least 6 characters"
                    className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#888888] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                  />
                </div>
              </div>
            </div>

            {/* Plan of interest: plans are chosen and paid per listing */}
            {!isBuyer && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#2B2B2B]/10 pb-2">
                <h2 className="text-sm font-mono uppercase font-bold text-[#111111] tracking-wider">
                  2. Which Plan Will You List On?
                </h2>
                <span className="text-[11px] text-[#6E6E6E] font-medium mt-1 sm:mt-0">
                  You choose (and pay, if needed) for each listing
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Free Plan */}
                <div
                  onClick={() => handlePlanSelect('Free')}
                  className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                    formData.plan === 'Free'
                      ? 'border-[#111111] bg-[#FAFAFA] shadow-md ring-1 ring-[#111111]'
                      : 'border-[#2B2B2B]/15 bg-white hover:border-[#888888]'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <span className="font-bold text-sm text-[#111111] font-editorial">Free Plan</span>
                    <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${formData.plan === 'Free' ? 'border-[#111111] bg-[#111111]' : 'border-gray-300'}`}>
                      {formData.plan === 'Free' && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#111111]">$0</div>
                  <p className="text-[11px] text-[#666666] mt-1 font-medium">Standard Homeowner entry</p>
                  
                  <div className="mt-3 pt-3 border-t border-[#2B2B2B]/10 space-y-1.5 text-[11px]">
                    <p className="text-amber-700 font-bold flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                      Erased / Expired after 45 days
                    </p>
                    <p className="text-[#444444]">✓ Full Seller Analytics & Views</p>
                    <p className="text-[#444444]">✓ Buyer Lead Inbox</p>
                  </div>
                </div>

                {/* Paid Plan */}
                <div
                  onClick={() => handlePlanSelect('Paid')}
                  className={`p-5 rounded-2xl border-2 cursor-pointer transition-all relative ${
                    formData.plan === 'Paid'
                      ? 'border-[#111111] bg-[#FAFAFA] shadow-md ring-1 ring-[#111111]'
                      : 'border-[#2B2B2B]/15 bg-white hover:border-[#888888]'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="font-bold text-sm text-[#111111] font-editorial">Paid Verified</span>
                      <span className="ml-2 text-[9px] font-mono font-bold bg-[#EAEAEA] text-[#222222] px-1.5 py-0.5 rounded">Popular</span>
                    </div>
                    <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${formData.plan === 'Paid' ? 'border-[#111111] bg-[#111111]' : 'border-gray-300'}`}>
                      {formData.plan === 'Paid' && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#111111]">$49 <span className="text-xs font-normal text-gray-500">/ 180 Days</span></div>
                  <p className="text-[11px] text-[#666666] mt-1 font-medium">Verified Real Estate Deed</p>
                  
                  <div className="mt-3 pt-3 border-t border-[#2B2B2B]/10 space-y-1.5 text-[11px]">
                    <p className="text-emerald-700 font-bold flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      Active for 180 Days (6 Months)
                    </p>
                    <p className="text-[#444444]">✓ Verified Deed Badge</p>
                    <p className="text-[#444444]">✓ Prioritized search ranking</p>
                  </div>
                </div>

                {/* Premium Plan */}
                <div
                  onClick={() => handlePlanSelect('Premium')}
                  className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                    formData.plan === 'Premium'
                      ? 'border-[#111111] bg-[#FAFAFA] shadow-md ring-1 ring-[#111111]'
                      : 'border-[#2B2B2B]/15 bg-white hover:border-[#888888]'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <span className="font-bold text-sm text-[#111111] font-editorial">Premium Elite</span>
                    <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${formData.plan === 'Premium' ? 'border-[#111111] bg-[#111111]' : 'border-gray-300'}`}>
                      {formData.plan === 'Premium' && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#111111]">$129 <span className="text-xs font-normal text-gray-500">/ 365 Days</span></div>
                  <p className="text-[11px] text-[#666666] mt-1 font-medium">Nationwide Syndication</p>
                  
                  <div className="mt-3 pt-3 border-t border-[#2B2B2B]/10 space-y-1.5 text-[11px]">
                    <p className="text-indigo-700 font-bold flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                      Active for 365 Days (1 Full Year)
                    </p>
                    <p className="text-[#444444]">✓ Top Featured Placement</p>
                    <p className="text-[#444444]">✓ Social Push & VIP Leads</p>
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* Submission Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 px-6 rounded-xl text-xs font-bold btn-luxury shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                {loading
                  ? 'Creating Your Account...'
                  : isBuyer
                  ? 'Create Buyer Account'
                  : formData.plan === 'Free' ? 'Create Seller Account' : `Create Account & List on ${formData.plan}`}
                <span>→</span>
              </button>
            </div>
          </form>

          <div className="mt-6 text-center text-xs text-[#555555]">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-[#111111] underline hover:text-black">
              Sign In
            </Link>
          </div>
          </>
          )}
        </div>
      </ScrollReveal>
    </div>
  );
}
