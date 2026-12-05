-- Run after database/supabase_detections_read.sql has created
-- public.current_user_is_admin().
-- True means the predicted label is correct; false means it is incorrect.

CREATE TABLE IF NOT EXISTS public.detection_reviews (
  detection_id text PRIMARY KEY,
  predicted_label text NOT NULL,
  is_correct boolean NOT NULL,
  reviewed_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS detection_reviews_reviewed_at_idx
ON public.detection_reviews (reviewed_at DESC);

ALTER TABLE public.detection_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.detection_reviews FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.detection_reviews TO authenticated;

DROP POLICY IF EXISTS detection_reviews_admin_read
ON public.detection_reviews;
CREATE POLICY detection_reviews_admin_read
ON public.detection_reviews
FOR SELECT
TO authenticated
USING (public.current_user_is_admin());

DROP POLICY IF EXISTS detection_reviews_admin_insert
ON public.detection_reviews;
CREATE POLICY detection_reviews_admin_insert
ON public.detection_reviews
FOR INSERT
TO authenticated
WITH CHECK (public.current_user_is_admin());

DROP POLICY IF EXISTS detection_reviews_admin_update
ON public.detection_reviews;
CREATE POLICY detection_reviews_admin_update
ON public.detection_reviews
FOR UPDATE
TO authenticated
USING (public.current_user_is_admin())
WITH CHECK (public.current_user_is_admin());
