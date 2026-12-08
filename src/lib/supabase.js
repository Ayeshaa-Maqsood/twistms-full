import { createClient } from '@supabase/supabase-js';
import { propertiesData } from '../data/properties';
import { LISTING_RULES } from '../config/listingRules';
import { PLAN_PRICES } from '../config/payments';

const PLAN_RANK = { Free: 1, Paid: 2, Premium: 3 };

// Read Supabase credentials from environment (supports both Vite and Next prefixes)
const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';

const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  !supabaseUrl.includes('your-supabase-url') &&
  !supabaseAnonKey.includes('your-anon-key')
);

// Sample listings from src/data/properties.js: always shown in offline demo mode.
// On the live site only if VITE_SHOW_DEMO_LISTINGS=true (e.g. until real listings exist).
// They can't receive inquiries, since they have no owner account.
export const SHOW_DEMO_LISTINGS =
  !isSupabaseConfigured || import.meta.env.VITE_SHOW_DEMO_LISTINGS === 'true';

// What list pages show before the first fetch finishes
export const INITIAL_LISTINGS = SHOW_DEMO_LISTINGS ? propertiesData : [];

// Create live Supabase client
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createClient('https://mockproject.supabase.co', 'mock-anon-key');

// Storage Keys
const LOCAL_STORAGE_PROPERTIES_KEY = 'twistms_properties_v3';
const LOCAL_STORAGE_VIEWS_KEY = 'twistms_property_views_v3';
const LOCAL_STORAGE_INQUIRIES_KEY = 'twistms_inquiries_v3';

// Fast in-memory cache for instant page transitions & search
let _activePropertiesCache = null;
let _activePropertiesCacheTime = 0;
let _activeFetchPromise = null;
const CACHE_TTL_MS = 30000; // 30 seconds

export function invalidatePropertyCaches() {
  _activePropertiesCache = null;
  _activePropertiesCacheTime = 0;
  _activeFetchPromise = null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

/**
 * Turns a Supabase/network error into a message we can show to users.
 * supabase-js returns { error } instead of throwing, so every write must check it.
 */
export function friendlyDbError(error) {
  if (!error) return 'Something went wrong. Please try again.';
  const msg = String(error.message || error);
  if (error.code === '42501' || /row-level security|permission denied/i.test(msg)) {
    // Our own trigger messages (e.g. plan limits) are already user-friendly
    return /plan/i.test(msg) && !/row-level security/i.test(msg)
      ? msg
      : "You don't have permission to do that. Please sign in with the right account.";
  }
  if (/timed out|Failed to fetch|NetworkError/i.test(msg)) {
    return 'Could not reach the server. Check your internet connection and try again.';
  }
  return msg;
}

function withTimeout(promise, ms = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Request timed out')), ms)),
  ]);
}

export const CATEGORY_FALLBACK_IMAGES = {
  Residential: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
  Land: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80',
  Commercial: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
  Rental: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
};

/**
 * Ensures an image URL is accessible from any phone or device.
 * Replaces un-shareable "blob:..." URLs with high-res architectural photos.
 */
export function getSafeImageUrl(url, category = 'Residential') {
  if (!url || typeof url !== 'string' || url.startsWith('blob:') || url.trim() === '') {
    return CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.Residential;
  }
  return url;
}

/**
 * Converts user-uploaded File into a compressed Base64 Data URL so that
 * any phone, tablet, or external device can load the image immediately.
 */
export async function convertFileToWebImage(fileItem, category = 'Residential') {
  if (!fileItem) return CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.Residential;

  if (typeof fileItem === 'string') {
    return getSafeImageUrl(fileItem, category);
  }

  const actualFile = fileItem.file || fileItem;
  if (typeof window === 'undefined' || !(actualFile instanceof Blob || actualFile instanceof File)) {
    return CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.Residential;
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxDim = 800;

          if (width > height && width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.62);
          resolve(dataUrl);
        } catch (_) {
          resolve(CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.Residential);
        }
      };
      img.onerror = () => {
        resolve(CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.Residential);
      };
      img.src = e.target.result;
    };
    reader.onerror = () => {
      resolve(CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.Residential);
    };
    reader.readAsDataURL(actualFile);
  });
}

