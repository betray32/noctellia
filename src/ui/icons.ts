const svg = (d: string, extra = '') => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra}</svg>`;
export const icons = {
  binoculars: svg('<circle cx="6.5" cy="16" r="3.8"/><circle cx="17.5" cy="16" r="3.8"/><path d="M3.2 14 5.6 5.4a1.6 1.6 0 0 1 3.1.2L10 14M20.8 14l-2.4-8.6a1.6 1.6 0 0 0-3.1.2L14 14M9.6 10h4.8"/>'),
  trails: svg('<path d="M12 12h.01M7.5 14.5a5.2 5.2 0 0 1 7-7M4 17.5A9.6 9.6 0 0 1 6.2 5M16.5 9.8a5.2 5.2 0 0 1-5.4 7.3M20.3 7.4a9.6 9.6 0 0 1-9 14"/>'),
  stars: svg('<path d="M10 4.5 11.7 10l5.3 1.8-5.3 1.8L10 19l-1.7-5.4L3 11.8l5.3-1.8L10 4.5ZM18.5 3v4M16.5 5h4M19 16v3.4M17.3 17.7h3.4"/>'),
  map: svg('<circle cx="12" cy="12" r="9"/><path d="m7 9 4 2 2 5 4-3" /><circle cx="7" cy="9" r=".8" fill="currentColor"/><circle cx="11" cy="11" r=".8" fill="currentColor"/><circle cx="13" cy="16" r=".8" fill="currentColor"/><circle cx="17" cy="13" r=".8" fill="currentColor"/>'),
  widget: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><rect x="12" y="12" width="6" height="5" rx="1.2" fill="currentColor"/>'),
  layers: svg('<path d="m12 3 9 5-9 5-9-5 9-5ZM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>'),
  red: svg('<path d="M9 18h6M10 21h4M8 14.5a6 6 0 1 1 8 0c-.8.8-1 1.5-1 2H9c0-.5-.2-1.2-1-2Z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'), minus: svg('<path d="M5 12h14"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5-12-7.5Z" fill="currentColor"/>'), pause: svg('<path d="M8 5v14M16 5v14"/>'),
  prev: svg('<path d="m14 6-6 6 6 6"/>'), next: svg('<path d="m10 6 6 6-6 6"/>'), close: svg('<path d="m6 6 12 12M18 6 6 18"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'), pin: svg('<path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  calendar: svg('<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10.5h16M8.5 3v4M15.5 3v4"/>'),
};
