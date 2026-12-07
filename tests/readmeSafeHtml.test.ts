import { describe, expect, test } from "bun:test";
import {
  renderSafeReadmeHtml,
  sanitizeGuideUrl,
} from "../src/core/readmeSafeHtml.ts";

describe("readmeSafeHtml", () => {
  test("危険な URL スキームおよびプロトコル相対 URL を遮断する", () => {
    expect(sanitizeGuideUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeGuideUrl("JaVaScRiPt:alert(1)")).toBeNull();
    expect(sanitizeGuideUrl("vbscript:msgbox(1)")).toBeNull();
    expect(
      sanitizeGuideUrl("data:text/html,<script>alert(1)</script>"),
    ).toBeNull();
    expect(sanitizeGuideUrl("//evil.example/x")).toBeNull();
    expect(sanitizeGuideUrl("../secret.md")).toBeNull();
    expect(sanitizeGuideUrl("https://ank.red")).toBe("https://ank.red");
    expect(sanitizeGuideUrl("#section-1")).toBe("#section-1");
  });

  test("生 HTML タグをエスケープし安全な Markdown 構造のみ出力する", () => {
    const html = renderSafeReadmeHtml(
      "# テスト\n\n<script>alert(1)</script>\n\n- [安全](https://ank.red)\n- [危険](javascript:alert(1))",
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('href="https://ank.red"');
    expect(html).toContain("nyl-blocked-link");
  });
});
