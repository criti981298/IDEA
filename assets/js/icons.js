// Vectores propios: no dependen de las fuentes de emojis de iOS, Android o Windows.
const shapes = {
  'arrow-up-right':'<path d="M5 19 19 5M5 5h14v14"/>',
  right:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  left:'<path d="M20 12H4m6-6-6 6 6 6"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  sparkle:'<path d="M12 2c1.2 6.5 3.5 8.8 10 10-6.5 1.2-8.8 3.5-10 10C10.8 15.5 8.5 13.2 2 12c6.5-1.2 8.8-3.5 10-10Z"/>',
  asterisk:'<path d="M12 1v22M1 12h22M4.2 4.2l15.6 15.6M4.2 19.8 19.8 4.2"/>',
  flower:'<path d="M12 8c-7-13-15 1-6 4-13 6 1 15 6 4 5 11 19 2 6-4 9-3 1-17-6-4Z"/><circle cx="12" cy="12" r="2.5"/>',
  star:'<path d="m12 2 3 6.5 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1Z"/>',
  clover:'<path d="M12 13C1 11 3 2 8 4c1-5 7-5 8 0 5-2 7 7-4 9Zm0 0c-1 4-2 6-5 8h10c-3-2-4-4-5-8Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  phone:'<path d="m7 3 3 5-3 3c1.5 3 3 4.5 6 6l3-3 5 3c0 3-2 5-5 4C8 19 5 16 3 8 2 5 4 3 7 3Z"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 5 10 8L22 5"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  play:'<path d="m8 4 12 8-12 8Z"/>',
  dot:'<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
};
export const icon = name => `<svg class="icon icon-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${shapes[name] || shapes.sparkle}</svg>`;
