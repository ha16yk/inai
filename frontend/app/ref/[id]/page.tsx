import { redirect } from "next/navigation";
import { cookies } from "next/headers";

interface Props {
  params: Promise<{ id: string }>;
}

/**
 * Referral landing page — stores the referral code in a cookie then
 * redirects to the home page. The cookie is read at sign-up to credit the referrer.
 */
export default async function ReferralPage({ params }: Props) {
  const { id } = await params;

  if (id) {
    const cookieStore = await cookies();
    cookieStore.set("inai_ref", id, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      httpOnly: false,
      sameSite: "lax",
    });
  }

  redirect("/");
}
