-- ─────────────────────────────────────────────────────────────────────────────
-- Performance indexes for InAI hot paths (run manually in Supabase SQL editor).
-- All indexes use IF NOT EXISTS so this script is idempotent.
-- Targets the actual filter/order columns used by the admin/client/developer
-- dashboards and the API routes that serve them.
-- ─────────────────────────────────────────────────────────────────────────────

-- profiles ────────────────────────────────────────────────────────────────────
-- /api/admin/users (.eq("role")), /api/developer/clients (assigned_developer_id)
CREATE INDEX IF NOT EXISTS idx_profiles_role           ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_assigned_dev   ON profiles(assigned_developer_id) WHERE assigned_developer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_role_fullname  ON profiles(role, full_name);

-- leads ───────────────────────────────────────────────────────────────────────
-- /api/admin/dashboard count-by-status, /api/admin/activity recent
CREATE INDEX IF NOT EXISTS idx_leads_status            ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_created_desc      ON leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_status_created    ON leads(status, created_at DESC);

-- solutions ───────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_solutions_status        ON solutions(status) WHERE status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_solutions_created_desc  ON solutions(created_at DESC);

-- solution_stages ─────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_solution_stages_sol_id  ON solution_stages(solution_id);

-- solution_assignments ────────────────────────────────────────────────────────
-- /api/client/overview (client_id + status), /api/admin/dashboard active count,
-- /api/admin/activity recent assignments
CREATE INDEX IF NOT EXISTS idx_assign_client_id        ON solution_assignments(client_id);
CREATE INDEX IF NOT EXISTS idx_assign_status           ON solution_assignments(status);
CREATE INDEX IF NOT EXISTS idx_assign_client_status    ON solution_assignments(client_id, status);
CREATE INDEX IF NOT EXISTS idx_assign_created_desc     ON solution_assignments(created_at DESC);

-- invoices ────────────────────────────────────────────────────────────────────
-- Client billing list (client_id + status), admin activity (status IN paid/overdue)
CREATE INDEX IF NOT EXISTS idx_invoices_client_id      ON invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status         ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_client_status  ON invoices(client_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_created_desc   ON invoices(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_assignment_id  ON invoices(assignment_id) WHERE assignment_id IS NOT NULL;

-- notifications ───────────────────────────────────────────────────────────────
-- Dashboard notif feed (.eq client_id .eq is_read), admin activity recent
CREATE INDEX IF NOT EXISTS idx_notifications_client    ON notifications(client_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread    ON notifications(client_id, is_read) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS idx_notifications_created   ON notifications(created_at DESC);

-- projects ────────────────────────────────────────────────────────────────────
-- /api/client/overview (client_id), dashboard projects page
CREATE INDEX IF NOT EXISTS idx_projects_client_id      ON projects(client_id);
CREATE INDEX IF NOT EXISTS idx_projects_developer_id   ON projects(developer_id) WHERE developer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_projects_assignment_id  ON projects(assignment_id) WHERE assignment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_projects_stage          ON projects(stage);
CREATE INDEX IF NOT EXISTS idx_projects_created_desc   ON projects(created_at DESC);

-- discover_sessions / discover_messages ───────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_discover_sessions_user  ON discover_sessions(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_discover_sessions_lead  ON discover_sessions(lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_discover_sessions_created ON discover_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discover_messages_sess  ON discover_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_discover_messages_created ON discover_messages(session_id, created_at);

-- assistant_conversations / assistant_messages ────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_assistant_conv_user     ON assistant_conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_assistant_conv_created  ON assistant_conversations(created_at DESC);

-- support_messages ────────────────────────────────────────────────────────────
-- /api/dashboard/chat, /api/developer/chat (.eq client_id .order created_at)
-- + the unread filter used by /api/admin/activity (role='client', read_at IS NULL)
CREATE INDEX IF NOT EXISTS idx_support_msgs_client     ON support_messages(client_id, created_at);
CREATE INDEX IF NOT EXISTS idx_support_msgs_unread_cli ON support_messages(client_id) WHERE role = 'client' AND read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_support_msgs_created    ON support_messages(created_at DESC);

-- analytics_events ────────────────────────────────────────────────────────────
-- /api/admin/users analytics enrichment (user_id + created_at), user detail page
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_created ON analytics_events(user_id, created_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_analytics_events_created      ON analytics_events(created_at DESC);

-- client_tasks ────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_client_tasks_developer  ON client_tasks(developer_id) WHERE developer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_client_tasks_client     ON client_tasks(client_id) WHERE client_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_client_tasks_status     ON client_tasks(status);
CREATE INDEX IF NOT EXISTS idx_client_tasks_created    ON client_tasks(created_at DESC);

-- developer_tasks / admin_tasks ───────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_developer_tasks_dev     ON developer_tasks(developer_id);
CREATE INDEX IF NOT EXISTS idx_developer_tasks_status  ON developer_tasks(status);
CREATE INDEX IF NOT EXISTS idx_admin_tasks_status      ON admin_tasks(status);
CREATE INDEX IF NOT EXISTS idx_admin_tasks_created     ON admin_tasks(created_at DESC);

-- task_messages ───────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_task_messages_task      ON task_messages(task_id, created_at);

-- app_errors ──────────────────────────────────────────────────────────────────
-- /api/errors list (recent unresolved)
CREATE INDEX IF NOT EXISTS idx_app_errors_created      ON app_errors(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_errors_resolved     ON app_errors(resolved, created_at DESC);

-- referrals ───────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_referrals_referrer      ON referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_status        ON referrals(status);

-- token_logs ──────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_token_logs_user_created ON token_logs(user_id, created_at DESC);

-- crm / erp ───────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_crm_deals_stage         ON crm_deals(stage);
CREATE INDEX IF NOT EXISTS idx_crm_deals_created       ON crm_deals(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_created    ON crm_contacts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status           ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created          ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_active         ON products(active) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_products_created        ON products(created_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- Statistics: ANALYZE the tables we just indexed so the planner picks them up.
-- Safe and cheap (sample-based).
-- ─────────────────────────────────────────────────────────────────────────────
ANALYZE profiles, leads, solutions, solution_assignments, invoices,
        notifications, projects, support_messages, analytics_events,
        client_tasks, app_errors;
