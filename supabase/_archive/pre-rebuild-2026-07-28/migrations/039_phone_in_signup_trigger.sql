-- Migration 039: Capture phone number from signup metadata
-- Updates the handle_new_user trigger to save phone from raw_user_meta_data.
-- This means phone passed in supabase.auth.signUp({ options: { data: { phone } } })
-- is automatically saved to profiles.phone on account creation.

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone TEXT;
BEGIN
  v_phone := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '');

  INSERT INTO profiles (id, full_name, phone, referral_code)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    v_phone,
    upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), profiles.full_name),
    phone     = COALESCE(EXCLUDED.phone, profiles.phone);

  RETURN NEW;
END;
$$;
