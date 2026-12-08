-- =============================================================================
-- 008: Buyer accounts
--
-- Buyers sign up with role 'buyer' (already allowed by 001). They can save
-- properties, message sellers and see the messages they sent (001 already
-- lets a user read inquiries where buyer_id is them).
--
-- This file adds one thing: when a buyer posts their first listing, their
-- account becomes a seller account automatically, so the seller dashboard
-- and its tools work for them. Nobody can turn themselves into an admin this
-- way; only 'buyer' -> 'seller' happens.
--
-- Safe to run more than once. Run after 001-007.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.promote_buyer_on_first_listing()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Runs as the function owner, so the profile-protection trigger
    -- (is_api_request() = false here) lets the role change through.
    UPDATE public.profiles
    SET role = 'seller'
    WHERE id = NEW.user_id
      AND role = 'buyer';
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.promote_buyer_on_first_listing() FROM PUBLIC;

DROP TRIGGER IF EXISTS promote_buyer_on_first_listing ON public.properties;
CREATE TRIGGER promote_buyer_on_first_listing
    AFTER INSERT ON public.properties
    FOR EACH ROW
    EXECUTE FUNCTION public.promote_buyer_on_first_listing();

-- Buyers look up "messages I sent" by buyer_id
CREATE INDEX IF NOT EXISTS idx_inquiries_buyer_id ON public.inquiries(buyer_id);
