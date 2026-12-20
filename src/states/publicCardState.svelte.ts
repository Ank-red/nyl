/**
 * 公開年賀状ビューの Svelte 5 Runes 状態管理（URL 解析・私書箱復号・解禁タイマー・3D 操作）
 */

import type {} from "svelte";
import { CARD_ARCHIVE, getCardByYear } from "../core/cardArchive.ts";
import {
  createFallbackPublicGreeting,
  decryptPublicBoxEnvelope,
  drawOmikuji,
  formatCountdownParts,
  getGreetingForYear,
  getNewYearUnlockTimestampMs,
  isEncryptedBoxEnvelope,
  isYearUnlocked,
  parseCardRoute,
  splitPostalCodeDigits,
} from "../core/publicCardLogic.ts";
import type { CountdownParts } from "../core/publicCardLogic.ts";
import { CURRENT_NEW_YEAR } from "../core/types.ts";
import type {
  CardArchiveEntry,
  DecryptedBoxPayload,
  OmikujiResult,
  YearGreetingPayload,
} from "../core/types.ts";

const TICK_INTERVAL_MS = 1_000;
const MAX_TILT_DEG = 6.5;

/**
 * 公開年賀状ビューの状態・タイマー・復号・UI 操作を集約する Svelte 5 Runes 状態管理
 */
export class PublicCardState {
  selectedYear = $state<number>(CURRENT_NEW_YEAR);
  isFlipped = $state<boolean>(false);
  nowMs = $state<number>(Date.now());
  previewRequested = $state<boolean>(false);
  boxPayload = $state<DecryptedBoxPayload>(
    createFallbackPublicGreeting(CURRENT_NEW_YEAR),
  );
  isPersonalized = $state<boolean>(false);
  isGuideOpen = $state<boolean>(false);
  isOmikujiOpen = $state<boolean>(false);
  omikujiResult = $state<OmikujiResult | null>(null);
  tiltX = $state<number>(0);
  tiltY = $state<number>(0);
  prefersReducedMotion = $state<boolean>(false);

  /** 歴代年賀状アーカイブ一覧 */
  readonly availableYears: readonly CardArchiveEntry[] = CARD_ARCHIVE;

  /**
   * 選択中の年の通信面が解禁済みか
   *
   * `?preview=true` 解除は `import.meta.env.DEV` が `true` の開発環境限定。
   */
  readonly isCurrentYearUnlocked: boolean = $derived(
    isYearUnlocked(this.selectedYear, this.nowMs, {
      previewRequested: this.previewRequested,
      allowDevPreview: import.meta.env.DEV,
    }),
  );

  /** 開発環境限定の未解禁プレビュー解除が有効になっているか */
  readonly isDevPreviewActive: boolean = $derived(
    import.meta.env.DEV &&
      this.previewRequested &&
      this.nowMs < getNewYearUnlockTimestampMs(this.selectedYear),
  );

  /** 選択中の年の通信面カードメタデータ（欠番時は最新年へフォールバック） */
  readonly currentCard: CardArchiveEntry = $derived(
    getCardByYear(this.selectedYear),
  );

  /** 選択中の年の縦書き挨拶・お年玉データ */
  readonly currentGreeting: YearGreetingPayload = $derived(
    getGreetingForYear(this.boxPayload, this.selectedYear),
  );

  /** 7 桁郵便番号枠に表示する 1 桁ずつの数字配列 */
  readonly postalDigits: string[] = $derived(
    splitPostalCodeDigits(this.boxPayload.postalCode),
  );

  /** 選択中の年の元旦 0:00（JST）解禁タイムスタンプ */
  readonly unlockTimestampMs: number = $derived(
    getNewYearUnlockTimestampMs(this.selectedYear),
  );

  /** 元旦までの残りカウントダウンパーツ */
  readonly countdown: CountdownParts = $derived(
    formatCountdownParts(this.unlockTimestampMs, this.nowMs),
  );

  /** 解禁済みの最新アーカイブ年（未解禁画面からのショートカット用） */
  readonly latestUnlockedYear: number = $derived.by(() => {
    const unlocked = CARD_ARCHIVE.find((entry) =>
      isYearUnlocked(entry.year, this.nowMs),
    );
    return unlocked ? unlocked.year : 2026;
  });

  private activeRequestToken = 0;

