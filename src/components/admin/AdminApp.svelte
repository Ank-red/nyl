<script lang="ts">
  import "beercss";
  import { onMount } from "svelte";
  import { CARD_ARCHIVE } from "../../data/cards.ts";
  import {
    adminState,
    type SentFilterMode,
  } from "../../states/adminState.svelte.ts";
  import AdminPostcardPreview from "./AdminPostcardPreview.svelte";

  let fileInputEl = $state<HTMLInputElement | null>(null);
  let originUrl = $state("https://nyl.ank.red");

  const selectedShareUrl = $derived(
    adminState.getShareUrl(originUrl, adminState.selectedRecipient),
  );

  const selectedIsSent = $derived(
    adminState.selectedRecipient
      ? Boolean(
          adminState.selectedRecipient.sentYears[String(adminState.targetYear)],
        )
      : false,
  );

  onMount(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      originUrl = window.location.origin;
    }
    void adminState.init();
  });

  function handleYearSelectChange(event: Event): void {
    const select = event.currentTarget as HTMLSelectElement;
    const parsed = Number.parseInt(select.value, 10);
    if (Number.isInteger(parsed)) {
      adminState.setTargetYear(parsed);
    }
  }

  function handleFilterChange(event: Event): void {
    const select = event.currentTarget as HTMLSelectElement;
    adminState.sentFilter = select.value as SentFilterMode;
  }

  function handleCardYearChange(event: Event): void {
    const select = event.currentTarget as HTMLSelectElement;
    const parsed = Number.parseInt(select.value, 10);
    if (Number.isInteger(parsed)) {
      adminState.updateSelectedYearGreeting({ cardYear: parsed });
    }
  }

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

