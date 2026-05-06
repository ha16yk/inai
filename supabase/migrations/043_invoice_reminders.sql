-- 043_invoice_reminders.sql
-- Reminder tracking columns + invoice status extension

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS reminder_3_sent   BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reminder_7_sent   BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reminder_14_sent  BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_reminder_at  TIMESTAMPTZ;

-- Extend status check to include 'pending_review' and 'cancelled' if not present
ALTER TABLE invoices
  DROP CONSTRAINT IF EXISTS invoices_status_check;

ALTER TABLE invoices
  ADD CONSTRAINT invoices_status_check
  CHECK (status IN ('draft','sent','pending_review','paid','overdue','cancelled'));
