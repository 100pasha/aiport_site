export {};
// Contact data is used only to prepare the visitor's Telegram draft.
const form = document.querySelector<HTMLFormElement>('#bcl-request');
const formStatus = document.querySelector<HTMLElement>('#bcl-form-status');
const retry = document.querySelector<HTMLAnchorElement>('#bcl-telegram-retry');
function resetDraft() {
  if (retry) {
    retry.hidden = true;
    retry.removeAttribute('href');
  }
  if (formStatus) formStatus.textContent = '';
}
form?.addEventListener('input', resetDraft);
form?.addEventListener('submit', (event) => {
  event.preventDefault();
  const contact = form.querySelector<HTMLInputElement>('[name="contact"]')!;
  const value = contact.value.trim();
  const telegram = /^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/;
  const digits = value.replace(/\D/g, '');
  const phone = /^\+?[\d\s()\-]+$/.test(value) && digits.length >= 10 && digits.length <= 15;
  contact.setCustomValidity(
    telegram.test(value) || phone
      ? ''
      : 'Укажите телефон с кодом страны или Telegram в формате @username.',
  );
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const name = data.get('name')?.toString().trim();
  const company = data.get('company')?.toString().trim();
  const text = [
    'Павел, здравствуйте! Хочу обсудить аудит Business Context Layer.',
    `Контакт: ${value}`,
    name ? `Имя: ${name}` : '',
    company ? `Компания и задача: ${company}` : '',
    'Согласен на обработку указанных данных для ответа на заявку и обсуждения аудита.',
    'Страница: ' + location.origin + location.pathname,
  ]
    .filter(Boolean)
    .join('\n');
  const url = new URL('https://t.me/pavel_stoyanov');
  url.searchParams.set('text', text);
  if (retry && formStatus) {
    retry.href = url.href;
    retry.hidden = false;
    formStatus.textContent =
      'Черновик готов. Отправьте сообщение в Telegram, чтобы Павел получил вашу заявку. Если чат не открылся, используйте ссылку ниже.';
    retry.click();
  }
  // Never send contact details or the draft URL to analytics.
  const id = document.body.dataset.ymId;
  if (id && window.ym)
    window.ym(Number(id), 'reachGoal', 'bcl_telegram_draft', { source: 'business_context_layer' });
});
form?.querySelector<HTMLInputElement>('[name="contact"]')?.addEventListener('input', (event) => {
  (event.target as HTMLInputElement).setCustomValidity('');
});
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
function selectTab(tab: HTMLButtonElement) {
  tabs.forEach((item) => {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(item.getAttribute('aria-controls')!);
    if (panel) panel.hidden = !selected;
  });
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    selectTab(tabs[next]);
    tabs[next].focus();
  });
});
if (tabs[0]) selectTab(tabs[0]);
// Prevent accidental GET submissions with personal details when JavaScript is unavailable.
form?.querySelector<HTMLButtonElement>('[type="submit"]')?.removeAttribute('disabled');
