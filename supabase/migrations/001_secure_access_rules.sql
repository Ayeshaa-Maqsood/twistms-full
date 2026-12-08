-- ==============================================================================
-- 001 - SECURE ACCESS RULES (ROW LEVEL SECURITY)
--
-- Replaces the open policies from schema.sql and the old fix_permissions.sql,
-- which let anyone (even logged-out visitors) read, edit or delete any listing,
-- read every inquiry, and make themselves admin.
--
-- Run AFTER schema.sql, in the Supabase SQL Editor. Safe to run more than once.
--
-- Rules after this migration:
--   * Visitors see only active, unexpired listings.
--   * Sellers create listings as themselves, and edit/delete only their own.
--   * New and edited listings cannot publish, verify or feature themselves,
--     pick a plan above the account's plan, or change their view count / expiry.
--   * Users read and edit only their own profile, and cannot change their own
--     role or plan.
--   * Anyone can send an inquiry, but only to the real owner of an active listing.
--     Only that seller (and admins) can read it.
--   * Admins (profiles.role = 'admin') can do everything.
--
-- To make someone an admin, run (as the project owner, in the SQL Editor):
--   UPDATE public.profiles SET role = 'admin' WHERE email = 'person@example.com';
-- ==============================================================================

-- -----------------------------------------------------------------------------
-- 0. HELPERS
-- -----------------------------------------------------------------------------

-- True when the logged-in user has role 'admin'. SECURITY DEFINER so it can read
-- profiles without being blocked by the profiles policies (avoids recursion).
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- True when the statement comes from a website visitor (anon/authenticated API
-- roles). False for the SQL Editor, cron jobs and SECURITY DEFINER functions,
-- which must keep full control (e.g. record_property_view updating views_count).
CREATE OR REPLACE FUNCTION public.is_api_request()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
    SELECT current_user IN ('anon', 'authenticated');
$$;

