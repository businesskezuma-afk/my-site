-- Optional plain text for Digital Goods. Existing rows remain NULL.
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS product_description text;
