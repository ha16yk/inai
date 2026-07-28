import { serializeJsonLd } from "@/lib/seo/json-ld";

/** Renders a JSON-LD block with the escaping described in lib/seo/json-ld.ts. */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
