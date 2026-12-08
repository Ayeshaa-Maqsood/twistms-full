-- =============================================================================
-- 002: Free listings last 45 days (client correction list, item 11)
-- =============================================================================
-- Paid (180 days) and Premium (365 days) are unchanged.
--
-- Only NEW listings get the 45-day lifetime: expires_at is set when a listing
-- is saved, and the nightly purge deletes by each row's own expires_at.
-- Existing Free listings keep the expiry date they already have, so nothing
-- is removed early by running this file.
--
-- Run in the Supabase SQL Editor after 001. Safe to run more than once.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.plan_duration_days(p_plan TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE p_plan
        WHEN 'Paid' THEN 180
        WHEN 'Premium' THEN 365
        ELSE 45
    END;
$$;
