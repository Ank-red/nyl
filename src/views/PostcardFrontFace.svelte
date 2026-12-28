<script lang="ts">
  /** 公開年賀状の表面・宛名面コンポーネント（切手・消印・郵便番号枠・縦書き本文・お年玉番号） */

  import type {
    CardArchiveEntry,
    DecryptedBoxPayload,
    YearGreetingPayload,
  } from "../core/types.ts";

  interface Props {
    selectedYear: number;
    currentCard: CardArchiveEntry;
    boxPayload: DecryptedBoxPayload;
    currentGreeting: YearGreetingPayload;
    postalDigits: string[];
    isFlipped: boolean;
    onOpenOmikuji: () => void;
  }

  const {
    selectedYear,
    currentCard,
    boxPayload,
    currentGreeting,
    postalDigits,
    isFlipped,
    onOpenOmikuji,
  }: Props = $props();
</script>

<section
  class="nyl-face nyl-face-front"
  aria-label="年賀状の宛名面"
  aria-hidden={isFlipped}
  inert={isFlipped}
>
  <div class="nyl-front-top">
    <div class="nyl-stamp-cluster">
      <div class="nyl-stamp" aria-hidden="true">
        <span class="nyl-stamp-year">{selectedYear}</span>
        <span class="nyl-stamp-kanji">年賀</span>
        <span class="nyl-stamp-zodiac">
          {currentCard.zodiac.slice(0, 1)}
        </span>
      </div>

      <button
        type="button"
        class="nyl-postmark-btn"
        aria-label="消印をタップしておみくじを引く"
        title="消印をタップしておみくじを引く"
        onclick={onOpenOmikuji}
      >
        <span class="nyl-postmark-top">初春</span>
        <span class="nyl-postmark-date">
          {String(selectedYear).slice(-2)}.1.1
        </span>
        <span class="nyl-postmark-bot">おみくじ</span>
      </button>
    </div>

    <div class="nyl-postal-block">
      <span class="nyl-postcard-label">郵便はがき</span>
      <div
        class="nyl-postal-boxes"
        aria-label={`架空郵便番号 ${boxPayload.postalCode}`}
      >
        <div class="nyl-postal-group nyl-postal-major">
          {#each postalDigits.slice(0, 3) as digit, idx (`major-${idx}`)}
            <span class="nyl-postal-cell">{digit}</span>
          {/each}
        </div>
        <span class="nyl-postal-dash" aria-hidden="true"></span>
        <div class="nyl-postal-group nyl-postal-minor">
          {#each postalDigits.slice(3, 7) as digit, idx (`minor-${idx}`)}
            <span class="nyl-postal-cell">{digit}</span>
          {/each}
        </div>
      </div>
    </div>
  </div>

  <div class="nyl-front-main">
    <div class="nyl-vcol nyl-vcol-message">
      <p class="nyl-vertical-message">
        {currentGreeting.message}
      </p>
    </div>

    <div class="nyl-vcol nyl-vcol-recipient">
      <h1 class="nyl-vertical-recipient">
        <span>{boxPayload.recipientName}</span>
        {#if boxPayload.honorific}
          <span class="nyl-honorific">
            {boxPayload.honorific}
          </span>
        {/if}
      </h1>
    </div>

    <div class="nyl-vcol nyl-vcol-address">
      {#if boxPayload.showAddress && boxPayload.addressVertical}
        <p class="nyl-vertical-address">
          {boxPayload.addressVertical}
        </p>
      {/if}
    </div>
  </div>

  <div class="nyl-front-bottom">
    <button
      type="button"
      class="nyl-lottery-btn"
      aria-label="お年玉番号をタップしておみくじを引く"
      onclick={onOpenOmikuji}
    >
      <span class="nyl-lottery-badge">お年玉</span>
      <span class="nyl-lottery-code">
        {currentGreeting.lotteryNumber}
      </span>
    </button>
  </div>
</section>

<style>
  .nyl-face {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: 0.9rem;
    box-shadow:
      0 26px 60px rgba(0, 0, 0, 0.52),
      0 4px 16px rgba(0, 0, 0, 0.28);
    -webkit-backface-visibility: hidden;
    backface-visibility: hidden;
  }

  /* 宛名面（和紙オフホワイト） */
  .nyl-face-front {
    display: flex;
    flex-direction: column;
    padding: 5.5% 5.8% 4.6%;
    color: #261b17;
    background:
      radial-gradient(
        circle at 18% 12%,
        rgba(255, 255, 255, 0.75),
        transparent 48%
      ),
      radial-gradient(
        circle at 82% 88%,
        rgba(217, 179, 130, 0.24),
        transparent 52%
      ),
      linear-gradient(175deg, #fdf9f0 0%, #f7efe0 65%, #f2e5ce 100%);
    border: 1px solid rgba(214, 190, 152, 0.8);
  }

  .nyl-front-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5rem;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid rgba(185, 28, 28, 0.14);
  }

  .nyl-stamp-cluster {
    position: relative;
    display: flex;
    flex-shrink: 0;
    align-items: flex-start;
    gap: 0.25rem;
  }

  .nyl-stamp {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    width: clamp(2.65rem, 11vw, 3.2rem);
    height: clamp(3.35rem, 13.5vw, 4rem);
    padding: 0.22rem 0.15rem;
    font-family: "Shippori Mincho", "Yu Mincho", "Hiragino Mincho ProN", serif;
    color: #991b1b;
    background: linear-gradient(150deg, #fff5eb, #fde2c4);
    border: 2px dotted rgba(185, 28, 28, 0.7);
    border-radius: 0.25rem;
  }

  .nyl-stamp-year {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.58rem;
    font-weight: 700;
  }

  .nyl-stamp-kanji {
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  .nyl-stamp-zodiac {
    font-size: 0.62rem;
    font-weight: 700;
    color: #b45309;
  }

  .nyl-postmark-btn {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 0.05rem;
    width: clamp(3.2rem, 13vw, 3.7rem);
    height: clamp(3.2rem, 13vw, 3.7rem);
    margin-top: 0.45rem;
    margin-left: -0.75rem;
    padding: 0.15rem;
    color: #b91c1c;
    background: rgba(253, 249, 240, 0.82);
    border: 1.8px solid rgba(185, 28, 28, 0.85);
    border-radius: 999px;
    box-shadow: inset 0 0 0 2px rgba(185, 28, 28, 0.22);
    transform: rotate(-10deg);
    transition:
      transform 0.2s ease,
      background-color 0.2s ease,
      box-shadow 0.2s ease;
    cursor: pointer;
  }

  .nyl-postmark-btn:hover {
    background: rgba(185, 28, 28, 0.12);
    box-shadow:
      inset 0 0 0 2px rgba(185, 28, 28, 0.35),
      0 0 0 3px rgba(185, 28, 28, 0.14);
    transform: rotate(-6deg) scale(1.05);
  }

  .nyl-postmark-btn:focus-visible {
    outline: 2px solid #991b1b;
    outline-offset: 2px;
  }

  .nyl-postmark-top {
    font-size: 0.56rem;
    font-weight: 700;
    line-height: 1;
    letter-spacing: 0.12em;
  }

  .nyl-postmark-date {
    width: 88%;
    padding: 0.1rem 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.58rem;
    font-weight: 700;
    line-height: 1.1;
    text-align: center;
    border-top: 1px solid rgba(185, 28, 28, 0.65);
    border-bottom: 1px solid rgba(185, 28, 28, 0.65);
  }

  .nyl-postmark-bot {
    font-size: 0.52rem;
    font-weight: 700;
    line-height: 1;
  }

  .nyl-postal-block {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.32rem;
  }

  .nyl-postcard-label {
    font-family: "Shippori Mincho", "Yu Mincho", "Hiragino Mincho ProN", serif;
    font-size: 0.64rem;
    font-weight: 700;
    letter-spacing: 0.28em;
    color: #b91c1c;
  }

  .nyl-postal-boxes {
    display: flex;
    align-items: center;
    gap: 0.24rem;
  }

  .nyl-postal-group {
    display: flex;
    gap: 0.16rem;
  }

  .nyl-postal-cell {
    display: grid;
    place-items: center;
    width: clamp(1.15rem, 4.4vw, 1.42rem);
    height: clamp(1.65rem, 6vw, 1.95rem);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: clamp(0.84rem, 3vw, 1.02rem);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: #291a16;
    background: rgba(255, 255, 255, 0.65);
    border-radius: 0.16rem;
  }

  .nyl-postal-major .nyl-postal-cell {
    border: 1.8px solid #c53030;
  }

  .nyl-postal-minor .nyl-postal-cell {
    border: 1.3px solid rgba(197, 48, 48, 0.85);
  }

  .nyl-postal-dash {
    width: 0.36rem;
    height: 1.8px;
    background: #c53030;
    border-radius: 1px;
  }

  /* 中央縦書きエリア（左: メッセージ / 中央: 宛名 / 右: 架空住所） */
  .nyl-front-main {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.85fr) minmax(0, 0.72fr);
    gap: 0.35rem;
    min-height: 0;
    padding: 0.85rem 0.15rem 0.6rem;
    font-family:
      "Shippori Mincho", "Yu Mincho", "YuMincho", "Hiragino Mincho ProN",
      "Noto Serif JP", serif;
  }

  .nyl-vcol {
    display: flex;
    justify-content: center;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .nyl-vcol-message {
    justify-content: flex-start;
    align-items: flex-end;
    padding-bottom: 0.25rem;
  }

  .nyl-vcol-recipient {
    justify-content: center;
    align-items: center;
  }

  .nyl-vcol-address {
    justify-content: flex-end;
    align-items: flex-start;
    padding-top: 0.1rem;
  }

  .nyl-vertical-message {
    max-width: 100%;
    max-height: 100%;
    margin: 0;
    overflow-x: auto;
    overflow-y: hidden;
    font-size: clamp(0.72rem, 2.5vw, 0.86rem);
    line-height: 1.72;
    letter-spacing: 0.06em;
    writing-mode: vertical-rl;
    white-space: pre-line;
    color: #3f2b22;
    text-orientation: mixed;
  }

  .nyl-vertical-recipient {
    display: flex;
    align-items: center;
    max-height: 100%;
    margin: 0;
    font-size: clamp(1.2rem, 4.5vw, 1.62rem);
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: 0.16em;
    writing-mode: vertical-rl;
    color: #1f1411;
    text-orientation: mixed;
  }

  .nyl-honorific {
    margin-block-start: 0.45em;
    font-size: 0.86em;
  }

  .nyl-vertical-address {
    max-height: 100%;
    margin: 0;
    font-size: clamp(0.74rem, 2.6vw, 0.88rem);
    line-height: 1.6;
    letter-spacing: 0.1em;
    writing-mode: vertical-rl;
    color: #4a352b;
    text-orientation: mixed;
  }

  /* 下部：お年玉番号ボタン */
  .nyl-front-bottom {
    display: flex;
    justify-content: center;
    padding-top: 0.45rem;
    border-top: 1px dashed rgba(185, 28, 28, 0.25);
  }

  .nyl-lottery-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.36rem 0.85rem;
    color: #7f1d1d;
    background: rgba(185, 28, 28, 0.06);
    border: 1.5px solid rgba(185, 28, 28, 0.72);
    border-radius: 0.35rem;
    transition:
      background-color 0.18s ease,
      transform 0.15s ease;
    cursor: pointer;
  }

  .nyl-lottery-btn:hover {
    background: rgba(185, 28, 28, 0.14);
    transform: translateY(-1px);
  }

  .nyl-lottery-btn:focus-visible {
    outline: 2px solid #991b1b;
    outline-offset: 2px;
  }

  .nyl-lottery-badge {
    padding: 0.1rem 0.38rem;
    font-size: 0.64rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #fffaf0;
    background: #b91c1c;
    border-radius: 0.2rem;
  }

  .nyl-lottery-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: clamp(0.78rem, 2.7vw, 0.9rem);
    font-weight: 700;
    letter-spacing: 0.09em;
  }

  @media (prefers-reduced-motion: reduce) {
    .nyl-face {
      -webkit-backface-visibility: visible;
      backface-visibility: visible;
      transition: opacity 0.2s ease;
    }

    :global(.nyl-card-body.flipped) .nyl-face-front {
      visibility: hidden;
      opacity: 0;
      pointer-events: none;
    }

    .nyl-postmark-btn,
    .nyl-lottery-btn {
      transition: none;
    }
  }
</style>
