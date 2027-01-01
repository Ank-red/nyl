<script lang="ts">
  /** 管理画面 `/admin` の全体シェル（BeerCSS 隔離・ヘッダー・2 ペインレイアウト・トースト通知） */

  import "beercss";
  import { onMount } from "svelte";
  import { adminState } from "../states/adminState.svelte.ts";
  import AdminPostcardPreview from "./AdminPostcardPreview.svelte";
  import AdminRecipientEditor from "./AdminRecipientEditor.svelte";
  import AdminRecipientList from "./AdminRecipientList.svelte";
  import AdminSyncPanel from "./AdminSyncPanel.svelte";

  let originUrl = $state("https://nyl.ank.red");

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
          name="targetYear"
          value={String(adminState.targetYear)}
          onchange={handleYearSelectChange}
        >
          {#each adminState.availableYears as year (year)}
            <option value={String(year)}>{year}年</option>
          {/each}
        </select>
        <label for="admin-target-year">対象年</label>
        <i aria-hidden="true">arrow_drop_down</i>
      </div>

      <button
        type="button"
        class="small secondary"
        onclick={() => adminState.addNextYearSlotForAll()}
      >
        <i aria-hidden="true">calendar_add_on</i>
        <span>{adminState.targetYear + 1}年枠を一括追加</span>
      </button>

      <a href="/" class="button small border">
        <i aria-hidden="true">home</i>
        <span>公開トップ</span>
      </a>
    </div>
  </header>

  <main class="nyl-admin-workspace">
    <div class="left-pane">
      <AdminRecipientList {originUrl} />
      <AdminRecipientEditor {originUrl} />
      <AdminSyncPanel />
    </div>

    <aside class="right-pane">
      <div class="right-pane-sticky">
        <AdminPostcardPreview
          recipient={adminState.selectedRecipient}
          greeting={adminState.selectedYearGreeting}
          targetYear={adminState.targetYear}
          side={adminState.previewSide}
          adminToken={adminState.adminToken}
          apiBaseUrl={adminState.apiBaseUrl}
          onSideChange={(nextSide) => {
            adminState.previewSide = nextSide;
          }}
        />
      </div>
    </aside>
  </main>

  {#if adminState.toast}
    <div
      class={[
        "snackbar active",
        {
          error: adminState.toast.tone === "error",
          primary: adminState.toast.tone === "success",
        },
      ]}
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
        <i aria-hidden="true">close</i>
      </button>
    </div>
  {/if}
</div>

<style>
  .nyl-admin-root {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    overflow-x: clip;
    color: var(--on-surface);
    background: var(--surface);
  }

  .nyl-admin-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem 1rem;
    min-block-size: auto;
    padding: 0.75rem 1.25rem;
    border-bottom: 1px solid var(--outline-variant);
  }

  .header-brand {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
  }

  .header-title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .brand-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.15rem 0.55rem;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--on-primary);
    background: var(--primary);
    border-radius: 999px;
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
    padding: 0.1rem 0.5rem;
    font-size: 0.72rem;
    color: var(--on-surface-variant);
    background: var(--surface-container-high);
    border-radius: 999px;
  }

  .stat-sent {
    color: var(--on-primary-container);
    background: var(--primary-container);
  }

  .stat-unsent {
    color: var(--on-tertiary-container);
    background: var(--tertiary-container);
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
    align-items: start;
    gap: 1.25rem;
    width: 100%;
    max-width: 1440px;
    margin: 0 auto;
    padding: 1rem 1.25rem 3rem;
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

    .year-select-field {
      width: 100%;
    }
  }
</style>
