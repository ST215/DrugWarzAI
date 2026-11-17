// ============================================
// DRUG WARZ - Icons
// ============================================
// Hand-drawn 24×24 stroke icons (original to this project), inlined so the
// game ships with no icon font or sprite request. Color follows currentColor.

const wrap = (body: string) =>
  `<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const PATHS = {
  market: '<path d="M3 20h18"/><path d="M4 16l5-5 4 3 7-8"/><path d="M15 6h5v5"/>',
  stash: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/><path d="M4 12h16"/><path d="M11 12v2h2v-2"/>',
  travel: '<path d="M2.5 13.5l7-1.5L14 4.5a1.6 1.6 0 0 1 2.6 1.6L14 13l6 4-1.5 1.5-7-2.5-3.5 3v2.5L6.5 21l-1-3.5L2 16z"/>',
  plugs: '<path d="M7 11l3-3a2.5 2.5 0 0 1 3.5 0L17 11.5"/><path d="M3 12l4 4 2-2"/><path d="M21 12l-4 4-3.5-3.5"/><path d="M9 14l2 2a1.5 1.5 0 0 0 2 0l1.5-1.5"/>',
  crew: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14a4.5 4.5 0 0 1 4.5 4.5"/>',
  shop: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  bank: '<path d="M3 9l9-5 9 5"/><path d="M5 9v9M10 9v9M14 9v9M19 9v9"/><path d="M3 20h18"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  story: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 21H20"/><path d="M9 8h7M9 12h5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7"/><path d="M12 17h.01"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  trade: '<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>',
  street: '<path d="M4 20V9l5-3v14"/><path d="M9 20V4l7 4v12"/><path d="M16 20v-8l4 2v6"/><path d="M2 20h20"/>',
  combat: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.5"/>',
  money: '<path d="M12 3v18"/><path d="M16.5 7.5A4 4 0 0 0 12 6c-2.5 0-4 1.3-4 3s1.5 2.5 4 3 4 1.4 4 3-1.6 3-4 3a4.5 4.5 0 0 1-4.5-1.5"/>',
  lender: '<path d="M3 15c3-1 4-5 9-9 0 4 1 6 4 8 2 1.2 4 1.2 5 1-1 2-4 4-8 4H3z"/><path d="M8 15l1-2"/>',
  heat: '<path d="M12 21c-4 0-6.5-2.6-6.5-6 0-3 2-5 3.5-7 .5 2 1.5 3 3 3.5-.5-3 .5-6 3-8 .5 3 4 5.5 4 10.5 0 4-3 7-7 7z"/>',
  territory: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  cook: '<path d="M9 3h6"/><path d="M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 15h9"/>',
  milestone: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8 21h8M10 17h4"/>',
  news: '<rect x="3" y="5" width="14" height="15" rx="1.5"/><path d="M17 9h3v9a2 2 0 0 1-2 2H5"/><path d="M6.5 9h7M6.5 12.5h7M6.5 16h4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  skip: '<path d="M5 5l8 7-8 7z"/><path d="M14 5l6 7-6 7"/>',
  cover: '<path d="M4 20V9l8-5 8 5v11"/><path d="M4 14h16"/>',
  run: '<circle cx="15" cy="4.5" r="1.8"/><path d="M8 21l3-6 3 2v5"/><path d="M6 11l3-3h4l2 4 3 1"/><path d="M11 15l1-5"/>',
  bribe: '<rect x="2.5" y="7" width="19" height="11" rx="1.5"/><circle cx="12" cy="12.5" r="2.5"/><path d="M6 10.5v4M18 10.5v4"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4c4-2 8 2 12 0v9c-4 2-8-2-12 0"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName): string {
  return wrap(PATHS[name]);
}
