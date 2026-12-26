import {bannerDefaults, bannerPhoto, paginator} from './catalog.js';
import {cropPhoto} from './crop.js';

const $ = s => document.querySelector(s),
  $$ = s => Array.from(document.querySelectorAll(s));
const csrf = $('[name=csrfmiddlewaretoken]').value;
const base = JSON.parse($('#catalog-data').textContent);
let revision = base.revision;
const specialFormats = ['По меркам', 'Любой формат'];
const uncategorized = 'Без категории';
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const caption = tag => tag.charAt(0).toLocaleUpperCase('ru') + tag.slice(1);
const dialog = $('dialog');
let data = base,
  working = false,
  editing = -1,
  frames = [];
let tags = [];
const tagKey = value => value.toLowerCase().replaceAll('ё', 'е');

function cleanTags(raw) {
  if (!Array.isArray(raw)) throw Error('Проверьте теги работы.');
  const result = new Map();
  for (const part of raw) {
    if (typeof part !== 'string') throw Error('Проверьте название тега.');
    const tag = part.normalize('NFKC').trim().replace(/^#+/, '').trim().replace(/\s+/gu, ' ');
    if (!tag) continue;
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _+.-]{0,31}$/u.test(tag)) throw Error(
      'Тег должен начинаться с буквы или цифры. До 32 символов, допустимы пробел, точка, дефис, плюс и подчёркивание.'
      );
    if (!result.has(tagKey(tag))) result.set(tagKey(tag), tag);
  }
  if (result.size > 20) throw Error('Можно добавить до 20 тегов на работу.');
  return [...result.values()];
}

function tagOptions() {
  const pool = new Map();
  for (const w of data.works)
    for (const tag of w.tags || []) pool.set(tagKey(tag), tag);
  return pool;
}

function drawTags() {
  $('#attached').innerHTML = tags.map((tag, i) =>
    `<button type="button" data-remove-tag="${i}" aria-label="Убрать тег ${esc(tag)}" aria-pressed="true">${esc(caption(tag))} ×</button>`
    ).join('');
  const search = tagKey($('#tagInput').value.replace(/^#/, '').trim());
  const choices = [...tagOptions().values()].filter(t => tagKey(t).includes(search) && !tags.some(v => tagKey(
    v) === tagKey(t)));
  $('#suggest').innerHTML = choices.slice(0, 9).map(tag =>
    `<button type="button" data-suggestion>${esc(caption(tag))}</button>`).join('');
}

function addTags(raw) {
  try {
    const pool = tagOptions();
    const added = cleanTags(raw.split(/[,;\n]+/)).map(t => pool.get(tagKey(t)) || t);
    tags = cleanTags([...tags, ...added]);
    $('#tagInput').value = '';
    $('.error').textContent = '';
    drawTags();
    return true;
  } catch (err) {
    $('.error').textContent = err.message;
    $('#tagInput').focus();
    return false
  }
}
$('#tagInput').oninput = e => {
  if (/[,;]/.test(e.target.value)) addTags(e.target.value);
  else drawTags()
};
$('#tagInput').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    addTags(e.target.value)
  }
  if (e.key === 'Backspace' && !e.target.value && tags.length) {
    tags.pop();
    drawTags()
  }
};
$('#attach').onclick = () => {
  addTags($('#tagInput').value);
  $('#tagInput').focus()
};
$('#attached').onclick = e => {
  const b = e.target.closest('button');
  if (b) {
    tags.splice(+b.dataset.removeTag, 1);
    drawTags()
  }
};
$('#suggest').onclick = e => {
  const b = e.target.closest('button');
  if (b) addTags(b.textContent)
};
let writing = false;
async function publish(value) {
  if (writing) throw Error('Дождитесь сохранения предыдущего изменения.');
  writing = true;
  try {
    const res = await fetch('/admin/catalog', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrf,
        'If-Match': '"' + revision + '"'
      },
      body: JSON.stringify(value)
    });
    if (res.status === 401 || res.status === 403) throw Error(
      'Сеанс завершён. Обновите страницу и войдите в редактор заново.');
    if (res.status === 409) throw Error(
      'Каталог изменился в другой вкладке. Обновите страницу и повторите изменение.');
    if (!res.ok) throw Error('Изменения не сохранены. Проверьте поля и размер фотографий.');
    const result = await res.json();
    revision = result.revision;
    value.photos = result.photos;
    value.formats = result.formats;
    value.categories = result.categories;
  } catch (error) {
    throw error instanceof TypeError ? Error(
      'Сервер недоступен. Проверьте подключение и повторите сохранение.') : error
  } finally {
    writing = false
  }
}
$('.formats').onchange = e => {
  if (!e.target.checked) return;
  for (const box of $$('.formats input')) {
    if (box !== e.target && [box.value, e.target.value].some(name => specialFormats.includes(name))) {
      box.checked = false;
    }
  }
};

