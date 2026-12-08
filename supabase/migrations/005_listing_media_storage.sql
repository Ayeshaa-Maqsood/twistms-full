-- =============================================================================
-- 005: Supabase Storage bucket for listing photos and videos
-- =============================================================================
-- Before this, photos were saved as compressed text inside each listing row and
-- videos were never uploaded (only a placeholder file name was saved).
--
-- Bucket "listing-media" (public read, so listing pages can show the files):
--   <user id>/<upload batch id>/<file>
-- * Signed-in users can upload only into their own <user id>/ folder.
-- * Users can delete only their own files; admins can delete any.
-- * Max 50 MB per file (Supabase Free plan's global limit; raise both together
--   on a paid plan) and only image/video types.
--
-- Run in the Supabase SQL Editor after 001-004. Safe to run more than once.
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'listing-media',
    'listing-media',
    true,
    52428800, -- 50 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "listing_media_public_read" ON storage.objects;
DROP POLICY IF EXISTS "listing_media_upload_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "listing_media_update_own_or_admin" ON storage.objects;
DROP POLICY IF EXISTS "listing_media_delete_own_or_admin" ON storage.objects;

CREATE POLICY "listing_media_public_read"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'listing-media');

CREATE POLICY "listing_media_upload_own_folder"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'listing-media'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "listing_media_update_own_or_admin"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'listing-media'
        AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
    );

CREATE POLICY "listing_media_delete_own_or_admin"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'listing-media'
        AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
    );