// ============================================================================
// DATA NORMALIZER: Guarantees complete, crash-free data structure for any post
// ============================================================================
export function normalizeProperty(raw) {
  if (!raw) return null;

  const category = raw.category || 'Residential';

  const rawInputImages = Array.isArray(raw.images) && raw.images.length > 0
    ? raw.images
    : raw.image
    ? [raw.image]
    : [];

  const rawImages = rawInputImages
    .map((img) => getSafeImageUrl(img, category))
    .filter(Boolean);

  if (rawImages.length === 0) {
    rawImages.push(getSafeImageUrl(null, category));
  }

  const mainImage = rawImages[0];

  // Extract seller metadata and clean description
  let cleanDescription = raw.description || '';
  let meta = {};
  const metaMatch = cleanDescription.match(/<!--SELLER_METADATA:([\s\S]*?)-->/);
  if (metaMatch) {
    try {
      meta = JSON.parse(metaMatch[1]);
      cleanDescription = cleanDescription.replace(/<!--SELLER_METADATA:[\s\S]*?-->/g, '').trim();
    } catch (_) {}
  }

  const ownerName = raw.owner_name || raw.ownerName || meta.owner_name || raw.profiles?.full_name || '';
  const ownerEmail = raw.owner_email || raw.ownerEmail || meta.owner_email || raw.profiles?.email || '';
  const ownerPhone = raw.owner_phone || raw.ownerPhone || meta.owner_phone || meta.ownerPhone || raw.profiles?.phone || '';
  const locationUrl = raw.location_url || raw.locationUrl || meta.location_url || '';

  const defaultAgent = {
    name: ownerName || 'Verified TwistMS Seller',
    phone: ownerPhone || '+1 (512) 555-0199',
    email: ownerEmail || 'seller@twistms.com',
    agency: raw.profiles?.agency_name || (ownerName ? 'Direct Property Owner' : 'TwistMS Elite Advisory'),
    isDirectOwner: Boolean(ownerName || ownerPhone || ownerEmail),
  };

  // If seller name or phone exists, use direct seller info; otherwise fallback to raw.agent or default
  const agent = (ownerName || ownerPhone)
    ? defaultAgent
    : (raw.agent && raw.agent.name ? raw.agent : defaultAgent);

  // Plan duration calculation
  const plan = raw.plan || 'Free';
  const createdAt = raw.created_at || raw.createdAt || new Date().toISOString();
  
  let expiresAt = raw.expires_at || raw.expiresAt;
  if (!expiresAt) {
    const days = plan === 'Free' ? LISTING_RULES.freeListingDays : plan === 'Paid' ? 180 : 365;
    expiresAt = new Date(new Date(createdAt).getTime() + days * 86400000).toISOString();
  }

  return {
    id: String(raw.id),
    title: raw.title || 'Luxury Estate Property',
    category: raw.category || 'Residential',
    type: raw.type || 'Sale',
    price: Number(raw.price) || 0,
    pricePeriod: raw.price_period || raw.pricePeriod || (raw.type === 'Rent' ? '/month' : ''),
    price_period: raw.price_period || raw.pricePeriod || (raw.type === 'Rent' ? '/month' : ''),
    address: raw.address || 'Confidential Address',
    city: raw.city || '',
    state: raw.state || raw.state_code || raw.stateCode || '',
    stateCode: raw.state_code || raw.stateCode || '',
    state_code: raw.state_code || raw.stateCode || '',
    zip: raw.zip ? String(raw.zip) : '',
    bedrooms: Number(raw.bedrooms) || 0,
    bathrooms: Number(raw.bathrooms) || 0,
    sqft: Number(raw.sqft) || 0,
    acreage: Number(raw.acreage) || 0,
    description: cleanDescription || 'Stunning architectural property syndicated on TwistMS.',
    images: rawImages,
    image: mainImage,
    videos: Array.isArray(raw.videos) ? raw.videos : [],
    plan,
    status: raw.status || 'active',
    views_count: Number(raw.views_count || raw.viewsCount || 0),
    views: Number(raw.views_count || raw.viewsCount || 0),
    featured: Boolean(raw.featured),
    verified: raw.verified !== undefined ? Boolean(raw.verified) : true,
    has_deed: raw.has_deed !== undefined ? Boolean(raw.has_deed) : true,
    has_tax_receipt: raw.has_tax_receipt !== undefined ? Boolean(raw.has_tax_receipt) : true,
    created_at: createdAt,
    expires_at: expiresAt,
    user_id: raw.user_id || 'demo-seller-101',
    agent,
    owner_name: ownerName,
    owner_email: ownerEmail,
    owner_phone: ownerPhone,
    ownerName,
    ownerEmail,
    ownerPhone,
    location_url: locationUrl,
    locationUrl: locationUrl,
    rejection_reason: raw.rejection_reason || '',
    reviewed_at: raw.reviewed_at || null,
    // Offline payment for Paid/Premium plans (migration 009)
    payment_status: raw.payment_status || 'not_required',
    payment_amount: raw.payment_amount != null ? Number(raw.payment_amount) : null,
    payment_method: raw.payment_method || '',
    payment_reference: raw.payment_reference || '',
    payment_note: raw.payment_note || '',
    payment_submitted_at: raw.payment_submitted_at || null,
    payment_confirmed_at: raw.payment_confirmed_at || null,
  };
}

// Initial mock properties with realistic 45-day expiry dates
function getInitialMockProperties() {
  const now = new Date();
  return propertiesData.map((prop, idx) => {
    const planName = prop.plan || (idx === 0 ? 'Premium' : idx === 1 ? 'Paid' : 'Free');
    const daysDuration = planName === 'Free' ? LISTING_RULES.freeListingDays : planName === 'Paid' ? 180 : 365;
    const createdAt = new Date(now.getTime() - (idx + 1) * 4 * 86400000);
    const expiresAt = new Date(createdAt.getTime() + daysDuration * 86400000);

    return normalizeProperty({
      ...prop,
      user_id: 'demo-seller-101',
      plan: planName,
      status: 'active',
      views_count: Math.floor(180 + idx * 75 + Math.random() * 40),
      created_at: createdAt.toISOString(),
      expires_at: expiresAt.toISOString(),
    });
  });
}

function loadLocalProperties() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PROPERTIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const now = new Date();
      // Auto-erase Free plan posts older than 45 days in local store
      const activeOnly = parsed
        .map(normalizeProperty)
        .filter((item) => {
          if (item.plan === 'Free' && new Date(item.expires_at) < now) {
            return false; // Erased after 45 days!
          }
          return true;
        });

      if (activeOnly.length !== parsed.length) {
        localStorage.setItem(LOCAL_STORAGE_PROPERTIES_KEY, JSON.stringify(activeOnly));
      }
      return activeOnly;
    }
  } catch (err) {
    console.warn('Failed loading local properties:', err);
  }

  const initial = getInitialMockProperties();
  try {
    localStorage.setItem(LOCAL_STORAGE_PROPERTIES_KEY, JSON.stringify(initial));
  } catch (_) {}
  return initial;
}

function saveLocalProperties(props) {
  const normalized = props.map(normalizeProperty);
  try {
    localStorage.setItem(LOCAL_STORAGE_PROPERTIES_KEY, JSON.stringify(normalized));
  } catch (e) {
    // If 5MB localStorage quota is exceeded by base64 images, store lightweight thumbnails
    try {
      const compact = normalized.map((p) => ({
        ...p,
        images: p.images && p.images.length > 0 ? [p.images[0]] : [],
      }));
      localStorage.setItem(LOCAL_STORAGE_PROPERTIES_KEY, JSON.stringify(compact));
    } catch (innerErr) {
      console.warn('LocalStorage quota exceeded:', innerErr);
    }
  }
}

