import { icon } from './icons.js';

let timer = null;

export function showToast(message, { type = 'default', duration = 3000 } = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  if (timer) {
    clearTimeout(timer);
    timer = null;
  }

  const iconName = type === 'error' ? 'alert' : 'check';
  root.innerHTML = `
    <div class="toast ${type === 'error' ? 'is-error' : ''}" role="status">
      ${icon(iconName, { size: 18 })}
      <span>${escapeHtml(message)}</span>
    </div>
  `;

  timer = setTimeout(() => {
    root.innerHTML = '';
    timer = null;
  }, duration);
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
