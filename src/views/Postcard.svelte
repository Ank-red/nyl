<script lang="ts">
  import { onMount } from "svelte";
  import { createPublicCardState } from "../states/publicCardState.svelte.ts";
  import PostcardGuideDrawer from "./PostcardGuideDrawer.svelte";
  import PostcardOmikujiDialog from "./PostcardOmikujiDialog.svelte";
  import PostcardPromiseCountdown from "./PostcardPromiseCountdown.svelte";

  const cardState = createPublicCardState();

  let sceneEl: HTMLDivElement | null = null;

  onMount(() => {
    const unmountState = cardState.mount();
    const target = sceneEl;
    if (!target) {
      return unmountState;
    }

    const onMove = (event: PointerEvent): void => {
      cardState.handlePointerMove(event, target.getBoundingClientRect());
    };
    const onLeave = (): void => {
      cardState.resetTilt();
    };

    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerleave", onLeave);

    return () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerleave", onLeave);
      unmountState();
    };
  });

  function handleYearChange(event: Event): void {
    const target = event.currentTarget;
    if (target instanceof HTMLSelectElement) {
      cardState.selectYear(Number(target.value));
    }
  }
</script>

<div class="nyl-shell">
  <header class="nyl-header">
    <div class="nyl-brand">
      <span class="nyl-brand-mark" aria-hidden="true">賀</span>
      <div class="nyl-brand-text">
        <span class="nyl-brand-title">ANKRED Nyl</span>
        <span class="nyl-brand-sub">await new Year();</span>
      </div>
    </div>

    <nav class="nyl-controls" aria-label="年賀状操作メニュー">
      <label class="nyl-year-select-wrap">
        <span class="nyl-sr-only">表示する年を選択</span>
        <select
          class="nyl-year-select"
          aria-label="表示する年を選択"
          value={String(cardState.selectedYear)}
          onchange={handleYearChange}
        >
          {#each cardState.availableYears as entry (entry.year)}
            <option value={String(entry.year)}>{entry.year} 年</option>
          {/each}
        </select>
      </label>

      <button
        type="button"
        class="nyl-nav-btn nyl-nav-btn-accent"
        aria-pressed={cardState.isFlipped}
        onclick={() => cardState.toggleFlip()}
      >
        {cardState.isFlipped ? "宛名面へ" : "通信面へ裏返す"}
      </button>

      <button
        type="button"
        class="nyl-nav-btn"
        aria-expanded={cardState.isGuideOpen}
        onclick={() => cardState.toggleGuide()}
      >
        案内・歴代一覧
      </button>
    </nav>
  </header>

  <main class="nyl-main">
    {#if cardState.isDevPreviewActive || cardState.isPersonalized}
      <div class="nyl-status-row">
        {#if cardState.isPersonalized}
          <span class="nyl-status-pill nyl-status-e2ee">
            E2EE 私書箱を復号表示中
          </span>
        {/if}
        {#if cardState.isDevPreviewActive}
          <span class="nyl-status-pill nyl-status-dev">
            DEV PREVIEW（未解禁ロック解除中）
          </span>
        {/if}
      </div>
    {/if}

    <div class="nyl-card-scene" bind:this={sceneEl}>
      <div
        class="nyl-card-body"
        class:flipped={cardState.isFlipped}
        style:--tilt-x={`${cardState.tiltX}deg`}
        style:--tilt-y={`${cardState.tiltY}deg`}
      >
        <!-- 表面：宛名面（縦書き） -->
        <section
          class="nyl-face nyl-face-front"
          aria-label="年賀状の宛名面"
          aria-hidden={cardState.isFlipped}
          inert={cardState.isFlipped}
        >
          <div class="nyl-front-top">
            <div class="nyl-stamp-cluster">
              <div class="nyl-stamp" aria-hidden="true">
                <span class="nyl-stamp-year">{cardState.selectedYear}</span>
                <span class="nyl-stamp-kanji">年賀</span>
                <span class="nyl-stamp-zodiac">
                  {cardState.currentCard.zodiac.slice(0, 1)}
                </span>
              </div>

              <button
                type="button"
                class="nyl-postmark-btn"
                aria-label="消印をタップしておみくじを引く"
                title="消印をタップしておみくじを引く"
                onclick={() => cardState.openOmikuji()}
              >
                <span class="nyl-postmark-top">初春</span>
                <span class="nyl-postmark-date">
                  {String(cardState.selectedYear).slice(-2)}.1.1
                </span>
                <span class="nyl-postmark-bot">おみくじ</span>
              </button>
            </div>

            <div class="nyl-postal-block">
              <span class="nyl-postcard-label">郵便はがき</span>
              <div
                class="nyl-postal-boxes"
                aria-label={`架空郵便番号 ${cardState.boxPayload.postalCode}`}
              >
                <div class="nyl-postal-group nyl-postal-major">
                  {#each cardState.postalDigits.slice(0, 3) as digit, idx (`major-${idx}`)}
                    <span class="nyl-postal-cell">{digit}</span>
                  {/each}
                </div>
                <span class="nyl-postal-dash" aria-hidden="true"></span>
                <div class="nyl-postal-group nyl-postal-minor">
                  {#each cardState.postalDigits.slice(3, 7) as digit, idx (`minor-${idx}`)}
                    <span class="nyl-postal-cell">{digit}</span>
                  {/each}
                </div>
              </div>
            </div>
          </div>

          <div class="nyl-front-main">
            <div class="nyl-vcol nyl-vcol-message">
              <p class="nyl-vertical-message">
                {cardState.currentGreeting.message}
              </p>
            </div>

            <div class="nyl-vcol nyl-vcol-recipient">
              <h1 class="nyl-vertical-recipient">
                <span>{cardState.boxPayload.recipientName}</span>
                {#if cardState.boxPayload.honorific}
                  <span class="nyl-honorific">
                    {cardState.boxPayload.honorific}
                  </span>
                {/if}
              </h1>
            </div>

            <div class="nyl-vcol nyl-vcol-address">
              {#if cardState.boxPayload.showAddress && cardState.boxPayload.addressVertical}
                <p class="nyl-vertical-address">
                  {cardState.boxPayload.addressVertical}
                </p>
              {/if}
            </div>
          </div>

          <div class="nyl-front-bottom">
            <button
              type="button"
              class="nyl-lottery-btn"
              aria-label="お年玉番号をタップしておみくじを引く"
              onclick={() => cardState.openOmikuji()}
            >
              <span class="nyl-lottery-badge">お年玉</span>
              <span class="nyl-lottery-code">
                {cardState.currentGreeting.lotteryNumber}
              </span>
            </button>
          </div>
        </section>

        <!-- 裏面：通信面（未解禁時は画像を DOM に一切マウントしない） -->
        <section
          class="nyl-face nyl-face-back"
          aria-label="年賀状の通信面"
          aria-hidden={!cardState.isFlipped}
          inert={!cardState.isFlipped}
        >
          {#if cardState.isCurrentYearUnlocked}
            <div class="nyl-artwork-wrap">
              <picture class="nyl-artwork-picture">
                {#if cardState.currentCard.avifUrl}
                  <source
                    srcset={cardState.currentCard.avifUrl}
                    type="image/avif"
                  />
                {/if}
                <img
                  class="nyl-artwork-img"
                  src={cardState.currentCard.imageUrl}
                  alt={cardState.currentCard.title}
                  decoding="async"
                />
              </picture>
              <div class="nyl-artwork-caption">
                <span class="nyl-artwork-year"
                  >{cardState.currentCard.year}</span
                >
                <span class="nyl-artwork-title">
                  {cardState.currentCard.title}
                </span>
              </div>
            </div>
          {:else}
            <PostcardPromiseCountdown
              year={cardState.selectedYear}
              countdown={cardState.countdown}
              latestUnlockedYear={cardState.latestUnlockedYear}
              onSelectYear={(year) => cardState.selectYear(year)}
            />
          {/if}
        </section>
      </div>
    </div>

    <div class="nyl-stage-actions">
      <button
        type="button"
        class="nyl-action-primary"
        onclick={() => cardState.toggleFlip()}
      >
        {cardState.isFlipped ? "宛名面へ戻す" : "裏返して通信面を見る"}
      </button>
      <button
        type="button"
        class="nyl-action-secondary"
        onclick={() => cardState.openOmikuji()}
      >
        おみくじを引く
      </button>
    </div>
  </main>

  <PostcardOmikujiDialog
    open={cardState.isOmikujiOpen}
    result={cardState.omikujiResult}
    onRedraw={() => cardState.redrawOmikuji()}
    onClose={() => cardState.closeOmikuji()}
  />

  <PostcardGuideDrawer
    open={cardState.isGuideOpen}
    selectedYear={cardState.selectedYear}
    currentCard={cardState.currentCard}
    availableYears={cardState.availableYears}
    isUnlocked={cardState.isCurrentYearUnlocked}
    onSelectYear={(year) => cardState.selectYear(year)}
    onClose={() => cardState.closeGuide()}
  />
</div>

<style>
  .nyl-shell {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    color: #f5efe6;
    background:
      radial-gradient(
        circle at 14% 12%,
        rgba(185, 28, 28, 0.24),
        transparent 38%
      ),
      radial-gradient(
        circle at 88% 84%,
        rgba(217, 119, 6, 0.17),
        transparent 42%
      ),
      radial-gradient(
        circle at 50% 50%,
        rgba(255, 248, 236, 0.03),
        transparent 62%
      ),
      linear-gradient(155deg, #171012 0%, #211317 52%, #140e10 100%);
    font-family:
      "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", system-ui, sans-serif;
  }

  .nyl-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .nyl-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.8rem 1.25rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(18, 11, 13, 0.65);
    backdrop-filter: blur(10px);
  }

  .nyl-brand {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
  }

  .nyl-brand-mark {
    width: 2rem;
    height: 2rem;
    border-radius: 0.55rem;
    background: linear-gradient(145deg, #b91c1c, #7f1d1d);
    border: 1px solid rgba(252, 211, 77, 0.55);
    color: #fef3c7;
    font-family: "Shippori Mincho", "Yu Mincho", "Hiragino Mincho ProN", serif;
    font-size: 0.96rem;
    font-weight: 700;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .nyl-brand-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .nyl-brand-title {
    font-size: 0.96rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #fffaf0;
    line-height: 1.2;
  }

  .nyl-brand-sub {
    font-size: 0.68rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    color: rgba(252, 211, 77, 0.78);
  }

  .nyl-controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  .nyl-year-select-wrap {
    display: inline-flex;
  }

  .nyl-year-select {
    padding: 0.44rem 0.72rem;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.08);
    color: #fffaf0;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
    font-variant-numeric: tabular-nums;
  }

  .nyl-year-select option {
    background: #1f1416;
    color: #fffaf0;
  }

  .nyl-nav-btn {
    padding: 0.46rem 0.85rem;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.07);
    color: #f5efe6;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition:
      background-color 0.18s ease,
      border-color 0.18s ease;
  }

  .nyl-nav-btn:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .nyl-nav-btn-accent {
    background: rgba(185, 28, 28, 0.45);
    border-color: rgba(252, 211, 77, 0.45);
    color: #fef3c7;
  }

  .nyl-nav-btn-accent:hover {
    background: rgba(185, 28, 28, 0.68);
  }

  .nyl-year-select:focus-visible,
  .nyl-nav-btn:focus-visible {
    outline: 2px solid #fcd34d;
    outline-offset: 2px;
  }

  .nyl-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    padding: 1rem 0.9rem 1.4rem;
  }

  .nyl-status-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.45rem;
  }

  .nyl-status-pill {
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.03em;
  }

  .nyl-status-e2ee {
    background: rgba(16, 185, 129, 0.16);
    border: 1px solid rgba(52, 211, 153, 0.45);
    color: #a7f3d0;
  }

  .nyl-status-dev {
    background: rgba(245, 158, 11, 0.2);
    border: 1px solid rgba(251, 191, 36, 0.55);
    color: #fde68a;
  }

  /* 官製ハガキ比率 100:148 */
  .nyl-card-scene {
    width: min(92vw, 420px, calc(71dvh * 100 / 148));
    aspect-ratio: 100 / 148;
    perspective: 1450px;
  }

  .nyl-card-body {
    position: relative;
    width: 100%;
    height: 100%;
    transform-style: preserve-3d;
    transform: rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg));
    transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform;
  }

  .nyl-card-body.flipped {
    transform: rotateX(var(--tilt-x, 0deg))
      rotateY(calc(180deg + var(--tilt-y, 0deg)));
  }

  .nyl-face {
    position: absolute;
    inset: 0;
    border-radius: 0.9rem;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    box-shadow:
      0 26px 60px rgba(0, 0, 0, 0.52),
      0 4px 16px rgba(0, 0, 0, 0.28);
    overflow: hidden;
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
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid rgba(185, 28, 28, 0.14);
  }

  .nyl-stamp-cluster {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 0.25rem;
    flex-shrink: 0;
  }

  .nyl-stamp {
    width: clamp(2.65rem, 11vw, 3.2rem);
    height: clamp(3.35rem, 13.5vw, 4rem);
    border-radius: 0.25rem;
    border: 2px dotted rgba(185, 28, 28, 0.7);
    background: linear-gradient(150deg, #fff5eb, #fde2c4);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 0.22rem 0.15rem;
    color: #991b1b;
    font-family: "Shippori Mincho", "Yu Mincho", "Hiragino Mincho ProN", serif;
  }

  .nyl-stamp-year {
    font-size: 0.58rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-weight: 700;
  }

  .nyl-stamp-kanji {
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  .nyl-stamp-zodiac {
    font-size: 0.62rem;
    color: #b45309;
    font-weight: 700;
  }

  .nyl-postmark-btn {
    margin-left: -0.75rem;
    margin-top: 0.45rem;
    width: clamp(3.2rem, 13vw, 3.7rem);
    height: clamp(3.2rem, 13vw, 3.7rem);
    border-radius: 999px;
    border: 1.8px solid rgba(185, 28, 28, 0.85);
    background: rgba(253, 249, 240, 0.82);
    color: #b91c1c;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.05rem;
    padding: 0.15rem;
    cursor: pointer;
    transform: rotate(-10deg);
    box-shadow: inset 0 0 0 2px rgba(185, 28, 28, 0.22);
    transition:
      transform 0.2s ease,
      background-color 0.2s ease,
      box-shadow 0.2s ease;
  }

  .nyl-postmark-btn:hover {
    background: rgba(185, 28, 28, 0.12);
    transform: rotate(-6deg) scale(1.05);
    box-shadow:
      inset 0 0 0 2px rgba(185, 28, 28, 0.35),
      0 0 0 3px rgba(185, 28, 28, 0.14);
  }

  .nyl-postmark-btn:focus-visible {
    outline: 2px solid #991b1b;
    outline-offset: 2px;
  }

  .nyl-postmark-top {
    font-size: 0.56rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    line-height: 1;
  }

  .nyl-postmark-date {
    width: 88%;
    padding: 0.1rem 0;
    border-top: 1px solid rgba(185, 28, 28, 0.65);
    border-bottom: 1px solid rgba(185, 28, 28, 0.65);
    font-size: 0.58rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-weight: 700;
    text-align: center;
    line-height: 1.1;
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
    letter-spacing: 0.28em;
    color: #b91c1c;
    font-weight: 700;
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
    width: clamp(1.15rem, 4.4vw, 1.42rem);
    height: clamp(1.65rem, 6vw, 1.95rem);
    display: grid;
    place-items: center;
    border-radius: 0.16rem;
    background: rgba(255, 255, 255, 0.65);
    color: #291a16;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: clamp(0.84rem, 3vw, 1.02rem);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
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
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.85fr) minmax(0, 0.72fr);
    gap: 0.35rem;
    padding: 0.85rem 0.15rem 0.6rem;
    font-family:
      "Shippori Mincho", "Yu Mincho", "YuMincho", "Hiragino Mincho ProN",
      "Noto Serif JP", serif;
  }

  .nyl-vcol {
    min-width: 0;
    min-height: 0;
    display: flex;
    justify-content: center;
    overflow: hidden;
  }

  .nyl-vcol-message {
    align-items: flex-end;
    justify-content: flex-start;
    padding-bottom: 0.25rem;
  }

  .nyl-vcol-recipient {
    align-items: center;
    justify-content: center;
  }

  .nyl-vcol-address {
    align-items: flex-start;
    justify-content: flex-end;
    padding-top: 0.1rem;
  }

  .nyl-vertical-message {
    margin: 0;
    max-height: 100%;
    max-width: 100%;
    writing-mode: vertical-rl;
    text-orientation: mixed;
    white-space: pre-line;
    font-size: clamp(0.72rem, 2.5vw, 0.86rem);
    line-height: 1.72;
    letter-spacing: 0.06em;
    color: #3f2b22;
    overflow-x: auto;
    overflow-y: hidden;
  }

  .nyl-vertical-recipient {
    margin: 0;
    max-height: 100%;
    writing-mode: vertical-rl;
    text-orientation: mixed;
    font-size: clamp(1.2rem, 4.5vw, 1.62rem);
    font-weight: 700;
    letter-spacing: 0.16em;
    line-height: 1.3;
    color: #1f1411;
    display: flex;
    align-items: center;
  }

  .nyl-honorific {
    margin-block-start: 0.45em;
    font-size: 0.86em;
  }

  .nyl-vertical-address {
    margin: 0;
    max-height: 100%;
    writing-mode: vertical-rl;
    text-orientation: mixed;
    font-size: clamp(0.74rem, 2.6vw, 0.88rem);
    line-height: 1.6;
    letter-spacing: 0.1em;
    color: #4a352b;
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
    border-radius: 0.35rem;
    border: 1.5px solid rgba(185, 28, 28, 0.72);
    background: rgba(185, 28, 28, 0.06);
    color: #7f1d1d;
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      transform 0.15s ease;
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
    border-radius: 0.2rem;
    background: #b91c1c;
    color: #fffaf0;
    font-size: 0.64rem;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  .nyl-lottery-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: clamp(0.78rem, 2.7vw, 0.9rem);
    font-weight: 700;
    letter-spacing: 0.09em;
  }

  /* 裏面：通信面 */
  .nyl-face-back {
    transform: rotateY(180deg);
    background: #140f12;
    border: 1px solid rgba(252, 211, 77, 0.26);
  }

  .nyl-artwork-wrap {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #1a1214;
  }

  .nyl-artwork-picture {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .nyl-artwork-img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  .nyl-artwork-caption {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.6rem 0.85rem;
    background: linear-gradient(
      180deg,
      rgba(16, 10, 12, 0) 0%,
      rgba(16, 10, 12, 0.82) 100%
    );
    color: #fffaf0;
    font-size: 0.76rem;
  }

  .nyl-artwork-year {
    padding: 0.12rem 0.45rem;
    border-radius: 999px;
    background: rgba(185, 28, 28, 0.82);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-weight: 700;
    flex-shrink: 0;
  }

  .nyl-artwork-title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nyl-stage-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .nyl-action-primary,
  .nyl-action-secondary {
    padding: 0.58rem 1.15rem;
    border-radius: 999px;
    font-size: 0.84rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      border-color 0.18s ease,
      transform 0.15s ease;
  }

  .nyl-action-primary {
    border: 1px solid rgba(252, 211, 77, 0.55);
    background: linear-gradient(135deg, #b91c1c, #991b1b);
    color: #fffaf0;
    box-shadow: 0 8px 22px rgba(153, 27, 27, 0.35);
  }

  .nyl-action-primary:hover {
    background: linear-gradient(135deg, #dc2626, #991b1b);
  }

  .nyl-action-secondary {
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(255, 255, 255, 0.08);
    color: #f5efe6;
  }

  .nyl-action-secondary:hover {
    background: rgba(255, 255, 255, 0.16);
  }

  .nyl-action-primary:focus-visible,
  .nyl-action-secondary:focus-visible {
    outline: 2px solid #fcd34d;
    outline-offset: 2px;
  }

  @media (max-width: 640px) {
    .nyl-header {
      flex-direction: column;
      align-items: stretch;
      padding: 0.65rem 0.85rem;
      gap: 0.55rem;
    }

    .nyl-controls {
      justify-content: space-between;
    }

    .nyl-card-scene {
      width: min(92vw, 390px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .nyl-card-body,
    .nyl-card-body.flipped {
      transform: none;
      transition: none;
    }

    .nyl-face {
      backface-visibility: visible;
      -webkit-backface-visibility: visible;
      transition: opacity 0.2s ease;
    }

    .nyl-face-back {
      transform: none;
    }

    .nyl-card-body:not(.flipped) .nyl-face-back,
    .nyl-card-body.flipped .nyl-face-front {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }

    .nyl-postmark-btn,
    .nyl-lottery-btn,
    .nyl-nav-btn,
    .nyl-action-primary,
    .nyl-action-secondary {
      transition: none;
    }
  }
</style>