function loadLocalInquiries() {
  try {
    const data = localStorage.getItem(LOCAL_STORAGE_INQUIRIES_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      // Filter out any hardcoded dummy inquiries
      return parsed.filter((i) => i.id !== 'inq-01' && i.id !== 'inq-02');
    }
  } catch (e) {}
  return [];
}

function saveLocalInquiries(inquiries) {
  try {
    localStorage.setItem(LOCAL_STORAGE_INQUIRIES_KEY, JSON.stringify(inquiries));
  } catch (e) {}
}

// ============================================================================
// DATA ACCESS API (Seamlessly bridges Supabase and Fallback Mock Store)
// ============================================================================

/**
 * Fetch all active, non-expired properties.
 * Uses in-memory cache + concurrent request deduplication + timeout so
 * real user-created posts load immediately without hanging.
 */
export async function getActiveProperties(filters = {}) {
  const now = new Date();
  const isCacheValid =
    !filters.forceRefresh &&
    _activePropertiesCache &&
    Date.now() - _activePropertiesCacheTime < CACHE_TTL_MS;

  let allActive;

  if (isCacheValid) {
    allActive = _activePropertiesCache;
  } else {
    if (!_activeFetchPromise) {
      _activeFetchPromise = (async () => {
        // Live database: real listings only (plus sample listings if switched on).
        // Never mix in this browser's local storage, which holds stale/demo copies.
        if (isSupabaseConfigured) {
          const demo = SHOW_DEMO_LISTINGS ? getInitialMockProperties() : [];
          let supabaseListings;
          try {
            const query = supabase
              .from('properties')
              .select('*')
              .eq('status', 'active')
              .gt('expires_at', new Date().toISOString())
              .order('created_at', { ascending: false });

            const { data, error } = await withTimeout(query, 8000);
            if (error) throw error;
            supabaseListings = (data || []).map(normalizeProperty);
          } catch (err) {
            console.warn('Loading listings failed:', err);
            return demo; // not cached, so the next page load retries
          }
          const merged = [...supabaseListings, ...demo];
          _activePropertiesCache = merged;
          _activePropertiesCacheTime = Date.now();
          return merged;
        }

        // Offline demo mode: listings saved in this browser
        const localListings = loadLocalProperties();
        const combinedMap = new Map();

        // Add local listings first
        localListings.forEach((p) => {
          if (new Date(p.expires_at) > now) {
            combinedMap.set(String(p.id), normalizeProperty(p));
          }
        });

        // Sort so real user-created / newest listings appear first
        const mockIds = new Set(propertiesData.map((m) => String(m.id)));
        const merged = Array.from(combinedMap.values()).sort((a, b) => {
          const aIsMock = mockIds.has(String(a.id));
          const bIsMock = mockIds.has(String(b.id));
          if (aIsMock !== bIsMock) return aIsMock ? 1 : -1;
          return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
        });

        _activePropertiesCache = merged;
        _activePropertiesCacheTime = Date.now();
        return merged;
      })().finally(() => {
        _activeFetchPromise = null;
      });
    }

    allActive = await _activeFetchPromise;
  }

  return allActive.filter((p) => {
    if (new Date(p.expires_at) <= now) return false;
    if (p.status !== 'active') return false;
    if (filters.category && filters.category !== 'All' && p.category !== filters.category) return false;
    if (filters.type && filters.type !== 'All' && p.type !== filters.type) return false;
    return true;
  });
}

/**
 * Get single property by ID
 */
export async function getPropertyById(id) {
  if (!id) return null;

  // Live database: real listings have UUID ids. Returns null when the listing
  // doesn't exist or isn't visible to this user (never a different listing).
  if (isSupabaseConfigured) {
    if (isUuid(String(id))) {
      try {
        const { data, error } = await supabase
          .from('properties')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (error) console.warn('getPropertyById error:', error.message);
        return data ? normalizeProperty(data) : null;
      } catch (e) {
        console.warn('getPropertyById error:', e);
        return null;
      }
    }
    const demo = SHOW_DEMO_LISTINGS && propertiesData.find((p) => String(p.id) === String(id));
    return demo ? getInitialMockProperties().find((p) => p.id === String(id)) : null;
  }

  // Offline demo mode: sample listings, then listings saved in this browser
  const staticFound = propertiesData.find((p) => String(p.id) === String(id));
  if (staticFound) return normalizeProperty(staticFound);

  const found = loadLocalProperties().find((p) => String(p.id) === String(id));
  return found ? normalizeProperty(found) : null;
}

/**
 * Record a view for a property and increment counter
 */
export async function recordPropertyView(propertyId, viewerId = null) {
  if (!propertyId) return;

  if (isSupabaseConfigured) {
    // Only real listings (UUIDs) live in the database. View counting is best-effort,
    // so a failure is logged, not shown.
    if (!isUuid(String(propertyId))) return;
    const { error } = await supabase.rpc('record_property_view', {
      p_property_id: propertyId,
      p_viewer_id: viewerId,
    });
    if (error) console.warn('record_property_view failed:', error.message);
    return;
  }

  // Offline demo mode: update in local store
  const props = loadLocalProperties();
  const idx = props.findIndex((p) => String(p.id) === String(propertyId));
  if (idx !== -1) {
    props[idx].views_count = (Number(props[idx].views_count) || 0) + 1;
    saveLocalProperties(props);
  }
}

/**
 * Create a new property listing with calculated 45-day expiry for Free plan.
 * Validates payload so it NEVER fails on unknown database columns.
 */
