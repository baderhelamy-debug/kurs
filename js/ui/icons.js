const ICONS = {
  today: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  food: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3v4.5M12 16.5V21"/>',
  progress: '<path d="M4 17l5-5 4 3 7-8"/><path d="M16 7h4v4"/>',
  more: '<circle cx="6" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 12a1 1 0 0 0 1 .9h6a1 1 0 0 0 1-.9l1-12"/>',
  pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
  download: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>',
  upload: '<path d="M12 15V4M8 8l4-4 4 4M5 19h14"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10a3 3 0 0 1 6 0l-3 4z"/>',
  steps: '<path d="M6 17h4v-4h4V9h4"/>',
  flame: '<path d="M12 3c2.5 3.5 5 6 5 9.5a5 5 0 0 1-10 0c0-2.1 1-4.1 2.2-5.6.3 1.4 1.3 2.1 2.3 2.1-.6-2.2-.3-4.3.5-6z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  alert: '<path d="M12 4L3.5 19h17L12 4z"/><path d="M12 10v4M12 17h.01"/>',
};

export function icon(name, { size = 20, strokeWidth = 1.65, className = '' } = {}) {
  const body = ICONS[name] || '';
  const cls = className ? ` class="${className}"` : '';
  return `<svg${cls} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
