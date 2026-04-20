export function GET() {
  const body = `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /dashboard/
Sitemap: ${process.env.NEXT_PUBLIC_SITE_URL ?? "https://inai.am"}/sitemap.xml`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain" },
  });
}