-- Listing lifetime per plan, in days. Single source of truth for the database.
-- NOTE: client has not yet confirmed 90/180/365 vs 45/150 - change here only.
CREATE OR REPLACE FUNCTION public.plan_duration_days(p_plan TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE p_plan
        WHEN 'Paid' THEN 180
        WHEN 'Premium' THEN 365
        ELSE 90
    END;
$$;

CREATE OR REPLACE FUNCTION public.plan_rank(p_plan TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE p_plan
        WHEN 'Premium' THEN 3
        WHEN 'Paid' THEN 2
        ELSE 1
    END;
$$;

-- Keep the existing expiry trigger, but read durations from plan_duration_days().
CREATE OR REPLACE FUNCTION public.handle_property_expiration_on_insert()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.expires_at IS NULL THEN
        NEW.expires_at := COALESCE(NEW.created_at, NOW())
            + make_interval(days => public.plan_duration_days(NEW.plan));
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. UNDO THE BLANKET GRANTS FROM fix_permissions.sql ON SENSITIVE FUNCTIONS
--    (Table access itself is controlled by the RLS policies below.)
-- -----------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.erase_expired_free_listings() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_property_expiration_on_insert() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. PROFILES
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow select profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow insert profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow update profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_admin" ON public.profiles;

CREATE POLICY "profiles_select_own_or_admin"
    ON public.profiles FOR SELECT
    USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "profiles_insert_own"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update_own_or_admin"
    ON public.profiles FOR UPDATE
    USING (id = auth.uid() OR public.is_admin())
    WITH CHECK (id = auth.uid() OR public.is_admin());

CREATE POLICY "profiles_delete_admin"
    ON public.profiles FOR DELETE
    USING (public.is_admin());

-- Users cannot give themselves a role, plan or different email.
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_api_request() OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        NEW.role := CASE WHEN NEW.role IN ('seller', 'buyer') THEN NEW.role ELSE 'seller' END;
        NEW.current_plan := 'Free';
        NEW.plan_selected_at := NOW();
    ELSE
        NEW.id := OLD.id;
        NEW.email := OLD.email;
        NEW.role := OLD.role;
        NEW.current_plan := OLD.current_plan;
        NEW.plan_selected_at := OLD.plan_selected_at;
        NEW.created_at := OLD.created_at;
        NEW.updated_at := NOW();
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_fields
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();

-- Sign-up: never trust role or plan sent from the browser.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    requested_role TEXT := NEW.raw_user_meta_data->>'role';
BEGIN
    INSERT INTO public.profiles (id, email, full_name, phone, role, agency_name, current_plan)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'phone', ''),
        CASE WHEN requested_role IN ('seller', 'buyer') THEN requested_role ELSE 'seller' END,
        COALESCE(NEW.raw_user_meta_data->>'agency_name', 'Independent Seller'),
        'Free'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. PROPERTIES
-- -----------------------------------------------------------------------------
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active and non-expired listings are publicly viewable" ON public.properties;
DROP POLICY IF EXISTS "Authenticated users can create listings" ON public.properties;
DROP POLICY IF EXISTS "Anyone can create listings" ON public.properties;
DROP POLICY IF EXISTS "Owners can update their own listings" ON public.properties;
DROP POLICY IF EXISTS "Owners can delete their own listings" ON public.properties;
DROP POLICY IF EXISTS "Anyone can read active properties" ON public.properties;
DROP POLICY IF EXISTS "Anyone can insert properties" ON public.properties;
DROP POLICY IF EXISTS "Anyone can update properties" ON public.properties;
DROP POLICY IF EXISTS "Anyone can delete properties" ON public.properties;
DROP POLICY IF EXISTS "properties_select_public_owner_admin" ON public.properties;
DROP POLICY IF EXISTS "properties_insert_own" ON public.properties;
DROP POLICY IF EXISTS "properties_update_owner_admin" ON public.properties;
DROP POLICY IF EXISTS "properties_delete_owner_admin" ON public.properties;

CREATE POLICY "properties_select_public_owner_admin"
    ON public.properties FOR SELECT
    USING (
        (status = 'active' AND expires_at > NOW())
        OR user_id = auth.uid()
        OR public.is_admin()
    );

CREATE POLICY "properties_insert_own"
    ON public.properties FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "properties_update_owner_admin"
    ON public.properties FOR UPDATE
    USING (user_id = auth.uid() OR public.is_admin())
    WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "properties_delete_owner_admin"
    ON public.properties FOR DELETE
    USING (user_id = auth.uid() OR public.is_admin());

-- Sellers cannot publish, verify or feature their own listings, choose a plan
-- above their account plan, or change view counts / expiry dates.
CREATE OR REPLACE FUNCTION public.protect_property_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    account_plan TEXT;
BEGIN
    IF NOT public.is_api_request() OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        SELECT current_plan INTO account_plan FROM public.profiles WHERE id = auth.uid();
        account_plan := COALESCE(account_plan, 'Free');

        IF public.plan_rank(NEW.plan) > public.plan_rank(account_plan) THEN
            RAISE EXCEPTION 'Your account is on the % plan, so this listing cannot use the % plan.', account_plan, NEW.plan
                USING ERRCODE = '42501';
        END IF;

        NEW.user_id := auth.uid();
        NEW.status := CASE WHEN NEW.status = 'draft' THEN 'draft' ELSE 'pending_review' END;
        NEW.verified := false;
        NEW.featured := false;
        NEW.views_count := 0;
        NEW.created_at := NOW();
        NEW.expires_at := NOW() + make_interval(days => public.plan_duration_days(NEW.plan));
    ELSE
        NEW.id := OLD.id;
        NEW.user_id := OLD.user_id;
        NEW.plan := OLD.plan;
        NEW.verified := OLD.verified;
        NEW.featured := OLD.featured;
        NEW.views_count := OLD.views_count;
        NEW.expires_at := OLD.expires_at;
        NEW.created_at := OLD.created_at;
        NEW.updated_at := NOW();

        -- Owners may mark a listing sold, take it down (draft) or resubmit it for
        -- review. Only an admin can make it active.
        IF NEW.status IS DISTINCT FROM OLD.status
           AND NEW.status NOT IN ('sold', 'draft', 'pending_review') THEN
            NEW.status := OLD.status;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_property_fields ON public.properties;
CREATE TRIGGER trg_protect_property_fields
    BEFORE INSERT OR UPDATE ON public.properties
    FOR EACH ROW EXECUTE FUNCTION public.protect_property_fields();

-- -----------------------------------------------------------------------------
-- 4. PROPERTY VIEWS (only written through record_property_view)
-- -----------------------------------------------------------------------------
ALTER TABLE public.property_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can record a view" ON public.property_views;
DROP POLICY IF EXISTS "Owners can view property analytics" ON public.property_views;
DROP POLICY IF EXISTS "Allow select views" ON public.property_views;
DROP POLICY IF EXISTS "Allow insert views" ON public.property_views;
DROP POLICY IF EXISTS "property_views_select_owner_admin" ON public.property_views;

CREATE POLICY "property_views_select_owner_admin"
    ON public.property_views FOR SELECT
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.properties p
            WHERE p.id = property_views.property_id
              AND p.user_id = auth.uid()
        )
    );

