<script lang="ts">
  /**
   * 管理画面の年賀状リアルタイムプレビューパネル（宛名面／管理者専用通信面）
   */

  import { getCardByYear } from "../core/cardArchive.ts";
  import { normalizePostalCodeDigits } from "../core/fictionalAddress.ts";
  import type {
    AdminRecipientEntry,
    YearGreetingPayload,
  } from "../core/types.ts";
  import type { PreviewSideMode } from "../states/adminState.svelte.ts";

  interface Props {
    recipient: AdminRecipientEntry | null;
    greeting: YearGreetingPayload | null;
    targetYear: number;
    side: PreviewSideMode;
    onSideChange: (nextSide: PreviewSideMode) => void;
  }

  let { recipient, greeting, targetYear, side, onSideChange }: Props = $props();

  const postalDigits = $derived.by(() => {
    const raw = recipient
      ? normalizePostalCodeDigits(recipient.postalCode)
      : "";
    return Array.from({ length: 7 }, (_, idx) => raw[idx] ?? "");
  });

  const activeCard = $derived(getCardByYear(greeting?.cardYear ?? targetYear));

  const displayName = $derived(
    recipient?.recipientName.trim() || "（宛名未入力）",
  );
  const displayHonorific = $derived(recipient?.honorific.trim() || "");
  const displayMessage = $derived(
    greeting?.message.trim() || "（この年の個別メッセージは未入力です）",
  );
  const displayLottery = $derived(
    greeting?.lotteryNumber.trim() || `A-${targetYear}-0000`,
  );
</script>

