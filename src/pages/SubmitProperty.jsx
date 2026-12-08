import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ScrollReveal from '../components/common/ScrollReveal';
import MediaUploader from '../components/common/MediaUploader';
import PaymentStep, { PaymentInstructions } from '../components/common/PaymentStep';
import { PAYMENT_METHOD_LABELS, formatUsd, paymentMemo } from '../config/payments';
import { LISTING_RULES } from '../config/listingRules';
import { useAuth } from '../context/AuthContext';
import { createPropertyListing, CATEGORY_FALLBACK_IMAGES } from '../lib/supabase';
import { uploadListingMedia, removeListingMedia, validateVideos } from '../lib/media';

// Paid plans show offline payment details before the listing is saved; Free skips it.
const PAID_PLANS = {
  Paid: {
    name: 'Paid Verified',
    price: 49,
    days: 180,
    perks: ['Verified Deed Badge', 'Prioritized search rankings', 'Active for 6 months'],
  },
  Premium: {
    name: 'Premium Elite',
    price: 129,
    days: 365,
    perks: ['Top homepage hero banner', 'Social media campaign push', 'Active for 1 year'],
  },
};

export default function SubmitProperty() {
  const { user, profile, isBuyer, refreshProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const queryPlan = searchParams.get('plan');

  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdListing, setCreatedListing] = useState(null);
  const [refToken] = useState(() => `#TX-${Math.floor(1000 + Math.random() * 9000)}`);
  const [photos, setPhotos] = useState([]);
  const [videos, setVideos] = useState([]);
  const [mediaError, setMediaError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(null); // { done, total }
  const uploadedMediaRef = useRef(null); // files uploaded for a listing not yet saved
  const [payment, setPayment] = useState(null);

  const { photos: PHOTO_LIMIT, videos: VIDEO_LIMIT } = LISTING_RULES;
  const mediaValid =
    photos.length >= PHOTO_LIMIT.min && photos.length <= PHOTO_LIMIT.max &&
    videos.length >= VIDEO_LIMIT.min && videos.length <= VIDEO_LIMIT.max;

  const goToStep3 = () => {
    if (!mediaValid) {
      const parts = [];
      if (photos.length < PHOTO_LIMIT.min) parts.push(`at least ${PHOTO_LIMIT.min} photos`);
      if (videos.length < VIDEO_LIMIT.min) parts.push(`at least ${VIDEO_LIMIT.min} video`);
      setMediaError(`Please add ${parts.join(' and ')} to continue.`);
      return;
    }
    const videoProblem = validateVideos(videos);
    if (videoProblem) {
      setMediaError(videoProblem);
      return;
    }
    setMediaError('');
    setStep(3);
  };

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    category: 'Residential',
    type: 'Sale',
    price: '',
    address: '',
    city: '',
    stateCode: '',
    zip: '',
    bedrooms: '',
    bathrooms: '',
    sqft: '',
    acreage: '',
    description: '',
    locationUrl: '', // Google Maps link / pin
    plan: 'Free', // Default to Free (45-day expiry rule)
    ownerName: '',
    ownerEmail: '',
    ownerPhone: '',
    hasDeed: true,
    hasTaxReceipt: true,
  });

  // Pre-fill user data if authenticated or plan from URL
  useEffect(() => {
    if (queryPlan && ['Free', 'Paid', 'Premium'].includes(queryPlan)) {
      setFormData((prev) => ({ ...prev, plan: queryPlan }));
    }
    if (user || profile) {
      setFormData((prev) => ({
        ...prev,
        ownerName: prev.ownerName || profile?.full_name || '',
        ownerEmail: prev.ownerEmail || user?.email || '',
        ownerPhone: prev.ownerPhone || profile?.phone || '',
        plan: queryPlan || prev.plan || profile?.current_plan || 'Free',
      }));
    }
  }, [user, profile, queryPlan]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const paidPlan = PAID_PLANS[formData.plan];

  // Step 3 submit: paid plans go to checkout first, Free publishes straight away
  const handleSubmit = (e) => {
    e.preventDefault();
    if (paidPlan) {
      setSubmitError('');
      setStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    publishListing(null);
  };

  // Called by the payment step. Returns false on failure so it re-enables its
  // button and the seller can retry.
  const handlePaid = async (result) => {
    setPayment(result);
    return publishListing(result);
  };

  const publishListing = async (paymentInfo = null) => {
    setSubmitting(true);
    setSubmitError('');

    try {
      // Upload photos and videos once; a retry (e.g. after a failed save) reuses them
      // as long as the seller hasn't changed the files.
      const mediaKey = `${photos.map((p) => p.id).join('|')}#${videos.map((v) => v.id).join('|')}`;
      let media = uploadedMediaRef.current?.key === mediaKey ? uploadedMediaRef.current : null;
      if (!media) {
        setUploadProgress({ done: 0, total: photos.length + videos.length });
        const up = await uploadListingMedia({
          photos,
          videos,
          userId: user?.id,
          category: formData.category,
          onProgress: (done, total) => setUploadProgress({ done, total }),
        });
        setUploadProgress(null);
        if (!up.success) {
          setSubmitError(up.error);
          return false;
        }
        media = { key: mediaKey, images: up.images, videos: up.videos };
        uploadedMediaRef.current = media;
      }

      const imageUrls = media.images.filter(Boolean);
      if (imageUrls.length === 0) {
        imageUrls.push(CATEGORY_FALLBACK_IMAGES[formData.category] || CATEGORY_FALLBACK_IMAGES.Residential);
      }

      const res = await createPropertyListing({
        title: formData.title,
        category: formData.category,
        type: formData.type,
        price: Number(formData.price) || 0,
        address: formData.address,
        city: formData.city,
        state: formData.stateCode || formData.city || 'Verified Location',
        stateCode: formData.stateCode || '',
        zip: formData.zip || '',
        bedrooms: Number(formData.bedrooms) || 0,
        bathrooms: Number(formData.bathrooms) || 0,
        sqft: Number(formData.sqft) || 0,
        acreage: Number(formData.acreage) || 0,
        description: formData.description || 'Stunning luxury real estate with deed verification.',
        locationUrl: formData.locationUrl || '',
        plan: formData.plan,
        images: imageUrls,
        videos: media.videos,
        ownerName: formData.ownerName,
        ownerEmail: formData.ownerEmail,
        ownerPhone: formData.ownerPhone,
        hasDeed: formData.hasDeed,
        hasTaxReceipt: formData.hasTaxReceipt,
        paymentMethod: paymentInfo?.method || null,
        paymentReference: paymentInfo?.reference || null,
        paymentNote: paymentInfo?.note || null,
      }, user);

      if (!res.success) {
        setSubmitError(res.error || 'Error creating listing. Please try again.');
        return false;
      }

      uploadedMediaRef.current = null;
      // A buyer's first listing turns their account into a seller account
      if (isBuyer) refreshProfile();
      setCreatedListing(res.data);
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    } catch (err) {
      console.error(err);
      setSubmitError('Error creating listing. Please try again.');
      return false;
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  // If the seller leaves without finishing, delete files uploaded for a listing
  // that was never saved.
  useEffect(() => () => {
    const pending = uploadedMediaRef.current;
    if (pending) removeListingMedia([...pending.images, ...pending.videos]);
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      
      {/* Page Header */}
      <ScrollReveal direction="down">
        <div className="text-center space-y-2">
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#6E6E6E] font-extrabold">
            Seller Syndication & Deed Portal
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-[#111111] font-editorial">
            Submit Property & Choose Plan
          </h1>
          <p className="text-sm text-[#2B2B2B] max-w-xl mx-auto font-medium leading-relaxed">
            All listings enter public syndication. Choose the Free Plan for 45-day syndication, or upgrade to Paid/Premium with a quick secure checkout.
          </p>
        </div>
      </ScrollReveal>

      {/* Step Progress Tracker */}
      <ScrollReveal direction="up" delay={50}>
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-[11px] sm:text-xs font-mono">
          <div className={`px-4 py-2 rounded-full border transition-all ${step === 1 ? 'bg-[#111111] text-white border-[#111111] font-bold shadow-md' : 'bg-white text-[#2B2B2B] border-[#2B2B2B]/25 font-semibold'}`}>
            01. Specs & Location
          </div>
          <span className="text-[#6E6E6E] font-bold">→</span>
          <div className={`px-4 py-2 rounded-full border transition-all ${step === 2 ? 'bg-[#111111] text-white border-[#111111] font-bold shadow-md' : 'bg-white text-[#2B2B2B] border-[#2B2B2B]/25 font-semibold'}`}>
            02. Media & Deed Compliance
          </div>
          <span className="text-[#6E6E6E] font-bold">→</span>
          <div className={`px-4 py-2 rounded-full border transition-all ${step === 3 ? 'bg-[#111111] text-white border-[#111111] font-bold shadow-md' : 'bg-white text-[#2B2B2B] border-[#2B2B2B]/25 font-semibold'}`}>
            03. Syndication Tier
          </div>
          {paidPlan && (
            <>
              <span className="text-[#6E6E6E] font-bold">→</span>
              <div className={`px-4 py-2 rounded-full border transition-all ${step === 4 ? 'bg-[#111111] text-white border-[#111111] font-bold shadow-md' : 'bg-white text-[#2B2B2B] border-[#2B2B2B]/25 font-semibold'}`}>
                04. Payment
              </div>
            </>
          )}
        </div>
      </ScrollReveal>

      {/* Main Glass Card Form */}
      <ScrollReveal direction="up" delay={100}>
        <div className="glass-panel-luxury p-8 sm:p-12 rounded-3xl border border-[#2B2B2B]/15 shadow-2xl bg-white">
          
          {submitted ? (
            <div className="text-center py-12 space-y-6">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto text-3xl font-bold font-editorial">
                ✓
              </div>
              <h2 className="text-3xl font-extrabold text-[#111111] font-editorial">
                Listing Submitted for Review!
              </h2>
              <p className="text-xs text-[#2B2B2B] max-w-md mx-auto leading-relaxed font-medium">
                Your listing for <span className="font-bold text-[#111111]">{formData.title || 'the submitted parcel'}</span> has been received under the <span className="font-bold text-[#111111]">{formData.plan} Plan</span> (Ref: <span className="font-mono text-[#6E6E6E] font-bold">{refToken}</span>). It will go live once the TwistMS team has verified it.
              </p>

              {formData.plan === 'Free' ? (
                <div className="max-w-md mx-auto p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-900 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <span>⏳</span> 45-Day Free Plan Duration Notice
                  </p>
                  <p>
                    This listing is scheduled to remain active for 45 days. It will automatically be erased and archived after 45 days unless upgraded.
                  </p>
                </div>
              ) : (
                <div className="max-w-md mx-auto p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-left text-xs text-emerald-900 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <span>👑</span> {formData.plan} Plan Listing
                  </p>
                  <p>
                    Once approved, your listing gets extended syndication and social media spotlight.
                  </p>
                </div>
              )}

              {createdListing?.payment_status === 'awaiting' && (
                <div className="max-w-md mx-auto rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left text-xs space-y-3">
                  <p className="font-bold text-amber-900 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
                    Awaiting payment: {formatUsd(createdListing.payment_amount ?? paidPlan?.price)}
                  </p>
                  {payment?.reference ? (
                    <p className="text-amber-900">
                      Thanks. We'll match your {PAYMENT_METHOD_LABELS[payment.method] || 'payment'} (ref{' '}
                      <span className="font-mono font-bold">{payment.reference}</span>) and then review your listing.
                    </p>
                  ) : (
                    <>
                      <PaymentInstructions amount={createdListing.payment_amount ?? paidPlan?.price} reference={paymentMemo(createdListing.id)} />
                      <p className="text-amber-900">
                        After paying, add your confirmation number from your seller dashboard so we can match it.
                      </p>
                    </>
                  )}
                </div>
              )}

              <div className="pt-4 flex flex-wrap justify-center gap-3">
                <Link to="/dashboard" className="btn-luxury px-6 py-3 rounded-xl text-xs font-bold shadow-md">
                  Go to Seller Dashboard (Track Views & Leads)
                </Link>
                {createdListing && (
                  <Link
                    to={`/property/${createdListing.id}`}
                    className="btn-luxury-outline px-6 py-3 rounded-xl text-xs font-bold"
                  >
                    View Public Post
                  </Link>
                )}
              </div>
            </div>
          ) : step === 4 && paidPlan ? (
            <div className="space-y-4">
              {uploadProgress && (
                <p role="status" className="p-3 rounded-xl bg-[#F5F5F5] border border-[#2B2B2B]/15 text-xs text-[#111111] font-semibold">
                  Uploading photos and videos: {uploadProgress.done} of {uploadProgress.total}...
                </p>
              )}
              {submitError && (
                <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                  {submitError}
                </p>
              )}
              <PaymentStep
                plan={paidPlan}
                listingTitle={formData.title}
                email={formData.ownerEmail}
                onBack={() => setStep(3)}
                onPaid={handlePaid}
              />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-8">
              
              {/* STEP 1: Specs & Location */}
              {step === 1 && (
                <div className="space-y-6">
                  <h3 className="text-xl font-bold text-[#111111] font-editorial border-b border-[#2B2B2B]/15 pb-3">
                    Step 1: Property Identity & Physical Specifications
                  </h3>

                  <div>
                    <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Listing Headline / Title *</label>
                    <input
                      type="text"
                      name="title"
                      required
                      value={formData.title}
                      onChange={handleChange}
                      placeholder="e.g. Modern Hill Country Estate with Equestrian Barns"
                      className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Category</label>
                      <select
                        name="category"
                        value={formData.category}
                        onChange={handleChange}
                        className="w-full bg-white text-xs text-[#111111] font-semibold border border-[#2B2B2B]/25 rounded-xl px-3.5 py-3 focus:outline-none focus:border-[#B4B4B4] cursor-pointer shadow-sm"
                      >
                        <option value="Residential">Residential</option>
                        <option value="Land">Land / Timber / Farm</option>
                        <option value="Commercial">Commercial</option>
                        <option value="Rental">Rental</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Listing Type</label>
                      <select
                        name="type"
                        value={formData.type}
                        onChange={handleChange}
                        className="w-full bg-white text-xs text-[#111111] font-semibold border border-[#2B2B2B]/25 rounded-xl px-3.5 py-3 focus:outline-none focus:border-[#B4B4B4] cursor-pointer shadow-sm"
                      >
                        <option value="Sale">For Sale</option>
                        <option value="Rent">For Rent</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Asking Price ($ USD) *</label>
                      <input
                        type="number"
                        name="price"
                        required
                        value={formData.price}
                        onChange={handleChange}
                        placeholder="e.g. 1450000"
                        className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Street Address *</label>
                      <input
                        type="text"
                        name="address"
                        required
                        value={formData.address}
                        onChange={handleChange}
                        placeholder="e.g. 1204 Oak Ridge Dr"
                        className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">City / Area *</label>
                      <input
                        type="text"
                        name="city"
                        required
                        value={formData.city}
                        onChange={handleChange}
                        placeholder="e.g. Austin or Islamabad"
                        className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">State / Province</label>
                      <input
                        type="text"
                        name="stateCode"
                        value={formData.stateCode}
                        onChange={handleChange}
                        placeholder="e.g. TX, Punjab, London"
                        className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Bedrooms</label>
                      <input
                        type="number"
                        name="bedrooms"
                        value={formData.bedrooms}
                        onChange={handleChange}
                        placeholder="4"
                        className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 shadow-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Bathrooms</label>
                      <input
                        type="number"
                        step="0.5"
                        name="bathrooms"
                        value={formData.bathrooms}
                        onChange={handleChange}
                        placeholder="3.5"
                        className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 shadow-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Acreage</label>
                      <input
                        type="number"
                        step="0.1"
                        name="acreage"
                        value={formData.acreage}
                        onChange={handleChange}
                        placeholder="10.5"
                        className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 shadow-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Square Feet</label>
                      <input
                        type="number"
                        name="sqft"
                        value={formData.sqft}
                        onChange={handleChange}
                        placeholder="3800"
                        className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 shadow-sm"
                      />
                    </div>
                  </div>

                  {/* Google Maps Pin & Direct Directions URL */}
                  <div>
                    <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold flex flex-wrap items-center justify-between gap-1">
                      <span>Google Maps Location Link, Map Pin, or GPS Coordinates</span>
                      <span className="text-[10px] text-[#6E6E6E] font-normal normal-case">
                        (Google Maps link or coordinates like 33.7214, 73.0583)
                      </span>
                    </label>
                    <input
                      type="text"
                      name="locationUrl"
                      value={formData.locationUrl}
                      onChange={handleChange}
                      placeholder="e.g. https://maps.app.goo.gl/... or 33.7214, 73.0583 or Google Maps URL"
                      className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                    />
                    <p className="text-[10.5px] text-[#555555] mt-1 font-medium">
                      Tip: You can paste a link from Google Maps (Share → Copy link) or enter latitude/longitude coordinates (e.g. 33.7214, 73.0583) for an exact live satellite preview.
                    </p>
                  </div>

                  {/* Description / Architectural Highlights */}
                  <div>
                    <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">
                      Property Overview & Description *
                    </label>
                    <textarea
                      name="description"
                      rows={4}
                      required
                      value={formData.description}
                      onChange={handleChange}
                      placeholder="Detail the parcel highlights, architectural qualities, topography, access roads, utilities, privacy, or deed status..."
                      className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                    />
                  </div>

                  <div className="pt-4 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="btn-luxury px-6 py-3.5 rounded-xl text-xs font-bold"
                    >
                      Continue to Step 2: Media & Legal Deeds →
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: Media & Legal Deed Compliance */}
              {step === 2 && (
                <div className="space-y-6">
                  <h3 className="text-xl font-bold text-[#111111] font-editorial border-b border-[#2B2B2B]/15 pb-3">
                    Step 2: Legal Verification & Media Files
                  </h3>

                  <p className="text-xs text-[#555555] font-medium -mt-2">
                    Add {PHOTO_LIMIT.min}–{PHOTO_LIMIT.max} photos and {VIDEO_LIMIT.min}–{VIDEO_LIMIT.max} videos. The first photo becomes the listing cover.
                  </p>
                  <MediaUploader kind="photo" files={photos} onChange={(f) => { setPhotos(f); setMediaError(''); }} min={PHOTO_LIMIT.min} max={PHOTO_LIMIT.max} />
                  <MediaUploader kind="video" files={videos} onChange={(f) => { setVideos(f); setMediaError(''); }} min={VIDEO_LIMIT.min} max={VIDEO_LIMIT.max} />
                  {mediaError && (
                    <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-800">{mediaError}</p>
                  )}

                  {/* Legal Attestation */}
                  <div className="p-5 rounded-2xl bg-[#EFEFEF]/60 border border-[#B4B4B4]/40 space-y-3">
                    <h4 className="text-xs font-bold text-[#111111] uppercase font-mono">
                      Administrative Compliance Checklist
                    </h4>
                    <label className="flex items-start gap-2.5 text-xs text-[#111111] cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        name="hasDeed"
                        checked={formData.hasDeed}
                        onChange={handleChange}
                        className="mt-0.5 accent-[#2B2B2B]"
                      />
                      <span>I confirm I possess the recorded Grant Deed, Title Policy, or written representative authority for this parcel.</span>
                    </label>
                    <label className="flex items-start gap-2.5 text-xs text-[#111111] cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        name="hasTaxReceipt"
                        checked={formData.hasTaxReceipt}
                        onChange={handleChange}
                        className="mt-0.5 accent-[#2B2B2B]"
                      />
                      <span>I confirm current county property tax records are current without unresolved ownership liens.</span>
                    </label>
                  </div>

                  <div className="pt-4 flex justify-between">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="btn-luxury-outline px-5 py-3 rounded-xl text-xs font-bold"
                    >
                      ← Back to Step 1
                    </button>
                    <button
                      type="button"
                      onClick={goToStep3}
                      aria-disabled={!mediaValid}
                      className={`btn-luxury px-6 py-3.5 rounded-xl text-xs font-bold ${mediaValid ? '' : 'opacity-60'}`}
                    >
                      Continue to Step 3: Select Plan →
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Plan Selection (paid plans continue to Step 4 checkout) */}
              {step === 3 && (
                <div className="space-y-6">
                  <div className="border-b border-[#2B2B2B]/15 pb-3">
                    <h3 className="text-xl font-bold text-[#111111] font-editorial">
                      Step 3: Select Plan & Launch Post
                    </h3>
                    <p className="text-xs text-[#555555] mt-1">
                      Pick your plan. Free listings go straight to review; Paid and Premium show how to pay by bank transfer, Zelle or check, and go live once we confirm your payment.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {/* Free Plan */}
                    <div
                      onClick={() => setFormData({ ...formData, plan: 'Free' })}
                      className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                        formData.plan === 'Free' ? 'border-[#111111] bg-[#FAFAFA] shadow-md ring-1 ring-[#111111]' : 'border-[#2B2B2B]/15 bg-white hover:border-[#888888]'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] font-mono text-[#555555] uppercase font-bold">Standard Tier</span>
                        <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${formData.plan === 'Free' ? 'border-[#111111] bg-[#111111]' : 'border-gray-300'}`}>
                          {formData.plan === 'Free' && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-[#111111] font-editorial mt-1">Free Listing</h4>
                      <p className="text-2xl font-extrabold font-editorial mt-1 text-[#111111]">$0</p>
                      
                      <div className="mt-3 pt-3 border-t border-[#2B2B2B]/10 space-y-1 text-[11px]">
                        <p className="text-amber-700 font-bold flex items-center gap-1">
                          <span>⏳</span> Erased after 45 days
                        </p>
                        <p className="text-[#555555]">Standard public syndication</p>
                        <p className="text-[#555555]">Seller views tracking included</p>
                      </div>
                    </div>

                    {/* Paid Plan */}
                    <div
                      onClick={() => setFormData({ ...formData, plan: 'Paid' })}
                      className={`p-5 rounded-2xl border-2 cursor-pointer transition-all relative ${
                        formData.plan === 'Paid' ? 'border-[#111111] bg-[#FAFAFA] shadow-md ring-1 ring-[#111111]' : 'border-[#2B2B2B]/15 bg-white hover:border-[#888888]'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] font-mono text-[#6E6E6E] uppercase font-extrabold">Verified</span>
                        <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${formData.plan === 'Paid' ? 'border-[#111111] bg-[#111111]' : 'border-gray-300'}`}>
                          {formData.plan === 'Paid' && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-[#111111] font-editorial mt-1">Paid Verified</h4>
                      <p className="text-2xl font-extrabold font-editorial mt-1 text-[#111111]">$49</p>

                      <div className="mt-3 pt-3 border-t border-[#2B2B2B]/10 space-y-1 text-[11px]">
                        <p className="text-emerald-700 font-bold flex items-center gap-1">
                          <span>✓</span> Active for 180 days (6 mo)
                        </p>
                        <p className="text-[#555555]">Verified Deed Badge</p>
                        <p className="text-[#555555]">Prioritized search rankings</p>
                      </div>
                    </div>

                    {/* Premium Plan */}
                    <div
                      onClick={() => setFormData({ ...formData, plan: 'Premium' })}
                      className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                        formData.plan === 'Premium' ? 'border-[#111111] bg-[#FAFAFA] shadow-md ring-1 ring-[#111111]' : 'border-[#2B2B2B]/15 bg-white hover:border-[#888888]'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] font-mono text-[#555555] uppercase font-bold">Nationwide</span>
                        <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${formData.plan === 'Premium' ? 'border-[#111111] bg-[#111111]' : 'border-gray-300'}`}>
                          {formData.plan === 'Premium' && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-[#111111] font-editorial mt-1">Premium Elite</h4>
                      <p className="text-2xl font-extrabold font-editorial mt-1 text-[#111111]">$129</p>

                      <div className="mt-3 pt-3 border-t border-[#2B2B2B]/10 space-y-1 text-[11px]">
                        <p className="text-indigo-700 font-bold flex items-center gap-1">
                          <span>👑</span> Active for 365 days (1 yr)
                        </p>
                        <p className="text-[#555555]">Top homepage hero banner</p>
                        <p className="text-[#555555]">Social media campaign push</p>
                      </div>
                    </div>
                  </div>

                  {/* Submitter Contact */}
                  <div className="space-y-3 pt-4 border-t border-[#2B2B2B]/15">
                    <div>
                      <h4 className="text-xs font-mono uppercase tracking-wider font-extrabold text-[#111111]">
                        Direct Seller Contact Information
                      </h4>
                      <p className="text-[11px] text-[#555555]">
                        Buyers will use these direct contact credentials to call, email, or chat with you on WhatsApp from your live listing.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Seller Full Name *</label>
                        <input
                          type="text"
                          name="ownerName"
                          required
                          value={formData.ownerName}
                          onChange={handleChange}
                          placeholder="e.g. David Vance"
                          className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Seller Email Address *</label>
                        <input
                          type="email"
                          name="ownerEmail"
                          required
                          value={formData.ownerEmail}
                          onChange={handleChange}
                          placeholder="david@domain.com"
                          className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono text-[#111111] uppercase mb-1.5 font-bold">Seller Phone / WhatsApp *</label>
                        <input
                          type="tel"
                          name="ownerPhone"
                          required
                          value={formData.ownerPhone}
                          onChange={handleChange}
                          placeholder="+1 (512) 555-0199"
                          className="w-full bg-white text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {submitError && (
                    <p role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                      {submitError}
                    </p>
                  )}

                  <div className="pt-4 flex justify-between">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="btn-luxury-outline px-5 py-3 rounded-xl text-xs font-bold"
                    >
                      ← Back to Step 2
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn-luxury px-8 py-3.5 rounded-xl text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer"
                    >
                      {uploadProgress
                        ? `Uploading media ${uploadProgress.done} of ${uploadProgress.total}...`
                        : submitting
                        ? 'Publishing Listing...'
                        : paidPlan
                        ? `Continue · pay $${paidPlan.price} offline →`
                        : 'Publish Free Listing →'}
                    </button>
                  </div>
                </div>
              )}

            </form>
          )}

        </div>
      </ScrollReveal>

    </div>
  );
}