<div class="nyl-admin-root">
  <header class="nyl-admin-header surface-container-low">
    <div class="header-brand">
      <div class="header-title-row">
        <span class="brand-pill">ANKRED Nyl</span>
        <h1 class="header-title">年賀状管理コンソール</h1>
      </div>
      <div class="header-stats">
        <span class="stat-chip">全 {adminState.stats.total} 件</span>
        <span class="stat-chip stat-sent">
          送付済 {adminState.stats.sentCount}
        </span>
        <span class="stat-chip stat-unsent">
          未送付 {adminState.stats.unsentCount}
        </span>
        <span class="stat-chip">rev.{adminState.remoteRevision}</span>
      </div>
    </div>

    <div class="header-actions">
      <div class="field label border suffix small year-select-field">
        <select
          id="admin-target-year"
          value={String(adminState.targetYear)}
          onchange={handleYearSelectChange}
        >
          {#each adminState.availableYears as year (year)}
            <option value={String(year)}>{year}年</option>
          {/each}
        </select>
        <label for="admin-target-year">対象年</label>
        <i>arrow_drop_down</i>
      </div>

      <button
        type="button"
        class="small secondary"
        onclick={() => adminState.addNextYearSlotForAll()}
      >
        <i>calendar_add_on</i>
        <span>{adminState.targetYear + 1}年枠を一括追加</span>
      </button>

      <a href="/" class="button small border">
        <i>home</i>
        <span>公開トップ</span>
      </a>
    </div>
  </header>

  <main class="nyl-admin-workspace">
    <div class="left-pane">
      <!-- 1. 宛先一覧・検索・フィルタ -->
      <article class="border round panel-card">
        <div class="panel-header">
          <h2 class="panel-title">宛先台帳（{adminState.targetYear}年）</h2>
          <button
            type="button"
            class="small primary"
            onclick={() => adminState.addRecipient()}
          >
            <i>person_add</i>
            <span>新規宛先を追加</span>
          </button>
        </div>

        <div class="filter-bar">
          <div class="field label border prefix small search-field">
            <i>search</i>
            <input
              id="recipient-search"
              type="search"
              placeholder=" "
              bind:value={adminState.searchQuery}
            />
            <label for="recipient-search">宛名・ID・架空住所・メモ検索</label>
          </div>

          <div class="field label border suffix small status-filter-field">
            <select
              id="recipient-sent-filter"
              value={adminState.sentFilter}
              onchange={handleFilterChange}
            >
              <option value="all">すべて</option>
              <option value="unsent">未送付のみ</option>
              <option value="sent">送付済みのみ</option>
            </select>
            <label for="recipient-sent-filter">送付状態</label>
            <i>arrow_drop_down</i>
          </div>
        </div>

        {#if adminState.filteredRecipients.length === 0}
          <p class="empty-list-message">
            {#if adminState.vault.recipients.length === 0}
              宛先がまだ登録されていません。「新規宛先を追加」から固有架空住所付きの宛先を作成できます。
            {:else}
              検索条件・フィルタに一致する宛先はありません。
            {/if}
          </p>
        {:else}
          <ul class="recipient-list" aria-label="宛先一覧">
            {#each adminState.filteredRecipients as entry (entry.id)}
              {@const isSelected = adminState.selectedRecipientId === entry.id}
              {@const isSent = Boolean(
                entry.sentYears[String(adminState.targetYear)],
              )}
              <li class="recipient-row" class:is-selected={isSelected}>
                <label class="checkbox small sent-checkbox">
                  <input
                    type="checkbox"
                    checked={isSent}
                    aria-label={`${entry.recipientName || entry.id} の ${adminState.targetYear} 年送付済み切替`}
                    onchange={() => adminState.toggleSentYear(entry.id)}
                  />
                  <span></span>
                </label>

                <button
                  type="button"
                  class="recipient-select-btn transparent"
                  aria-current={isSelected ? "true" : undefined}
                  onclick={() => adminState.selectRecipient(entry.id)}
                >
                  <span class="recipient-item-main">
                    <strong class="truncate">
                      {entry.recipientName || "（無題の宛先）"}{entry.honorific}
                    </strong>
                    <span class="recipient-item-meta truncate">
                      〒{entry.postalCode} ／ ID: {entry.id}
                    </span>
                  </span>
                  <span class="sent-pill" class:sent-pill-done={isSent}>
                    {isSent ? "送付済" : "未送付"}
                  </span>
                </button>

                <div class="recipient-row-actions">
                  <button
                    type="button"
                    class="circle transparent small"
                    aria-label={`${entry.recipientName || entry.id} の専用 URL をコピー`}
                    onclick={() => adminState.copyShareUrl(originUrl, entry)}
                  >
                    <i>content_copy</i>
                  </button>
                  <button
                    type="button"
                    class="circle transparent small error-text"
                    aria-label={`${entry.recipientName || entry.id} を削除`}
                    onclick={() => adminState.deleteRecipient(entry.id)}
                  >
                    <i>delete</i>
                  </button>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </article>

      <!-- 2. 宛先詳細編集・🎲 架空住所・ワンクリックコピー -->
      {#if adminState.selectedRecipient}
        {@const recipient = adminState.selectedRecipient}
        <article class="border round panel-card">
          <div class="panel-header">
            <h2 class="panel-title">宛先編集 ＆ 個別メッセージ</h2>
            <span class="box-id-badge">ID: {recipient.id}</span>
          </div>

          <div class="form-grid-two">
            <div class="field label border small">
              <input
                id="edit-recipient-name"
                type="text"
                placeholder=" "
                value={recipient.recipientName}
                oninput={(e) =>
                  adminState.updateSelectedRecipient({
                    recipientName: (e.currentTarget as HTMLInputElement).value,
                  })}
              />
              <label for="edit-recipient-name">宛名</label>
            </div>

            <div class="field label border small">
              <input
                id="edit-recipient-honorific"
                type="text"
                placeholder=" "
                value={recipient.honorific}
                oninput={(e) =>
                  adminState.updateSelectedRecipient({
                    honorific: (e.currentTarget as HTMLInputElement).value,
                  })}
              />
              <label for="edit-recipient-honorific">敬称（様・殿 など）</label>
            </div>
          </div>

          <div class="address-section">
            <div class="address-section-header">
              <span class="section-label">固有架空住所（実住所不使用）</span>
              <div class="address-controls">
                <button
                  type="button"
                  class="small tertiary"
                  onclick={() => adminState.rerollFictionalAddress()}
                >
                  <i>casino</i>
                  <span>🎲 架空住所を再抽選</span>
                </button>

                <label class="switch show-address-switch">
                  <input
                    type="checkbox"
                    checked={recipient.showAddress}
                    aria-label="宛名面に架空住所を表示"
                    onchange={() => adminState.toggleShowAddress()}
                  />
                  <span></span>
                </label>
                <span class="switch-caption">
                  {recipient.showAddress ? "住所表示 ON" : "住所表示 OFF"}
                </span>
              </div>
            </div>

            <div class="form-grid-address">
              <div class="field label border small">
                <input
                  id="edit-postal-code"
                  type="text"
                  placeholder=" "
                  value={recipient.postalCode}
                  oninput={(e) =>
                    adminState.updateSelectedRecipient({
                      postalCode: (e.currentTarget as HTMLInputElement).value,
                    })}
                />
                <label for="edit-postal-code">架空郵便番号 (XXX-XXXX)</label>
              </div>

              <div class="field label border small">
                <input
                  id="edit-address-vertical"
                  type="text"
                  placeholder=" "
                  value={recipient.addressVertical}
                  oninput={(e) =>
                    adminState.updateSelectedRecipient({
                      addressVertical: (e.currentTarget as HTMLInputElement)
                        .value,
                    })}
                />
                <label for="edit-address-vertical">縦書き架空住所</label>
              </div>
            </div>
          </div>

          <div class="year-section">
            <div class="address-section-header">
              <span class="section-label">
                {adminState.targetYear}年 個別挨拶設定
              </span>
              <label class="checkbox small">
                <input
                  type="checkbox"
                  checked={selectedIsSent}
                  onchange={() => adminState.toggleSentYear(recipient.id)}
                />
                <span>{adminState.targetYear}年は送付済み</span>
              </label>
            </div>

            <div class="form-grid-two">
              <div class="field label border suffix small">
                <select
                  id="edit-card-year"
                  value={String(
                    adminState.selectedYearGreeting?.cardYear ??
                      CARD_ARCHIVE[0]?.year ??
                      adminState.targetYear,
                  )}
                  onchange={handleCardYearChange}
                >
                  {#each CARD_ARCHIVE as card (card.year)}
                    <option value={String(card.year)}>
                      {card.year}年 — {card.zodiac}
                    </option>
                  {/each}
                </select>
                <label for="edit-card-year">通信面アートワーク</label>
                <i>arrow_drop_down</i>
              </div>

              <div class="lottery-row">
                <div class="field label border small lottery-input">
                  <input
                    id="edit-lottery-number"
                    type="text"
                    placeholder=" "
                    value={adminState.selectedYearGreeting?.lotteryNumber ?? ""}
                    oninput={(e) =>
                      adminState.updateSelectedYearGreeting({
                        lotteryNumber: (e.currentTarget as HTMLInputElement)
                          .value,
                      })}
                  />
                  <label for="edit-lottery-number">お年玉番号</label>
                </div>
                <button
                  type="button"
                  class="circle border small"
                  aria-label="お年玉番号を再抽選"
                  onclick={() => adminState.rerollLotteryNumber()}
                >
                  <i>autorenew</i>
                </button>
              </div>
            </div>

            <div class="field label border textarea-field">
              <textarea
                id="edit-year-message"
                rows="4"
                placeholder=" "
                value={adminState.selectedYearGreeting?.message ?? ""}
                oninput={(e) =>
                  adminState.updateSelectedYearGreeting({
                    message: (e.currentTarget as HTMLTextAreaElement).value,
                  })}></textarea>
              <label for="edit-year-message">
                縦書き個別メッセージ（改行可）
              </label>
            </div>

            <div class="field label border small">
              <input
                id="edit-admin-note"
                type="text"
                placeholder=" "
                value={recipient.note ?? ""}
                oninput={(e) =>
                  adminState.updateSelectedRecipient({
                    note: (e.currentTarget as HTMLInputElement).value,
                  })}
              />
              <label for="edit-admin-note">
                管理者メモ（公開私書箱には含まれません）
              </label>
            </div>
          </div>

          <div class="share-section">
            <div class="field label border small share-url-field">
              <input
                id="share-url-readonly"
                type="text"
                readonly
                placeholder=" "
                value={selectedShareUrl}
              />
              <label for="share-url-readonly">
                専用ゼロ知識 URL（#以降はサーバーへ送信されません）
              </label>
            </div>

            <div class="share-actions">
              <button
                type="button"
                class="small primary"
                onclick={() => adminState.copyShareUrl(originUrl)}
              >
                <i>link</i>
                <span>URL コピー</span>
              </button>
              <button
                type="button"
                class="small secondary"
                onclick={() => adminState.copyShareGreeting(originUrl)}
              >
                <i>content_paste</i>
                <span>挨拶文付きコピー</span>
              </button>
              <a
                href={selectedShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="button small border"
              >
                <i>open_in_new</i>
                <span>受取リンクを開く</span>
              </a>
            </div>
          </div>
        </article>
      {/if}

      <!-- 3. バックアップ ＆ ゼロ知識 E2EE 台帳同期・一括公開 -->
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
              （最終同期: {adminState.lastSyncedAt
                .slice(0, 19)
                .replace("T", " ")}）
            </span>
          {/if}
        </p>

        <div class="form-grid-two">
          <div class="field label border small">
            <input
              id="sync-admin-token"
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
            type="url"
            placeholder=" "
            bind:value={adminState.apiBaseUrl}
          />
          <label for="sync-base-url">
            API ベース URL（空欄で同一オリジン）
          </label>
        </div>

        <div class="sync-actions">
          <button
            type="button"
            class="small border"
            disabled={adminState.isBusy}
            onclick={() => adminState.pullFromRemote()}
          >
            <i>cloud_download</i>
            <span>リモート台帳を取得</span>
          </button>

          <button
            type="button"
            class="small secondary"
            disabled={adminState.isBusy}
            onclick={() => adminState.pushToRemote()}
          >
            <i>cloud_upload</i>
            <span>E2EE 台帳を保存</span>
          </button>

          <button
            type="button"
            class="small primary"
            disabled={adminState.isBusy}
            onclick={() => adminState.publishBoxes()}
          >
            <i>publish</i>
            <span>全私書箱を一括公開</span>
          </button>
        </div>

        <hr class="small" />

        <div class="backup-actions">
          <span class="section-label"
            >ローカル JSON バックアップ（最大 5MB）</span
          >
          <div class="backup-buttons">
            <button
              type="button"
              class="small border"
              onclick={handleDownloadBackup}
            >
              <i>download</i>
              <span>JSON 書出</span>
            </button>
            <button
              type="button"
              class="small border"
              onclick={triggerImportBackup}
            >
              <i>upload_file</i>
              <span>JSON 読込</span>
            </button>
            <input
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
    </div>

    <aside class="right-pane">
      <div class="right-pane-sticky">
        <AdminPostcardPreview
          recipient={adminState.selectedRecipient}
          greeting={adminState.selectedYearGreeting}
          targetYear={adminState.targetYear}
          side={adminState.previewSide}
          onSideChange={(nextSide) => {
            adminState.previewSide = nextSide;
          }}
        />
      </div>
    </aside>
  </main>

  {#if adminState.toast}
    <div
      class="snackbar active"
      class:error={adminState.toast.tone === "error"}
      class:primary={adminState.toast.tone === "success"}
      role="status"
      aria-live="polite"
    >
      <div class="max">{adminState.toast.message}</div>
      <button
        type="button"
        class="circle transparent small"
        aria-label="通知を閉じる"
        onclick={() => adminState.dismissToast()}
      >
        <i>close</i>
      </button>
    </div>
  {/if}
</div>

<style>
  .nyl-admin-root {
    --primary: #9f1239;
    --on-primary: #ffffff;
    --primary-container: #ffe4e6;
    --on-primary-container: #4c0519;
    --secondary: #475569;
    --on-secondary: #ffffff;
    --secondary-container: #e2e8f0;
    --on-secondary-container: #0f172a;
    --tertiary: #9a3412;
    --on-tertiary: #ffffff;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    color: var(--on-surface);
    overflow-x: clip;
  }

  .nyl-admin-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    padding: 0.75rem 1.25rem;
    border-bottom: 1px solid var(--outline-variant);
    min-block-size: auto;
  }

  .header-brand {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
  }

  .header-title-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .brand-pill {
    display: inline-flex;
    align-items: center;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    padding: 0.15rem 0.55rem;
    border-radius: 999px;
    background: var(--primary);
    color: var(--on-primary);
  }

  .header-title {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 700;
  }

  .header-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .stat-chip {
    font-size: 0.72rem;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: var(--surface-container-high);
    color: var(--on-surface-variant);
  }

  .stat-sent {
    background: #dcfce7;
    color: #166534;
  }

  .stat-unsent {
    background: #fef3c7;
    color: #92400e;
  }

  .header-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }

  .year-select-field {
    width: 8.5rem;
    margin: 0;
  }

  .nyl-admin-workspace {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.9fr);
    gap: 1.25rem;
    padding: 1rem 1.25rem 3rem;
    max-width: 1440px;
    width: 100%;
    margin: 0 auto;
    align-items: start;
  }

  .left-pane {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }

  .right-pane {
    min-width: 0;
  }

  .right-pane-sticky {
    position: sticky;
    top: 1rem;
  }

  .panel-card {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    margin: 0;
    padding: 1rem;
    min-width: 0;
  }

  .panel-card :global(> *) {
    margin-block-start: 0 !important;
  }

  .panel-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .panel-title {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
  }

  .box-id-badge {
    font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 0.72rem;
    padding: 0.15rem 0.5rem;
    border-radius: 0.35rem;
    background: var(--surface-container-high);
    color: var(--on-surface-variant);
  }

  .filter-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 10.5rem;
    gap: 0.65rem;
  }

  .search-field,
  .status-filter-field {
    margin: 0;
    min-width: 0;
  }

  .empty-list-message {
    margin: 0.25rem 0;
    font-size: 0.85rem;
    opacity: 0.78;
    padding: 0.75rem;
    border-radius: 0.5rem;
    background: var(--surface-container);
  }

  .recipient-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    max-height: 18rem;
    overflow-y: auto;
  }

  .recipient-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.35rem 0.5rem;
    border-radius: 0.6rem;
    border: 1px solid var(--outline-variant);
    background: var(--surface-container-lowest);
    min-width: 0;
  }

  .recipient-row.is-selected {
    border-color: var(--primary);
    background: color-mix(
      in srgb,
      var(--primary-container) 35%,
      var(--surface)
    );
  }

  .sent-checkbox {
    flex: none;
  }

  .recipient-select-btn {
    flex: 1;
    min-width: 0;
    height: auto;
    min-block-size: 2.5rem;
    padding: 0.2rem 0.35rem;
    justify-content: space-between;
    text-align: left;
    gap: 0.5rem;
    border-radius: 0.4rem !important;
  }

  .recipient-item-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
    line-height: 1.3;
  }

  .recipient-item-meta {
    font-size: 0.72rem;
    opacity: 0.74;
    font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  }

  .sent-pill {
    font-size: 0.68rem;
    font-weight: 700;
    padding: 0.12rem 0.45rem;
    border-radius: 999px;
    background: #fef3c7;
    color: #92400e;
    flex: none;
  }

  .sent-pill-done {
    background: #dcfce7;
    color: #166534;
  }

  .recipient-row-actions {
    display: flex;
    align-items: center;
    gap: 0.125rem;
    flex: none;
  }

  .form-grid-two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .form-grid-address {
    display: grid;
    grid-template-columns: minmax(0, 0.7fr) minmax(0, 1.3fr);
    gap: 0.75rem;
  }

  .address-section,
  .year-section,
  .share-section {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    padding: 0.75rem;
    border-radius: 0.65rem;
    background: var(--surface-container);
    min-width: 0;
  }

  .address-section-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .section-label {
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--on-surface-variant);
  }

  .address-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .show-address-switch {
    margin: 0;
  }

  .switch-caption {
    font-size: 0.78rem;
    font-weight: 600;
  }

  .lottery-row {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }

  .lottery-input {
    flex: 1;
    min-width: 0;
    margin: 0;
  }

  .textarea-field {
    min-block-size: 6.5rem;
  }

  .share-url-field {
    margin: 0;
  }

  .share-actions,
  .sync-actions,
  .backup-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .sync-badge {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.15rem 0.55rem;
    border-radius: 999px;
    background: var(--surface-container-high);
    color: var(--on-surface-variant);
  }

  .sync-badge-syncing {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .sync-badge-success {
    background: #dcfce7;
    color: #166534;
  }

  .sync-badge-conflict,
  .sync-badge-error {
    background: var(--error-container);
    color: var(--on-error-container);
  }

  .sync-status-line {
    margin: 0;
    font-size: 0.8rem;
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    background: var(--surface-container);
  }

  .sync-time {
    opacity: 0.75;
    font-size: 0.74rem;
  }

  .backup-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .sr-only-input {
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

  @media (max-width: 1024px) {
    .nyl-admin-workspace {
      grid-template-columns: minmax(0, 1fr);
      padding: 0.75rem 0.75rem 3.5rem;
    }

    .right-pane-sticky {
      position: static;
    }
  }

  @media (max-width: 600px) {
    .nyl-admin-header {
      padding: 0.75rem;
    }

    .filter-bar,
    .form-grid-two,
    .form-grid-address {
      grid-template-columns: minmax(0, 1fr);
    }

    .year-select-field {
      width: 100%;
    }
  }
</style>
