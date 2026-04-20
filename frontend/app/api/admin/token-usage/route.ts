/**
 * GET /api/admin/token-usage
 * Returns aggregated token metrics for the admin dashboard.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getTokenMetrics } from "@/lib/services/token-tracking.service";

export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const days = Math.min(90, parseInt(req.nextUrl.searchParams.get("days") ?? "30", 10));
  const metrics = await getTokenMetrics(days);
  return NextResponse.json(metrics);
}
