-- =============================================================================
-- 006: Fast server-side search
-- =============================================================================
-- The site now filters, sorts and pages listings in the database instead of
-- downloading every listing to the browser. This adds:
-- * plan_priority: 3 = Premium, 2 = Paid, 1 = Free, so "Featured" sorting can
--   rank paid plans first ("Prioritized search rankings" on the Paid plan).
-- * Indexes for the public listing query, the filters and the sorts.
-- * Trigram indexes so "contains" text search (ILIKE '%word%') on title, city,
--   address and description stays fast with thousands of listings.
--
-- Run in the Supabase SQL Editor after 001-005. Safe to run more than once.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

ALTER TABLE public.properties
    ADD COLUMN IF NOT EXISTS plan_priority SMALLINT
    GENERATED ALWAYS AS (
        CASE plan WHEN 'Premium' THEN 3 WHEN 'Paid' THEN 2 ELSE 1 END
    ) STORED;

-- Public listings: status = 'active' AND expires_at > now(), sorted
CREATE INDEX IF NOT EXISTS idx_properties_live_featured
    ON public.properties (featured DESC, plan_priority DESC, created_at DESC)
    WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_properties_live_price
    ON public.properties (price)
    WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_properties_live_created
    ON public.properties (created_at DESC)
    WHERE status = 'active';

-- Filters
CREATE INDEX IF NOT EXISTS idx_properties_state_code ON public.properties (state_code);
CREATE INDEX IF NOT EXISTS idx_properties_type ON public.properties (type);
CREATE INDEX IF NOT EXISTS idx_properties_zip ON public.properties (zip);

-- Text search
CREATE INDEX IF NOT EXISTS idx_properties_title_trgm
    ON public.properties USING gin (title extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_properties_city_trgm
    ON public.properties USING gin (city extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_properties_address_trgm
    ON public.properties USING gin (address extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_properties_description_trgm
    ON public.properties USING gin (description extensions.gin_trgm_ops);