  /**
   * ブラウザ環境へマウントし、URL 解析・私書箱復号・1 秒タイマー・モーション軽減監視を開始する
   */
  mount(): () => void {
    if (typeof window === "undefined") {
      return () => {};
    }

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.prefersReducedMotion = motionQuery.matches;
    const handleMotionChange = (event: MediaQueryListEvent): void => {
      this.prefersReducedMotion = event.matches;
      if (event.matches) {
        this.resetTilt();
      }
    };
    motionQuery.addEventListener("change", handleMotionChange);

    const syncFromLocation = (): void => {
      void this.applyCurrentLocation();
    };
    syncFromLocation();

    window.addEventListener("hashchange", syncFromLocation);
    window.addEventListener("popstate", syncFromLocation);

    const handleKeydown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") {
        return;
      }
      if (this.isOmikujiOpen) {
        this.closeOmikuji();
      } else if (this.isGuideOpen) {
        this.closeGuide();
      }
    };
    window.addEventListener("keydown", handleKeydown);

    const timerId = window.setInterval(() => {
      this.nowMs = Date.now();
    }, TICK_INTERVAL_MS);

    return () => {
      window.clearInterval(timerId);
      motionQuery.removeEventListener("change", handleMotionChange);
      window.removeEventListener("hashchange", syncFromLocation);
      window.removeEventListener("popstate", syncFromLocation);
      window.removeEventListener("keydown", handleKeydown);
    };
  }

  private async applyCurrentLocation(): Promise<void> {
    if (typeof window === "undefined") {
      return;
    }

    const route = parseCardRoute(
      window.location.pathname,
      window.location.search,
      window.location.hash,
    );

    this.previewRequested = route.previewRequested;
    if (route.requestedYear !== null) {
      const resolvedYear = getCardByYear(route.requestedYear).year;
      this.selectedYear = resolvedYear;
    }

    if (!route.boxId || !route.keyBase64Url) {
      this.resetToPublicFallback();
      return;
    }

    await this.loadPrivateBox(route.boxId, route.keyBase64Url);
  }

  private resetToPublicFallback(): void {
    this.isPersonalized = false;
    this.boxPayload = createFallbackPublicGreeting(this.selectedYear);
  }

  private async loadPrivateBox(
    boxId: string,
    keyBase64Url: string,
  ): Promise<void> {
    const token = ++this.activeRequestToken;

    try {
      const response = await fetch(`/api/boxes/${encodeURIComponent(boxId)}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        referrerPolicy: "no-referrer",
      });

      if (token !== this.activeRequestToken) {
        return;
      }
      if (!response.ok) {
        this.resetToPublicFallback();
        return;
      }

      const body: unknown = await response.json();
      if (token !== this.activeRequestToken || !isEncryptedBoxEnvelope(body)) {
        this.resetToPublicFallback();
        return;
      }

      const decrypted = await decryptPublicBoxEnvelope(
        boxId,
        keyBase64Url,
        body,
      );
      if (token !== this.activeRequestToken) {
        return;
      }
      if (!decrypted) {
        this.resetToPublicFallback();
        return;
      }

      this.boxPayload = decrypted;
      this.isPersonalized = true;
    } catch {
      if (token === this.activeRequestToken) {
        this.resetToPublicFallback();
      }
    }
  }

  /**
   * 表示する年を切り替える（欠番年指定時も安全にアーカイブ年へ寄せる）
   */
  selectYear(year: number): void {
    const resolved = getCardByYear(year).year;
    this.selectedYear = resolved;
    if (!this.isPersonalized) {
      this.boxPayload = createFallbackPublicGreeting(resolved);
    }
  }

  /**
   * 宛名面（表面）と通信面（裏面）を反転させる
   */
  toggleFlip(): void {
    this.isFlipped = !this.isFlipped;
    this.resetTilt();
  }

  /**
   * ポインタ位置から微細な 3D チルト角度を更新する
   */
  handlePointerMove(event: PointerEvent, rect: DOMRect): void {
    if (
      this.prefersReducedMotion ||
      event.pointerType === "touch" ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return;
    }

    const normX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const normY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    const clampedX = Math.max(-1, Math.min(1, normX));
    const clampedY = Math.max(-1, Math.min(1, normY));

    this.tiltX = Number((-clampedY * MAX_TILT_DEG).toFixed(2));
    this.tiltY = Number((clampedX * MAX_TILT_DEG).toFixed(2));
  }

  /**
   * チルト角度を初期位置へ戻す
   */
  resetTilt(): void {
    this.tiltX = 0;
    this.tiltY = 0;
  }

  /**
   * おみくじを 1 回引いてモーダルを開く
   */
  openOmikuji(): void {
    this.omikujiResult = drawOmikuji();
    this.isOmikujiOpen = true;
  }

  /**
   * モーダルを開いたままおみくじを引き直す
   */
  redrawOmikuji(): void {
    const prevTitle = this.omikujiResult?.title;
    let next = drawOmikuji();
    for (let i = 0; i < 3 && next.title === prevTitle; i++) {
      next = drawOmikuji();
    }
    this.omikujiResult = next;
  }

  /**
   * おみくじモーダルを閉じる
   */
  closeOmikuji(): void {
    this.isOmikujiOpen = false;
  }

  /**
   * 案内・歴代一覧ドロワーを開く
   */
  openGuide(): void {
    this.isGuideOpen = true;
  }

  /**
   * 案内・歴代一覧ドロワーを閉じる
   */
  closeGuide(): void {
    this.isGuideOpen = false;
  }

  /**
   * 案内・歴代一覧ドロワーの開閉をトグルする
   */
  toggleGuide(): void {
    this.isGuideOpen = !this.isGuideOpen;
  }
}

/**
 * 公開年賀状ビュー用の新しい `PublicCardState` インスタンスを生成する。
 */
export function createPublicCardState(): PublicCardState {
  return new PublicCardState();
}