<section class="preview-panel" aria-label="年賀状リアルタイムプレビュー">
  <div class="preview-toolbar">
    <div class="preview-heading">
      <h2 class="preview-title">リアルタイムプレビュー</h2>
      <span class="preview-subtitle">100 : 148 はがき比率 / {targetYear}年</span
      >
    </div>

    <div class="preview-toggle" role="group" aria-label="プレビュー面の切替">
      <button
        type="button"
        class={side === "address" ? "small primary" : "small border"}
        aria-pressed={side === "address"}
        onclick={() => onSideChange("address")}
      >
        <i>mail</i>
        <span>宛名面</span>
      </button>
      <button
        type="button"
        class={side === "artwork" ? "small primary" : "small border"}
        aria-pressed={side === "artwork"}
        onclick={() => onSideChange("artwork")}
      >
        <i>image</i>
        <span>通信面確認（管理者プレビュー）</span>
      </button>
    </div>
  </div>

  <div class="postcard-stage">
    {#if side === "address"}
      <div class="postcard postcard-address" aria-label="宛名面プレビュー">
        <div class="address-top-bar">
          <div class="stamp-box" aria-hidden="true">
            <span class="stamp-top">年賀</span>
            <span class="stamp-year">{targetYear}</span>
            <span class="stamp-brand">NYL</span>
          </div>

          {#if recipient?.showAddress}
            <div
              class="postal-boxes"
              aria-label={`架空郵便番号 ${recipient.postalCode}`}
            >
              <div class="postal-group postal-major">
                {#each postalDigits.slice(0, 3) as digit, idx (idx)}
                  <span class="postal-cell">{digit}</span>
                {/each}
              </div>
              <span class="postal-dash" aria-hidden="true">-</span>
              <div class="postal-group postal-minor">
                {#each postalDigits.slice(3, 7) as digit, idx (idx)}
                  <span class="postal-cell">{digit}</span>
                {/each}
              </div>
            </div>
          {:else}
            <div class="postal-hidden-note">架空住所 非表示中</div>
          {/if}
        </div>

        <div class="address-body">
          {#if recipient}
            <div class="vertical-message" lang="ja">
              {displayMessage}
            </div>

            <div class="vertical-recipient" lang="ja">
              <span class="recipient-name">{displayName}</span>
              {#if displayHonorific}
                <span class="recipient-honorific">{displayHonorific}</span>
              {/if}
            </div>

            {#if recipient.showAddress}
              <div class="vertical-address" lang="ja">
                {recipient.addressVertical || "（架空住所未設定）"}
              </div>
            {/if}
          {:else}
            <div class="empty-preview-guide">
              左ペインから宛先を選択するか、新規宛先を追加してください。
            </div>
          {/if}
        </div>

        <div class="address-footer">
          <span class="lottery-badge">お年玉</span>
          <span class="lottery-code">{displayLottery}</span>
        </div>
      </div>
    {:else}
      <div class="postcard postcard-artwork" aria-label="通信面プレビュー">
        <div class="artwork-badge-row">
          <span class="artwork-admin-badge">管理者プレビュー（常時表示）</span>
          <span class="artwork-year-tag">{activeCard.year}年</span>
        </div>

        <div class="artwork-frame">
          <picture>
            {#if activeCard.avifUrl}
              <source srcset={activeCard.avifUrl} type="image/avif" />
            {/if}
            <img
              src={activeCard.imageUrl}
              alt={activeCard.title}
              class="artwork-image"
            />
          </picture>
        </div>

        <div class="artwork-meta">
          <p class="artwork-title">{activeCard.title}</p>
          <p class="artwork-desc">
            干支: {activeCard.zodiac} ／ {activeCard.licenseLabel}
          </p>
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  .preview-panel {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }

  .preview-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .preview-heading {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .preview-title {
    font-size: 1rem;
    font-weight: 700;
    margin: 0;
  }

  .preview-subtitle {
    font-size: 0.75rem;
    opacity: 0.75;
  }

  .preview-toggle {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .postcard-stage {
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 0.75rem;
    border-radius: 1rem;
    background: linear-gradient(145deg, #f3ece2 0%, #e7dfd2 100%);
    border: 1px solid rgba(120, 96, 74, 0.22);
  }

  .postcard {
    width: min(100%, 360px);
    aspect-ratio: 100 / 148;
    border-radius: 0.35rem;
    box-shadow:
      0 14px 32px rgba(42, 26, 16, 0.18),
      0 2px 6px rgba(42, 26, 16, 0.1);
    overflow: hidden;
    position: relative;
    display: flex;
    flex-direction: column;
    color: #231c18;
    background-color: #fbf7ef;
    background-image: radial-gradient(
      rgba(165, 134, 96, 0.08) 1px,
      transparent 0
    );
    background-size: 12px 12px;
  }

  .postcard-address {
    padding: 1rem 0.9rem 0.75rem;
    justify-content: space-between;
  }

  .address-top-bar {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem;
    flex: none;
  }

  .stamp-box {
    width: 3.1rem;
    height: 3.85rem;
    border: 1.5px solid #b91c1c;
    border-radius: 0.2rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 0.25rem 0.2rem;
    color: #b91c1c;
    background: rgba(185, 28, 28, 0.04);
    font-family: "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif;
    flex: none;
  }

  .stamp-top {
    font-size: 0.65rem;
    letter-spacing: 0.15em;
    font-weight: 700;
  }

  .stamp-year {
    font-size: 0.8rem;
    font-weight: 700;
  }

  .stamp-brand {
    font-size: 0.55rem;
    letter-spacing: 0.14em;
    opacity: 0.85;
  }

  .postal-boxes {
    display: flex;
    align-items: center;
    gap: 0.2rem;
    padding-top: 0.15rem;
  }

  .postal-group {
    display: flex;
    gap: 0.16rem;
  }

  .postal-cell {
    width: 1.3rem;
    height: 1.85rem;
    border: 1.5px solid #c62828;
    border-radius: 0.1rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 0.92rem;
    font-weight: 700;
    color: #231c18;
    background: rgba(255, 255, 255, 0.68);
  }

  .postal-minor .postal-cell {
    border-width: 1px;
  }

  .postal-dash {
    color: #c62828;
    font-weight: 700;
    font-size: 0.85rem;
  }

  .postal-hidden-note {
    font-size: 0.7rem;
    color: #7c6f64;
    border: 1px dashed rgba(124, 111, 100, 0.45);
    border-radius: 0.25rem;
    padding: 0.2rem 0.5rem;
    margin-top: 0.25rem;
  }

  .address-body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    align-items: stretch;
    gap: 0.45rem;
    padding: 0.9rem 0.35rem 0.65rem;
    font-family: "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif;
  }

  .vertical-message {
    writing-mode: vertical-rl;
    text-orientation: mixed;
    font-size: 0.72rem;
    line-height: 1.65;
    letter-spacing: 0.04em;
    color: #3a3029;
    white-space: pre-wrap;
    overflow: hidden;
    flex: 1;
    min-width: 0;
    padding-top: 1.4rem;
    border-inline-start: 1px dashed rgba(140, 118, 96, 0.24);
    padding-inline-start: 0.4rem;
  }

  .vertical-recipient {
    writing-mode: vertical-rl;
    text-orientation: mixed;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    font-size: 1.5rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    color: #1a1411;
    padding-inline: 0.3rem;
    flex: none;
    overflow: hidden;
  }

  .recipient-honorific {
    font-size: 1.15rem;
    font-weight: 500;
  }

  .vertical-address {
    writing-mode: vertical-rl;
    text-orientation: mixed;
    font-size: 0.85rem;
    line-height: 1.55;
    letter-spacing: 0.08em;
    color: #2c241e;
    flex: none;
    max-width: 3.8rem;
    overflow: hidden;
  }

  .empty-preview-guide {
    margin: auto;
    text-align: center;
    font-size: 0.85rem;
    color: #6b5f55;
    padding: 1rem;
    font-family: var(--font);
  }

  .address-footer {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding-top: 0.45rem;
    border-top: 1px solid rgba(185, 28, 28, 0.25);
  }

  .lottery-badge {
    font-size: 0.65rem;
    font-weight: 700;
    color: #b91c1c;
    border: 1px solid #b91c1c;
    border-radius: 0.2rem;
    padding: 0.05rem 0.35rem;
  }

  .lottery-code {
    font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 0.82rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    color: #2b211b;
  }

  .postcard-artwork {
    padding: 0.65rem;
    gap: 0.5rem;
    background: #1a1715;
    color: #faf5ef;
  }

  .artwork-badge-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
    flex: none;
  }

  .artwork-admin-badge {
    font-size: 0.68rem;
    font-weight: 700;
    background: #b91c1c;
    color: #fff;
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
  }

  .artwork-year-tag {
    font-size: 0.72rem;
    opacity: 0.85;
  }

  .artwork-frame {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 0.25rem;
    overflow: hidden;
    background: #26211e;
  }

  .artwork-frame picture {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .artwork-image {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  .artwork-meta {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
  }

  .artwork-title {
    margin: 0;
    font-size: 0.82rem;
    font-weight: 700;
  }

  .artwork-desc {
    margin: 0;
    font-size: 0.68rem;
    opacity: 0.78;
  }
</style>
