import { buildDocumentPrintHtml } from "./print";

test("builds a paginated print page and escapes the document title", () => {
  const html = buildDocumentPrintHtml("Notes <script>alert(1)</script>", "<p>Document content</p>");

  expect(html).toContain("<main><h1>Notes &lt;script&gt;alert(1)&lt;/script&gt;</h1><p>Document content</p></main>");
  expect(html).toContain("@page { margin: 20mm; }");
  expect(html).toContain("break-inside: avoid");
  expect(html).not.toContain("max-height");
  expect(html).not.toContain("position: fixed");
});
