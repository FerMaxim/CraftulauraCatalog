export const catalog = JSON.parse(document.getElementById('catalog-data').textContent);
const {telegram, socials} = catalog;
const dialog = document.querySelector('dialog');
const $ = s => document.querySelector(s),
  $$ = s => Array.from(document.querySelectorAll(s));
const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  tag: 'M3 12V3h9l10 10-9 9L3 12ZM8 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  plane: 'M21 3 2 10.5l7.5 3 3 7.5L21 3ZM9.5 13.5 21 3',
  external: 'M6 18 18 6 M6 6h12v12',
  down: 'M6 9l6 6 6-6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  close: 'M6 6l12 12M6 18L18 6',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  copy: 'M9 9h12v12H9z M5 15H3V3h12v2',
  zoom: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
};
const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const contact = 'https://t.me/' + telegram;
$$('[data-contact]').forEach(a => a.href = contact);
$$('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon));
const networks = {
  youtube: ['YouTube', '<path fill-rule="evenodd" d="M22.6 7.1a3 3 0 0 0-2.1-2.2C18.6 4.4 12 4.4 12 4.4s-6.6 0-8.5.5a3 3 0 0 0-2.1 2.2C1 9 1 12 1 12s0 3 .4 4.9a3 3 0 0 0 2.1 2.2c1.9.5 8.5.5 8.5.5s6.6 0 8.5-.5a3 3 0 0 0 2.1-2.2C23 15 23 12 23 12s0-3-.4-4.9ZM10 8.5l6 3.5-6 3.5Z"/>'],
  instagram: ['Instagram', '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="6.6" r="1.2"/>'],
  tiktok: ['TikTok', '<path d="M13 2h3.5c.3 3.2 2 5 5 5.3v3.6a9 9 0 0 1-5-1.6v6a6.8 6.8 0 1 1-8-6.7v3.8a3.1 3.1 0 1 0 4.5 2.9Z"/>'],
  vk: ['ВКонтакте', '<path d="M1 5h4c.4 4.8 2.6 8.3 5.1 8.8V5h3.7v5c2.4-.3 4.6-3.1 5.2-5h3.7c-.6 2.6-2.9 5.4-5 6.6 2.1 1 4.9 3.6 5.8 7.4h-4c-.8-2.4-2.9-4.9-5.7-5.2V19C5.7 19 1.4 13.4 1 5Z"/>']
};
for (const [key, [label, shape]] of Object.entries(networks)) {
  if (!socials[key]) continue;
  for (const group of $$('.socials')) {
    const link = document.createElement('a');
    link.href = socials[key];
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', label);
    link.title = label;
    link.innerHTML = '<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + shape + '</svg>';
    group.append(link);
  }
}
const socialLinks = $$('.topActions .socials a');
$('#socialMenu').hidden = !socialLinks.length;
$('#socialMenu').onclick = () => {
  show('<div class="sheet"><h2 id="dialogTitle">Соцсети мастерской</h2><div class="networkList"></div></div>', 'networkDialog');
  for (const original of socialLinks) {
    const link = original.cloneNode(true);
    link.append(original.title);
    link.insertAdjacentHTML('beforeend', icon('external', 17));
    $('.networkList').append(link);
  }
};
function show(html, cls) {
  dialog.className = cls;
  dialog.innerHTML =
    `<button data-action="close" class="close" aria-label="Закрыть">${icon('close',21)}</button>` + html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('.close').focus({
    preventScroll: true
  });
}

dialog.onclick = e => {
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog
.close();
};

dialog.addEventListener('click', event => {
  if (event.target.closest('[data-action="close"]')) dialog.close();
});
export {icon, show, contact};

function sourceGroup() {
  if (!document.referrer) return 'direct';
  const ref = new URL(document.referrer);
  if (ref.origin === location.origin) return 'internal';
  if (/(^|\.)(google|yandex|bing|duckduckgo)\./.test(ref.hostname)) return 'search';
  if (/(^|\.)(vk|instagram|tiktok|youtube|t|telegram)\./.test(ref.hostname)) return 'social';
  return 'external';
}
export function track(event, key = '', details = {}) {
  fetch('/api/view', {
    method: 'POST',
    headers: {'X-CSRFToken': $('[name=csrfmiddlewaretoken]').value},
    body: new URLSearchParams({event, key, ...details}),
    keepalive: true
  }).catch(() => {});
}
function recordView() {
  if (document.visibilityState !== 'visible') return;
  document.removeEventListener('visibilitychange', recordView);
  const {section, key} = document.body.dataset;
  track(section, key, {
    screen: innerWidth < 768 ? 'small' : innerWidth < 1024 ? 'medium' : 'large',
    source: sourceGroup()
  });
}
document.addEventListener('visibilitychange', recordView);
recordView();
document.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (link?.dataset.order) track('order', link.dataset.order);
  else if (link?.hasAttribute('data-contact')) track('contact');
});

const gallery = $('.workGallery');
$$('.workThumbs button').forEach((button, index) => {
  button.onclick = () => gallery.scrollTo({left: index * gallery.clientWidth});
});
