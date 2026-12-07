/**
 * ルート README.md をアプリ内ガイド表示向けに安全 HTML 化する純粋ヘルパー
 *
 * 生 HTML タグの完全エスケープおよび危険 URL スキームの遮断を行う。
 */

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * 危険スキーム（javascript / vbscript / data / file / blob / プロトコル相対 //）を遮断する
 */
export function sanitizeGuideUrl(rawUrl: string): string | null {
  const cleaned = rawUrl.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!cleaned) return null;
  if (cleaned.startsWith("//") || cleaned.includes("\\")) return null;
  if (cleaned.startsWith("#")) return cleaned;

  const compact = cleaned.replace(/\s+/g, "").toLowerCase();
  if (
    compact.startsWith("javascript:") ||
    compact.startsWith("vbscript:") ||
    compact.startsWith("data:") ||
    compact.startsWith("file:") ||
    compact.startsWith("blob:")
  ) {
    return null;
  }

  if (compact.startsWith("https://") || compact.startsWith("http://")) {
    return cleaned;
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(compact)) {
    return null;
  }

  if (cleaned.split("/").includes("..")) {
    return null;
  }

  return cleaned;
}

function renderInline(raw: string): string {
  const tokens: string[] = [];
  const stash = (html: string): string => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000T${idx}\u0000`;
  };

  let s = raw
    .replace(/\u0000/g, "")
    .replace(/`([^`\n]+)`/g, (_m, code: string) =>
      stash(`<code>${escapeHtml(code)}</code>`),
    );

  // 画像は案内ドロワー内では安全な代替キャプション（または外部 HTTPS のみ）として表示
  s = s.replace(
    /!\[([^\]]*)\]\(([^)\s]+)\)/g,
    (_m, alt: string, src: string) => {
      const safe = sanitizeGuideUrl(src);
      if (
        !safe ||
        (!safe.startsWith("https://") &&
          !safe.startsWith("http://") &&
          !safe.startsWith("/"))
      ) {
        return stash(
          `<span class="nyl-guide-caption">${escapeHtml(alt)}</span>`,
        );
      }
      return stash(
        `<img src="${escapeHtml(safe)}" alt="${escapeHtml(alt)}" loading="lazy" />`,
      );
    },
  );

  s = s.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_m, label: string, href: string) => {
      const safe = sanitizeGuideUrl(href);
      if (!safe) {
        return stash(
          `<span class="nyl-blocked-link">${escapeHtml(label)}</span>`,
        );
      }
      const isExternal =
        safe.startsWith("https://") || safe.startsWith("http://");
      const attrs = isExternal
        ? ' target="_blank" rel="noopener noreferrer"'
        : "";
      return stash(
        `<a href="${escapeHtml(safe)}"${attrs}>${escapeHtml(label)}</a>`,
      );
    },
  );

  s = escapeHtml(s);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  for (let pass = 0; pass < 4 && s.includes("\u0000T"); pass++) {
    s = s.replace(/\u0000T(\d+)\u0000/g, (_m, idx: string) => {
      return tokens[Number(idx)] ?? "";
    });
  }
  return s;
}

/**
 * Markdown 本文を XSS 無害化済み HTML へ変換する
 */
export function renderSafeReadmeHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inList = false;
  let inFence = false;
  let fenceMarker = "";
  let codeLines: string[] = [];

  const closeList = (): void => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceMatch = /^(`{3,})(.*)$/.exec(trimmed);
    if (fenceMatch) {
      if (!inFence) {
        closeList();
        inFence = true;
        fenceMarker = fenceMatch[1] ?? "```";
        codeLines = [];
        continue;
      }
      if (trimmed.startsWith(fenceMarker) && trimmed.replace(/`/g, "") === "") {
        out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inFence = false;
        fenceMarker = "";
        codeLines = [];
        continue;
      }
    }

    if (inFence) {
      codeLines.push(line);
      continue;
    }

    if (!trimmed) {
      closeList();
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch?.[1] && headingMatch[2]) {
      closeList();
      const level = headingMatch[1].length;
      out.push(`<h${level}>${renderInline(headingMatch[2])}</h${level}>`);
      continue;
    }

    const listMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (listMatch?.[1]) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${renderInline(listMatch[1])}</li>`);
      continue;
    }

    closeList();
    out.push(`<p>${renderInline(trimmed)}</p>`);
  }

  closeList();
  if (inFence) {
    out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }

  return out.join("\n");
}
