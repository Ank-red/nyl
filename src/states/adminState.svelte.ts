/**
 * 管理画面 `/admin` の Svelte 5 Runes 状態管理（IndexedDB 自動保存・編集・E2EE 同期・一括公開）
 */

import type {} from "svelte";
import {
  createEmptyAdminVault,
  loadLocalAdminVault,
  parseAdminBackupJson,
  saveLocalAdminVault,
  serializeAdminBackupJson,
} from "../core/adminDb.ts";
import {
  AdminApiError,
  buildRecipientShareUrl,
  buildShareGreetingText,
  publishAllBoxes,
  pullRemoteVault,
  pushRemoteVault,
} from "../core/adminVaultClient.ts";
import { CARD_ARCHIVE, getCardByYear } from "../core/cardArchive.ts";
import {
  generateLotteryNumber,
  generateRecipientBoxId,
  generateRecipientKeyBase64Url,
  generateUniqueFictionalAddress,
} from "../core/fictionalAddress.ts";
import { CURRENT_NEW_YEAR } from "../core/types.ts";
import type {
  AdminRecipientEntry,
  AdminVaultPayload,
  YearGreetingPayload,
} from "../core/types.ts";

/** 宛先一覧の送付済みフィルタ種別 */
export type SentFilterMode = "all" | "unsent" | "sent";

/** プレビュー表裏モード */
export type PreviewSideMode = "address" | "artwork";

/** リモート E2EE 同期ステータス */
export type SyncStatusKind =
  "idle" | "syncing" | "success" | "error" | "conflict";

/** トースト通知モデル */
export interface AdminToastState {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
}

const DEFAULT_GREETING_MESSAGE =
  "謹んで新年のご挨拶を申し上げます。\n旧年中は大変お世話になりました。\n本年も変わらぬお付き合いのほどよろしくお願い申し上げます。";

/**
 * `/admin` 管理画面の Svelte 5 Runes 状態管理クラス。
 * 永続化・バックアップ・リモート送信前には必ず `structuredClone($state.snapshot(...))` を通す。
 */
export class AdminDashboardState {
  vault = $state<AdminVaultPayload>(createEmptyAdminVault(CURRENT_NEW_YEAR));
  selectedRecipientId = $state<string | null>(null);
  searchQuery = $state("");
  sentFilter = $state<SentFilterMode>("all");
  targetYear = $state<number>(CURRENT_NEW_YEAR);
  previewSide = $state<PreviewSideMode>("address");

  // E2EE 同期・公開状態（認証情報はメモリのみ保持し永続化しない）
  adminToken = $state("");
  passphrase = $state("");
  apiBaseUrl = $state("");
  remoteRevision = $state<number>(0);
  syncStatus = $state<SyncStatusKind>("idle");
  syncMessage = $state("ローカル台帳は IndexedDB へ自動保存されます。");
  lastSyncedAt = $state<string | null>(null);

  isInitialized = $state(false);
  isBusy = $state(false);
  toast = $state<AdminToastState | null>(null);

  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private toastSeq = 0;
  private persistChain: Promise<void> = Promise.resolve();

  /** 選択可能な年リスト（降順・重複なし） */
  readonly availableYears = $derived.by(() => {
    const yearSet = new Set<number>([CURRENT_NEW_YEAR, this.targetYear]);
    for (const card of CARD_ARCHIVE) {
      yearSet.add(card.year);
    }
    for (const recipient of this.vault.recipients) {
      for (const yearKey of Object.keys(recipient.years)) {
        const parsed = Number.parseInt(yearKey, 10);
        if (Number.isInteger(parsed)) {
          yearSet.add(parsed);
        }
      }
    }
    return [...yearSet].sort((a, b) => b - a);
  });

