<script lang="ts">
  /** 管理画面の E2EE 台帳同期・一括公開・ローカル JSON バックアップパネル */

  import { adminState } from "../states/adminState.svelte.ts";

  let fileInputEl = $state<HTMLInputElement | null>(null);

  function handleDownloadBackup(): void {
    try {
      const json = adminState.exportBackupJson();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ankred-nyl-vault-${stamp}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      adminState.showToast("JSON バックアップを書き出しました。", "success");
    } catch (error) {
      adminState.showToast(
        error instanceof Error
          ? error.message
          : "バックアップ書き出しに失敗しました。",
        "error",
      );
    }
  }

  function triggerImportBackup(): void {
    fileInputEl?.click();
  }

  async function handleImportFileChange(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      await adminState.importBackupJson(text);
    } catch {
      // エラートーストは adminState 側で表示済み
    }
  }
</script>

<article class="border round panel-card">
  <div class="panel-header">
    <h2 class="panel-title">E2EE 台帳同期 ＆ 個別私書箱一括公開</h2>
    <span class="sync-badge sync-badge-{adminState.syncStatus}">
      {#if adminState.syncStatus === "syncing"}
        同期中…
      {:else if adminState.syncStatus === "success"}
        同期完了
      {:else if adminState.syncStatus === "conflict"}
        競合 (409)
      {:else if adminState.syncStatus === "error"}
        エラー
      {:else}
        待機中
      {/if}
    </span>
  </div>

  <p class="sync-status-line" role="status">
    {adminState.syncMessage}
    {#if adminState.lastSyncedAt}
      <span class="sync-time">
        （最終同期: {adminState.lastSyncedAt.slice(0, 19).replace("T", " ")}）
      </span>
    {/if}
  </p>

  <div class="form-grid-two">
    <div class="field label border small">
      <input
        id="sync-admin-token"
        name="adminToken"
        type="password"
        autocomplete="off"
        placeholder=" "
        bind:value={adminState.adminToken}
      />
      <label for="sync-admin-token">
        管理者 API トークン（Bearer / メモリのみ保持）
      </label>
    </div>

    <div class="field label border small">
      <input
        id="sync-passphrase"
        name="passphrase"
        type="password"
        autocomplete="off"
        placeholder=" "
        bind:value={adminState.passphrase}
      />
      <label for="sync-passphrase">
        E2EE 台帳パスフレーズ（PBKDF2 210,000 回）
      </label>
    </div>
  </div>

  <div class="field label border small">
    <input
      id="sync-base-url"
      name="apiBaseUrl"
      type="url"
      placeholder=" "
      bind:value={adminState.apiBaseUrl}
    />
    <label for="sync-base-url"> API ベース URL（空欄で同一オリジン） </label>
  </div>

  <div class="sync-actions">
    <button
      type="button"
      class="small border"
      disabled={adminState.isBusy}
      onclick={() => adminState.pullFromRemote()}
    >
      <i aria-hidden="true">cloud_download</i>
      <span>リモート台帳を取得</span>
    </button>

    <button
      type="button"
      class="small secondary"
      disabled={adminState.isBusy}
      onclick={() => adminState.pushToRemote()}
    >
      <i aria-hidden="true">cloud_upload</i>
      <span>E2EE 台帳を保存</span>
    </button>

    <button
      type="button"
      class="small primary"
      disabled={adminState.isBusy}
      onclick={() => adminState.publishBoxes()}
    >
      <i aria-hidden="true">publish</i>
      <span>全私書箱を一括公開</span>
    </button>
  </div>

  <hr class="small" />

  <div class="backup-actions">
    <span class="section-label">ローカル JSON バックアップ（最大 5MB）</span>
    <div class="backup-buttons">
      <button type="button" class="small border" onclick={handleDownloadBackup}>
        <i aria-hidden="true">download</i>
        <span>JSON 書出</span>
      </button>
      <button type="button" class="small border" onclick={triggerImportBackup}>
        <i aria-hidden="true">upload_file</i>
        <span>JSON 読込</span>
      </button>
      <input
        id="sync-backup-file"
        name="backupFile"
        bind:this={fileInputEl}
        type="file"
        accept="application/json,.json"
        class="sr-only-input"
        aria-label="JSON バックアップファイルを選択"
        onchange={handleImportFileChange}
      />
    </div>
  </div>
</article>

<style>
  .panel-card {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    min-width: 0;
    margin: 0;
    padding: 1rem;
  }

  .panel-card :global(> *) {
    margin-block-start: 0 !important;
  }

  .panel-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .panel-title {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
  }

  .form-grid-two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .section-label {
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--on-surface-variant);
  }

  .sync-actions,
  .backup-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .sync-badge {
    padding: 0.15rem 0.55rem;
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--on-surface-variant);
    background: var(--surface-container-high);
    border-radius: 999px;
  }

  .sync-badge-syncing {
    color: var(--on-secondary-container);
    background: var(--secondary-container);
  }

  .sync-badge-success {
    color: var(--on-primary-container);
    background: var(--primary-container);
  }

  .sync-badge-conflict,
  .sync-badge-error {
    color: var(--on-error-container);
    background: var(--error-container);
  }

  .sync-status-line {
    margin: 0;
    padding: 0.5rem 0.75rem;
    font-size: 0.8rem;
    background: var(--surface-container);
    border-radius: 0.5rem;
  }

  .sync-time {
    font-size: 0.74rem;
    opacity: 0.75;
  }

  .backup-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .sr-only-input {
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

  @media (max-width: 600px) {
    .form-grid-two {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