export async function createPropertyListing(propertyData, user) {
  const plan = propertyData.plan || 'Free';
  const now = new Date();
  
  // Calculate expiry days: Free = 45 days, Paid = 180 days, Premium = 365 days
  let durationDays = LISTING_RULES.freeListingDays;
  if (plan === 'Paid') durationDays = 180;
  if (plan === 'Premium') durationDays = 365;

  const expiresAt = new Date(now.getTime() + durationDays * 86400000);

  const images = Array.isArray(propertyData.images) && propertyData.images.length > 0
    ? propertyData.images
    : [propertyData.image || 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80'];

  // Seller contact and map pin are stored in their own columns (owner_*, location_url).
  // Older listings embedded them in the description; normalizeProperty still reads those.
  const fullDescription = (propertyData.description || 'Verified property listing on TwistMS.').trim();

  // 1. Clean payload with ONLY columns that exist in public.properties
  const dbPayload = {
    title: propertyData.title,
    category: propertyData.category || 'Residential',
    type: propertyData.type || 'Sale',
    price: Number(propertyData.price) || 0,
    price_period: propertyData.pricePeriod || propertyData.price_period || null,
    address: propertyData.address || '',
    city: propertyData.city || '',
    state: propertyData.state || propertyData.stateCode || '',
    state_code: propertyData.stateCode || propertyData.state_code || '',
    zip: propertyData.zip ? String(propertyData.zip) : '',
    bedrooms: Number(propertyData.bedrooms) || 0,
    bathrooms: Number(propertyData.bathrooms) || 0,
    sqft: Number(propertyData.sqft) || 0,
    acreage: Number(propertyData.acreage) || 0,
    description: fullDescription,
    images: images,
    videos: Array.isArray(propertyData.videos) ? propertyData.videos : [],
    plan: plan,
    status: propertyData.status || 'pending_review',
    expires_at: expiresAt.toISOString(),
    views_count: 0,
    featured: Boolean(propertyData.featured),
    verified: propertyData.verified !== undefined ? Boolean(propertyData.verified) : false,
    has_deed: propertyData.hasDeed !== undefined ? Boolean(propertyData.hasDeed) : true,
    has_tax_receipt: propertyData.hasTaxReceipt !== undefined ? Boolean(propertyData.hasTaxReceipt) : true,
  };

  // 2. Live database: save there or report the real error (no silent local fallback,
  //    which made listings appear "posted" on one device only).
  if (isSupabaseConfigured) {
    if (!isUuid(user?.id)) {
      return { success: false, error: 'Please sign in to submit a listing.' };
    }

    const payload = {
      ...dbPayload,
      owner_name: propertyData.ownerName || null,
      owner_email: propertyData.ownerEmail || null,
      owner_phone: propertyData.ownerPhone || null,
      location_url: propertyData.locationUrl || propertyData.location_url || null,
      user_id: user.id,
      // Paid plans: how the seller paid offline (the database sets the status)
      ...(plan !== 'Free' && {
        payment_method: propertyData.paymentMethod || null,
        payment_reference: propertyData.paymentReference || null,
        payment_note: propertyData.paymentNote || null,
      }),
    };

    try {
      const { data, error } = await withTimeout(
        supabase.from('properties').insert([payload]).select().single(),
        20000
      );
      if (error) return { success: false, error: friendlyDbError(error) };
      invalidatePropertyCaches();
      return { success: true, data: normalizeProperty(data) };
    } catch (err) {
      return { success: false, error: friendlyDbError(err) };
    }
  }

  // 3. Offline demo mode: save in this browser only
  const savedRecord = normalizeProperty({
    ...dbPayload,
    id: `prop-${Date.now()}`,
    user_id: user?.id || 'demo-seller-101',
    ownerName: propertyData.ownerName || user?.full_name || 'Seller',
    ownerPhone: propertyData.ownerPhone || user?.phone || '',
    ownerEmail: propertyData.ownerEmail || user?.email || '',
    locationUrl: propertyData.locationUrl || propertyData.location_url || '',
    // Same rule as the database: a plan above the account's plan awaits payment
    ...((PLAN_RANK[plan] || 1) > (PLAN_RANK[user?.current_plan] || 1)
      ? {
          payment_status: 'awaiting',
          payment_amount: PLAN_PRICES[plan],
          payment_method: propertyData.paymentMethod || '',
          payment_reference: propertyData.paymentReference || '',
          payment_note: propertyData.paymentNote || '',
          payment_submitted_at: propertyData.paymentReference ? now.toISOString() : null,
        }
      : {}),
  });

  const props = loadLocalProperties();
  props.unshift(savedRecord);
  saveLocalProperties(props);
  invalidatePropertyCaches();

  return { success: true, data: savedRecord };
}

/**
 * Delete property
 */
export async function deletePropertyListing(id) {
  if (isSupabaseConfigured) {
    try {
      // .select() returns the deleted rows, so we can tell "deleted" from
      // "not allowed / not found" (RLS hides rows instead of raising an error).
      const { data, error } = await supabase.from('properties').delete().eq('id', id).select('id, images, videos');
      if (error) return { success: false, error: friendlyDbError(error) };
      if (!data || data.length === 0) {
        return { success: false, error: "This listing wasn't deleted. It may already be gone, or you don't have permission." };
      }
      // Also delete its uploaded photos/videos (best effort; imported lazily to
      // avoid a circular import with media.js)
      const files = [...(data[0].images || []), ...(data[0].videos || [])];
      import('./media').then((m) => m.removeListingMedia(files)).catch(() => {});
      invalidatePropertyCaches();
      return { success: true };
    } catch (err) {
      return { success: false, error: friendlyDbError(err) };
    }
  }

  const props = loadLocalProperties();
  const filtered = props.filter((p) => String(p.id) !== String(id));
  saveLocalProperties(filtered);
  invalidatePropertyCaches();
  return { success: true };
}

/**
 * Get seller dashboard data: properties, stats, views breakdown, inquiries.
 * Guarantees proper data management for ANY seller account.
 */
export async function getSellerDashboardData(userId) {
  const currentUserId = userId || 'demo-seller-101';
  let listings = [];
  let inquiries = [];

  // 1. Live database only
  if (isSupabaseConfigured) {
    let error = null;
    if (!isUuid(userId)) {
      error = 'Please sign in to see your dashboard.';
    } else {
      try {
        const [propsRes, inqRes] = await Promise.all([
          supabase
            .from('properties')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
          supabase
            .from('inquiries')
            .select('*')
            .eq('seller_id', userId)
            .order('created_at', { ascending: false }),
        ]);
        if (propsRes.error || inqRes.error) error = friendlyDbError(propsRes.error || inqRes.error);
        listings = (propsRes.data || []).map(normalizeProperty);
        inquiries = inqRes.data || [];
      } catch (e) {
        error = friendlyDbError(e);
      }
    }
    return { ...buildSellerStats(listings, inquiries), error };
  }

  // 2. Offline demo mode: listings saved in this browser for this seller (or demo seller)
  const localProps = loadLocalProperties();
  const localSellerProps = localProps.filter(
    (p) => String(p.user_id) === String(currentUserId) || currentUserId === 'demo-seller-101'
  );

  listings = localSellerProps.map(normalizeProperty);
  inquiries = loadLocalInquiries().filter(
    (i) => String(i.seller_id) === String(currentUserId) || currentUserId === 'demo-seller-101'
  );

  return { ...buildSellerStats(listings, inquiries), error: null };
}

function buildSellerStats(finalListingList, inquiries) {
  const now = new Date();
  const totalViews = finalListingList.reduce((acc, curr) => acc + (Number(curr.views_count) || 0), 0);
  const activeListings = finalListingList.filter((p) => p.status === 'active' && new Date(p.expires_at) > now);
  const expiredListings = finalListingList.filter((p) => new Date(p.expires_at) <= now || p.status === 'expired');

  return {
    listings: finalListingList,
    inquiries,
    stats: {
      totalListings: finalListingList.length,
      activeCount: activeListings.length,
      expiredCount: expiredListings.length,
      totalViews,
      totalInquiries: inquiries.length,
      averageViewsPerListing: finalListingList.length > 0 ? Math.round(totalViews / finalListingList.length) : 0,
    },
  };
}

/**
 * Seed a quick sample listing for the currently logged-in seller so they
 * can test their dashboard analytics and 45-day countdown with 1 click!
 */
export async function seedSampleListingForSeller(user) {
  const sample = {
    title: 'Modern Hill Country Ranch & Equestrian Villa',
    category: 'Residential',
    type: 'Sale',
    price: 1650000,
    address: '1040 Canyon Vista Ridge',
    city: 'Austin',
    state: 'Texas',
    stateCode: 'TX',
    zip: '78738',
    bedrooms: 4,
    bathrooms: 3.5,
    sqft: 4200,
    acreage: 8.5,
    plan: 'Free',
    description: 'Breathtaking hill country views, solar grid, private pool, and deed verification.',
    images: ['https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80'],
    ownerName: user?.full_name || 'Seller',
    ownerEmail: user?.email || 'seller@twistms.com',
    ownerPhone: user?.phone || '+1 (512) 555-0100',
  };

  return await createPropertyListing(sample, user);
}

/**
 * Send buyer inquiry to seller
 */
export async function submitPropertyInquiry(inquiryData) {
  // Only send columns that exist in public.inquiries
  const newInquiry = {
    property_id: inquiryData.property_id,
    seller_id: inquiryData.seller_id,
    buyer_id: isUuid(inquiryData.buyer_id) ? inquiryData.buyer_id : null,
    name: (inquiryData.name || '').trim(),
    email: (inquiryData.email || '').trim(),
    phone: (inquiryData.phone || '').trim() || null,
    message: (inquiryData.message || '').trim(),
    status: 'unread',
  };

  if (!newInquiry.name || !newInquiry.email || !newInquiry.message) {
    return { success: false, error: 'Please fill in your name, email and message.' };
  }

  if (isSupabaseConfigured) {
    // Demo listings and listings without an owner account can't receive messages
    if (!isUuid(String(newInquiry.property_id)) || !isUuid(newInquiry.seller_id)) {
      return {
        success: false,
        error: "This listing can't receive online messages. Please contact the seller by phone or WhatsApp.",
      };
    }
    try {
      // No .select(): visitors aren't allowed to read inquiries back.
      const { error } = await withTimeout(supabase.from('inquiries').insert([newInquiry]), 10000);
      if (error) return { success: false, error: friendlyDbError(error) };
      return { success: true, data: newInquiry };
    } catch (err) {
      return { success: false, error: friendlyDbError(err) };
    }
  }

  // Offline demo mode: keep in this browser
  newInquiry.property_title = inquiryData.property_title;
  newInquiry.created_at = new Date().toISOString();
  newInquiry.seller_id = inquiryData.seller_id || 'demo-seller-101';
  newInquiry.buyer_id = inquiryData.buyer_id || null;
  const localInquiries = loadLocalInquiries();
  const created = {
    ...newInquiry,
    id: `inq-${Date.now()}`
  };
  localInquiries.unshift(created);
  saveLocalInquiries(localInquiries);
  return { success: true, data: created };
}

/**
 * Messages the signed-in buyer has sent to sellers, newest first, each with
 * the listing's title and photo when the listing is still visible.
 * @returns {Promise<{inquiries: Array, error: string|null}>}
 */
export async function getMyInquiries(userId) {
  if (!userId) return { inquiries: [], error: null };
  if (!isSupabaseConfigured) {
    const mine = loadLocalInquiries().filter((i) => i.buyer_id === userId);
    return { inquiries: mine, error: null };
  }
  try {
    const { data, error } = await withTimeout(
      supabase
        .from('inquiries')
        .select('id, property_id, message, status, created_at, property:properties(id, title, city, state_code, images)')
        .eq('buyer_id', userId)
        .order('created_at', { ascending: false })
    );
    if (error) return { inquiries: [], error: friendlyDbError(error) };
    return {
      inquiries: (data || []).map((i) => ({
        ...i,
        property_title: i.property?.title || null,
        property_image: Array.isArray(i.property?.images) ? i.property.images[0] : null,
        property_location: [i.property?.city, i.property?.state_code].filter(Boolean).join(', '),
      })),
      error: null,
    };
  } catch (err) {
    return { inquiries: [], error: friendlyDbError(err) };
  }
}

/**
 * Update inquiry status (e.g. 'contacted' or 'unread')
 */
export async function updateInquiryStatus(inquiryId, newStatus) {
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('inquiries')
        .update({ status: newStatus })
        .eq('id', inquiryId)
        .select('id');
      if (error) return { success: false, error: friendlyDbError(error) };
      if (!data || data.length === 0) return { success: false, error: "You don't have permission to update this inquiry." };
      return { success: true };
    } catch (err) {
      return { success: false, error: friendlyDbError(err) };
    }
  }

  const localInquiries = loadLocalInquiries();
  const idx = localInquiries.findIndex((i) => String(i.id) === String(inquiryId));
  if (idx !== -1) {
    localInquiries[idx].status = newStatus;
    saveLocalInquiries(localInquiries);
  }
  return { success: true };
}

