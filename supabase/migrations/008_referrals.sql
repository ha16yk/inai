-- ============================================================
-- 008_referrals.sql
-- Referral tracking and reward system
-- ============================================================

CREATE TABLE referrals (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id        UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  referred_email     TEXT NOT NULL,
  referred_client_id UUID REFERENCES profiles(id),
  status             TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'signed_up', 'converted', 'rewarded')),
  reward_granted     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX referrals_referrer_email_idx ON referrals(referrer_id, referred_email);
CREATE INDEX referrals_referrer_idx ON referrals(referrer_id);

CREATE TRIGGER referrals_updated_at
  BEFORE UPDATE ON referrals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "referrals_client_own"
  ON referrals FOR SELECT
  USING (
    referrer_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "referrals_client_insert"
  ON referrals FOR INSERT
  WITH CHECK (referrer_id = auth.uid());

CREATE POLICY "referrals_admin_update"
  ON referrals FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));
