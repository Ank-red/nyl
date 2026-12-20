import { describe, expect, test } from "bun:test";
import {
  renderSafeReadmeHtml,
  sanitizeGuideImageUrl,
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
    expect(
      sanitizeGuideUrl("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="),
    ).toBeNull();
    expect(sanitizeGuideUrl("//evil.example/x")).toBeNull();
    expect(sanitizeGuideUrl("../secret.md")).toBeNull();
    expect(sanitizeGuideUrl("https://ank.red")).toBe("https://ank.red");
    expect(sanitizeGuideUrl("#section-1")).toBe("#section-1");
  });

  test("sanitizeGuideImageUrl は厳格な base64 SVG データ URI のみ追加許可する", () => {
    const safeSvg = "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=";
    expect(sanitizeGuideImageUrl(safeSvg)).toBe(safeSvg);
    expect(
      sanitizeGuideImageUrl("data:text/html,<script>alert(1)</script>"),
    ).toBeNull();
    expect(
      sanitizeGuideImageUrl("data:image/svg+xml,<svg onload=alert(1)></svg>"),
    ).toBeNull();
    expect(
      sanitizeGuideImageUrl('data:image/svg+xml;base64,PHN2Zw=="onerror=1'),
    ).toBeNull();
    expect(
      sanitizeGuideImageUrl("data:image/svg+xml;base64,abc\n123"),
    ).toBeNull();
  });

  test("生 HTML タグをエスケープし安全な Markdown 構造のみ出力する", () => {
    const html = renderSafeReadmeHtml(
      "# テスト\n\n<script>alert(1)</script>\n\n- [安全](https://ank.red)\n- [危険](javascript:alert(1))",
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('href="https://ank.red"');
    expect(html).toContain("readme-blocked-link");
  });

  test("base64 SVG 画像を許可し、危険な data URI 画像を遮断する", () => {
    const safeSvg = "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=";
    const html = renderSafeReadmeHtml(
      [
        `![概要図](${safeSvg})`,
        "![HTML偽装](data:text/html,<script>alert(1)</script>)",
        "![非base64SVG](data:image/svg+xml,<svg></svg>)",
        "![不正文字](data:image/svg+xml;base64,abc!def)",
        `![<script>x</script>](${safeSvg})`,
        "```md",
        `![フェンス内](${safeSvg})`,
        "```",
        `\`![インラインコード内](${safeSvg})\``,
      ].join("\n\n"),
    );

    expect(html).toContain(
      `<img src="${safeSvg}" alt="概要図" loading="lazy" />`,
    );
    expect(html).toContain(
      `<img src="${safeSvg}" alt="&lt;script&gt;x&lt;/script&gt;" loading="lazy" />`,
    );
    expect(html).toContain(
      '<span class="readme-blocked-image">HTML偽装</span>',
    );
    expect(html).toContain(
      '<span class="readme-blocked-image">非base64SVG</span>',
    );
    expect(html).toContain(
      '<span class="readme-blocked-image">不正文字</span>',
    );
    expect(html).not.toContain("data:text/html");
    expect(html).not.toContain("nyl-inline-svg.invalid");
    expect(html).toContain(`<code>![インラインコード内](${safeSvg})</code>`);
  });

  test("インラインコードを含むリンクラベルとリポジトリ相対リンクを安全に展開する", () => {
    const html = renderSafeReadmeHtml(
      [
        "詳細は [`LICENSE`](./LICENSE) および [`<script>`](https://ank.red) を参照（\u0000T0\u0000偽装テスト）。",
        "[開発ガイド](./README/DEVELOPMENT.md)",
        "[規約](./README/CODING_STANDARDS.md)",
      ].join("\n\n"),
    );
    expect(html).toContain(
      '<a href="https://github.com/Ank-red/nyl/blob/prime/LICENSE" target="_blank" rel="noopener noreferrer"><code>LICENSE</code></a>',
    );
    expect(html).toContain(
      '<a href="https://github.com/Ank-red/nyl/blob/prime/README/DEVELOPMENT.md" target="_blank" rel="noopener noreferrer">開発ガイド</a>',
    );
    expect(html).toContain(
      '<a href="https://github.com/Ank-red/nyl/blob/prime/README/CODING_STANDARDS.md" target="_blank" rel="noopener noreferrer">規約</a>',
    );
    expect(html).toContain(
      '<a href="https://ank.red" target="_blank" rel="noopener noreferrer"><code>&lt;script&gt;</code></a>',
    );
    expect(html).not.toContain("\u0000");
    expect(html).not.toContain(">T0<");
    expect(html).not.toContain("<script>");
  });
});
