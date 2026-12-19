<script lang="ts">
  /**
   * 未解禁年の元旦カウントダウン表示パネル（`Promise { <pending> }`）
   */

  import type { CountdownParts } from "../core/publicCardLogic.ts";

  interface Props {
    year: number;
    countdown: CountdownParts;
    latestUnlockedYear: number;
    onSelectYear: (year: number) => void;
  }

  const { year, countdown, latestUnlockedYear, onSelectYear }: Props = $props();

  function pad2(value: number): string {
    return String(value).padStart(2, "0");
  }
</script>

<div class="nyl-lock-card" aria-live="polite">
  <div class="nyl-terminal-bar">
    <div class="nyl-terminal-dots" aria-hidden="true">
      <span class="dot dot-red"></span>
      <span class="dot dot-amber"></span>
      <span class="dot dot-green"></span>
    </div>
    <span class="nyl-terminal-file">new-year.ts</span>
    <span class="nyl-pending-badge">
      <span class="nyl-pulse-dot" aria-hidden="true"></span>
      Promise &#123; &lt;pending&gt; &#125;
    </span>
  </div>

  <div class="nyl-lock-body">
    <div class="nyl-code-panel" aria-label="元旦解禁待機コード">
      <div class="nyl-code-line">
        <span class="tok-kw">await</span>
        <span class="tok-kw">new</span>
        <span class="tok-type">Year</span><span class="tok-punc">({year});</span
        >
      </div>
      <div class="nyl-code-comment">
        // Unlock: {year}-01-01 00:00:00 JST
      </div>
    </div>

    <div
      class="nyl-countdown-grid"
      role="group"
      aria-label="元旦までの残り時間"
    >
      <div class="nyl-unit">
        <span class="nyl-unit-num"
          >{String(countdown.days).padStart(2, "0")}</span
        >
        <span class="nyl-unit-label">DAYS</span>
      </div>
      <div class="nyl-unit">
        <span class="nyl-unit-num">{pad2(countdown.hours)}</span>
        <span class="nyl-unit-label">HRS</span>
      </div>
      <div class="nyl-unit">
        <span class="nyl-unit-num">{pad2(countdown.minutes)}</span>
        <span class="nyl-unit-label">MIN</span>
      </div>
      <div class="nyl-unit">
        <span class="nyl-unit-num">{pad2(countdown.seconds)}</span>
        <span class="nyl-unit-label">SEC</span>
      </div>
    </div>

    <p class="nyl-lock-desc">
      {year} 年元旦 0:00（JST）の解禁まで、通信面アートワークは封印されています。
    </p>

    {#if latestUnlockedYear !== year}
      <button
        type="button"
        class="nyl-past-btn"
        onclick={() => onSelectYear(latestUnlockedYear)}
      >
        解禁済みの {latestUnlockedYear} 年を見る
      </button>
    {/if}
  </div>
</div>

<style>
  .nyl-lock-card {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    background:
      radial-gradient(
        circle at 85% 15%,
        rgba(220, 38, 38, 0.22),
        transparent 46%
      ),
      radial-gradient(
        circle at 15% 88%,
        rgba(245, 158, 11, 0.16),
        transparent 50%
      ),
      linear-gradient(160deg, #16131a 0%, #100e14 55%, #191117 100%);
    color: #f4efe6;
    border-radius: inherit;
    overflow: hidden;
    font-family:
      "JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo,
      Consolas, monospace;
  }

  .nyl-terminal-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    padding: 0.7rem 0.85rem;
    background: rgba(255, 255, 255, 0.04);
    border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  }

  .nyl-terminal-dots {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    flex-shrink: 0;
  }

  .dot {
    width: 0.52rem;
    height: 0.52rem;
    border-radius: 999px;
  }

  .dot-red {
    background: #ef4444;
  }

  .dot-amber {
    background: #f59e0b;
  }

  .dot-green {
    background: #10b981;
  }

  .nyl-terminal-file {
    font-size: 0.72rem;
    color: rgba(244, 239, 230, 0.65);
    letter-spacing: 0.02em;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nyl-pending-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.22rem 0.5rem;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.42);
    color: #fcd34d;
    font-size: 0.64rem;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .nyl-pulse-dot {
    width: 0.42rem;
    height: 0.42rem;
    border-radius: 999px;
    background: #fbbf24;
    box-shadow: 0 0 8px rgba(251, 191, 36, 0.8);
    animation: nyl-pulse 1.8s ease-in-out infinite;
  }

  @keyframes nyl-pulse {
    0%,
    100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.42;
      transform: scale(0.82);
    }
  }

  .nyl-lock-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 1.15rem;
    padding: 1.25rem 1.05rem;
    text-align: center;
  }

  .nyl-code-panel {
    width: 100%;
    padding: 0.85rem 0.9rem;
    border-radius: 0.65rem;
    background: rgba(8, 7, 12, 0.72);
    border: 1px solid rgba(255, 255, 255, 0.1);
    text-align: left;
  }

  .nyl-code-line {
    font-size: clamp(0.95rem, 3.2vw, 1.15rem);
    font-weight: 600;
    line-height: 1.4;
    letter-spacing: 0.01em;
  }

  .tok-kw {
    color: #f472b6;
  }

  .tok-type {
    color: #fcd34d;
  }

  .tok-punc {
    color: #e5e7eb;
  }

  .nyl-code-comment {
    margin-top: 0.38rem;
    font-size: 0.72rem;
    color: rgba(209, 213, 219, 0.62);
  }

  .nyl-countdown-grid {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.48rem;
  }

  .nyl-unit {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0.65rem 0.25rem;
    border-radius: 0.6rem;
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .nyl-unit-num {
    font-size: clamp(1.1rem, 4vw, 1.45rem);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: #fff7ed;
    line-height: 1.15;
  }

  .nyl-unit-label {
    margin-top: 0.22rem;
    font-size: 0.62rem;
    letter-spacing: 0.1em;
    color: rgba(252, 211, 77, 0.78);
  }

  .nyl-lock-desc {
    margin: 0;
    max-width: 28ch;
    font-family: "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif;
    font-size: 0.8rem;
    line-height: 1.65;
    color: rgba(244, 239, 230, 0.8);
  }

  .nyl-past-btn {
    padding: 0.58rem 1rem;
    border-radius: 999px;
    border: 1px solid rgba(252, 211, 77, 0.48);
    background: rgba(185, 28, 28, 0.28);
    color: #fef3c7;
    font-family: "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.2s ease,
      border-color 0.2s ease,
      transform 0.15s ease;
  }

  .nyl-past-btn:hover {
    background: rgba(185, 28, 28, 0.5);
    border-color: rgba(252, 211, 77, 0.8);
  }

  .nyl-past-btn:focus-visible {
    outline: 2px solid #fcd34d;
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .nyl-pulse-dot {
      animation: none;
    }

    .nyl-past-btn {
      transition: none;
    }
  }
</style>
