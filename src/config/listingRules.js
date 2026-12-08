/**
 * Listing settings.
 * Free listing: 45 days (auto-erased / expired after 45 days).
 * Paid: 180 days. Premium: 365 days.
 * Photos: min 5, max 100. Videos: min 1, max 5.
 * Video size: up to 50 MB each (matches the Supabase Storage bucket limit in
 * supabase/migrations/005_listing_media_storage.sql; change both together).
 */
export const LISTING_RULES = {
  freeListingDays: 45,
  photos: { min: 5, max: 100 },
  videos: { min: 1, max: 5 },
  videoMaxMB: 50,
};