function renderChoices(selected) {
  $('#category').replaceChildren(...data.categories.map(name => new Option(name, name)));
  const labels = data.formats.map(name => {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = name;
    box.checked = selected.includes(name);
    label.append(box, name);
    return label;
  });
  $('.formats').replaceChildren(...labels);
}

function manageList(key, list, form, fixed, field, fallback) {
  const panel = $(list);
  const feedback = $('#catalogSettingsStatus');
  async function save(names, works) {
    try {
      await commit({...data, [key]: names, works});
      feedback.textContent = 'Список сохранён.';
    } catch (error) {
      feedback.textContent = error.message;
      return false;
    }
    return true;
  }
  $(form).onsubmit = async event => {
    event.preventDefault();
    const input = event.target.elements.name;
    const name = input.value.trim().replace(/\s+/gu, ' ');
    if (!name || name.includes(',') || (key === 'categories' && name.toLowerCase() === 'все работы')) {
      feedback.textContent = 'Введите название без запятых.';
      return;
    }
    if (data[key].some(value => value.toLowerCase() === name.toLowerCase())) {
      feedback.textContent = 'Такое название уже есть.';
      return;
    }
    if (data[key].length >= 100) {
      feedback.textContent = 'Достигнут лимит в 100 названий.';
      return;
    }
    if (await save([...data[key], name], data.works)) input.value = '';
  };
  panel.onclick = async event => {
    const button = event.target.closest('button');
    if (!button) return;
    const name = button.value;
    const count = data.works.filter(work => work[field].split(', ').includes(name)).length;
    if (count && !confirm('Удалить «' + name + '»? Работ затронуто: ' + count +
      '. Если других значений нет, будет указано «' + fallback + '».')) return;
    const names = data[key].filter(value => value !== name);
    const works = data.works.map(work => {
      const values = work[field].split(', ');
      return values.includes(name)
        ? {...work, [field]: values.filter(value => value !== name).join(', ') || fallback}
        : work;
    });
    if (works.some(work => work[field] === fallback) && !names.includes(fallback)) names.push(fallback);
    await save(names, works);
  };
  return () => {
    const chips = data[key].map(name => {
      const element = document.createElement(fixed.includes(name) ? 'span' : 'button');
      element.textContent = name;
      if (element instanceof HTMLButtonElement) {
        element.type = 'button';
        element.value = name;
        element.textContent += ' ×';
        element.setAttribute('aria-label', 'Удалить ' + name);
      }
      return element;
    });
    panel.replaceChildren(...chips);
  };
}
const renderFormats = manageList('formats', '#formatNames', '#newFormat', specialFormats, 'format', 'По меркам');
const renderCategories = manageList('categories', '#categoryNames', '#newCategory', [uncategorized], 'category', uncategorized);
function username(value) {
  if (typeof value !== 'string') throw Error('Неверный формат имени Telegram.');
  const name = value.trim().replace(/^(?:@|(?:https?:\/\/)?t\.me\/)/i, '').replace(/\/$/, '');
  if (!/^[a-z][a-z0-9_]{3,30}[a-z0-9]$/i.test(name) ||
    /^(share|login|proxy|joinchat|addstickers|socks|invoice|contact|resolve|addlist|boost|giftcode|settings|mx_doll)$/i
    .test(name)) {
    throw Error('Укажите личный @ник или ссылку вида https://t.me/username без номера поста.');
  }
  return name;
}

function setContactStatus(message, invalid = false) {
  $('#contactStatus').textContent = message;
  $('#contactStatus').classList.toggle('invalid', invalid);
  $('#handle').setAttribute('aria-invalid', String(invalid));
}

