<script lang="ts">
  /**
   * 公開年賀状の新春おみくじ結果モーダルダイアログ
   */

  import type { OmikujiResult } from "../core/types.ts";

  interface Props {
    open: boolean;
    result: OmikujiResult | null;
    onRedraw: () => void;
    onClose: () => void;
  }

  const { open, result, onRedraw, onClose }: Props = $props();
</script>

{#if open && result}
  <div class="nyl-modal-layer">
    <button
      type="button"
      class="nyl-modal-backdrop"
      aria-label="おみくじを閉じる"
      onclick={onClose}
    ></button>

    <div
      class="nyl-omikuji-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="omikuji-modal-title"
    >
      <div class="nyl-omikuji-frame">
        <p class="nyl-omikuji-kicker">ANKRED Nyl 新春おみくじ</p>
        <div class="nyl-omikuji-seal" aria-hidden="true">吉兆</div>
        <h2 id="omikuji-modal-title" class="nyl-omikuji-rank">{result.rank}</h2>
        <p class="nyl-omikuji-subtitle">{result.title}</p>

        <div class="nyl-omikuji-divider" aria-hidden="true"></div>

        <p class="nyl-omikuji-poem">{result.poem}</p>

        <div class="nyl-omikuji-lucky">
          <span class="nyl-lucky-label">縁起物</span>
          <span class="nyl-lucky-value">{result.luckyItem}</span>
        </div>

        <div class="nyl-omikuji-actions">
          <button type="button" class="nyl-btn-redraw" onclick={onRedraw}>
            もう一回引く
          </button>
          <button type="button" class="nyl-btn-close" onclick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .nyl-modal-layer {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 1rem;
  }

  .nyl-modal-backdrop {
    position: fixed;
    inset: 0;
    border: none;
    padding: 0;
    background: rgba(12, 8, 9, 0.72);
    backdrop-filter: blur(5px);
    cursor: pointer;
  }

  .nyl-omikuji-dialog {
    position: relative;
    z-index: 1;
    width: min(92vw, 360px);
    border-radius: 1rem;
    padding: 0.7rem;
    background: linear-gradient(170deg, #fffdf7 0%, #f5ead6 100%);
    color: #291a16;
    box-shadow:
      0 24px 60px rgba(0, 0, 0, 0.55),
      0 0 0 1px rgba(212, 163, 83, 0.45);
    animation: nyl-pop 0.22s ease-out;
  }

  @keyframes nyl-pop {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.96);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .nyl-omikuji-frame {
    border: 2px solid #b91c1c;
    border-radius: 0.68rem;
    padding: 1.35rem 1.2rem 1.2rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    position: relative;
  }

  .nyl-omikuji-kicker {
    margin: 0;
    font-size: 0.72rem;
    letter-spacing: 0.14em;
    color: #991b1b;
    font-weight: 700;
  }

  .nyl-omikuji-seal {
    margin-top: 0.65rem;
    width: 2.3rem;
    height: 2.3rem;
    border-radius: 999px;
    border: 1.5px solid #b91c1c;
    color: #b91c1c;
    font-family: "Shippori Mincho", "Yu Mincho", "Hiragino Mincho ProN", serif;
    font-size: 0.72rem;
    font-weight: 700;
    display: grid;
    place-items: center;
  }

  .nyl-omikuji-rank {
    margin: 0.55rem 0 0;
    font-family: "Shippori Mincho", "Yu Mincho", "Hiragino Mincho ProN", serif;
    font-size: 2rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #991b1b;
    line-height: 1.2;
  }

  .nyl-omikuji-subtitle {
    margin: 0.35rem 0 0;
    font-size: 0.92rem;
    font-weight: 700;
    color: #451a03;
  }

  .nyl-omikuji-divider {
    width: 68%;
    height: 1px;
    margin: 0.9rem 0;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(185, 28, 28, 0.48),
      transparent
    );
  }

  .nyl-omikuji-poem {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.75;
    color: #3f2b22;
  }

  .nyl-omikuji-lucky {
    margin-top: 1rem;
    padding: 0.45rem 0.85rem;
    border-radius: 999px;
    background: rgba(185, 28, 28, 0.08);
    border: 1px solid rgba(185, 28, 28, 0.22);
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    font-size: 0.82rem;
  }

  .nyl-lucky-label {
    font-size: 0.72rem;
    font-weight: 700;
    color: #991b1b;
  }

  .nyl-lucky-value {
    font-weight: 600;
    color: #291a16;
  }

  .nyl-omikuji-actions {
    margin-top: 1.2rem;
    width: 100%;
    display: flex;
    gap: 0.6rem;
  }

  .nyl-btn-redraw,
  .nyl-btn-close {
    flex: 1;
    padding: 0.62rem 0.9rem;
    border-radius: 999px;
    font-size: 0.84rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      border-color 0.18s ease;
  }

  .nyl-btn-redraw {
    border: 1px solid #991b1b;
    background: #b91c1c;
    color: #fffaf0;
  }

  .nyl-btn-redraw:hover {
    background: #991b1b;
  }

  .nyl-btn-close {
    border: 1px solid rgba(41, 26, 22, 0.28);
    background: transparent;
    color: #291a16;
  }

  .nyl-btn-close:hover {
    background: rgba(41, 26, 22, 0.08);
  }

  .nyl-btn-redraw:focus-visible,
  .nyl-btn-close:focus-visible {
    outline: 2px solid #b91c1c;
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .nyl-omikuji-dialog {
      animation: none;
    }

    .nyl-btn-redraw,
    .nyl-btn-close {
      transition: none;
    }
  }
</style>
