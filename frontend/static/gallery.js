import {bannerPhoto, paginator} from './catalog.js';

const {
  works,
  photos,
  telegram,
  socials,
  formats,
  categories
} = JSON.parse(document.getElementById('catalog-data').textContent);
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
const escapeHTML = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');
const workID = w => w.id;
const publicPage = ['http:', 'https:'].includes(location.protocol) && !['localhost', '127.0.0.1', '[::1]']
  .includes(location.hostname);
const workUrl = w => publicPage ? location.origin + location.pathname + '#work-' + w.id : '';
const post = w => w.post ? 'https://t.me/' + (w.post.includes('/') ? w.post : 'mx_doll/' + w.post) : '';
const photo = (id, title = '', lazy = false) =>
  `<img decoding="async" loading="${lazy ? 'lazy' : 'eager'}" data-photo="${id}" src="${photos[id]}" alt="${escapeHTML(title)}">`;
const dialog = $('dialog'),
  grid = $('#grid'),
  query = $('#query'),
  format = $('#format');
let chosen = 'Все работы',
  detail = null,
  slide = 0;
const contact = 'https://t.me/' + telegram;
$$('[data-contact]').forEach(a => a.href = contact);
$$('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon));
$$('.snap').forEach((el, i) => {
  el.innerHTML = photo(bannerPhoto({photos, works}, i));
});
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
const specialFormats = ['По меркам', 'Любой формат'];
format.replaceChildren(new Option('Все форматы', ''),
  ...formats.filter(name => !specialFormats.includes(name)).map(name => new Option(name, name)));
const allCategories = ['Все работы', ...categories];
$('.categories').innerHTML = allCategories.map(name =>
  `<button data-cat="${escapeHTML(name)}">${escapeHTML(name)}</button>`
).join('');
const matchFormat = (w, f) => !f || w.format === 'Любой формат' || w.format.split(', ').some(v => v === f || (
  f === 'Monster High' && v.startsWith('Monster High')));
const normalize = s => s.toLowerCase().replaceAll('ё', 'е').replace(/монстер хай|мх|\bmh\b/g, 'monster high')
  .replaceAll('барби', 'barbie').replaceAll('блайз', 'blythe').replaceAll('братц', 'bratz').replaceAll('бжд',
    'bjd').replaceAll('эах', 'ever after high').replace(/[^a-zа-я0-9]+/g, ' ').trim();
const keyTag = s => s.normalize('NFKC').trim().toLowerCase().replaceAll('ё', 'е').replace(/\s+/gu, ' ');
const allTags = new Map(),
  filters = new Set(),
  workTags = new Map();
for (const w of works) {
  const keys = new Set();
  for (const tag of w.tags || []) {
    const key = keyTag(tag);
    if (!allTags.has(key)) allTags.set(key, tag);
    keys.add(key);
  }
  workTags.set(w.id, keys);
}
const tagList = [...allTags.keys()].sort((a, b) => a.localeCompare(b, 'ru'));
const tagCaption = tag => tag.charAt(0).toLocaleUpperCase('ru') + tag.slice(1);
const tagChip = (key, kind = 'filter', text = '') =>
  `<button data-${kind}="${escapeHTML(key)}" aria-pressed="${filters.has(key)}">${escapeHTML(tagCaption(allTags.get(key)))}${text}</button>`;

function tagsOf(w, limit = Infinity) {
  return [...workTags.get(w.id)].slice(0, limit).map(t => tagChip(t)).join('');
}

function matching(selected) {
  const words = query.value.trim().split(/[\s,]+/u).filter(Boolean);
  return works.filter(w => {
    if ((chosen !== 'Все работы' && chosen !== w.category) || !matchFormat(w, format.value)) return false;
    const keys = workTags.get(w.id);
    for (const key of selected)
      if (!keys.has(key)) return false;
    const text = normalize([w.title, w.category, w.format, w.description, ...keys].join(' '));
    return words.every(token => token.startsWith('#') ? [...keys].some(t => t.includes(keyTag(token.slice(
      1)))) : text.includes(normalize(token)));
  });
}

function toggle(set, key) {
  if (set.has(key)) set.delete(key);
  else set.add(key)
}

function openTags() {
  const pending = new Set(filters);
  show(
    `<div class="sheet"><h2 id="dialogTitle">Поиск по тегам</h2>
 <p>Покажем работы со всеми выбранными тегами.</p>
 <label class="search">${icon('search')}<input type="search" aria-label="Найти тег" id="tagSearch" placeholder="Найти тег"></label>
 <div class="tagSet" id="options"></div></div>
 <div class="confirm"><button id="clearTags">Сбросить</button><button class="primary" id="applyTags"></button></div>`,
    'tagDialog');

  function options() {
    const term = keyTag($('#tagSearch').value.replace(/^#/, ''));
    const current = matching(pending);
    const counts = new Map();
    for (const item of current)
      for (const t of workTags.get(item.id)) counts.set(t, (counts.get(t) || 0) + 1);
    const visible = tagList.filter(t => t.includes(term) && (pending.has(t) || counts.has(t)))
      .sort((a, b) => Number(pending.has(b)) - Number(pending.has(a)));
    $('#options').innerHTML = visible.map(t =>
      `<button data-opt="${escapeHTML(t)}" aria-pressed="${pending.has(t)}" ${!counts.has(t)&&!pending.has(t)?'disabled':''}>${escapeHTML(tagCaption(allTags.get(t)))} <small>${counts.get(t)||0}</small></button>`
      ).join('') || '<p>Такого тега нет. Попробуйте другое название.</p>';
    $('#applyTags').textContent = 'Показать работы (' + current.length + ')';
  }
  $('#tagSearch').oninput = options;
  $('#options').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    toggle(pending, b.dataset.opt);
    $('#tagSearch').value = '';
    options();
    $('#options').scrollTop = 0;
    $$('#options button').find(el => el.dataset.opt === b.dataset.opt)?.focus({
      preventScroll: true
    });
  };
  $('#clearTags').onclick = () => {
    pending.clear();
    $('#tagSearch').value = '';
    options()
  };
  $('#applyTags').onclick = () => {
    filters.clear();
    pending.forEach(t => filters.add(t));
    dialog.close();
    refresh()
  };
  options();
}

function card(w, index) {
  const id = workID(w);
  const short = w.format.replace('Monster High G1, Monster High G3', 'Monster High G1 / G3').split(', ');
  return `<article>
  <div class="picture">${photo(w.images[0], w.title, index >= 4)}${post(w)?'<a class="postLink" target="_blank" rel="noopener noreferrer" href="'+post(w)+'" aria-label="Открыть пост в Telegram · '+escapeHTML(w.title)+'">'+icon('plane',15)+'Пост</a>':''}${w.images.length>1?`<span class="multi">${icon('copy',14)} ${w.images.length}</span>`:''}</div>
  <div class="info"><h3><button data-show="${id}">${escapeHTML(w.title)}</button></h3>
  <p>${escapeHTML(short[0])}${short.length>1?' +'+(short.length-1):''}</p></div>
  <a class="order" data-order="${id}" href="${orderLink([w])}" rel="noreferrer" aria-label="Заказать в Telegram · ${escapeHTML(w.title)}">${icon("plane",15)}Заказать</a>
  <div class="tagSet cardTags">${tagsOf(w,2)}</div></article>`;
}

const paginate = paginator($('.pages'), $('#heading'), render);
function render(resetPage = false) {
  const list = matching(filters);
  $('#selected').hidden = $('#tagCount').hidden = !filters.size;
  $('#selected').innerHTML = [...filters].map(t => tagChip(t, 'filter', icon('close', 14))).join('') +
    '<button data-action="clear">Очистить теги</button>';
  $('#tagCount').textContent = filters.size;
  $('#amount').textContent = list.length;
  $$('[data-cat]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === chosen)));
  grid.innerHTML = paginate(list, resetPage).map(card).join('') ||
    '<div class="empty"><h3>Таких работ пока нет</h3><p>Попробуйте другой запрос или обсудите свой эскиз с мастером.</p><button class="secondary" data-action="reset">Сбросить фильтры</button></div>';
}

function refresh() {
  render(true)
}

function reset() {
  filters.clear();
  query.value = '';
  format.value = '';
  chosen = 'Все работы';
  $('.categories').scrollLeft = 0;
  refresh();
}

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

function openWork(id) {
  detail = works.find(w => workID(w) === id);
  slide = 0;
  const w = detail;
  show(`<div class="viewer">
  <button class="big" data-action="zoom" aria-label="Увеличить фото"></button>
  ${w.images.length>1?`<button class="prev" data-action="prev" aria-label="Предыдущий кадр">${icon('prev')}</button><button class="next" data-action="next" aria-label="Следующий кадр">${icon('next')}</button><div class="thumbs">${w.images.map((p,i)=>`<button aria-label="Фото ${i+1}" data-slide="${i}">${photo(p)}</button>`).join('')}</div>`:''}
 </div>
 <div class="description"><span class="tag">${escapeHTML(w.category)}</span><h2 id="dialogTitle">${escapeHTML(w.title)}</h2>
 <p class="workText">${escapeHTML(w.description)}</p><h4>Формат куклы</h4><p>${escapeHTML(w.format)}</p>
 ${w.note?'<p>'+escapeHTML(w.note)+'</p>':''}
 <div class="tagSet">${tagsOf(w)}</div>
 ${post(w)?'<a href="'+post(w)+'" target="_blank" rel="noopener noreferrer">Смотреть пост в Telegram '+icon('external',16)+'</a>':'<br>'}
 <div class="checkout"><a class="readRules" target="_blank" rel="noopener noreferrer" href="https://t.me/mx_doll/671">Условия заказа ${icon("external",15)}</a>
 <div class="pair"><a data-order="${id}" href="${orderLink([w])}" rel="noreferrer" class="primary">${icon('plane')}Заказать в Telegram</a></div></div>
 ${publicPage?'<button class="share" data-action="share">Скопировать ссылку на работу</button>':''}
 </div>`, 'work');
  changePhoto(0);
  let start;
  $('.big').ontouchstart = e => {
    start = e.touches.length === 1 ? e.touches[0] : null
  };
  $('.big').ontouchend = e => {
    if (!start || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - start.clientX,
      dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) changePhoto(slide + (dx > 0 ? -1 : 1));
  };
}

function changePhoto(index) {
  const w = detail;
  slide = (index + w.images.length) % w.images.length;
  $('.big').innerHTML = photo(w.images[slide], w.title) + icon('zoom');
  $$('.thumbs button').forEach((b, i) => b.setAttribute('aria-pressed', String(slide === i)));
  const active = $('.thumbs [aria-pressed=true]');
  if (active) active.parentElement.scrollLeft = active.offsetLeft - (active.parentElement.clientWidth - active
    .offsetWidth) / 2;
}

function orderLink(items) {
  const lines = items.map(w => w.title + ((post(w) || workUrl(w)) ? ' — ' + (post(w) || workUrl(w)) : ''));
  let draft = 'Здравствуйте! Хочу заказать ' + (items.length === 1 ? 'эту работу' : 'эти работы') + '\n' +
    lines.join('\n');
  if (format.value && items.every(w => matchFormat(w, format.value))) draft += '\nФормат куклы — ' + format
    .value + '.';
  draft += '\nПодскажите, пожалуйста, стоимость и ближайший срок изготовления.';
  return contact + '?text=' + encodeURIComponent(draft);
}
const actions = {
  tags: openTags,
  clear: () => {
    filters.clear();
    refresh()
  },
  share: async () => {
    const link = workUrl(detail);
    try {
      await navigator.clipboard.writeText(link);
      $('.share').textContent = 'Ссылка скопирована'
    } catch {
      window.prompt('Скопируйте ссылку', link)
    }
  },
  close: () => dialog.close(),
  reset,
  zoom: () => {
    const large = dialog.classList.toggle('zoom');
    $('.big').setAttribute('aria-label', large ? 'Уменьшить фото' : 'Увеличить фото')
  },
  prev: () => changePhoto(slide - 1),
  next: () => changePhoto(slide + 1)
};
document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  const d = button.dataset;
  if (d.filter !== undefined) {
    if (dialog.open) dialog.close();
    toggle(filters, d.filter);
    refresh();
    $('#gallery').scrollIntoView();
  }
  if (d.cat) {
    chosen = d.cat;
    refresh()
  }
  if (d.show) openWork(d.show);
  if (d.slide !== undefined) changePhoto(+d.slide);
  if (d.action) actions[d.action]();
});
dialog.addEventListener('keydown', e => {
  if (!dialog.classList.contains('work')) return;
  if (e.key === 'ArrowRight') actions.next();
  if (e.key === 'ArrowLeft') actions.prev();
  if (e.key === 'Escape' && dialog.classList.contains('zoom')) {
    e.preventDefault();
    actions.zoom()
  }
});
dialog.onclick = e => {
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog
.close();
};
$('#all').onclick = () => {
  reset();
  $('#gallery').scrollIntoView()
};
$('.brand').onclick = e => {
  e.preventDefault();
  reset();
  window.scrollTo(0, 0)
};
query.oninput = refresh;
format.onchange = refresh;
refresh();

function openLinkedWork() {
  const w = works.find(v => location.hash === '#work-' + v.id);
  if (w) openWork(w.id);
}
window.addEventListener('hashchange', openLinkedWork);
openLinkedWork();

function recordView() {
  if (document.visibilityState !== 'visible') return;
  document.removeEventListener('visibilitychange', recordView);
  fetch('/api/view', {
    method: 'POST',
    headers: {'X-CSRFToken': $('[name=csrfmiddlewaretoken]').value},
    keepalive: true
  }).catch(() => {});
}
document.addEventListener('visibilitychange', recordView);
recordView();