function lockContact() {
  $('#handle').disabled = true;
  $('#handle').value = '@' + data.telegram;
  $('#unlock').hidden = false;
  $('#saveContact').hidden = $('#cancelContact').hidden = true;
  setContactStatus('');
}
$('#unlock').onclick = () => {
  $('#handle').disabled = false;
  $('#unlock').hidden = true;
  $('#saveContact').hidden = $('#cancelContact').hidden = false;
  $('#handle').focus();
};
$('#cancelContact').onclick = lockContact;
function saveContact() {
  if ($('#handle').disabled) return;
  let name;
  try {
    name = username($('#handle').value)
  } catch (err) {
    setContactStatus(err.message, true);
    $('#handle').focus();
    return false
  }
  setContactStatus('Сохраняем адрес…');
  publish({
    ...data,
    telegram: name
  }).then(() => {
    data.telegram = name;
    lockContact();
    setContactStatus('Адрес обновлён в каталоге.');
  }).catch(err => setContactStatus(err.message, true));
}
$('#handle').oninput = () => setContactStatus('');
$('#contact').onsubmit = e => {
  e.preventDefault();
  saveContact()
};
// Pick only public fields and referenced images. Never execute imported data.
function clean(raw) {
  const photos = {},
    ids = new Set(),
    workIds = new Set();
  if (!Array.isArray(raw.works) || !raw.works.length) throw Error('Нужна хотя бы одна работа.');
  for (const index of bannerDefaults.keys()) {
    const key = 'banner-' + index;
    if (Object.hasOwn(raw.photos, key)) photos[key] = raw.photos[key];
  }
  const catalogFormats = raw.formats ?? [...new Set([...data.formats, ...raw.works.flatMap(w => w.format.split(', '))])];
  const catalogCategories = raw.categories ?? [...new Set([...data.categories, ...raw.works.map(w => w.category)])];
  const works = raw.works.map(w => {
    const {
      title,
      description,
      category,
      format,
      note = '',
      images,
      id = images[0]
    } = w;
    const post = parsePost(w.post ?? '');
    if (typeof id !== 'string' || !/^([0-9]{1,14}-[0-9]|new-[a-f0-9-]{36})$/.test(id) || workIds.has(id))
      throw Error('Не удалось проверить номер работы.');
    workIds.add(id);
    if (typeof title !== 'string' || !title.trim() || title.length > 90 || typeof description !==
      'string' || !description.trim() || description.length > 1200 || typeof note !== 'string' || note
      .length > 400 || !catalogCategories.includes(category) || !format.split(', ').every(f => catalogFormats.includes(f)) || !Array.isArray(images) || !images.length || images.length > 8) throw Error(
      'Проверьте поля и снимки работы.');
    for (const id of images) {
      const img = raw.photos[id];
      if (typeof id !== 'string' || !/^([0-9]{1,14}-[0-9]|new-[a-f0-9-]{36})$/.test(id) || ids.has(id) ||
        typeof img !== 'string' || !(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(img) ||
          /^\/media\/[a-f0-9]{64}\.jpg$/.test(img))) throw Error('Не удалось проверить фотографии.');
      ids.add(id);
      photos[id] = img;
    }
    return {
      id,
      title,
      description,
      category,
      format,
      note,
      post,
      images,
      tags: cleanTags(w.tags ?? base.works.find(b => b.id === id)?.tags ?? [])
    };
  });
  return {
    works,
    photos,
    socials: raw.socials ?? {},
    formats: catalogFormats,
    categories: catalogCategories,
    telegram: username(raw.telegram ?? base.telegram)
  };
}

function status() {
  $('#storage').textContent = 'Изменения появятся в каталоге сразу после сохранения.';
}

