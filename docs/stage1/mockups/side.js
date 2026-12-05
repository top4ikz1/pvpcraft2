// Mockup helper: draws the shared side bar (and the top-right account cluster) so every screen uses the same ones.
// Usage: <nav class="side" data-active="play"></nav>   and   <div class="acct"></div>
// Icons are the hand-drawn 16x16 pixel icons in img/ui (tools/art/ui_icons.py), shown at 2x.
const ICON = { play: 'swords', rankings: 'trophy', social: 'people', customize: 'tunic', events: 'calendar',
  profile: 'head', settings: 'gear', owner: 'crown' };
const ico = (n, cls = '') => `<img class="ico ${cls}" src="img/ui/${n}.png" alt="">`;
for (const el of document.querySelectorAll('nav.side')) {
  const a = el.dataset.active;
  const item = (id, label, extra = '') => `<a class="nav${a === id ? ' on' : ''}" href="${id === 'play' && a === 'home' ? 'play.html' : id + '.html'}">${ico(ICON[id])}<span>${label}</span>${extra}</a>`;
  el.innerHTML = `
    <a class="brand" href="home.html" style="text-decoration:none;color:inherit"><img src="img/icon/icon-D.png" alt="PvPCraft 2"><span class="wordmark h" style="font-size:18px;font-weight:700;letter-spacing:.04em">PvPCraft<span class="v">2</span></span></a>
    <div class="search">${ico('search', 's')}<span>Search</span><span class="key" style="margin-left:auto">/</span></div>
    ${item('play', 'Play')}
    ${item('rankings', 'Rankings')}
    ${item('social', 'Social', '<span class="pill badge" style="height:20px;padding:0 7px">3</span>')}
    ${item('customize', 'Customize')}
    ${item('events', 'Events', '<span class="pill blue badge" style="height:20px;padding:0 7px">New</span>')}
    ${item('profile', 'Profile')}
    <div class="grow"></div>
    <div class="me">
      <span class="hd" style="width:34px;height:34px"><img src="img/chars/h1.png" alt="" style="width:34px;height:34px"><span class="st"></span></span>
      <div class="who"><div class="row" style="gap:6px"><b style="font:600 14px var(--head)">Studyer</b><span class="lvl"><span class="n" style="font-size:14px">14</span></span></div>
      <div class="xpbar" style="min-width:0"><i style="width:62%"></i></div></div>
    </div>
    ${item('settings', 'Settings')}
    ${item('owner', 'Owner', '<span class="dim tiny badge">owner</span>')}
    <div class="fan">Unofficial fan project. Not made by or linked to Mojang or Microsoft.</div>`;
}
for (const el of document.querySelectorAll('.acct')) {
  el.innerHTML = `
    <span class="cur" title="Your region and ping">${ico('signal', 's')}EU <span class="muted" style="font-weight:600">38 ms</span></span>
    <span class="cur" title="Level 14: 1,240 of 2,000 XP to level 15"><span class="lvl"><span class="n">14</span></span><span class="xpbar" style="width:84px"><i style="width:62%"></i></span></span>
    <span class="cur" title="Coins buy cosmetics only">${ico('coin', 's')}1,240</span>
    <span class="party" title="Party: you and 2 open places">
      <span class="ps"><img src="img/chars/h1.png" alt="You"></span>
      <span class="ps add">${ico('plus', 's')}</span><span class="ps add">${ico('plus', 's')}</span></span>
    <button class="icobtn" aria-label="Notifications, 2 new">${ico('bell', 's')}<span class="count">2</span></button>`;
}