-- Counts a view only for live listings, and records the real viewer
-- (the p_viewer_id argument is kept for compatibility but ignored).
CREATE OR REPLACE FUNCTION public.record_property_view(
    p_property_id UUID,
    p_viewer_id UUID DEFAULT NULL,
    p_viewer_ip TEXT DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.properties
        WHERE id = p_property_id AND status = 'active' AND expires_at > NOW()
    ) THEN
        RETURN;
    END IF;

    INSERT INTO public.property_views (property_id, viewer_id, viewer_ip, user_agent)
    VALUES (p_property_id, auth.uid(), NULL, LEFT(p_user_agent, 300));

    UPDATE public.properties
    SET views_count = views_count + 1
    WHERE id = p_property_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_property_view(UUID, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_property_view(UUID, UUID, TEXT, TEXT) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. INQUIRIES
-- -----------------------------------------------------------------------------
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can submit an inquiry" ON public.inquiries;
DROP POLICY IF EXISTS "Sellers can view received inquiries" ON public.inquiries;
DROP POLICY IF EXISTS "Sellers can update received inquiries" ON public.inquiries;
DROP POLICY IF EXISTS "Allow select inquiries" ON public.inquiries;
DROP POLICY IF EXISTS "Allow insert inquiries" ON public.inquiries;
DROP POLICY IF EXISTS "Allow update inquiries" ON public.inquiries;
DROP POLICY IF EXISTS "inquiries_insert_to_listing_owner" ON public.inquiries;
DROP POLICY IF EXISTS "inquiries_select_seller_buyer_admin" ON public.inquiries;
DROP POLICY IF EXISTS "inquiries_update_seller_admin" ON public.inquiries;
DROP POLICY IF EXISTS "inquiries_delete_admin" ON public.inquiries;

-- Anyone (logged in or not) can send an inquiry, but only to the actual owner of
-- a live listing, only as themselves, and only as 'unread'.
CREATE POLICY "inquiries_insert_to_listing_owner"
    ON public.inquiries FOR INSERT
    WITH CHECK (
        status = 'unread'
        AND (buyer_id IS NULL OR buyer_id = auth.uid())
        AND EXISTS (
            SELECT 1 FROM public.properties p
            WHERE p.id = inquiries.property_id
              AND p.user_id = inquiries.seller_id
              AND p.status = 'active'
              AND p.expires_at > NOW()
        )
    );

CREATE POLICY "inquiries_select_seller_buyer_admin"
    ON public.inquiries FOR SELECT
    USING (seller_id = auth.uid() OR buyer_id = auth.uid() OR public.is_admin());

CREATE POLICY "inquiries_update_seller_admin"
    ON public.inquiries FOR UPDATE
    USING (seller_id = auth.uid() OR public.is_admin())
    WITH CHECK (seller_id = auth.uid() OR public.is_admin());

CREATE POLICY "inquiries_delete_admin"
    ON public.inquiries FOR DELETE
    USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. SELLER STATS VIEW - respect the caller's access rules
--    (views otherwise run with the owner's rights and expose everyone's stats)
-- -----------------------------------------------------------------------------
ALTER VIEW public.seller_dashboard_stats SET (security_invoker = true);
