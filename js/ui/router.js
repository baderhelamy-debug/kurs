import { icon } from './icons.js';

const TABS = [
  { id: 'today', label: 'Сегодня', icon: 'today', hash: '#/today' },
  { id: 'food', label: 'Еда', icon: 'food', hash: '#/food' },
  { id: 'progress', label: 'Прогресс', icon: 'progress', hash: '#/progress' },
  { id: 'more', label: 'Ещё', icon: 'more', hash: '#/more' },
];

const EXTRA_ROUTES = new Set(['schedule']);

export function parseHash() {
  const raw = window.location.hash || '#/today';
  const cleaned = raw.replace(/^#\/?/, '');
  const [pathPart, queryPart] = cleaned.split('?');
  const route = TABS.some((t) => t.id === pathPart) || EXTRA_ROUTES.has(pathPart)
    ? pathPart
    : 'today';
  const params = new URLSearchParams(queryPart || '');
  return { route, params };
}

export function navigate(route, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const next = `#/${route}${qs ? `?${qs}` : ''}`;
  if (window.location.hash === next) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = next;
  }
}

export function renderTabbar(activeRoute, visible = true) {
  const nav = document.getElementById('tabbar');
  const main = document.getElementById('main-content');
  if (!nav || !main) return;

  if (!visible) {
    nav.hidden = true;
    main.classList.add('no-tabbar');
    return;
  }

  nav.hidden = false;
  main.classList.remove('no-tabbar');
  nav.innerHTML = `
    <div class="tabbar-inner">
      ${TABS.map(
        (t) => `
        <a
          class="tabbar-item"
          href="${t.hash}"
          aria-current="${t.id === activeRoute ? 'page' : 'false'}"
        >
          ${icon(t.icon, { size: 22 })}
          <span>${t.label}</span>
        </a>
      `
      ).join('')}
    </div>
  `;
}
