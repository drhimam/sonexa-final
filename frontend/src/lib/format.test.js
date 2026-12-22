import { markdownToText } from "./format";

test("converts common Markdown formatting to readable plain text", () => {
  const markdown = [
    "## Notes",
    "",
    "- **Ready** with `code` and [docs](https://example.com)",
    "",
    "> _Quoted text_",
    "",
    "```js",
    "const value = 1;",
    "```",
    "",
    "| Name | Status |",
    "| --- | --- |",
    "| Audio | Saved |",
  ].join("\n");

  const text = markdownToText(markdown);

  expect(text).toContain("Notes");
  expect(text).toContain("- Ready with code and docs (https://example.com)");
  expect(text).toContain("Quoted text");
  expect(text).toContain("const value = 1;");
  expect(text).toContain("Audio  Saved");
  expect(text).not.toMatch(/[#*_`>|]/);
});
