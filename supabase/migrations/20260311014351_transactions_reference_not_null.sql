-- Backfill missing transaction references
UPDATE public.transactions
SET reference = 'TXN-' || replace(gen_random_uuid()::text, '-', '')
WHERE reference IS NULL OR reference = '';

-- Enforce reference presence
ALTER TABLE public.transactions
ALTER COLUMN reference SET NOT NULL;
