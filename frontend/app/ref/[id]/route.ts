import { NextResponse, type NextRequest } from "next/server";

/**
 * Referral landing. Sets the attribution cookie on the redirect response.
 * Doing this in a Server Component page throws in the App Router, so the
 * link never stored the code and the visit 500'd.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  const response = NextResponse.redirect(url);
  if (id) {
    response.cookies.set("inai_ref", id, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      httpOnly: false,
      sameSite: "lax",
    });
  }
  return response;
}
