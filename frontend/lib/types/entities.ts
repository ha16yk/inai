/**
 * Shared entity types used across admin, client, and developer panels.
 * These mirror the database schema and should be the single source of truth.
 */

export type BillingCycle = "monthly" | "annual" | "one_time";
export type AssignmentStatus = "active" | "paused" | "cancelled";
export type InvoiceStatus = "draft" | "sent" | "pending_review" | "paid" | "overdue" | "cancelled";
export type ProjectStage = "development" | "testing" | "client_review" | "live" | "maintenance";

export interface SolutionAssignment {
  id: string;
  solution_id: string;
  client_id: string;
  project_id: string | null;
  billing_cycle: BillingCycle;
  price_amd: number;
  status: AssignmentStatus;
  start_date: string;
  next_billing_date: string | null;
  notes: string | null;
  created_at: string;
  // Joined fields
  solution?: { id: string; title_en: string; slug: string; category: string };
  client?: { id: string; full_name: string; company_name: string | null; email?: string };
}

export interface Invoice {
  id: string;
  client_id: string;
  assignment_id: string | null;
  solution_name: string | null;
  period_start: string;
  period_end: string;
  due_date: string | null;
  total_amd: number;
  status: InvoiceStatus;
  pdf_url: string | null;
  created_at?: string;
}

export interface Project {
  id: string;
  client_id: string;
  assignment_id: string | null;
  developer_id: string | null;
  solution_name: string;
  stage: ProjectStage;
  stage_description: string | null;
  estimated_completion: string | null;
  deadline: string | null;
  created_at?: string;
  // Joined fields
  developer?: { id: string; full_name: string } | null;
  client?: { id: string; full_name: string; company_name: string | null } | null;
}

export interface AdminClientProfile {
  id: string;
  full_name: string;
  company_name: string | null;
  email?: string;
  role: "client";
}
