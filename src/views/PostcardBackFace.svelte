<script lang="ts">
  /**
   * 公開年賀状の裏面・通信面コンポーネント（未解禁時は画像を DOM にマウントせず待機画面を表示）
   */

  import type { CountdownParts } from "../core/publicCardLogic.ts";
  import type { CardArchiveEntry } from "../core/types.ts";
  import PostcardPromiseCountdown from "./PostcardPromiseCountdown.svelte";

  interface Props {
    selectedYear: number;
    currentCard: CardArchiveEntry;
    isUnlocked: boolean;
    countdown: CountdownParts;
    latestUnlockedYear: number;
    isFlipped: boolean;
    onSelectYear: (year: number) => void;
  }

  const {
    selectedYear,
    currentCard,
    isUnlocked,
    countdown,
    latestUnlockedYear,
    isFlipped,
    onSelectYear,
  }: Props = $props();
</script>

<section
  class="nyl-face nyl-face-back"
  aria-label="年賀状の通信面"
  aria-hidden={!isFlipped}
  inert={!isFlipped}
>
  {#if isUnlocked}
    <div class="nyl-artwork-wrap">
      <picture class="nyl-artwork-picture">
        {#if currentCard.avifUrl}
          <source srcset={currentCard.avifUrl} type="image/avif" />
        {/if}
        <img
          class="nyl-artwork-img"
          src={currentCard.imageUrl}
          alt={currentCard.title}
          decoding="async"
        />
      </picture>
      <div class="nyl-artwork-caption">
        <span class="nyl-artwork-year">{currentCard.year}</span>
        <span class="nyl-artwork-title">
          {currentCard.title}
        </span>
      </div>
    </div>
  {:else}
    <PostcardPromiseCountdown
      year={selectedYear}
      {countdown}
      {latestUnlockedYear}
      {onSelectYear}
    />
  {/if}
</section>

<style>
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

  @media (prefers-reduced-motion: reduce) {
    .nyl-face {
      backface-visibility: visible;
      -webkit-backface-visibility: visible;
      transition: opacity 0.2s ease;
    }

    .nyl-face-back {
      transform: none;
    }

    :global(.nyl-card-body:not(.flipped)) .nyl-face-back {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }
  }
</style>
