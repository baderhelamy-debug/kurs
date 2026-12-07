import { getProfile, subscribe } from './core/store.js';
import { parseHash, renderTabbar } from './ui/router.js';
import { renderOnboarding } from './ui/onboarding.js';
import { renderToday } from './ui/today.js';
import { renderFood } from './ui/food.js';
import { renderProgress } from './ui/progress.js';
import { renderMore } from './ui/more.js';

const mainEl = document.getElementById('main-content');
let lastRoute = null;

if ('scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

function renderApp({ moveFocus = false } = {}) {
  if (!mainEl) return;
  const profile = getProfile();

  if (!profile) {
    const entering = lastRoute !== 'onboarding';
    renderTabbar('', false);
    renderOnboarding(mainEl, () => {
      window.location.hash = '#/today';
      renderApp({ moveFocus: true });
    });
    if (entering) {
      mainEl.querySelector('.screen-view')?.classList.add('is-entering');
    }
    lastRoute = 'onboarding';
    return;
  }

  const { route, params } = parseHash();
  const routeChanged = lastRoute !== route;
  renderTabbar(route, true);

  if (route === 'today') {
    renderToday(mainEl, params);
  } else if (route === 'food') {
    renderFood(mainEl, params);
  } else if (route === 'progress') {
    renderProgress(mainEl, params);
  } else if (route === 'more') {
    renderMore(mainEl, params);
  }

  if (routeChanged) {
    mainEl.querySelector('.screen-view')?.classList.add('is-entering');
  }

  if (moveFocus && routeChanged) {
    window.scrollTo(0, 0);
    mainEl.focus({ preventScroll: true });
  }
  lastRoute = route;
}

window.addEventListener('hashchange', () => {
  renderApp({ moveFocus: true });
});

subscribe(() => {
  renderApp({ moveFocus: false });
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration may fail on unsupported origins; app remains functional.
    });
  });
}

renderApp({ moveFocus: false });
