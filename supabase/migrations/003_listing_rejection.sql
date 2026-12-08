-- =============================================================================
-- 003: Admins can reject a listing with a reason; sellers can fix and resubmit
-- =============================================================================
-- * Adds 'rejected' to the allowed listing statuses (the admin screen already
--   used it, but the database refused it).
-- * Adds rejection_reason (shown to the seller) and reviewed_at.
-- * Sellers can't set or clear a rejection themselves. Saving changes to a
--   rejected listing sends it back to review and clears the old reason.
--
-- Run in the Supabase SQL Editor after 001 and 002. Safe to run more than once.
-- =============================================================================

ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_status_check;
ALTER TABLE public.properties ADD CONSTRAINT properties_status_check
    CHECK (status IN ('active', 'pending_review', 'rejected', 'expired', 'sold', 'draft'));

ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- Same rules as 001, plus rejection handling for sellers.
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
        -- Admin decisions are timestamped
        IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status
           AND NEW.status IN ('active', 'rejected') THEN
            NEW.reviewed_at := NOW();
        END IF;
        IF NEW.status = 'active' THEN
            NEW.rejection_reason := NULL;
        END IF;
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
        NEW.rejection_reason := NULL;
        NEW.reviewed_at := NULL;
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
        NEW.reviewed_at := OLD.reviewed_at;
        NEW.rejection_reason := OLD.rejection_reason;
        NEW.updated_at := NOW();

        -- Owners may mark a listing sold, take it down (draft) or resubmit it
        -- for review. Only an admin can make it active or reject it.
        IF NEW.status IS DISTINCT FROM OLD.status
           AND NEW.status NOT IN ('sold', 'draft', 'pending_review') THEN
            NEW.status := OLD.status;
        END IF;

        -- Editing a rejected listing resubmits it for review
        IF OLD.status = 'rejected' AND NEW.status IN ('rejected', 'pending_review') THEN
            NEW.status := 'pending_review';
            NEW.rejection_reason := NULL;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
