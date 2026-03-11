-- Align patients schema with UI model expectations
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS history TEXT[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS vitals JSONB DEFAULT '{}'::jsonb;

-- Backfill name from full_name
UPDATE public.patients
SET name = full_name
WHERE name IS NULL;
