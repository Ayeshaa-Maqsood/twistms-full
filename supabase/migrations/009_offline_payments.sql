-- =============================================================================
-- 009: Paid plans paid offline (bank transfer, Zelle, check)
--
-- There is no card payment provider. Instead:
--   * A seller may pick a Paid or Premium plan for a listing. The listing is
--     saved with payment_status = 'awaiting' and the plan's price.
--   * The seller pays outside the site and can add a payment reference
--     (transfer confirmation number, check number...).
--   * An admin marks the payment 'received' (or 'waived'). Only then can the
--     listing be approved, and its paid period starts from that moment.
--
-- Free listings (and any plan already covered by the account's plan) have
-- payment_status = 'not_required' and work exactly as before.
--
-- Replaces protect_property_fields() from 003 (all of 003's rules are kept).
-- Safe to run more than once. Run after 001-008.
-- =============================================================================

ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'not_required';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS payment_amount NUMERIC(10,2);
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS payment_reference TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS payment_note TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS payment_submitted_at TIMESTAMPTZ;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS payment_confirmed_at TIMESTAMPTZ;

ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_payment_status_check;
ALTER TABLE public.properties ADD CONSTRAINT properties_payment_status_check
    CHECK (payment_status IN ('not_required', 'awaiting', 'received', 'waived'));

ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_payment_text_length;
ALTER TABLE public.properties ADD CONSTRAINT properties_payment_text_length
    CHECK (
        COALESCE(length(payment_method), 0) <= 40
        AND COALESCE(length(payment_reference), 0) <= 120
        AND COALESCE(length(payment_note), 0) <= 1000
    );

-- Admins look for listings waiting on payment
CREATE INDEX IF NOT EXISTS idx_properties_payment_awaiting
    ON public.properties (created_at DESC) WHERE payment_status = 'awaiting';

-- Price of each plan in US dollars. Keep in step with src/config/listingRules.js.
CREATE OR REPLACE FUNCTION public.plan_price(p_plan TEXT)
RETURNS NUMERIC
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE p_plan
        WHEN 'Premium' THEN 129
        WHEN 'Paid' THEN 49
        ELSE 0
    END::NUMERIC;
$$;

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
        IF TG_OP = 'UPDATE' THEN
            -- Admin decisions are timestamped
            IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('active', 'rejected') THEN
                NEW.reviewed_at := NOW();
            END IF;

            -- Payment confirmed (or waived): the paid period starts now
            IF OLD.payment_status = 'awaiting' AND NEW.payment_status IN ('received', 'waived') THEN
                NEW.payment_confirmed_at := NOW();
                NEW.expires_at := NOW() + make_interval(days => public.plan_duration_days(NEW.plan));
            END IF;

            -- A paid listing can't go live before its payment is confirmed
            IF NEW.status = 'active' AND OLD.status IS DISTINCT FROM 'active'
               AND NEW.payment_status = 'awaiting' THEN
                RAISE EXCEPTION 'Confirm (or waive) the payment for this listing before approving it.'
                    USING ERRCODE = 'P0001';
            END IF;
        END IF;
        IF NEW.status = 'active' THEN
            NEW.rejection_reason := NULL;
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        SELECT current_plan INTO account_plan FROM public.profiles WHERE id = auth.uid();
        account_plan := COALESCE(account_plan, 'Free');

        -- A plan above the account's plan must be paid for (offline)
        IF public.plan_rank(NEW.plan) > public.plan_rank(account_plan) THEN
            NEW.payment_status := 'awaiting';
            NEW.payment_amount := public.plan_price(NEW.plan);
            NEW.payment_submitted_at := CASE WHEN NULLIF(trim(NEW.payment_reference), '') IS NOT NULL THEN NOW() END;
        ELSE
            NEW.payment_status := 'not_required';
            NEW.payment_amount := NULL;
            NEW.payment_method := NULL;
            NEW.payment_reference := NULL;
            NEW.payment_note := NULL;
            NEW.payment_submitted_at := NULL;
        END IF;
        NEW.payment_confirmed_at := NULL;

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

        -- Payment: only an admin confirms it. While it is awaited, the owner
        -- may add or correct how and when they paid.
        NEW.payment_status := OLD.payment_status;
        NEW.payment_amount := OLD.payment_amount;
        NEW.payment_confirmed_at := OLD.payment_confirmed_at;
        IF OLD.payment_status = 'awaiting' THEN
            IF NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
               OR NEW.payment_method IS DISTINCT FROM OLD.payment_method THEN
                NEW.payment_submitted_at := NOW();
            ELSE
                NEW.payment_submitted_at := OLD.payment_submitted_at;
            END IF;
        ELSE
            NEW.payment_method := OLD.payment_method;
            NEW.payment_reference := OLD.payment_reference;
            NEW.payment_note := OLD.payment_note;
            NEW.payment_submitted_at := OLD.payment_submitted_at;
        END IF;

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