/**
 * Update any listing (Admin or Seller).
 * Allows modifying each and every property field.
 */
export async function updatePropertyListing(id, updates) {
  if (!id) return { success: false, error: 'No ID provided' };

  // Seller contact now lives in its own columns; strip any old embedded copy
  // from the description when it is saved.
  const updatedDescription = updates.description !== undefined
    ? String(updates.description).replace(/<!--SELLER_METADATA:[\s\S]*?-->/g, '').trim()
    : undefined;

  const cleanPayload = {
    ...(updates.title !== undefined && { title: updates.title }),
    ...(updates.category !== undefined && { category: updates.category }),
    ...(updates.type !== undefined && { type: updates.type }),
    ...(updates.price !== undefined && { price: Number(updates.price) || 0 }),
    ...(updates.pricePeriod !== undefined && { price_period: updates.pricePeriod }),
    ...(updates.address !== undefined && { address: updates.address }),
    ...(updates.city !== undefined && { city: updates.city }),
    ...(updates.state !== undefined && { state: updates.state }),
    ...(updates.stateCode !== undefined && { state_code: updates.stateCode }),
    ...(updates.zip !== undefined && { zip: updates.zip }),
    ...(updates.bedrooms !== undefined && { bedrooms: Number(updates.bedrooms) || 0 }),
    ...(updates.bathrooms !== undefined && { bathrooms: Number(updates.bathrooms) || 0 }),
    ...(updates.sqft !== undefined && { sqft: Number(updates.sqft) || 0 }),
    ...(updates.acreage !== undefined && { acreage: Number(updates.acreage) || 0 }),
    ...(updatedDescription !== undefined && { description: updatedDescription }),
    ...(updates.plan !== undefined && { plan: updates.plan }),
    ...(updates.status !== undefined && { status: updates.status }),
    ...(updates.verified !== undefined && { verified: Boolean(updates.verified) }),
    ...(updates.rejection_reason !== undefined && { rejection_reason: updates.rejection_reason || null }),
    ...(updates.images !== undefined && { images: updates.images }),
    ...(updates.ownerName !== undefined && { owner_name: updates.ownerName }),
    ...(updates.ownerEmail !== undefined && { owner_email: updates.ownerEmail }),
    ...(updates.ownerPhone !== undefined && { owner_phone: updates.ownerPhone }),
    ...(updates.locationUrl !== undefined && { location_url: updates.locationUrl }),
    ...(updates.paymentMethod !== undefined && { payment_method: updates.paymentMethod || null }),
    ...(updates.paymentReference !== undefined && { payment_reference: updates.paymentReference || null }),
    ...(updates.paymentNote !== undefined && { payment_note: updates.paymentNote || null }),
    ...(updates.payment_status !== undefined && { payment_status: updates.payment_status }),
    updated_at: new Date().toISOString(),
  };

  // 1. Live database: report the real result. RLS hides rows you can't edit
  //    instead of raising an error, so check that a row actually came back.
  //    (Sellers can't change plan/verified/featured; the database keeps the old values.)
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('properties')
        .update(cleanPayload)
        .eq('id', id)
        .select();
      if (error) return { success: false, error: friendlyDbError(error) };
      if (!data || data.length === 0) {
        return { success: false, error: "This listing wasn't updated. It may have been removed, or you don't have permission." };
      }
      invalidatePropertyCaches();
      return { success: true, data: normalizeProperty(data[0]) };
    } catch (err) {
      return { success: false, error: friendlyDbError(err) };
    }
  }

  // 2. Offline demo mode: update in local store
  const props = loadLocalProperties();
  const idx = props.findIndex((p) => String(p.id) === String(id));
  if (idx !== -1) {
    const before = props[idx];
    if (before.payment_status === 'awaiting' && ['received', 'waived'].includes(cleanPayload.payment_status)) {
      const days = before.plan === 'Premium' ? 365 : before.plan === 'Paid' ? 180 : LISTING_RULES.freeListingDays;
      cleanPayload.payment_confirmed_at = new Date().toISOString();
      cleanPayload.expires_at = new Date(Date.now() + days * 86400000).toISOString();
    }
    if (cleanPayload.status === 'active' && before.status !== 'active'
        && (cleanPayload.payment_status || before.payment_status) === 'awaiting') {
      return { success: false, error: 'Confirm (or waive) the payment for this listing before approving it.' };
    }
    if (cleanPayload.payment_reference !== undefined || cleanPayload.payment_method !== undefined) {
      cleanPayload.payment_submitted_at = new Date().toISOString();
    }
    props[idx] = normalizeProperty({
      ...props[idx],
      ...cleanPayload,
      ownerName: updates.ownerName || updates.owner_name || props[idx].owner_name,
      ownerEmail: updates.ownerEmail || updates.owner_email || props[idx].owner_email,
      ownerPhone: updates.ownerPhone || updates.owner_phone || props[idx].owner_phone,
      locationUrl: updates.locationUrl || updates.location_url || props[idx].location_url,
    });
    saveLocalProperties(props);
  }

  invalidatePropertyCaches();
  return { success: true };
}

