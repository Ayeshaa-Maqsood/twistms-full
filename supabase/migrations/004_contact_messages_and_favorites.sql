-- =============================================================================
-- 004: Contact-page messages and saved favorites
-- =============================================================================
-- contact_messages: anyone can send one from the Contact page; only admins can
--                   read, update or delete them.
-- favorites:        each signed-in user's saved listings; users only see and
--                   change their own.
--
-- Run in the Supabase SQL Editor after 001-003. Safe to run more than once.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- CONTACT MESSAGES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    topic TEXT NOT NULL DEFAULT 'inquiry' CHECK (topic IN ('inquiry', 'escrow')),
    name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
    email TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 200),
    phone TEXT CHECK (phone IS NULL OR char_length(phone) <= 40),
    sender_role TEXT CHECK (sender_role IS NULL OR sender_role IN ('buyer', 'seller', 'agent', 'developer')),
    message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 5000),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'closed')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON public.contact_messages(created_at DESC);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "contact_messages_insert_anyone" ON public.contact_messages;
DROP POLICY IF EXISTS "contact_messages_select_admin" ON public.contact_messages;
DROP POLICY IF EXISTS "contact_messages_update_admin" ON public.contact_messages;
DROP POLICY IF EXISTS "contact_messages_delete_admin" ON public.contact_messages;

CREATE POLICY "contact_messages_insert_anyone"
    ON public.contact_messages FOR INSERT
    WITH CHECK (status = 'new' AND (sender_id IS NULL OR sender_id = auth.uid()));

CREATE POLICY "contact_messages_select_admin"
    ON public.contact_messages FOR SELECT
    USING (public.is_admin());

CREATE POLICY "contact_messages_update_admin"
    ON public.contact_messages FOR UPDATE
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "contact_messages_delete_admin"
    ON public.contact_messages FOR DELETE
    USING (public.is_admin());

GRANT INSERT ON public.contact_messages TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.contact_messages TO authenticated;

-- -----------------------------------------------------------------------------
-- FAVORITES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.favorites (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, property_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_property_id ON public.favorites(property_id);

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "favorites_select_own" ON public.favorites;
DROP POLICY IF EXISTS "favorites_insert_own" ON public.favorites;
DROP POLICY IF EXISTS "favorites_delete_own" ON public.favorites;

CREATE POLICY "favorites_select_own"
    ON public.favorites FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY "favorites_insert_own"
    ON public.favorites FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "favorites_delete_own"
    ON public.favorites FOR DELETE
    TO authenticated
    USING (user_id = auth.uid());

GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated;
