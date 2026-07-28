/**
 * JSON-LD serialisation that cannot break out of its own <script> tag.
 *
 * `JSON.stringify` escapes quotes but NOT `<`, so a value containing
 * `</script><script>...` closes the block early and executes — and the CSP
 * still allows 'unsafe-inline' for scripts. That was harmless while this data
 * came from a static file; it stopped being harmless the moment the content
 * became editable in the admin console.
 *
 * U+2028/U+2029 are escaped too: they are valid inside a JSON string but are
 * line terminators in JavaScript source, so an unescaped one is a syntax error.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
