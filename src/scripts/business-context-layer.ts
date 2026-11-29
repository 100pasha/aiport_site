export {};
declare global {
  interface Window {
    _tmr?: Record<string, unknown>[];
  }
}
const form = document.querySelector<HTMLFormElement>('#bcl-request');
const formStatus = document.querySelector<HTMLElement>('#bcl-form-status');
const contact = form?.querySelector<HTMLInputElement>('[name="contact"]');
const submit = form?.querySelector<HTMLButtonElement>('[type="submit"]');
const params = new URLSearchParams(location.search);
const isQa = ['qa', 'test'].includes(params.get('utm_source') || '');
const pixelId = document.body.dataset.vkPixelId;
function goal(name: string) {
  if (isQa) return;
  const id = document.body.dataset.ymId;
  try {
    if (id && window.ym) window.ym(Number(id), 'reachGoal', name);
  } catch {
    // Analytics must never prevent a visitor from leaving a contact.
  }
}
if (!isQa && pixelId && /^\d+$/.test(pixelId)) {
  window._tmr = window._tmr || [];
  window._tmr.push({ id: pixelId, type: 'pageView', start: Date.now() });
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://top-fwz1.mail.ru/js/code.js';
  script.dataset.bclPixel = 'true';
  document.head.append(script);
}
let requestId: string | undefined;
let started = false;
let pending = false;
let received = false;
class SubmissionError extends Error {}
function newRequestId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map((n) => n.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
form?.addEventListener('input', () => {
  contact?.setCustomValidity('');
  if (pending) return;
  requestId = undefined;
  received = false;
  if (submit) {
    submit.disabled = false;
    submit.textContent = 'Записаться на аудит';
  }
  if (formStatus) {
    formStatus.textContent = '';
    delete formStatus.dataset.state;
  }
  if (!started && contact?.value.trim()) {
    started = true;
    goal('bcl_form_start');
  }
});
form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (pending || received || !contact || !submit || !formStatus) return;
  const value = contact.value.trim();
  const telegram =
    /^(?:@|(?:https?:\/\/)?(?:t\.me|telegram\.me)\/)?([a-zA-Z][a-zA-Z0-9_]{4,31})\/?$/;
  const digits = value.replace(/\D/g, '');
  const phone = /^\+?[\d\s()\-]+$/.test(value) && digits.length >= 10 && digits.length <= 15;
  contact.setCustomValidity(
    telegram.test(value) || phone ? '' : 'Укажите телефон с кодом страны или свой Telegram.',
  );
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const utm: Record<string, string> = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach((key) => {
    const item = params.get(key);
    if (item) utm[key] = item.slice(0, 200);
  });
  requestId ||= newRequestId();
  const attemptId = requestId;
  pending = true;
  form.setAttribute('aria-busy', 'true');
  const controls = [
    ...form.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button'),
  ];
  controls.forEach((control) => {
    control.disabled = true;
  });
  submit.textContent = 'Отправляем…';
  formStatus.textContent = '';
  goal('bcl_form_submit');
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(form.dataset.endpoint!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      signal: controller.signal,
      body: JSON.stringify({
        request_id: attemptId,
        contact: value,
        consent: data.get('consent') === 'on',
        consent_version: 'bcl-2026-11-29',
        website: data.get('website') || '',
        utm,
      }),
    });
    const result = await response.json().catch(() => null);
    if (
      ![200, 201].includes(response.status) ||
      result?.ok !== true ||
      result?.request_id !== attemptId
    ) {
      if (response.status === 429)
        throw new SubmissionError(
          'Слишком много попыток. Подождите несколько минут и повторите отправку.',
        );
      throw new SubmissionError(
        'Не удалось отправить заявку. Попробуйте ещё раз — контакт останется в форме.',
      );
    }
    received = true;
    form.reset();
    formStatus.dataset.state = 'success';
    formStatus.textContent =
      'Заявка получена! Павел свяжется с вами по указанному контакту, чтобы обсудить аудит.';
    submit.textContent = 'Заявка отправлена';
    goal('bcl_audit_request');
    try {
      if (!isQa && pixelId && /^\d+$/.test(pixelId)) {
        window._tmr?.push({ id: pixelId, type: 'reachGoal', goal: 'bcl_audit_request' });
      }
    } catch {
      // The server receipt is valid even if an advertising script fails.
    }
  } catch (error) {
    formStatus.dataset.state = 'error';
    formStatus.textContent =
      error instanceof SubmissionError
        ? error.message
        : 'Не получили подтверждение сервера. Нажмите ещё раз — повторная отправка не создаст дубль.';
    submit.textContent = 'Отправить ещё раз';
  } finally {
    clearTimeout(timeout);
    pending = false;
    form.removeAttribute('aria-busy');
    controls.forEach((control) => {
      control.disabled = false;
    });
    submit.disabled = received;
  }
});
// Keep the initial button disabled if the script fails, preventing GET leaks without JS.
if (submit) submit.disabled = false;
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
