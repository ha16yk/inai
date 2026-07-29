import { test, expect } from "@playwright/test";
import type { RealtimePostgresInsertPayload } from "@supabase/supabase-js";
import { anonClient, serviceClient, createUser, cleanupUsers, TEST_PASSWORD } from "./helpers";

/**
 * End-to-end realtime delivery. Publication membership and REPLICA IDENTITY
 * FULL are asserted at the schema level elsewhere; this proves the part that
 * was never exercised — a WAL record actually travels through the realtime
 * server, past RLS, over a websocket, into a subscribed client.
 *
 * The subscription filters on client_id, a NON-primary-key column, on
 * purpose: with default replica identity that filter can never match and the
 * channel goes quiet without erroring — the exact failure mode the baseline
 * migration documents.
 */

test.afterAll(cleanupUsers);

test("a notification INSERT reaches its owner over the websocket", async () => {
  const user = await createUser("client", "realtime");

  const client = anonClient();
  const { data: signIn, error: signInErr } = await client.auth.signInWithPassword({
    email: user.email,
    password: TEST_PASSWORD,
  });
  expect(signInErr, "user signs in").toBeNull();
  // RLS applies to realtime: the subscriber must present the user's JWT, not
  // the anon key, or the SELECT policy on notifications can never pass.
  await client.realtime.setAuth(signIn.session!.access_token);

  const received: RealtimePostgresInsertPayload<{ title: string; client_id: string }>[] = [];
  const channel = client.channel("e2e-notifications").on(
    "postgres_changes",
    {
      event: "INSERT",
      schema: "public",
      table: "notifications",
      filter: `client_id=eq.${user.id}`,
    },
    (payload: RealtimePostgresInsertPayload<{ title: string; client_id: string }>) => {
      received.push(payload);
    },
  );

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("subscribe timed out")), 15_000);
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        clearTimeout(timer);
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        clearTimeout(timer);
        reject(new Error(`channel status: ${status}`));
      }
    });
  });

  const title = `e2e realtime ${Date.now()}`;
  const { error: insertErr } = await serviceClient()
    .from("notifications")
    .insert({ client_id: user.id, title, type: "general" });
  expect(insertErr, "service-role insert").toBeNull();

  await expect
    .poll(() => received.length, { message: "INSERT event arrives", timeout: 15_000 })
    .toBeGreaterThan(0);
  expect(received[0].new.title).toBe(title);
  expect(received[0].new.client_id).toBe(user.id);

  await client.removeChannel(channel);
});
