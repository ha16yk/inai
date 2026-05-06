/**
 * Server-side notification helper.
 * Call from API routes (service role) to insert a notification for a client.
 */
import { createServerClient } from "@supabase/ssr";

export interface NotificationPayload {
  type: string;
  title: string;
  message: string;
  link?: string;
}

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function createNotification(
  clientId: string,
  payload: NotificationPayload,
): Promise<void> {
  const db = svc();
  await db.from("notifications").insert({
    client_id:  clientId,
    type:       payload.type,
    title:      payload.title,
    body:       payload.message,
    action_url: payload.link ?? null,
    is_read:    false,
  });
}
