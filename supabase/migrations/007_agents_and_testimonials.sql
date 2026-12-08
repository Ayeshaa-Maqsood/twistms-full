-- =============================================================================
-- 007: Agent directory and client testimonials, managed by admins
-- =============================================================================
-- Until now the Agents page and the home-page testimonials showed made-up
-- people hard-coded in the site. These tables hold the real ones; admins add,
-- edit, hide and order them from the admin dashboard ("Agents & Reviews").
--
-- * Anyone can read published rows; only admins can see hidden rows or change
--   anything.
-- * Photos are uploaded to the listing-media bucket (migration 005).
-- * No sample rows are inserted: the client provides the real content.
--
-- Run in the Supabase SQL Editor after 001-006. Safe to run more than once.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
    agency TEXT CHECK (agency IS NULL OR char_length(agency) <= 160),
    license_number TEXT CHECK (license_number IS NULL OR char_length(license_number) <= 80),
    states TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],   -- two-letter codes, e.g. {TX,CO}
    phone TEXT CHECK (phone IS NULL OR char_length(phone) <= 40),
    whatsapp TEXT CHECK (whatsapp IS NULL OR char_length(whatsapp) <= 40),
    email TEXT CHECK (email IS NULL OR char_length(email) <= 200),
    photo_url TEXT,
    bio TEXT CHECK (bio IS NULL OR char_length(bio) <= 2000),
    rating NUMERIC(2,1) CHECK (rating IS NULL OR rating BETWEEN 0 AND 5),
    reviews_count INTEGER CHECK (reviews_count IS NULL OR reviews_count >= 0),
    closed_count INTEGER CHECK (closed_count IS NULL OR closed_count >= 0),
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.testimonials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_name TEXT NOT NULL CHECK (char_length(client_name) BETWEEN 1 AND 120),
    client_role TEXT CHECK (client_role IS NULL OR char_length(client_role) <= 160), -- e.g. "Buyer • Texas Ranch"
    quote TEXT NOT NULL CHECK (char_length(quote) BETWEEN 1 AND 1500),
    rating SMALLINT NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
    photo_url TEXT,
    review_date DATE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agents_published_order ON public.agents (is_published, sort_order, full_name);
CREATE INDEX IF NOT EXISTS idx_testimonials_published_order ON public.testimonials (is_published, sort_order, created_at DESC);

ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agents_select_published_or_admin" ON public.agents;
DROP POLICY IF EXISTS "agents_write_admin" ON public.agents;
DROP POLICY IF EXISTS "testimonials_select_published_or_admin" ON public.testimonials;
DROP POLICY IF EXISTS "testimonials_write_admin" ON public.testimonials;

CREATE POLICY "agents_select_published_or_admin"
    ON public.agents FOR SELECT
    USING (is_published OR public.is_admin());

CREATE POLICY "agents_write_admin"
    ON public.agents FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "testimonials_select_published_or_admin"
    ON public.testimonials FOR SELECT
    USING (is_published OR public.is_admin());

CREATE POLICY "testimonials_write_admin"
    ON public.testimonials FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

GRANT SELECT ON public.agents, public.testimonials TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.agents, public.testimonials TO authenticated;

-- Keep updated_at current
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_agents_touch ON public.agents;
CREATE TRIGGER trg_agents_touch BEFORE UPDATE ON public.agents
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_testimonials_touch ON public.testimonials;
CREATE TRIGGER trg_testimonials_touch BEFORE UPDATE ON public.testimonials
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
