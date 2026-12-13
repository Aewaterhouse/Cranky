/** Line icons for the home tiles: 24 px grid, drawn in currentColor. */
const PATHS = {
  mountain:
    '<path d="M2.5 19.5 9 8.5l3.6 6.1 2.4-3.6 6.5 8.5z"/><path d="m6.7 12.4 2.3 1.6 1.7-1.3"/>',
  flag: '<path d="M5 21V3.5"/><path d="M5 4h13.5l-2.6 4.5 2.6 4.5H5"/><path d="M9.5 4v9M14 4v9M5 8.5h11.5"/>',
  bolt: '<path d="M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6z"/>',
  calendar:
    '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 2.5v4M16 2.5v4M7.5 14h3M7.5 17h3M13.5 14h3"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="2.5"/><path d="M4 11h16M8 21v-3M16 21v-3M4 7h16"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/>',
  tv: '<rect x="2.5" y="6.5" width="19" height="13" rx="2"/><path d="m8 2.5 4 4 4-4M17.5 21h-11"/>',
}
export type IconName = keyof typeof PATHS

export function icon(name: IconName) {
  const s = document.createElement('span')
  s.className = 'ico'
  s.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`
  return s
}
