/**
 * Server-side activity log helper.
 * Records user-facing timeline events for the client dashboard.
 */
import { createServerClient } from "@supabase/ssr";

export interface ActivityPayload {
  clientId: string;
  actorId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function logActivity(payload: ActivityPayload): Promise<void> {
  const db = svc();
  await db.from("activity_log").insert({
    client_id:   payload.clientId,
    actor_id:    payload.actorId ?? null,
    action:      payload.action,
    entity_type: payload.entityType ?? null,
    entity_id:   payload.entityId ?? null,
    metadata:    payload.metadata ?? null,
  });
}
