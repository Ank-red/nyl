<script lang="ts">
  /** 公開年賀状の裏面・通信面コンポーネント（未解禁時は画像を DOM にマウントせず待機画面を表示） */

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
    overflow: hidden;
    border-radius: 0.9rem;
    box-shadow:
      0 26px 60px rgba(0, 0, 0, 0.52),
      0 4px 16px rgba(0, 0, 0, 0.28);
    -webkit-backface-visibility: hidden;
    backface-visibility: hidden;
  }

  /* 裏面：通信面 */
  .nyl-face-back {
    background: #140f12;
    border: 1px solid rgba(252, 211, 77, 0.26);
    transform: rotateY(180deg);
  }

  .nyl-artwork-wrap {
    position: relative;
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 100%;
    background: #1a1214;
  }

  .nyl-artwork-picture {
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 100%;
  }

  .nyl-artwork-img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .nyl-artwork-caption {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.6rem 0.85rem;
    font-size: 0.76rem;
    color: #fffaf0;
    background: linear-gradient(
      180deg,
      rgba(16, 10, 12, 0) 0%,
      rgba(16, 10, 12, 0.82) 100%
    );
  }

  .nyl-artwork-year {
    flex-shrink: 0;
    padding: 0.12rem 0.45rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-weight: 700;
    background: rgba(185, 28, 28, 0.82);
    border-radius: 999px;
  }

  .nyl-artwork-title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .nyl-face {
      -webkit-backface-visibility: visible;
      backface-visibility: visible;
      transition: opacity 0.2s ease;
    }

    .nyl-face-back {
      transform: none;
    }

    :global(.nyl-card-body:not(.flipped)) .nyl-face-back {
      visibility: hidden;
      opacity: 0;
      pointer-events: none;
    }
  }
</style>
