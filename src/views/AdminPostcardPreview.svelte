<script lang="ts">
  /** 管理画面の年賀状リアルタイムプレビューパネル（宛名面／管理者専用通信面） */

  import { fetchAuthorizedCardBlob } from "../core/adminVaultClient.ts";
  import { getCardByYear } from "../core/cardArchive.ts";
  import { normalizePostalCodeDigits } from "../core/fictionalAddress.ts";
  import { getNewYearUnlockTimestampMs } from "../core/publicCardLogic.ts";
  import { CURRENT_NEW_YEAR } from "../core/types.ts";
  import type {
    AdminRecipientEntry,
    YearGreetingPayload,
  } from "../core/types.ts";
  import type { PreviewSideMode } from "../states/adminState.svelte.ts";

  const MIN_PREVIEW_TOKEN_LENGTH = 16;
  const PREVIEW_FETCH_DEBOUNCE_MS = 250;

  type ArtworkPreviewState =
    | { kind: "direct" }
    | { kind: "needs_token" }
    | { kind: "loading" }
    | { kind: "ready"; blobUrl: string }
    | { kind: "error"; message: string };

  interface Props {
    recipient: AdminRecipientEntry | null;
    greeting: YearGreetingPayload | null;
    targetYear: number;
    side: PreviewSideMode;
    adminToken?: string;
    apiBaseUrl?: string;
    onSideChange: (nextSide: PreviewSideMode) => void;
  }

  let {
    recipient,
    greeting,
    targetYear,
    side,
    adminToken = "",
    apiBaseUrl = "",
    onSideChange,
  }: Props = $props();

  let artworkState = $state<ArtworkPreviewState>({ kind: "direct" });

  const postalDigits = $derived.by(() => {
    const raw = recipient
      ? normalizePostalCodeDigits(recipient.postalCode)
      : "";
    return Array.from({ length: 7 }, (_, idx) => raw[idx] ?? "");
  });

  const activeCard = $derived(getCardByYear(greeting?.cardYear ?? targetYear));

  $effect(() => {
    const currentSide = side;
    const card = activeCard;
    const trimmedToken = adminToken.trim();
    const baseUrl = apiBaseUrl;

    const requiresAuthFetch =
      !import.meta.env.DEV &&
      card.year === CURRENT_NEW_YEAR &&
      Date.now() < getNewYearUnlockTimestampMs(CURRENT_NEW_YEAR);

    if (currentSide !== "artwork" || !requiresAuthFetch) {
      artworkState = { kind: "direct" };
      return;
    }

    if (trimmedToken.length < MIN_PREVIEW_TOKEN_LENGTH) {
      artworkState = { kind: "needs_token" };
      return;
    }

    artworkState = { kind: "loading" };
    const controller = new AbortController();
    let activeBlobUrl: string | null = null;
    let disposed = false;

    const timerId = setTimeout(async () => {
      try {
        const assetPath = card.avifUrl ?? card.imageUrl;
        const blob = await fetchAuthorizedCardBlob(assetPath, {
          baseUrl,
          adminToken: trimmedToken,
          signal: controller.signal,
        });
        if (disposed) {
          return;
        }
        const blobUrl = URL.createObjectURL(blob);
        activeBlobUrl = blobUrl;
        artworkState = { kind: "ready", blobUrl };
      } catch {
        if (disposed || controller.signal.aborted) {
          return;
        }
        artworkState = {
          kind: "error",
          message:
            "解禁前の通信面を取得できませんでした。管理者 API トークンを確認してください。",
        };
      }
    }, PREVIEW_FETCH_DEBOUNCE_MS);

    return () => {
      disposed = true;
      clearTimeout(timerId);
      controller.abort();
      if (activeBlobUrl !== null) {
        URL.revokeObjectURL(activeBlobUrl);
        activeBlobUrl = null;
      }
    };
  });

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
        <i aria-hidden="true">mail</i>
        <span>宛名面</span>
      </button>
      <button
        type="button"
        class={side === "artwork" ? "small primary" : "small border"}
        aria-pressed={side === "artwork"}
        onclick={() => onSideChange("artwork")}
      >
        <i aria-hidden="true">image</i>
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
          {#if artworkState.kind === "direct"}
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
          {:else if artworkState.kind === "ready"}
            <img
              src={artworkState.blobUrl}
              alt={activeCard.title}
              class="artwork-image"
            />
          {:else if artworkState.kind === "loading"}
            <p class="artwork-status-note">認証付きで通信面を読み込み中です…</p>
          {:else if artworkState.kind === "needs_token"}
            <p class="artwork-status-note">
              解禁前の {activeCard.year} 年カードを本番プレビューするには、「E2EE
              台帳同期」欄に管理者 API トークン（16 文字以上）を入力してください。
            </p>
          {:else}
            <p class="artwork-status-note artwork-status-error">
              {artworkState.message}
            </p>
          {/if}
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
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .preview-heading {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .preview-title {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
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
    background: linear-gradient(145deg, #f3ece2 0%, #e7dfd2 100%);
    border: 1px solid rgba(120, 96, 74, 0.22);
    border-radius: 1rem;
  }

  .postcard {
    position: relative;
    display: flex;
    flex-direction: column;
    aspect-ratio: 100 / 148;
    width: min(100%, 360px);
    overflow: hidden;
    color: #231c18;
    background-color: #fbf7ef;
    background-image: radial-gradient(
      rgba(165, 134, 96, 0.08) 1px,
      transparent 0
    );
    background-size: 12px 12px;
    border-radius: 0.35rem;
    box-shadow:
      0 14px 32px rgba(42, 26, 16, 0.18),
      0 2px 6px rgba(42, 26, 16, 0.1);
  }

  .postcard-address {
    justify-content: space-between;
    padding: 1rem 0.9rem 0.75rem;
  }

  .address-top-bar {
    display: flex;
    flex: none;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .stamp-box {
    display: flex;
    flex: none;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    width: 3.1rem;
    height: 3.85rem;
    padding: 0.25rem 0.2rem;
    font-family: "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif;
    color: #b91c1c;
    background: rgba(185, 28, 28, 0.04);
    border: 1.5px solid #b91c1c;
    border-radius: 0.2rem;
  }

  .stamp-top {
    font-size: 0.65rem;
    font-weight: 700;
    letter-spacing: 0.15em;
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
    display: inline-flex;
    justify-content: center;
    align-items: center;
    width: 1.3rem;
    height: 1.85rem;
    font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 0.92rem;
    font-weight: 700;
    color: #231c18;
    background: rgba(255, 255, 255, 0.68);
    border: 1.5px solid #c62828;
    border-radius: 0.1rem;
  }

  .postal-minor .postal-cell {
    border-width: 1px;
  }

  .postal-dash {
    font-size: 0.85rem;
    font-weight: 700;
    color: #c62828;
  }

  .postal-hidden-note {
    margin-top: 0.25rem;
    padding: 0.2rem 0.5rem;
    font-size: 0.7rem;
    color: #7c6f64;
    border: 1px dashed rgba(124, 111, 100, 0.45);
    border-radius: 0.25rem;
  }

  .address-body {
    display: flex;
    flex: 1;
    flex-direction: row;
    justify-content: space-between;
    align-items: stretch;
    gap: 0.45rem;
    min-height: 0;
    padding: 0.9rem 0.35rem 0.65rem;
    font-family: "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif;
  }

  .vertical-message {
    flex: 1;
    min-width: 0;
    padding-inline-start: 0.4rem;
    padding-top: 1.4rem;
    overflow: hidden;
    font-size: 0.72rem;
    line-height: 1.65;
    letter-spacing: 0.04em;
    writing-mode: vertical-rl;
    white-space: pre-wrap;
    color: #3a3029;
    border-inline-start: 1px dashed rgba(140, 118, 96, 0.24);
    text-orientation: mixed;
  }

  .vertical-recipient {
    display: flex;
    flex: none;
    justify-content: center;
    align-items: center;
    gap: 0.45rem;
    padding-inline: 0.3rem;
    overflow: hidden;
    font-size: 1.5rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    writing-mode: vertical-rl;
    color: #1a1411;
    text-orientation: mixed;
  }

  .recipient-honorific {
    font-size: 1.15rem;
    font-weight: 500;
  }

  .vertical-address {
    flex: none;
    max-width: 3.8rem;
    overflow: hidden;
    font-size: 0.85rem;
    line-height: 1.55;
    letter-spacing: 0.08em;
    writing-mode: vertical-rl;
    color: #2c241e;
    text-orientation: mixed;
  }

  .empty-preview-guide {
    margin: auto;
    padding: 1rem;
    font-family: var(--font);
    font-size: 0.85rem;
    text-align: center;
    color: #6b5f55;
  }

  .address-footer {
    display: flex;
    flex: none;
    justify-content: center;
    align-items: center;
    gap: 0.5rem;
    padding-top: 0.45rem;
    border-top: 1px solid rgba(185, 28, 28, 0.25);
  }

  .lottery-badge {
    padding: 0.05rem 0.35rem;
    font-size: 0.65rem;
    font-weight: 700;
    color: #b91c1c;
    border: 1px solid #b91c1c;
    border-radius: 0.2rem;
  }

  .lottery-code {
    font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 0.82rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    color: #2b211b;
  }

  .postcard-artwork {
    gap: 0.5rem;
    padding: 0.65rem;
    color: #faf5ef;
    background: #1a1715;
  }

  .artwork-badge-row {
    display: flex;
    flex: none;
    justify-content: space-between;
    align-items: center;
    gap: 0.35rem;
  }

  .artwork-admin-badge {
    padding: 0.15rem 0.5rem;
    font-size: 0.68rem;
    font-weight: 700;
    color: #fff;
    background: #b91c1c;
    border-radius: 999px;
  }

  .artwork-year-tag {
    font-size: 0.72rem;
    opacity: 0.85;
  }

  .artwork-frame {
    display: flex;
    flex: 1;
    justify-content: center;
    align-items: center;
    min-height: 0;
    overflow: hidden;
    background: #26211e;
    border-radius: 0.25rem;
  }

  .artwork-frame picture {
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 100%;
  }

  .artwork-image {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .artwork-status-note {
    margin: 0;
    padding: 1rem;
    font-size: 0.78rem;
    line-height: 1.6;
    text-align: center;
    color: rgba(250, 245, 239, 0.86);
  }

  .artwork-status-error {
    color: #fca5a5;
  }

  .artwork-meta {
    display: flex;
    flex: none;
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