/**
 * Verify or Unpublish a listing (Admin action)
 */
export async function verifyPropertyListing(id, approve = true) {
  return updatePropertyListing(id, {
    status: approve ? 'active' : 'pending_review',
    verified: Boolean(approve),
    ...(approve && { rejection_reason: null }),
  });
}

/**
 * Reject a listing (Admin action). The reason is shown to the seller, who can
 * edit the listing to resubmit it.
 */
export async function rejectPropertyListing(id, reason) {
  const clean = String(reason || '').trim();
  if (!clean) return { success: false, error: 'Please give a reason so the seller knows what to fix.' };
  return updatePropertyListing(id, {
    status: 'rejected',
    verified: false,
    rejection_reason: clean,
  });
}

/**
 * Admin: record that an offline payment arrived ('received') or isn't needed
 * ('waived'). The listing's paid period starts now. Back to 'awaiting' undoes it.
 */
export async function setListingPayment(id, paymentStatus) {
  if (!['received', 'waived', 'awaiting'].includes(paymentStatus)) {
    return { success: false, error: 'Unknown payment status.' };
  }
  return updatePropertyListing(id, { payment_status: paymentStatus });
}

/** Seller: say how and when they paid offline. */
export async function submitPaymentReference(id, { method, reference, note }) {
  return updatePropertyListing(id, {
    paymentMethod: method || null,
    paymentReference: (reference || '').trim() || null,
    paymentNote: (note || '').trim() || null,
  });
}

