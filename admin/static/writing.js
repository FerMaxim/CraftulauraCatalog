export function initWriting(csrf, works) {
  const $ = selector => document.querySelector(selector);
  const form = $('#storyForm');
  const fields = form.elements;
  const rows = $('#storyRows');
  const status = $('#storyStatus');
  const feedback = $('#storyForm [role=status]');
  const preview = $('#storyPreview div');
  const endpoint = '/admin/articles';
  let current = null, dirty = false, busy = false;

  function message(response) {
    if (response.status === 409) return 'Статья изменилась в другой вкладке. Скопируйте свой текст и откройте статью заново.';
    if ([401,403].includes(response.status)) return 'Войдите в редактор заново.';
    return 'Не удалось сохранить статью. Проверьте поля и выбранную работу.';
  }

  function paint() {
    preview.replaceChildren();
    function add(tag, text) {
      const node = document.createElement(tag);
      node.textContent = text;
      preview.append(node);
    }
    add('h2', fields.title.value);
    if (fields.summary.value) add('p',fields.summary.value);
    if (fields.work.value) {
      const img = document.createElement('img');
      img.src = fields.work.selectedOptions[0].dataset.cover;
      img.alt = fields.work.selectedOptions[0].textContent;
      preview.append(img);
    }
    for (const line of fields.body.value.split('\n')) {
      if (line.startsWith('## ')) add('h3',line.slice(3));
      else add('div',line || ' ');
    }
  }
  $('#storyPreview').ontoggle = paint;
  form.oninput = () => {
    dirty = true;
    feedback.textContent = '';
    if ($('#storyPreview').open) paint();
  };
  function close() {
    if (busy || (dirty && !confirm('Закрыть без сохранения изменений?'))) return false;
    form.hidden = true;
    current = null;
    dirty = false;
    return true;
  }
  $('#closeStory').onclick = close;
  window.addEventListener('beforeunload',event => {
    if (dirty) { event.preventDefault(); event.returnValue = true; }
  });
  function fill(item) {
    current = item;
    dirty = false;
    form.hidden = false;
    for (const name of ['title','summary','body']) fields[name].value = item[name] || '';
    const options = works().map(work => {
      const option = new Option(work.title,work.id);
      option.dataset.cover = work.cover;
      return option;
    });
    fields.work.replaceChildren(new Option('Без привязки',''), ...options);
    fields.work.value = item.work || '';
    form.querySelector('[value=publish]').textContent = item.published ? 'Обновить статью' : 'Опубликовать';
    form.querySelector('[value=draft]').textContent = item.published ? 'Снять с публикации' : 'Сохранить черновик';
    form.querySelector('[value=delete]').hidden = !item.id;
    feedback.textContent = '';
    if ($('#storyPreview').open) paint();
  }
  async function edit(id) {
    if (!close()) return;
    busy = true;
    try {
      if (id) {
        const response = await fetch(endpoint + '/' + id);
        if (!response.ok) throw Error();
        fill(await response.json());
      } else fill({});
      fields.title.focus();
      form.scrollIntoView({block:'start'});
    } catch { status.textContent = 'Не удалось открыть статью. Обновите список.'; }
    finally { busy = false; }
  }
  $('#newStory').onclick = () => edit();
  async function list() {
    try {
      const response = await fetch(endpoint);
      if (!response.ok) throw Error();
      const {articles} = await response.json();
      rows.replaceChildren();
      status.textContent = articles.length ? '' : 'Здесь появятся ваши публикации и черновики.';
      for (const item of articles) {
        const row = document.createElement('div');
        const button = document.createElement('button');
        const badge = document.createElement('small');
        badge.textContent = (item.published ? 'Опубликовано' : 'Черновик') + ' · ' +
          new Date(item.updated).toLocaleDateString('ru');
        button.append(item.title,badge);
        button.onclick = () => edit(item.id);
        row.append(button);
        if (item.published) {
          const link = document.createElement('a');
          link.href = item.url;
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = 'Читать ↗';
          row.append(link);
        }
        rows.append(row);
      }
    } catch { status.textContent = 'Не удалось загрузить список. Проверьте вход в редактор.'; }
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy || !current) return;
    const action = event.submitter?.value;
    if (!action) return;
    if (action === 'delete' && !confirm('Удалить статью без возможности восстановления?')) return;
    if (action === 'draft' && current.published && !confirm('Скрыть статью от читателей и сохранить черновик?')) return;
    const body = new FormData(form);
    body.set('action',action);
    body.set('updated',current.updated || '');
    busy = true;
    for (const field of fields) field.disabled = true;
    try {
      const response = await fetch(endpoint + (current.id ? '/' + current.id : ''),{
        method:'POST', headers:{'X-CSRFToken':csrf}, body
      });
      if (!response.ok) { feedback.textContent = message(response); return; }
      if (action === 'delete') {
        dirty = false;
        form.hidden = true;
        current = null;
      } else {
        fill(await response.json());
        feedback.textContent = current.published ? 'Статья опубликована.' : 'Черновик сохранён.';
      }
      await list();
    } catch { feedback.textContent = 'Проверьте соединение и повторите сохранение.'; }
    finally {
      busy = false;
      for (const field of fields) field.disabled = false;
    }
  };
  return list;
}
