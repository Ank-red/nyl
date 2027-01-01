<script lang="ts">
  /** 管理画面の宛先一覧・検索・送付状態フィルタパネル */

  import type { AdminRecipientEntry } from "../core/types.ts";
  import { adminState } from "../states/adminState.svelte.ts";
  import type { SentFilterMode } from "../states/adminState.svelte.ts";

  interface Props {
    originUrl: string;
  }

  let { originUrl }: Props = $props();

  function handleFilterChange(event: Event): void {
    const select = event.currentTarget as HTMLSelectElement;
    adminState.sentFilter = select.value as SentFilterMode;
  }

  function isRecipientSent(entry: AdminRecipientEntry): boolean {
    return Boolean(entry.sentYears[String(adminState.targetYear)]);
  }
</script>

<article class="border round panel-card">
  <div class="panel-header">
    <h2 class="panel-title">宛先台帳（{adminState.targetYear}年）</h2>
    <button
      type="button"
      class="small primary"
      onclick={() => adminState.addRecipient()}
    >
      <i aria-hidden="true">person_add</i>
      <span>新規宛先を追加</span>
    </button>
  </div>

  <div class="filter-bar">
    <div class="field label border prefix small search-field">
      <i aria-hidden="true">search</i>
      <input
        id="recipient-search"
        name="searchQuery"
        type="search"
        placeholder=" "
        bind:value={adminState.searchQuery}
      />
      <label for="recipient-search">宛名・ID・架空住所・メモ検索</label>
    </div>

    <div class="field label border suffix small status-filter-field">
      <select
        id="recipient-sent-filter"
        name="sentFilter"
        value={adminState.sentFilter}
        onchange={handleFilterChange}
      >
        <option value="all">すべて</option>
        <option value="unsent">未送付のみ</option>
        <option value="sent">送付済みのみ</option>
      </select>
      <label for="recipient-sent-filter">送付状態</label>
      <i aria-hidden="true">arrow_drop_down</i>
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
        <li
          class={[
            "recipient-row",
            { "is-selected": adminState.selectedRecipientId === entry.id },
          ]}
        >
          <label class="checkbox small sent-checkbox">
            <input
              id={`recipient-sent-${entry.id}`}
              name={`sent-${entry.id}`}
              type="checkbox"
              checked={isRecipientSent(entry)}
              aria-label={`${entry.recipientName || entry.id} の ${adminState.targetYear} 年送付済み切替`}
              onchange={() => adminState.toggleSentYear(entry.id)}
            />
            <span></span>
          </label>

          <button
            type="button"
            class="recipient-select-btn transparent"
            aria-current={adminState.selectedRecipientId === entry.id
              ? "true"
              : undefined}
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
            <span
              class={[
                "sent-pill",
                { "sent-pill-done": isRecipientSent(entry) },
              ]}
            >
              {isRecipientSent(entry) ? "送付済" : "未送付"}
            </span>
          </button>

          <div class="recipient-row-actions">
            <button
              type="button"
              class="circle transparent small"
              aria-label={`${entry.recipientName || entry.id} の専用 URL をコピー`}
              onclick={() => adminState.copyShareUrl(originUrl, entry)}
            >
              <i aria-hidden="true">content_copy</i>
            </button>
            <button
              type="button"
              class="circle transparent small error-text"
              aria-label={`${entry.recipientName || entry.id} を削除`}
              onclick={() => adminState.deleteRecipient(entry.id)}
            >
              <i aria-hidden="true">delete</i>
            </button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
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

  .filter-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 10.5rem;
    gap: 0.65rem;
  }

  .search-field,
  .status-filter-field {
    min-width: 0;
    margin: 0;
  }

  .empty-list-message {
    margin: 0.25rem 0;
    padding: 0.75rem;
    font-size: 0.85rem;
    background: var(--surface-container);
    border-radius: 0.5rem;
    opacity: 0.78;
  }

  .recipient-list {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    max-height: 18rem;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .recipient-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
    padding: 0.35rem 0.5rem;
    background: var(--surface-container-lowest);
    border: 1px solid var(--outline-variant);
    border-radius: 0.6rem;
  }

  .recipient-row.is-selected {
    background: color-mix(
      in srgb,
      var(--primary-container) 35%,
      var(--surface)
    );
    border-color: var(--primary);
  }

  .sent-checkbox {
    flex: none;
  }

  .recipient-select-btn {
    flex: 1;
    justify-content: space-between;
    gap: 0.5rem;
    min-width: 0;
    min-block-size: 2.5rem;
    height: auto;
    padding: 0.2rem 0.35rem;
    text-align: left;
    border-radius: 0.4rem !important;
  }

  .recipient-item-main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    line-height: 1.3;
  }

  .recipient-item-meta {
    font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 0.72rem;
    opacity: 0.74;
  }

  .sent-pill {
    flex: none;
    padding: 0.12rem 0.45rem;
    font-size: 0.68rem;
    font-weight: 700;
    color: var(--on-tertiary-container);
    background: var(--tertiary-container);
    border-radius: 999px;
  }

  .sent-pill-done {
    color: var(--on-primary-container);
    background: var(--primary-container);
  }

  .recipient-row-actions {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.125rem;
  }

  @media (max-width: 600px) {
    .filter-bar {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