/** Which admin tab a listing belongs to */
export function isPendingReview(p) {
  return p.status === 'pending_review' || (p.status === 'active' && !p.verified);
}

/**
 * Fetch all platform listings & inquiries for Admin Dashboard
 */
export async function getAdminDashboardData() {
  let allListings = [];
  let inquiries = [];
  let error = null;

  if (isSupabaseConfigured) {
    // Live database only. Admin rights come from the database rules (is_admin()).
    try {
      const [propsRes, inqRes] = await Promise.all([
        supabase
          .from('properties')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('inquiries')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);
      if (propsRes.error || inqRes.error) error = friendlyDbError(propsRes.error || inqRes.error);
      allListings = (propsRes.data || []).map(normalizeProperty);
      inquiries = inqRes.data || [];
    } catch (e) {
      error = friendlyDbError(e);
    }
  } else {
    // Offline demo mode: listings submitted in this browser (not the sample listings)
    const mockIds = new Set(propertiesData.map((mp) => String(mp.id).toLowerCase()));
    allListings = loadLocalProperties()
      .filter((p) => !mockIds.has(String(p.id).toLowerCase()))
      .map(normalizeProperty);
    inquiries = loadLocalInquiries();
  }

  const pendingListings = allListings.filter(isPendingReview);
  const activeListings = allListings.filter((p) => p.status === 'active' && p.verified);
  const rejectedListings = allListings.filter((p) => p.status === 'rejected');
  const totalViews = allListings.reduce((sum, p) => sum + (Number(p.views_count) || 0), 0);

  return {
    listings: allListings,
    pendingListings,
    activeListings,
    rejectedListings,
    inquiries,
    error,
    stats: {
      totalListings: allListings.length,
      pendingCount: pendingListings.length,
      activeCount: activeListings.length,
      rejectedCount: rejectedListings.length,
      totalViews,
      totalInquiries: inquiries.length,
    }
  };
}

// ============================================================================
// CONTACT PAGE MESSAGES (table: contact_messages, migration 004)
// ============================================================================
const LOCAL_STORAGE_CONTACT_KEY = 'twistms_contact_messages_v1';

function loadLocalContactMessages() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_STORAGE_CONTACT_KEY) || '[]');
  } catch {
    return [];
  }
}

/** Anyone can send a message from the Contact page. Only admins can read them. */
export async function submitContactMessage(form, user = null) {
  const msg = {
    topic: form.topic === 'escrow' ? 'escrow' : 'inquiry',
    name: (form.name || '').trim(),
    email: (form.email || '').trim(),
    phone: (form.phone || '').trim() || null,
    sender_role: ['buyer', 'seller', 'agent', 'developer'].includes(form.role) ? form.role : null,
    message: (form.message || '').trim(),
    status: 'new',
    sender_id: isUuid(user?.id) ? user.id : null,
  };

  if (!msg.name || !msg.email || !msg.message) {
    return { success: false, error: 'Please fill in your name, email and message.' };
  }
  if (msg.message.length > 5000) {
    return { success: false, error: 'Your message is too long (5,000 characters max).' };
  }

  if (isSupabaseConfigured) {
    try {
      // No .select(): visitors aren't allowed to read messages back.
      const { error } = await withTimeout(supabase.from('contact_messages').insert([msg]), 10000);
      if (error) return { success: false, error: friendlyDbError(error) };
      return { success: true };
    } catch (err) {
      return { success: false, error: friendlyDbError(err) };
    }
  }

  const list = loadLocalContactMessages();
  list.unshift({ ...msg, id: `msg-${Date.now()}`, created_at: new Date().toISOString() });
  try {
    localStorage.setItem(LOCAL_STORAGE_CONTACT_KEY, JSON.stringify(list));
  } catch { /* storage full: ignore in demo mode */ }
  return { success: true };
}

