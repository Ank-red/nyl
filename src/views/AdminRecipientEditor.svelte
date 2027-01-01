<script lang="ts">
  /** 管理画面の宛先詳細編集・固有架空住所再抽選・年別挨拶・共有 URL コピーパネル */

  import { CARD_ARCHIVE } from "../core/cardArchive.ts";
  import { adminState } from "../states/adminState.svelte.ts";

  interface Props {
    originUrl: string;
  }

  let { originUrl }: Props = $props();

  const recipient = $derived(adminState.selectedRecipient);

  const selectedShareUrl = $derived(
    adminState.getShareUrl(originUrl, recipient),
  );

  const selectedIsSent = $derived(
    recipient
      ? Boolean(recipient.sentYears[String(adminState.targetYear)])
      : false,
  );

  function handleCardYearChange(event: Event): void {
    const select = event.currentTarget as HTMLSelectElement;
    const parsed = Number.parseInt(select.value, 10);
    if (Number.isInteger(parsed)) {
      adminState.updateSelectedYearGreeting({ cardYear: parsed });
    }
  }
</script>

{#if recipient}
  <article class="border round panel-card">
    <div class="panel-header">
      <h2 class="panel-title">宛先編集 ＆ 個別メッセージ</h2>
      <span class="box-id-badge">ID: {recipient.id}</span>
    </div>

    <div class="form-grid-two">
      <div class="field label border small">
        <input
          id="edit-recipient-name"
          name="recipientName"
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
          name="honorific"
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
            <i aria-hidden="true">casino</i>
            <span>🎲 架空住所を再抽選</span>
          </button>

          <label class="switch show-address-switch">
            <input
              id="edit-show-address"
              name="showAddress"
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
            name="postalCode"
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
            name="addressVertical"
            type="text"
            placeholder=" "
            value={recipient.addressVertical}
            oninput={(e) =>
              adminState.updateSelectedRecipient({
                addressVertical: (e.currentTarget as HTMLInputElement).value,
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
            id="edit-year-sent"
            name="yearSent"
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
            name="cardYear"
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
          <i aria-hidden="true">arrow_drop_down</i>
        </div>

        <div class="lottery-row">
          <div class="field label border small lottery-input">
            <input
              id="edit-lottery-number"
              name="lotteryNumber"
              type="text"
              placeholder=" "
              value={adminState.selectedYearGreeting?.lotteryNumber ?? ""}
              oninput={(e) =>
                adminState.updateSelectedYearGreeting({
                  lotteryNumber: (e.currentTarget as HTMLInputElement).value,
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
            <i aria-hidden="true">autorenew</i>
          </button>
        </div>
      </div>

      <div class="field label border textarea-field">
        <textarea
          id="edit-year-message"
          name="message"
          rows="4"
          placeholder=" "
          value={adminState.selectedYearGreeting?.message ?? ""}
          oninput={(e) =>
            adminState.updateSelectedYearGreeting({
              message: (e.currentTarget as HTMLTextAreaElement).value,
            })}></textarea>
        <label for="edit-year-message"> 縦書き個別メッセージ（改行可） </label>
      </div>

      <div class="field label border small">
        <input
          id="edit-admin-note"
          name="note"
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
          name="shareUrl"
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
          <i aria-hidden="true">link</i>
          <span>URL コピー</span>
        </button>
        <button
          type="button"
          class="small secondary"
          onclick={() => adminState.copyShareGreeting(originUrl)}
        >
          <i aria-hidden="true">content_paste</i>
          <span>挨拶文付きコピー</span>
        </button>
        <a
          href={selectedShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          class="button small border"
        >
          <i aria-hidden="true">open_in_new</i>
          <span>受取リンクを開く</span>
        </a>
      </div>
    </div>
  </article>
{/if}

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

  .box-id-badge {
    padding: 0.15rem 0.5rem;
    font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 0.72rem;
    color: var(--on-surface-variant);
    background: var(--surface-container-high);
    border-radius: 0.35rem;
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
    min-width: 0;
    padding: 0.75rem;
    background: var(--surface-container);
    border-radius: 0.65rem;
  }

  .address-section-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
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

  .share-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  @media (max-width: 600px) {
    .form-grid-two,
    .form-grid-address {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
