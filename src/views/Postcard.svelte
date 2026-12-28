<script lang="ts">
  /** 公開年賀状ビューの全体シェル（ヘッダー・3D 反転シーン・操作ボタン・モーダル／ドロワー接続） */

  import { onMount } from "svelte";
  import { createPublicCardState } from "../states/publicCardState.svelte.ts";
  import PostcardBackFace from "./PostcardBackFace.svelte";
  import PostcardFrontFace from "./PostcardFrontFace.svelte";
  import PostcardGuideDrawer from "./PostcardGuideDrawer.svelte";
  import PostcardOmikujiDialog from "./PostcardOmikujiDialog.svelte";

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
          id="public-year-select"
          name="year"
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
        class={["nyl-card-body", { flipped: cardState.isFlipped }]}
        style:--tilt-x={`${cardState.tiltX}deg`}
        style:--tilt-y={`${cardState.tiltY}deg`}
      >
        <PostcardFrontFace
          selectedYear={cardState.selectedYear}
          currentCard={cardState.currentCard}
          boxPayload={cardState.boxPayload}
          currentGreeting={cardState.currentGreeting}
          postalDigits={cardState.postalDigits}
          isFlipped={cardState.isFlipped}
          onOpenOmikuji={() => cardState.openOmikuji()}
        />

        <PostcardBackFace
          selectedYear={cardState.selectedYear}
          currentCard={cardState.currentCard}
          isUnlocked={cardState.isCurrentYearUnlocked}
          countdown={cardState.countdown}
          latestUnlockedYear={cardState.latestUnlockedYear}
          isFlipped={cardState.isFlipped}
          onSelectYear={(year) => cardState.selectYear(year)}
        />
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
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    font-family:
      "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", system-ui, sans-serif;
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
  }

  .nyl-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    white-space: nowrap;
    border: 0;
    clip: rect(0, 0, 0, 0);
  }

  .nyl-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    padding: 0.8rem 1.25rem;
    background: rgba(18, 11, 13, 0.65);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    backdrop-filter: blur(10px);
  }

  .nyl-brand {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
  }

  .nyl-brand-mark {
    display: grid;
    flex-shrink: 0;
    place-items: center;
    width: 2rem;
    height: 2rem;
    font-family: "Shippori Mincho", "Yu Mincho", "Hiragino Mincho ProN", serif;
    font-size: 0.96rem;
    font-weight: 700;
    color: #fef3c7;
    background: linear-gradient(145deg, #b91c1c, #7f1d1d);
    border: 1px solid rgba(252, 211, 77, 0.55);
    border-radius: 0.55rem;
  }

  .nyl-brand-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .nyl-brand-title {
    font-size: 0.96rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: 0.04em;
    color: #fffaf0;
  }

  .nyl-brand-sub {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.68rem;
    color: rgba(252, 211, 77, 0.78);
  }

  .nyl-controls {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 0.5rem;
  }

  .nyl-year-select-wrap {
    display: inline-flex;
  }

  .nyl-year-select {
    padding: 0.44rem 0.72rem;
    font-size: 0.82rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: #fffaf0;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 999px;
    cursor: pointer;
  }

  .nyl-year-select option {
    color: #fffaf0;
    background: #1f1416;
  }

  .nyl-nav-btn {
    padding: 0.46rem 0.85rem;
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
    color: #f5efe6;
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 999px;
    transition:
      background-color 0.18s ease,
      border-color 0.18s ease;
    cursor: pointer;
  }

  .nyl-nav-btn:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .nyl-nav-btn-accent {
    color: #fef3c7;
    background: rgba(185, 28, 28, 0.45);
    border-color: rgba(252, 211, 77, 0.45);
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
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    align-items: center;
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
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.03em;
    border-radius: 999px;
  }

  .nyl-status-e2ee {
    color: #a7f3d0;
    background: rgba(16, 185, 129, 0.16);
    border: 1px solid rgba(52, 211, 153, 0.45);
  }

  .nyl-status-dev {
    color: #fde68a;
    background: rgba(245, 158, 11, 0.2);
    border: 1px solid rgba(251, 191, 36, 0.55);
  }

  /* 官製ハガキ比率 100:148 */
  .nyl-card-scene {
    aspect-ratio: 100 / 148;
    width: min(92vw, 420px, calc(71dvh * 100 / 148));
    perspective: 1450px;
  }

  .nyl-card-body {
    position: relative;
    width: 100%;
    height: 100%;
    transform: rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg));
    transform-style: preserve-3d;
    will-change: transform;
    transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .nyl-card-body.flipped {
    transform: rotateX(var(--tilt-x, 0deg))
      rotateY(calc(180deg + var(--tilt-y, 0deg)));
  }

  .nyl-stage-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 0.6rem;
  }

  .nyl-action-primary,
  .nyl-action-secondary {
    padding: 0.58rem 1.15rem;
    font-size: 0.84rem;
    font-weight: 600;
    border-radius: 999px;
    transition:
      background-color 0.18s ease,
      border-color 0.18s ease,
      transform 0.15s ease;
    cursor: pointer;
  }

  .nyl-action-primary {
    color: #fffaf0;
    background: linear-gradient(135deg, #b91c1c, #991b1b);
    border: 1px solid rgba(252, 211, 77, 0.55);
    box-shadow: 0 8px 22px rgba(153, 27, 27, 0.35);
  }

  .nyl-action-primary:hover {
    background: linear-gradient(135deg, #dc2626, #991b1b);
  }

  .nyl-action-secondary {
    color: #f5efe6;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.22);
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
      gap: 0.55rem;
      padding: 0.65rem 0.85rem;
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

    .nyl-nav-btn,
    .nyl-action-primary,
    .nyl-action-secondary {
      transition: none;
    }
  }
</style>