/** Admin: all contact messages, newest first */
export async function getContactMessages() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) return { messages: [], error: friendlyDbError(error) };
    return { messages: data || [], error: null };
  }
  return { messages: loadLocalContactMessages(), error: null };
}

/** Admin: mark a contact message new / replied / closed */
export async function updateContactMessageStatus(id, status) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('contact_messages')
      .update({ status })
      .eq('id', id)
      .select('id');
    if (error) return { success: false, error: friendlyDbError(error) };
    if (!data || data.length === 0) return { success: false, error: "You don't have permission to update this message." };
    return { success: true };
  }
  const list = loadLocalContactMessages().map((m) => (m.id === id ? { ...m, status } : m));
  localStorage.setItem(LOCAL_STORAGE_CONTACT_KEY, JSON.stringify(list));
  return { success: true };
}

// ============================================================================
// SEARCH (server-side filtering, sorting and paging; migration 006 adds indexes)
// ============================================================================
export const SEARCH_PAGE_SIZE = 12;
export const SEARCH_SORTS = ['featured', 'newest', 'price_low', 'price_high'];

// Columns a keyword can match. Each word must match at least one of them,
// so "austin tx" finds listings in Austin, Texas.
const SEARCH_FIELDS = ['title', 'address', 'city', 'state', 'state_code', 'zip', 'description'];
const PLAN_PRIORITY = { Premium: 3, Paid: 2, Free: 1 };

/** Splits a search box value into safe words for a PostgREST filter. */
export function searchWords(q) {
  return String(q || '')
    // characters with special meaning in PostgREST filters / LIKE patterns
    .replace(/[%_,()*\\:"'.]/g, ' ')
    .toLowerCase()
    .split(/\s+/)
    // Single letters (e.g. the "s" left from "John's") match almost everything
    .filter((w) => w.length > 1)
    .slice(0, 6)
    .map((w) => w.slice(0, 40));
}

function matchesFilters(p, { words, category, type, stateCode }) {
  if (category && category !== 'All' && p.category !== category) return false;
  if (type && type !== 'All' && p.type !== type) return false;
  if (stateCode && (p.stateCode || p.state_code) !== stateCode) return false;
  if (words.length === 0) return true;
  const haystack = [p.title, p.address, p.city, p.state, p.stateCode || p.state_code, p.zip, p.description]
    .map((v) => String(v || '').toLowerCase());
  return words.every((w) => haystack.some((field) => field.includes(w)));
}

function compareListings(sort) {
  const byNewest = (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0);
  if (sort === 'price_low') return (a, b) => a.price - b.price;
  if (sort === 'price_high') return (a, b) => b.price - a.price;
  if (sort === 'newest') return byNewest;
  return (a, b) =>
    Number(b.featured) - Number(a.featured) ||
    (PLAN_PRIORITY[b.plan] || 1) - (PLAN_PRIORITY[a.plan] || 1) ||
    byNewest(a, b);
}

/**
 * Search live listings.
 * @param {{q?: string, category?: string, type?: string, stateCode?: string,
 *          sort?: 'featured'|'newest'|'price_low'|'price_high',
 *          page?: number, pageSize?: number, excludeId?: string}} params
 * @returns {Promise<{items: object[], total: number, hasMore: boolean, error: string|null}>}
 */
export async function searchProperties(params = {}) {
  const {
    q = '',
    category = 'All',
    type = 'All',
    stateCode = '',
    sort = 'featured',
    page = 0,
    pageSize = SEARCH_PAGE_SIZE,
    excludeId = null,
  } = params;
  const words = searchWords(q);
  const from = page * pageSize;

  // Offline demo mode, or sample listings switched on: the list is small and
  // partly not in the database, so filter it in the browser.
  if (!isSupabaseConfigured || SHOW_DEMO_LISTINGS) {
    const all = await getActiveProperties();
    const matched = all
      .filter((p) => !excludeId || String(p.id) !== String(excludeId))
      .filter((p) => matchesFilters(p, { words, category, type, stateCode }))
      .sort(compareListings(sort));
    const items = matched.slice(from, from + pageSize);
    return { items, total: matched.length, hasMore: from + items.length < matched.length, error: null };
  }

  const buildQuery = (withPlanPriority) => {
    let query = supabase
      .from('properties')
      .select('*', { count: 'exact' })
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString());

    if (category && category !== 'All') query = query.eq('category', category);
    if (type && type !== 'All') query = query.eq('type', type);
    if (stateCode) query = query.eq('state_code', stateCode);
    if (excludeId && isUuid(String(excludeId))) query = query.neq('id', excludeId);
    // Each .or() is ANDed with the others: every word must match some field
    for (const w of words) {
      query = query.or(SEARCH_FIELDS.map((f) => `${f}.ilike.%${w}%`).join(','));
    }

    if (sort === 'price_low') query = query.order('price', { ascending: true });
    else if (sort === 'price_high') query = query.order('price', { ascending: false });
    else if (sort === 'newest') query = query.order('created_at', { ascending: false });
    else {
      query = query.order('featured', { ascending: false });
      if (withPlanPriority) query = query.order('plan_priority', { ascending: false });
      query = query.order('created_at', { ascending: false });
    }
    // Stable order across pages
    return query.order('id', { ascending: true }).range(from, from + pageSize - 1);
  };

  try {
    let { data, error, count } = await withTimeout(buildQuery(true), 10000);
    // plan_priority comes from migration 006; still work if it hasn't been run
    if (error && /plan_priority/i.test(error.message || '')) {
      ({ data, error, count } = await withTimeout(buildQuery(false), 10000));
    }
    if (error) return { items: [], total: 0, hasMore: false, error: friendlyDbError(error) };
    const items = (data || []).map(normalizeProperty);
    const total = count ?? items.length;
    return { items, total, hasMore: from + items.length < total, error: null };
  } catch (err) {
    return { items: [], total: 0, hasMore: false, error: friendlyDbError(err) };
  }
}
