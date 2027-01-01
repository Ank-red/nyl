/** 管理画面 `/admin` のリモート E2EE 台帳同期・個別私書箱一括公開オーケストレーション */

import {
  AdminApiError,
  planChangedRecipientsForPublish,
  publishAllBoxes,
  pullRemoteVault,
  pushRemoteVault,
} from "./adminVaultClient.ts";
import type { FetchLike } from "./adminVaultClient.ts";
import type { AdminRecipientEntry, AdminVaultPayload } from "./types.ts";

/** リモート E2EE 同期ステータス */
export type SyncStatusKind =
  "idle" | "syncing" | "success" | "error" | "conflict";

/** 同期 API 接続に必要な認証情報（メモリのみ保持・永続化禁止） */
export interface AdminSyncConnection {
  /** API ベース URL（空欄時は同一オリジン） */
  baseUrl: string;
  /** 管理者 API トークン（Bearer 認証用） */
  adminToken: string;
  /** E2EE 台帳復号・暗号化用パスフレーズ */
  passphrase: string;
  /** テスト用 fetch 互換モック */
  fetchFn?: FetchLike;
}

/** 同期操作結果の共通基底フィールド */
interface AdminSyncOutcomeBase {
  /** UI に表示する同期ステータス */
  syncStatus: SyncStatusKind;
  /** 利用者向け状態メッセージ */
  message: string;
  /** トースト通知のトーン */
  toastTone: "info" | "success" | "error";
}

/** リモート台帳取得（Pull）の結果 */
export type PullSyncOutcome =
  | (AdminSyncOutcomeBase & {
      /** 取得済み台帳が存在した */
      kind: "loaded";
      /** 復号済み管理台帳ペイロード */
      payload: AdminVaultPayload;
      /** 取得したリモートリビジョン番号 */
      revision: number;
      /** 最終更新日時（ISO-8601） */
      updatedAt: string;
    })
  | (AdminSyncOutcomeBase & {
      /** リモート台帳が未作成 */
      kind: "empty";
      /** リビジョン番号（常に 0） */
      revision: 0;
    })
  | (AdminSyncOutcomeBase & {
      /** 取得または復号に失敗 */
      kind: "failed";
    });

/** リモート台帳保存（Push）の結果 */
export type PushSyncOutcome =
  | (AdminSyncOutcomeBase & {
      /** リモート保存に成功 */
      kind: "saved";
      /** 更新後のリモートリビジョン番号 */
      revision: number;
      /** 更新日時（ISO-8601） */
      updatedAt: string;
    })
  | (AdminSyncOutcomeBase & {
      /** 409 競合または通信・暗号化エラー */
      kind: "failed";
    });

/** 個別私書箱一括公開（Publish）の結果 */
export type PublishSyncOutcome =
  | (AdminSyncOutcomeBase & {
      /** 公開対象が 0 件または全件未変更のため KV 書込を見送り */
      kind: "skipped";
      /** 未変更のためスキップされた件数 */
      skippedCount: number;
    })
  | (AdminSyncOutcomeBase & {
      /** 一括公開に成功 */
      kind: "published";
      /** 公開完了件数 */
      publishedCount: number;
      /** 未変更のためスキップした件数 */
      skippedCount: number;
      /** 今回公開した宛先 ID → 最新 SHA-256 ダイジェスト */
      publishedDigests: Record<string, string>;
      /** 公開日時（ISO-8601） */
      updatedAt: string;
    })
  | (AdminSyncOutcomeBase & {
      /** 一括公開に失敗 */
      kind: "failed";
    });

/** リモート E2EE 管理台帳を取得・復号し、UI 反映用の結果モデルを返す。 */
export async function executePullRemoteVault(
  connection: AdminSyncConnection,
): Promise<PullSyncOutcome> {
  try {
    const result = await pullRemoteVault({
      baseUrl: connection.baseUrl,
      adminToken: connection.adminToken,
      passphrase: connection.passphrase,
      fetchFn: connection.fetchFn,
    });

    if (!result.exists) {
      return {
        kind: "empty",
        revision: 0,
        syncStatus: "idle",
        toastTone: "info",
        message:
          "リモート台帳はまだ作成されていません（初回保存で作成されます）。",
      };
    }

    return {
      kind: "loaded",
      payload: result.payload,
      revision: result.revision,
      updatedAt: result.updatedAt,
      syncStatus: "success",
      toastTone: "success",
      message: `リモート台帳を取得しました（rev.${result.revision} / ${result.payload.recipients.length} 件）。`,
    };
  } catch (error) {
    return {
      kind: "failed",
      syncStatus: "error",
      toastTone: "error",
      message: extractErrorMessage(error, "リモート台帳の取得に失敗しました。"),
    };
  }
}

