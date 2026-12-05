// Mockup helper: draws the shared side bar so every screen uses the same one.
// Usage: <nav class="side" data-active="play"></nav>
const ICONS = {
  play: '<polygon points="7 4 20 12 7 20 7 4" fill="currentColor" stroke="none"/>',
  social: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.5-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.4.3 4.2 2 4.9 4.6"/>',
  customize: '<path d="M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-.6 1.8-2 3-4 3S8.6 4.8 8 3z"/>',
  events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  rankings: '<path d="M7 4h10v3a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 12v4M8 20h8M9.5 16h5l.5 4h-6z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.2 4.2-6.5 8-6.5s7 2.3 8 6.5"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  owner: '<path d="M3 19h18M4.5 16 3 7l5 4 4-6 4 6 5-4-1.5 9z"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const MARK = `<svg width="30" height="30" viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-label="PvPCraft 2">
<rect width="16" height="16" fill="#0b1a3a"/><rect x="1" y="1" width="14" height="14" fill="#4c8dff"/>
<rect x="1" y="1" width="14" height="1" fill="#9cc0ff"/><rect x="1" y="1" width="1" height="14" fill="#9cc0ff"/>
<rect x="1" y="14" width="14" height="1" fill="#2a5fc8"/><rect x="14" y="1" width="1" height="14" fill="#2a5fc8"/>
<path transform="translate(.6 .6)" fill="#1e4fb0" d="M6 4h3v1H6zM5 5h1v1H5zM9 5h1v2H9zM8 7h1v1H8zM7 8h1v1H7zM6 9h1v1H6zM5 10h5v1H5z"/>
<path fill="#fff" d="M6 4h3v1H6zM5 5h1v1H5zM9 5h1v2H9zM8 7h1v1H8zM7 8h1v1H7zM6 9h1v1H6zM5 10h5v1H5z"/></svg>`;
for (const el of document.querySelectorAll('nav.side')) {
  const a = el.dataset.active;
  const item = (id, label, extra = '') => `<a class="nav${a === id ? ' on' : ''}" href="${id === 'play' && a === 'home' ? 'play.html' : id + '.html'}">${svg(id)}<span>${label}</span>${extra}</a>`;
  el.innerHTML = `
    <div class="brand">${MARK}<span class="wordmark h" style="font-size:18px;font-weight:700;letter-spacing:.06em">PVPCRAFT</span></div>
    <div class="search">${svg('search')}<span>Search</span><span class="key" style="margin-left:auto">/</span></div>
    ${item('play', 'Play')}
    ${item('rankings', 'Rankings')}
    ${item('social', 'Social', '<span class="pill badge" style="height:20px;padding:0 7px">3</span>')}
    ${item('customize', 'Customize')}
    ${item('events', 'Events', '<span class="dot badge" style="background:var(--accent)"></span>')}
    ${item('profile', 'Profile')}
    <div class="grow"></div>
    ${item('settings', 'Settings')}
    ${item('owner', 'Owner', '<span class="dim tiny badge">owner</span>')}`;
}