const paginate = paginator($('.pages'), $('#products h2'), list);
function list(reset = false) {
  $('#amount').textContent = data.works.length;
  const term = tagKey($('#find').value.trim().replace(/^#/, ''));
  const matches = data.works.map((w, i) => ({w, i})).filter(({w}) =>
    tagKey([w.title, ...(w.tags || [])].join(' ')).includes(term));
  $('#rows').innerHTML = paginate(matches, reset).map(({w, i}) =>
    `<button class="entry" data-index="${i}"><img alt="" src="${data.photos[w.images[0]]}"><span>${esc(w.title)}<small>${esc(w.category)} · ${esc(w.format)}</small></span><b>Изменить</b></button>`
  ).join('') || '<p class="sheet">Совпадений нет.</p>';
}
async function commit(next, reset = false) {
  const validated = clean(next);
  await publish(validated);
  data = validated;
  if (reset) $('#find').value = '';
  list(reset);
  drawBanner();
  renderFormats();
  renderCategories();
  $('#storage').textContent = 'Сохранено в каталоге.';
}

function parsePost(raw) {
  const str = String(raw).trim();
  if (!str) return '';
  const match = str.match(
    /^(?:(?:(?:https?:\/\/)?t\.me\/(?:s\/)?)?([a-z][a-z0-9_]{3,30}[a-z0-9])\/)?([1-9]\d{0,13})\/?(?:\?[^#\s]*)?$/i
    );
  if (!match) throw Error('Укажите ссылку на публичный пост, например https://t.me/mx_doll/1486.');
  return !match[1] || match[1].toLowerCase() === 'mx_doll' ? match[2] : match[1] + '/' + match[2];
}

function edit(index) {
  editing = index;
  const w = data.works[index];
  frames = w ? w.images.map(id => ({
    id,
    src: data.photos[id]
  })) : [];
  tags = [...(w?.tags || [])];
  $('#tagInput').value = '';
  drawTags();
  $('#editTitle').textContent = w ? 'Редактировать работу' : 'Новая работа';
  $('#delete').hidden = !w;
  $('#name').value = w?.title || '';
  renderChoices((w?.format || 'По меркам').split(', '));
  $('#category').value = w?.category || data.categories[0];
  $('#post').value = w?.post ? 'https://t.me/' + (w.post.includes('/') ? w.post : 'mx_doll/' + w.post) : '';
  $('#text').value = w?.description || '';
  $('#note').value = w?.note || '';
  $('.error').textContent = '';
  $('#size').textContent = '';
  draw();
  dialog.showModal();
  dialog.scrollTop = 0;
}

function draw() {
  $('#images').innerHTML = frames.map((p, i) =>
    `<div class="frame"><img src="${p.src}" alt="Фото ${i+1}"><button type="button" data-main="${i}">${i?'На обложку':'Обложка'}</button><button type="button" data-crop="${i}">Обрезать</button><button type="button" class="removePhoto" aria-label="Убрать фото ${i+1}" data-drop="${i}">×</button></div>`
    ).join('');
}
$('#images').onclick = async e => {
  if (working) return;
  const d = e.target.dataset;
  if (d.crop !== undefined) {
    const frame = frames[Number(d.crop)];
    busy(true);
    try {
      const source = frame.original ?? frame.src;
      const src = source instanceof File
        ? (await preparePhoto(source, 'Обрезка фото'))?.src
        : await cropPhoto(source, 'Обрезка фото');
      if (src) Object.assign(frame, {original: source, src});
    } catch {
      $('.error').textContent = 'Не удалось открыть фото для обрезки.';
    } finally {
      busy(false);
    }
  }
  if (d.drop !== undefined) frames.splice(+d.drop, 1);
  if (d.main !== undefined) frames.unshift(frames.splice(+d.main, 1)[0]);
  draw();
};

function busy(on) {
  working = on;
  dialog.querySelectorAll('button').forEach(b => b.disabled = on);
}
dialog.oncancel = e => {
  if (working) e.preventDefault()
};
$('#cancel').onclick = () => dialog.close();
$('#add').onclick = () => edit(-1);
$('#find').oninput = () => list(true);
$('#rows').onclick = e => {
  const b = e.target.closest('[data-index]');
  if (b) edit(+b.dataset.index)
};
$('dialog form').onsubmit = async e => {
  e.preventDefault();
  if (working) return;
  const format = $$('.formats input:checked').map(b => b.value).join(', ');
  let post;
  try {
    post = parsePost($('#post').value)
  } catch (err) {
    $('#post').focus();
    $('.error').textContent = err.message;
    return
  }
  if (!addTags($('#tagInput').value)) return;
  const w = {
    title: $('#name').value.trim(),
    category: $('#category').value,
    description: $('#text').value,
    note: $('#note').value.trim(),
    format,
    post,
    images: frames.map(p => p.id),
    tags
  };
  if (!frames.length) return $('.error').textContent = 'Добавьте хотя бы одну фотографию.';
  if (!format) return $('.error').textContent = 'Выберите формат куклы.';
  const works = [...data.works],
    photos = {
      ...data.photos
    };
  w.id = works[editing]?.id || w.images[0];
  if (editing === -1) works.unshift(w);
  else works[editing] = w;
  for (const p of frames) photos[p.id] = p.src;
  busy(true);
  try {
    await commit({
      ...data,
      works,
      photos,
      telegram: data.telegram
    }, editing === -1);
    dialog.close()
  } catch (err) {
    $('.error').textContent = err.message
  } finally {
    busy(false)
  }
};
$('#delete').onclick = async () => {
  if (data.works.length < 2) return $('.error').textContent =
    'Добавьте другую работу, прежде чем удалить последнюю.';
  if (!confirm('Убрать работу «' + data.works[editing].title + '» из каталога?')) return;
  busy(true);
  try {
    await commit({
      ...data,
      works: data.works.filter((_, i) => i !== editing),
      photos: data.photos,
      telegram: data.telegram
    });
    dialog.close()
  } catch (err) {
    $('.error').textContent = err.message
  } finally {
    busy(false)
  }
};
$('.uploader').onclick = () => $('#upload').click();
async function preparePhoto(file, title) {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw Error('Формат не поддерживается.');
  const url = URL.createObjectURL(file);
  try {
    const src = await cropPhoto(url, title);
    return src ? {id: 'new-' + crypto.randomUUID(), src, original: file} : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const kb = v => Math.max(1, Math.round(v / 1024)) + ' КБ';
$('#upload').onchange = async e => {
  const files = Array.from(e.target.files);
  e.target.value = '';
  addPhotos(files);
};
async function addPhotos(files) {
  if (working || !files.length) return;
  if (files.length + frames.length > 8) return $('.error').textContent =
    'В одной работе может быть до 8 фото.';
  busy(true);
  $('.error').textContent = '';
  let before = 0,
    after = 0,
    failed = [];
  for (const [i, file] of files.entries()) {
    $('#size').textContent = 'Подготовка фото ' + (i + 1) + ' из ' + files.length;
    try {
      const p = await preparePhoto(file, 'Фото ' + (i + 1) + ' из ' + files.length);
      if (!p) continue;
      frames.push(p);
      before += file.size;
      after += p.src.split(',')[1].length * .75
    } catch {
      failed.push(file.name)
    }
  }
  $('#size').textContent = before ? 'Исходники ' + kb(before) + ' · копии для сайта ' + kb(after) : '';
  if (failed.length) $('.error').textContent = 'Не удалось открыть ' + failed.join(', ') +
    '. Попробуйте JPEG или PNG.';
  draw();
  busy(false);
};
$('#backup').onclick = () => location.assign('/admin/backup');
$('#restore').onclick = () => $('#backupFile').click();
$('#backupFile').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    const imported = clean({
      ...raw,
      telegram: raw.telegram ?? data.telegram
    });
    if (confirm('Заменить каталог на сайте?' + ' В копии работ — ' + imported.works.length +
        '. Telegram для заказов — @' + imported.telegram + '.')) {
      await commit(imported, true);
      lockContact();
      fillSocials();
      alert('Копия загружена.');
    }
  } catch (err) {
    alert(err instanceof SyntaxError ? 'Нужен файл JSON, сохранённый редактором Craftulaura.' : err
      .message)
  } finally {
    e.target.value = ''
  }
};
$('#logout').onclick = async () => {
  try {
    const res = await fetch('/admin/logout', {
      method: 'POST',
      headers: {
        'X-CSRFToken': csrf
      }
    });
    if (!res.ok && res.status !== 401) throw Error();
    location.replace('/admin');
  } catch {
    alert('Не удалось выйти. Проверьте соединение и повторите попытку.')
  }
};
window.addEventListener('pageshow', e => {
  if (e.persisted) location.reload()
});
$('#preview').onclick = () => window.open('/', '_blank', 'noopener,noreferrer');
lockContact();
fillSocials();
drawBanner();
status();
list();
renderFormats();
renderCategories();

const tabs = $$('.tabs button');
for (const tab of tabs) {
  tab.onclick = () => {
    if (tab.getAttribute('aria-pressed') === 'true') return;
    lockContact();
    if (tab.getAttribute('aria-controls') === 'traffic') loadTraffic();
    for (const other of tabs) {
      other.setAttribute('aria-pressed', String(other === tab));
      document.getElementById(other.getAttribute('aria-controls')).hidden = other !== tab;
    }
  };
}

function fillSocials() {
  for (const input of $$('#socialForm input')) input.value = data.socials[input.name] || '';
  $('#socialStatus').textContent = '';
}
$('#socialForm').onsubmit = async event => {
  event.preventDefault();
  const socials = {};
  const feedback = $('#socialStatus');
  for (const input of $$('#socialForm input')) {
    if (!input.value) continue;
    const url = new URL(input.value);
    const domains = {youtube: ['youtube.com', 'm.youtube.com'], instagram: ['instagram.com'], tiktok: ['tiktok.com'], vk: ['vk.com', 'vk.ru']};
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname === '/' ||
        !domains[input.name].includes(url.hostname.replace(/^www\./, ''))) {
      feedback.textContent = 'Укажите ссылку на профиль, например ' + input.placeholder;
      input.focus();
      return;
    }
    socials[input.name] = url.href;
  }
  try {
    await commit({...data, socials});
    feedback.textContent = 'Ссылки сохранены.';
  } catch (error) {
    feedback.textContent = error.message;
  }
};
$('#socialForm').oninput = () => $('#socialStatus').textContent = '';

function dropZone(zone, receive) {
  zone.ondragover = event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    zone.classList.add('dragging');
  };
  zone.ondragleave = () => zone.classList.remove('dragging');
  zone.ondrop = event => {
    event.preventDefault();
    zone.classList.remove('dragging');
    receive([...event.dataTransfer.files]);
  };
}
for (const type of ['dragover', 'drop']) {
  document.addEventListener(type, event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
}
dropZone($('.uploader'), addPhotos);
document.addEventListener('paste', event => {
  const files = [...event.clipboardData.files].filter(file => file.type.startsWith('image/'));
  if (!files.length || $('#cropDialog').open) return;
  const slot = event.target.closest('[data-slot]');
  if (!dialog.open && !slot) return;
  event.preventDefault();
  if (dialog.open) addPhotos(files);
  else updateBanner(Number(slot.dataset.slot), files);
});

function drawBanner() {
  $('#slots').innerHTML = ['Слева', 'По центру', 'Справа'].map((label, index) =>
    `<div><button class="slot" data-slot="${index}"><strong>${label}</strong>
      <img src="${data.photos[bannerPhoto(data, index)]}" alt="">Заменить фото</button>
      ${data.photos['banner-' + index] ? '<button class="resetPhoto">Вернуть стандартное</button>' : ''}</div>`
  ).join('');
  for (const slot of $$('.slot')) {
    const index = Number(slot.dataset.slot);
    slot.onclick = () => {
      $('#bannerFile').dataset.index = index;
      $('#bannerFile').click();
    };
    dropZone(slot, files => updateBanner(index, files));
    if (slot.nextElementSibling) slot.nextElementSibling.onclick = () => {
      if (confirm('Вернуть стандартное фото?')) updateBanner(index, null);
    };
  }
}
$('#bannerFile').onchange = event => {
  const files = [...event.target.files];
  event.target.value = '';
  if (files.length) updateBanner(Number(event.target.dataset.index), files);
};
async function updateBanner(index, files) {
  if (working || writing) return;
  const feedback = $('#bannerStatus');
  if (files && files.length !== 1) {
    feedback.textContent = 'Для каждой рамки выберите одно изображение.';
    return;
  }
  working = true;
  feedback.textContent = '';
  try {
    const photos = {...data.photos};
    const key = 'banner-' + index;
    if (files) {
      const photo = await preparePhoto(files[0], 'Фото для баннера');
      if (!photo) return;
      photos[key] = photo.src;
    } else delete photos[key];
    await commit({...data, photos});
    feedback.textContent = 'Баннер сохранён.';
    $$('.slot')[index].focus();
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    working = false;
  }
}

async function loadTraffic() {
  const button = $('#reloadTraffic');
  if (button.disabled) return;
  button.disabled = true;
  const status = $('#trafficStatus');
  status.textContent = 'Загрузка…';
  try {
    const response = await fetch('/admin/traffic');
    if (!response.ok) throw Error();
    const {days} = await response.json();
    const plural = new Intl.PluralRules('ru');
    const words = {one: 'просмотр', few: 'просмотра', many: 'просмотров'};
    const summary = (n, label) => {
      const total = days.slice(0, n).reduce((sum, day) => sum + day.views, 0);
      return `<div>${label}<strong>${total.toLocaleString('ru')}</strong>${words[plural.select(total)]}</div>`;
    };
    $('#totals').innerHTML = [[1, 'Сегодня'], [7, 'За 7 дней'], [30, 'За 30 дней']]
      .map(([n, label]) => summary(n, label)).join('');
    const max = Math.max(1, ...days.map(row => row.views));
    $('#traffic tbody').innerHTML = days.map(({day, visitors, views}) =>
      `<tr><th scope="row">${day.slice(5).split('-').reverse().join('.')}</th>
       <td>${visitors}</td><td><progress aria-hidden="true" max="${max}" value="${views}"></progress>${views}</td></tr>`
    ).join('');
    $('#traffic table').hidden = false;
    status.textContent = '';
  } catch {
    status.textContent = 'Не удалось получить статистику. Обновите страницу и проверьте вход в редактор.';
  } finally {
    button.disabled = false;
  }
}
$('#reloadTraffic').onclick = loadTraffic;