/** 管理台帳をゼロ知識暗号化してリモート保存し、楽観ロック競合を含む結果モデルを返す。 */
export async function executePushRemoteVault(
  connection: AdminSyncConnection,
  expectedRevision: number,
  payload: AdminVaultPayload,
): Promise<PushSyncOutcome> {
  try {
    const result = await pushRemoteVault({
      baseUrl: connection.baseUrl,
      adminToken: connection.adminToken,
      passphrase: connection.passphrase,
      expectedRevision,
      payload,
      fetchFn: connection.fetchFn,
    });

    return {
      kind: "saved",
      revision: result.revision,
      updatedAt: result.updatedAt,
      syncStatus: "success",
      toastTone: "success",
      message: `リモート E2EE 台帳を保存しました（rev.${result.revision}）。`,
    };
  } catch (error) {
    const isConflict = error instanceof AdminApiError && error.status === 409;
    return {
      kind: "failed",
      syncStatus: isConflict ? "conflict" : "error",
      toastTone: "error",
      message: extractErrorMessage(error, "リモート台帳の保存に失敗しました。"),
    };
  }
}

/** 未公開・変更分の宛先のみを毎回新規 IV で暗号化して差分公開し、KV 書込枠を保護した結果モデルを返す。 */
export async function executePublishAllBoxes(
  connection: Pick<AdminSyncConnection, "baseUrl" | "adminToken" | "fetchFn">,
  recipients: readonly AdminRecipientEntry[],
): Promise<PublishSyncOutcome> {
  if (recipients.length === 0) {
    return {
      kind: "skipped",
      skippedCount: 0,
      syncStatus: "idle",
      toastTone: "info",
      message: "公開対象の宛先が 0 件です。",
    };
  }

  try {
    const plan = await planChangedRecipientsForPublish(recipients);
    if (plan.changedRecipients.length === 0) {
      return {
        kind: "skipped",
        skippedCount: plan.skippedCount,
        syncStatus: "success",
        toastTone: "info",
        message: `全 ${plan.skippedCount} 件の私書箱は最新状態で公開済みのため、KV 書込をスキップしました。`,
      };
    }

    const result = await publishAllBoxes({
      baseUrl: connection.baseUrl,
      adminToken: connection.adminToken,
      recipients: plan.changedRecipients,
      fetchFn: connection.fetchFn,
    });
    const skipNote =
      plan.skippedCount > 0 ? `（未変更 ${plan.skippedCount} 件スキップ）` : "";

    return {
      kind: "published",
      publishedCount: result.publishedCount,
      skippedCount: plan.skippedCount,
      publishedDigests: plan.digestsById,
      updatedAt: result.updatedAt,
      syncStatus: "success",
      toastTone: "success",
      message: `個別私書箱 ${result.publishedCount} 件を公開 KV へ反映しました${skipNote}。`,
    };
  } catch (error) {
    return {
      kind: "failed",
      syncStatus: "error",
      toastTone: "error",
      message: extractErrorMessage(error, "私書箱の一括公開に失敗しました。"),
    };
  }
}

function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** ブラウザの Clipboard API を用いてテキストを安全にコピーする。 成功時は `true`、利用不可または失敗時は `false` を返す。 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** 既存の宛先一覧と除外郵便番号から使用済み架空郵便番号集合を集計する。 */
export function collectUsedPostalCodes(
  recipients: readonly AdminRecipientEntry[],
  extraExclude?: string,
): Set<string> {
  const used = new Set<string>();
  for (const entry of recipients) {
    if (entry.postalCode.trim().length > 0) {
      used.add(entry.postalCode);
    }
  }
  if (extraExclude && extraExclude.trim().length > 0) {
    used.add(extraExclude);
  }
  return used;
}
