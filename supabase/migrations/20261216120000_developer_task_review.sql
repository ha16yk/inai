-- Developer personal tasks have a "Send for Review" step in the console.
-- The previous CHECK only allowed todo | in_progress | done, so the API
-- dropped the status and the column reverted on reload.

ALTER TABLE public.developer_tasks DROP CONSTRAINT IF EXISTS developer_tasks_status_check;
ALTER TABLE public.developer_tasks
  ADD CONSTRAINT developer_tasks_status_check
  CHECK (status IN ('todo', 'in_progress', 'review', 'done'));