  /** 検索・送付フィルタ適用後の宛先リスト */
  readonly filteredRecipients = $derived.by(() => {
    const keyword = this.searchQuery.trim().toLowerCase();
    const yearKey = String(this.targetYear);

    return this.vault.recipients.filter((entry) => {
      const isSent = Boolean(entry.sentYears[yearKey]);
      if (this.sentFilter === "sent" && !isSent) {
        return false;
      }
      if (this.sentFilter === "unsent" && isSent) {
        return false;
      }
      if (keyword.length === 0) {
        return true;
      }
      const haystack = [
        entry.recipientName,
        entry.honorific,
        entry.id,
        entry.postalCode,
        entry.addressVertical,
        entry.note ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });
  });

  /** 現在選択中の宛先レコード */
  readonly selectedRecipient = $derived.by(() => {
    if (!this.selectedRecipientId) {
      return null;
    }
    return (
      this.vault.recipients.find((r) => r.id === this.selectedRecipientId) ??
      null
    );
  });

  /** 選択中宛先の対象年データ（未作成時は null） */
  readonly selectedYearGreeting = $derived.by(() => {
    const entry = this.selectedRecipient;
    if (!entry) {
      return null;
    }
    return entry.years[String(this.targetYear)] ?? null;
  });

  /** 対象年基準の送付統計 */
  readonly stats = $derived.by(() => {
    const yearKey = String(this.targetYear);
    const total = this.vault.recipients.length;
    let sentCount = 0;
    for (const entry of this.vault.recipients) {
      if (entry.sentYears[yearKey]) {
        sentCount += 1;
      }
    }
    return {
      total,
      sentCount,
      unsentCount: total - sentCount,
    };
  });

  /**
   * IndexedDB / バックアップ / API 送信前に Svelte 5 `$state` Proxy を完全に剥がしたディープクローンを返す。
   */
  getCleanVaultSnapshot(): AdminVaultPayload {
    return structuredClone($state.snapshot(this.vault));
  }

  /**
   * 画面初期化：IndexedDB からローカル台帳を復元する。
   */
  async init(): Promise<void> {
    if (this.isInitialized) {
      return;
    }
    try {
      const loaded = await loadLocalAdminVault();
      if (loaded) {
        this.vault = loaded;
        this.targetYear = loaded.defaultYear;
        this.selectedRecipientId = loaded.recipients[0]?.id ?? null;
        this.syncMessage = `ローカル台帳を復元しました（${loaded.recipients.length} 件）。`;
      } else {
        this.vault = createEmptyAdminVault(CURRENT_NEW_YEAR);
        this.targetYear = CURRENT_NEW_YEAR;
        this.selectedRecipientId = null;
      }
    } catch (error) {
      this.showToast(
        error instanceof Error
          ? error.message
          : "ローカル台帳の読み込みに失敗しました。",
        "error",
      );
    } finally {
      this.isInitialized = true;
    }
  }

  /**
   * 通知トーストを表示する。
   */
  showToast(
    message: string,
    tone: "info" | "success" | "error" = "info",
  ): void {
    this.toastSeq += 1;
    this.toast = {
      id: this.toastSeq,
      message,
      tone,
    };
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.toast = null;
      this.toastTimer = null;
    }, 3600);
  }

  dismissToast(): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toast = null;
  }

  private touchVaultAndPersist(): void {
    this.vault.updatedAt = new Date().toISOString();
    const cleanSnapshot = this.getCleanVaultSnapshot();
    this.persistChain = this.persistChain
      .then(() => saveLocalAdminVault(cleanSnapshot))
      .catch(() => {
        this.showToast("ローカル自動保存に失敗しました。", "error");
      });
  }

  private collectUsedPostalCodes(extraExclude?: string): Set<string> {
    const used = new Set<string>();
    for (const entry of this.vault.recipients) {
      if (entry.postalCode.trim().length > 0) {
        used.add(entry.postalCode);
      }
    }
    if (extraExclude && extraExclude.trim().length > 0) {
      used.add(extraExclude);
    }
    return used;
  }

  private createYearGreetingTemplate(year: number): YearGreetingPayload {
    const card = getCardByYear(year);
    return {
      year,
      cardYear: card.year,
      message: DEFAULT_GREETING_MESSAGE,
      lotteryNumber: generateLotteryNumber(year),
    };
  }

  /**
   * 新規宛先を追加し、一意な私書箱 ID・256-bit 鍵・固有架空住所・お年玉番号を自動発行する。
   */
  addRecipient(): AdminRecipientEntry {
    const existingIds = new Set(this.vault.recipients.map((r) => r.id));
    let id = generateRecipientBoxId();
    while (existingIds.has(id)) {
      id = generateRecipientBoxId();
    }

    const usedPostalCodes = this.collectUsedPostalCodes();
    const fictional = generateUniqueFictionalAddress(usedPostalCodes);
    const yearKey = String(this.targetYear);
    const now = new Date().toISOString();

    const newEntry: AdminRecipientEntry = {
      id,
      keyBase64Url: generateRecipientKeyBase64Url(),
      recipientName: `新規宛先 ${this.vault.recipients.length + 1}`,
      honorific: "様",
      postalCode: fictional.postalCode,
      addressVertical: fictional.addressVertical,
      showAddress: true,
      sentYears: { [yearKey]: false },
      years: {
        [yearKey]: this.createYearGreetingTemplate(this.targetYear),
      },
      note: "",
      updatedAt: now,
    };

    this.vault.recipients = [newEntry, ...this.vault.recipients];
    this.selectedRecipientId = newEntry.id;
    this.touchVaultAndPersist();
    this.showToast(
      `宛先を追加しました（架空郵便番号 ${fictional.postalCode}）。`,
      "success",
    );
    return newEntry;
  }

  /**
   * 指定した宛先を削除する。
   */
  deleteRecipient(id: string): void {
    const index = this.vault.recipients.findIndex((r) => r.id === id);
    if (index < 0) {
      return;
    }
    const targetName =
      this.vault.recipients[index]?.recipientName || "選択中の宛先";
    this.vault.recipients = this.vault.recipients.filter((r) => r.id !== id);
    if (this.selectedRecipientId === id) {
      this.selectedRecipientId = this.vault.recipients[0]?.id ?? null;
    }
    this.touchVaultAndPersist();
    this.showToast(`「${targetName}」を削除しました。`, "info");
  }

  /**
   * 宛先を選択する。
   */
  selectRecipient(id: string): void {
    this.selectedRecipientId = id;
  }

  /**
   * 対象年を切り替える。
   */
  setTargetYear(year: number): void {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return;
    }
    this.targetYear = year;
    this.vault.defaultYear = year;
    this.touchVaultAndPersist();
  }

  /**
   * 選択中（または指定）宛先の固有架空住所をワンクリック再抽選する。
   */
  rerollFictionalAddress(id?: string): void {
    const targetId = id ?? this.selectedRecipientId;
    if (!targetId) {
      return;
    }
    const entry = this.vault.recipients.find((r) => r.id === targetId);
    if (!entry) {
      return;
    }

    const usedPostalCodes = this.collectUsedPostalCodes(entry.postalCode);
    const nextAddress = generateUniqueFictionalAddress(usedPostalCodes);
    entry.postalCode = nextAddress.postalCode;
    entry.addressVertical = nextAddress.addressVertical;
    entry.updatedAt = new Date().toISOString();
    this.touchVaultAndPersist();
    this.showToast(
      `架空住所を再抽選しました（〒${nextAddress.postalCode}）。`,
      "success",
    );
  }

  /**
   * 選択中宛先の基本フィールドを更新する。
   */
  updateSelectedRecipient(
    patch: Partial<
      Pick<
        AdminRecipientEntry,
        | "recipientName"
        | "honorific"
        | "postalCode"
        | "addressVertical"
        | "showAddress"
        | "note"
      >
    >,
  ): void {
    const entry = this.selectedRecipient;
    if (!entry) {
      return;
    }
    if (patch.recipientName !== undefined) {
      entry.recipientName = patch.recipientName;
    }
    if (patch.honorific !== undefined) {
      entry.honorific = patch.honorific;
    }
    if (patch.postalCode !== undefined) {
      entry.postalCode = patch.postalCode;
    }
    if (patch.addressVertical !== undefined) {
      entry.addressVertical = patch.addressVertical;
    }
    if (patch.showAddress !== undefined) {
      entry.showAddress = patch.showAddress;
    }
    if (patch.note !== undefined) {
      entry.note = patch.note;
    }
    entry.updatedAt = new Date().toISOString();
    this.touchVaultAndPersist();
  }

  /**
   * 選択中宛先の架空住所表示 ON/OFF を切り替える。
   */
  toggleShowAddress(id?: string): void {
    const targetId = id ?? this.selectedRecipientId;
    if (!targetId) {
      return;
    }
    const entry = this.vault.recipients.find((r) => r.id === targetId);
    if (!entry) {
      return;
    }
    entry.showAddress = !entry.showAddress;
    entry.updatedAt = new Date().toISOString();
    this.touchVaultAndPersist();
  }

  /**
   * 指定宛先・指定年の送付済みステータスを切り替える。
   */
  toggleSentYear(id: string, year: number = this.targetYear): void {
    const entry = this.vault.recipients.find((r) => r.id === id);
    if (!entry) {
      return;
    }
    const yearKey = String(year);
    entry.sentYears[yearKey] = !entry.sentYears[yearKey];
    entry.updatedAt = new Date().toISOString();
    this.touchVaultAndPersist();
  }

  /**
   * 選択中宛先の対象年挨拶枠を確保して更新する。
   */
  updateSelectedYearGreeting(
    patch: Partial<
      Pick<YearGreetingPayload, "cardYear" | "message" | "lotteryNumber">
    >,
  ): void {
    const entry = this.selectedRecipient;
    if (!entry) {
      return;
    }
    const yearKey = String(this.targetYear);
    const current =
      entry.years[yearKey] ?? this.createYearGreetingTemplate(this.targetYear);

    entry.years[yearKey] = {
      year: this.targetYear,
      cardYear: patch.cardYear ?? current.cardYear,
      message: patch.message ?? current.message,
      lotteryNumber: patch.lotteryNumber ?? current.lotteryNumber,
    };
    entry.updatedAt = new Date().toISOString();
    this.touchVaultAndPersist();
  }

  /**
   * 選択中宛先の対象年お年玉番号を再抽選する。
   */
  rerollLotteryNumber(): void {
    if (!this.selectedRecipient) {
      return;
    }
    const nextNumber = generateLotteryNumber(this.targetYear);
    this.updateSelectedYearGreeting({ lotteryNumber: nextNumber });
    this.showToast(`お年玉番号を更新しました（${nextNumber}）。`, "info");
  }

  /**
   * 全宛先に `targetYear + 1` の翌年雛形枠を一括追加し、対象年を翌年へ切り替える。
   */
  addNextYearSlotForAll(): number {
    const nextYear = this.targetYear + 1;
    if (nextYear > 2100) {
      this.showToast("追加可能な年上限（2100 年）に達しています。", "error");
      return 0;
    }
    if (this.vault.recipients.length === 0) {
      this.showToast(
        "宛先が 0 件のため翌年枠を追加できません。先に宛先を追加してください。",
        "info",
      );
      return 0;
    }

    const nextYearKey = String(nextYear);
    const now = new Date().toISOString();
    let addedCount = 0;

    for (const entry of this.vault.recipients) {
      if (!entry.years[nextYearKey]) {
        entry.years[nextYearKey] = this.createYearGreetingTemplate(nextYear);
        addedCount += 1;
      }
      if (entry.sentYears[nextYearKey] === undefined) {
        entry.sentYears[nextYearKey] = false;
      }
      entry.updatedAt = now;
    }

    this.targetYear = nextYear;
    this.vault.defaultYear = nextYear;
    this.touchVaultAndPersist();
    this.showToast(
      `${nextYear} 年枠を ${addedCount} 件の宛先へ一括追加しました。`,
      "success",
    );
    return addedCount;
  }

  /**
   * 指定宛先の共有 URL を生成する。
   */
  getShareUrl(origin: string, entry?: AdminRecipientEntry | null): string {
    const target = entry ?? this.selectedRecipient;
    if (!target) {
      return "";
    }
    return buildRecipientShareUrl(origin, target);
  }

  /**
   * 共有 URL をクリップボードへコピーする。
   */
  async copyShareUrl(
    origin: string,
    entry?: AdminRecipientEntry | null,
  ): Promise<void> {
    const target = entry ?? this.selectedRecipient;
    if (!target) {
      return;
    }
    const url = buildRecipientShareUrl(origin, target);
    await this.writeClipboard(
      url,
      `「${target.recipientName || target.id}」の専用 URL をコピーしました。`,
    );
  }

  /**
   * 挨拶文付き共有メッセージをクリップボードへコピーする。
   */
  async copyShareGreeting(
    origin: string,
    entry?: AdminRecipientEntry | null,
  ): Promise<void> {
    const target = entry ?? this.selectedRecipient;
    if (!target) {
      return;
    }
    const text = buildShareGreetingText(origin, target, this.targetYear);
    await this.writeClipboard(
      text,
      `「${target.recipientName || target.id}」向けの挨拶文付きリンクをコピーしました。`,
    );
  }

  private async writeClipboard(
    text: string,
    successMessage: string,
  ): Promise<void> {
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(text);
        this.showToast(successMessage, "success");
        return;
      }
      throw new Error("クリップボード API を利用できません。");
    } catch {
      this.showToast(
        "クリップボードへのコピーに失敗しました。URL 欄から手動コピーしてください。",
        "error",
      );
    }
  }

  /**
   * 現在の管理台帳を JSON バックアップ文字列へ書き出す（`$state.snapshot()` 経由）。
   */
  exportBackupJson(): string {
    const cleanSnapshot = this.getCleanVaultSnapshot();
    return serializeAdminBackupJson(cleanSnapshot);
  }

  /**
   * JSON バックアップ文字列を厳格検証付きでインポートしローカル保存する。
   */
  async importBackupJson(rawJson: string): Promise<void> {
    try {
      const imported = parseAdminBackupJson(rawJson);
      this.vault = imported;
      this.targetYear = imported.defaultYear;
      this.selectedRecipientId = imported.recipients[0]?.id ?? null;
      this.touchVaultAndPersist();
      await this.persistChain;
      this.showToast(
        `JSON バックアップを復元しました（${imported.recipients.length} 件）。`,
        "success",
      );
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "JSON バックアップの復元に失敗しました。";
      this.showToast(msg, "error");
      throw error;
    }
  }

  /**
   * リモート E2EE 台帳を取得・復号してローカルへ反映する (`GET /api/admin/vault`)。
   */
  async pullFromRemote(): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.syncStatus = "syncing";
    this.syncMessage = "リモート E2EE 台帳を取得・復号しています…";

    try {
      const result = await pullRemoteVault({
        baseUrl: this.apiBaseUrl,
        adminToken: this.adminToken,
        passphrase: this.passphrase,
      });

      if (!result.exists) {
        this.remoteRevision = 0;
        this.syncStatus = "idle";
        this.syncMessage =
          "リモート台帳はまだ作成されていません（初回保存で作成されます）。";
        this.showToast(this.syncMessage, "info");
        return;
      }

      this.vault = result.payload;
      this.targetYear = result.payload.defaultYear;
      this.selectedRecipientId = result.payload.recipients[0]?.id ?? null;
      this.remoteRevision = result.revision;
      this.lastSyncedAt = result.updatedAt;
      this.syncStatus = "success";
      this.syncMessage = `リモート台帳を取得しました（rev.${result.revision} / ${result.payload.recipients.length} 件）。`;
      this.touchVaultAndPersist();
      await this.persistChain;
      this.showToast(this.syncMessage, "success");
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "リモート台帳の取得に失敗しました。";
      this.syncStatus = "error";
      this.syncMessage = msg;
      this.showToast(msg, "error");
    } finally {
      this.isBusy = false;
    }
  }

  /**
   * ローカル台帳をゼロ知識暗号化してリモートへ保存する (`PUT /api/admin/vault`)。
   */
  async pushToRemote(): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.syncStatus = "syncing";
    this.syncMessage =
      "PBKDF2 (210,000 回) で暗号化してリモート保存しています…";

    try {
      const cleanSnapshot = this.getCleanVaultSnapshot();
      const result = await pushRemoteVault({
        baseUrl: this.apiBaseUrl,
        adminToken: this.adminToken,
        passphrase: this.passphrase,
        expectedRevision: this.remoteRevision,
        payload: cleanSnapshot,
      });

      this.remoteRevision = result.revision;
      this.lastSyncedAt = result.updatedAt;
      this.syncStatus = "success";
      this.syncMessage = `リモート E2EE 台帳を保存しました（rev.${result.revision}）。`;
      this.showToast(this.syncMessage, "success");
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "リモート台帳の保存に失敗しました。";
      if (error instanceof AdminApiError && error.status === 409) {
        this.syncStatus = "conflict";
      } else {
        this.syncStatus = "error";
      }
      this.syncMessage = msg;
      this.showToast(msg, "error");
    } finally {
      this.isBusy = false;
    }
  }

  /**
   * 全宛先の公開用私書箱を毎回新規 IV で暗号化し、一括公開する (`POST /api/admin/publish`)。
   */
  async publishBoxes(): Promise<void> {
    if (this.isBusy) {
      return;
    }
    const cleanSnapshot = this.getCleanVaultSnapshot();
    if (cleanSnapshot.recipients.length === 0) {
      this.showToast("公開対象の宛先が 0 件です。", "info");
      return;
    }

    this.isBusy = true;
    this.syncStatus = "syncing";
    this.syncMessage = `${cleanSnapshot.recipients.length} 件の私書箱を新規 IV で暗号化・一括公開しています…`;

    try {
      const result = await publishAllBoxes({
        baseUrl: this.apiBaseUrl,
        adminToken: this.adminToken,
        recipients: cleanSnapshot.recipients,
      });

      this.lastSyncedAt = result.updatedAt;
      this.syncStatus = "success";
      this.syncMessage = `個別私書箱 ${result.publishedCount} 件を公開 KV へ一括公開しました。`;
      this.showToast(this.syncMessage, "success");
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "私書箱の一括公開に失敗しました。";
      this.syncStatus = "error";
      this.syncMessage = msg;
      this.showToast(msg, "error");
    } finally {
      this.isBusy = false;
    }
  }
}

/** 管理画面シングルトン状態 */
export const adminState = new AdminDashboardState();
