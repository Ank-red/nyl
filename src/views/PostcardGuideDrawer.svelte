<script lang="ts">
  /**
   * 公開年賀状の案内・歴代アーカイブ一覧・安全化 README 表示ドロワー
   */

  import type { CardArchiveEntry } from "../core/types.ts";

  interface Props {
    open: boolean;
    selectedYear: number;
    currentCard: CardArchiveEntry;
    availableYears: readonly CardArchiveEntry[];
    isUnlocked: boolean;
    onSelectYear: (year: number) => void;
    onClose: () => void;
  }

  const {
    open,
    selectedYear,
    currentCard,
    availableYears,
    isUnlocked,
    onSelectYear,
    onClose,
  }: Props = $props();

  const appTitle =
    typeof __APP_TITLE__ === "string" ? __APP_TITLE__ : "ANKRED Nyl";
  const appVersion =
    typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.1.0";
  const appReadmeHtml =
    typeof __APP_README_HTML__ === "string" ? __APP_README_HTML__ : "";

  const downloadExt = $derived.by(() => {
    const cleanUrl = currentCard.downloadUrl.split(/[?#]/)[0] ?? "";
    const lastSegment = cleanUrl.split("/").pop() ?? "";
    const dotIndex = lastSegment.lastIndexOf(".");
    return dotIndex > 0 ? lastSegment.slice(dotIndex + 1).toLowerCase() : "svg";
  });
</script>

{#if open}
  <div class="nyl-drawer-layer">
    <button
      type="button"
      class="nyl-drawer-backdrop"
      aria-label="案内ドロワーを閉じる"
      onclick={onClose}
    ></button>

    <div
      class="nyl-drawer-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-drawer-title"
    >
      <header class="nyl-drawer-header">
        <div class="nyl-drawer-heading">
          <h2 id="guide-drawer-title">案内・歴代年賀状</h2>
          <span class="nyl-drawer-version">{appTitle} v{appVersion}</span>
        </div>
        <button
          type="button"
          class="nyl-drawer-close"
          aria-label="閉じる"
          onclick={onClose}
        >
          ✕
        </button>
      </header>

      <div class="nyl-drawer-content">
        <section class="nyl-section" aria-labelledby="section-current-card">
          <h3 id="section-current-card" class="nyl-section-title">
            表示中のハガキ（{currentCard.year} 年）
          </h3>
          <div class="nyl-card-meta">
            <p class="nyl-card-meta-title">{currentCard.title}</p>
            <p class="nyl-card-meta-sub">干支：{currentCard.zodiac}</p>
            <p class="nyl-card-meta-desc">{currentCard.description}</p>
            <p class="nyl-card-license">
              ライセンス：{currentCard.licenseLabel}
            </p>

            {#if isUnlocked}
              <a
                class="nyl-download-link"
                href={currentCard.downloadUrl}
                download={`ankred-nyl-${currentCard.year}.${downloadExt}`}
              >
                原本をダウンロード（{currentCard.year} 年）
              </a>
            {:else}
              <p class="nyl-sealed-note">
                {selectedYear} 年の通信面と原本ダウンロードは、元旦 0:00（JST）の解禁まで封印中です。
              </p>
            {/if}
          </div>
        </section>

        <section class="nyl-section" aria-labelledby="section-archive">
          <h3 id="section-archive" class="nyl-section-title">
            歴代年賀状アーカイブ（2018〜2027）
          </h3>
          <div class="nyl-year-chips">
            {#each availableYears as entry (entry.year)}
              <button
                type="button"
                class={[
                  "nyl-year-chip",
                  { active: entry.year === selectedYear },
                ]}
                aria-pressed={entry.year === selectedYear}
                onclick={() => onSelectYear(entry.year)}
              >
                <span
                  class="nyl-chip-swatch"
                  style:background-color={entry.themeColor}
                  aria-hidden="true"
                ></span>
                <span>{entry.year}</span>
              </button>
            {/each}
          </div>
        </section>

        {#if appReadmeHtml}
          <section class="nyl-section" aria-labelledby="section-readme">
            <h3 id="section-readme" class="nyl-section-title">
              使い方・このアプリについて
            </h3>
            <div class="nyl-readme">
              {@html appReadmeHtml}
            </div>
          </section>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .nyl-drawer-layer {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    justify-content: flex-end;
  }

  .nyl-drawer-backdrop {
    position: fixed;
    inset: 0;
    border: none;
    padding: 0;
    background: rgba(10, 7, 8, 0.68);
    backdrop-filter: blur(4px);
    cursor: pointer;
  }

  .nyl-drawer-panel {
    position: relative;
    z-index: 1;
    width: min(92vw, 430px);
    height: 100dvh;
    display: flex;
    flex-direction: column;
    background: linear-gradient(180deg, #1d1416 0%, #140e10 100%);
    color: #f5efe6;
    border-left: 1px solid rgba(212, 163, 83, 0.25);
    box-shadow: -20px 0 50px rgba(0, 0, 0, 0.55);
    animation: nyl-slide-in 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes nyl-slide-in {
    from {
      transform: translateX(100%);
    }
    to {
      transform: translateX(0);
    }
  }

  .nyl-drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 1rem 1.2rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }

  .nyl-drawer-heading {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 0;
  }

  .nyl-drawer-heading h2 {
    margin: 0;
    font-size: 1.02rem;
    font-weight: 700;
    color: #fef3c7;
  }

  .nyl-drawer-version {
    font-size: 0.72rem;
    color: rgba(245, 239, 230, 0.62);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }

  .nyl-drawer-close {
    width: 2.15rem;
    height: 2.15rem;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.05);
    color: #f5efe6;
    font-size: 0.95rem;
    cursor: pointer;
    flex-shrink: 0;
  }

  .nyl-drawer-close:hover {
    background: rgba(255, 255, 255, 0.14);
  }

  .nyl-drawer-close:focus-visible {
    outline: 2px solid #fcd34d;
    outline-offset: 2px;
  }

  .nyl-drawer-content {
    flex: 1;
    overflow-y: auto;
    padding: 1.15rem 1.2rem 2rem;
    display: flex;
    flex-direction: column;
    gap: 1.4rem;
  }

  .nyl-section {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .nyl-section-title {
    margin: 0;
    font-size: 0.82rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #fcd34d;
  }

  .nyl-card-meta {
    padding: 0.95rem 1rem;
    border-radius: 0.75rem;
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid rgba(255, 255, 255, 0.1);
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .nyl-card-meta-title {
    margin: 0;
    font-size: 0.96rem;
    font-weight: 700;
    color: #fffaf0;
  }

  .nyl-card-meta-sub {
    margin: 0;
    font-size: 0.78rem;
    color: rgba(252, 211, 77, 0.88);
  }

  .nyl-card-meta-desc {
    margin: 0;
    font-size: 0.82rem;
    line-height: 1.65;
    color: rgba(245, 239, 230, 0.82);
  }

  .nyl-card-license {
    margin: 0.15rem 0 0;
    font-size: 0.74rem;
    color: rgba(245, 239, 230, 0.65);
  }

  .nyl-download-link {
    margin-top: 0.5rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.58rem 0.95rem;
    border-radius: 0.55rem;
    background: #b91c1c;
    border: 1px solid rgba(252, 211, 77, 0.45);
    color: #fffaf0;
    text-decoration: none;
    font-size: 0.82rem;
    font-weight: 600;
  }

  .nyl-download-link:hover {
    background: #991b1b;
  }

  .nyl-download-link:focus-visible {
    outline: 2px solid #fcd34d;
    outline-offset: 2px;
  }

  .nyl-sealed-note {
    margin: 0.45rem 0 0;
    padding: 0.6rem 0.75rem;
    border-radius: 0.55rem;
    background: rgba(245, 158, 11, 0.11);
    border: 1px dashed rgba(245, 158, 11, 0.45);
    font-size: 0.78rem;
    line-height: 1.55;
    color: #fde68a;
  }

  .nyl-year-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.48rem;
  }

  .nyl-year-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.44rem 0.78rem;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.05);
    color: #f5efe6;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
    font-variant-numeric: tabular-nums;
  }

  .nyl-year-chip:hover {
    background: rgba(255, 255, 255, 0.12);
  }

  .nyl-year-chip.active {
    background: rgba(185, 28, 28, 0.45);
    border-color: #fcd34d;
    color: #fef3c7;
  }

  .nyl-year-chip:focus-visible {
    outline: 2px solid #fcd34d;
    outline-offset: 2px;
  }

  .nyl-chip-swatch {
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.4);
  }

  .nyl-readme {
    padding: 0.95rem 1rem;
    border-radius: 0.75rem;
    background: rgba(255, 255, 255, 0.035);
    border: 1px solid rgba(255, 255, 255, 0.08);
    font-size: 0.82rem;
    line-height: 1.72;
    color: rgba(245, 239, 230, 0.85);
    overflow-wrap: anywhere;
  }

  .nyl-readme :global(h1),
  .nyl-readme :global(h2),
  .nyl-readme :global(h3),
  .nyl-readme :global(h4) {
    margin: 1rem 0 0.45rem;
    color: #fef3c7;
    line-height: 1.4;
  }

  .nyl-readme :global(h1) {
    margin-top: 0;
    font-size: 1.02rem;
  }

  .nyl-readme :global(h2) {
    font-size: 0.92rem;
  }

  .nyl-readme :global(p) {
    margin: 0.45rem 0;
  }

  .nyl-readme :global(ul) {
    margin: 0.45rem 0;
    padding-left: 1.2rem;
  }

  .nyl-readme :global(li) {
    margin: 0.25rem 0;
  }

  .nyl-readme :global(code) {
    padding: 0.1rem 0.32rem;
    border-radius: 0.3rem;
    background: rgba(255, 255, 255, 0.1);
    color: #fde68a;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.78rem;
  }

  .nyl-readme :global(pre) {
    overflow-x: auto;
    padding: 0.65rem 0.75rem;
    border-radius: 0.5rem;
    background: rgba(0, 0, 0, 0.35);
  }

  .nyl-readme :global(pre code) {
    padding: 0;
    background: transparent;
  }

  .nyl-readme :global(a) {
    color: #fca5a5;
    text-decoration: underline;
  }

  .nyl-readme :global(img) {
    max-width: 100%;
    height: auto;
    border-radius: 0.5rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .nyl-drawer-panel {
      animation: none;
    }
  }
</style>
