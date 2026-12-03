-- ============================================================
-- ECIL Runners: BIB Expo Desk & Simultaneous Collection Setup
-- Run this once in Supabase Dashboard -> SQL Editor
-- ============================================================

CREATE TABLE IF NOT EXISTS public.bib_expo_runners (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    bib_number TEXT UNIQUE NOT NULL,
    regn_ref TEXT,
    registration_date TEXT,
    first_name TEXT,
    last_name TEXT,
    full_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    gender TEXT,
    dob TEXT,
    race TEXT NOT NULL DEFAULT '5K FUN RUN',
    bib_name TEXT,
    tshirt_size TEXT,
    blood_group TEXT,
    emergency_contact_name TEXT,
    emergency_phone TEXT,
    running_group TEXT,
    total_paid TEXT,
    discount_amount TEXT,
    coupon_code TEXT,
    bib_collected BOOLEAN NOT NULL DEFAULT FALSE,
    bib_collected_at TIMESTAMPTZ,
    bib_collected_by TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Indexes for fast search & lookups
CREATE INDEX IF NOT EXISTS idx_bib_expo_bib_number ON public.bib_expo_runners (bib_number);
CREATE INDEX IF NOT EXISTS idx_bib_expo_phone ON public.bib_expo_runners (phone);
CREATE INDEX IF NOT EXISTS idx_bib_expo_race ON public.bib_expo_runners (race);
CREATE INDEX IF NOT EXISTS idx_bib_expo_collected ON public.bib_expo_runners (bib_collected);

-- Enable Row Level Security (protects runner PII from public unauthenticated scraping)
ALTER TABLE public.bib_expo_runners ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if re-running script
DROP POLICY IF EXISTS "Admins full access to bib_expo_runners" ON public.bib_expo_runners;

-- Grant access strictly to authenticated Admins & Volunteers (marked is_admin in profiles)
CREATE POLICY "Admins full access to bib_expo_runners"
ON public.bib_expo_runners
FOR ALL
TO authenticated
USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN ('veer.pavan@gmail.com', 'sreedivya1901@gmail.com')
    OR EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND (is_admin = true OR super_admin = true)
    )
)
WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN ('veer.pavan@gmail.com', 'sreedivya1901@gmail.com')
    OR EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND (is_admin = true OR super_admin = true)
    )
);

GRANT ALL ON public.bib_expo_runners TO authenticated;
GRANT ALL ON public.bib_expo_runners TO service_role;

-- Enable Real-Time synchronization across all volunteer counters simultaneously
ALTER TABLE public.bib_expo_runners REPLICA IDENTITY FULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'bib_expo_runners'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.bib_expo_runners;
    END IF;
END $$;
