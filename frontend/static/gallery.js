const {
  works,
  photos,
  telegram,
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
  wing: 'M12 12C3-3-2 6 5 13c-5 4 2 12 7 2 5 10 12 2 7-2 7-7 2-16-7-1Zm0 0v3m0-3-2-7m2 7 2-7',
  crown: 'M4 16 2 6l6 5 4-8 4 8 6-5-2 10H4Zm1 4h14',
  shoe: 'M4 5c5 0 6 10 13 10h3c1 0 2 2 2 4H12C9 19 9 12 5 12v7H3v-8Q1 8 4 5Z',
  shirt: 'M9 3q3 5 6 0l7 4-3 5-2-1v10H7V11l-2 1-3-5z',
  box: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5M12 12v10 M7.5 4.5l9 5',
  wand: 'M3 18 16 5l3 3L6 21z M12 9l3 3 M6 2v6 M3 5h6 M18 14v6 M15 17h6',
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
const categoryIcons = new Map([
  ['Крылья', 'wing'], ['Обувь', 'shoe'], ['Одежда', 'shirt'],
  ['Аксессуары', 'crown'], ['Миниатюры', 'box'], ['Кастом', 'wand']
]);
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
  const preferred = ['1438-0', '1467-0', '1340-0'][i];
  el.innerHTML = photo(photos[preferred] ? preferred : works[i % works.length].images[0]);
});
const specialFormats = ['По меркам', 'Любой формат'];
format.replaceChildren(new Option('Все форматы', ''),
  ...formats.filter(name => !specialFormats.includes(name)).map(name => new Option(name, name)));
const allCategories = ['Все работы', ...categories];
$('.categories').innerHTML = allCategories.map(name =>
  `<button data-cat="${escapeHTML(name)}">${icon(categoryIcons.get(name) ?? 'grid')}${escapeHTML(name)}</button>`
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

function render() {
  const list = matching(filters);
  $('#selected').hidden = $('#tagCount').hidden = !filters.size;
  $('#selected').innerHTML = [...filters].map(t => tagChip(t, 'filter', icon('close', 14))).join('') +
    '<button data-action="clear">Очистить теги</button>';
  $('#tagCount').textContent = filters.size;
  $('#amount').textContent = list.length;
  $$('[data-cat]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === chosen)));
  grid.innerHTML = list.map(card).join('') ||
    '<div class="empty"><h3>Таких работ пока нет</h3><p>Попробуйте другой запрос или обсудите свой эскиз с мастером.</p><button class="secondary" data-action="reset">Сбросить фильтры</button></div>';
}

function refresh() {
  render()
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
 <p>${escapeHTML(w.description)}</p><h4>Формат куклы</h4><p>${escapeHTML(w.format)}</p>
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
