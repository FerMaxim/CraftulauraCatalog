export const bannerDefaults = ['1438-0', '1467-0', '1340-0'];

export function bannerPhoto({photos, works}, index) {
  const key = 'banner-' + index;
  if (photos[key]) return key;
  const preferred = bannerDefaults[index];
  return photos[preferred] ? preferred : works[index % works.length].images[0];
}

export function paginator(container, target, render) {
  const size = 20;
  let page = 1;
  container.onclick = event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    page = Number(button.value);
    render();
    target.scrollIntoView({block: 'start'});
    target.focus({preventScroll: true});
  };
  return (items, reset = false) => {
    const count = Math.ceil(items.length / size);
    page = reset ? 1 : Math.max(1, Math.min(page, count));
    container.hidden = count <= 1;
    const button = (number, label, content) =>
      `<button value="${number}" aria-label="${label}" ${number === page ? 'aria-current="page"' : ''}
        ${number < 1 || number > count ? 'disabled' : ''}>${content}</button>`;
    const links = [];
    for (let i = Math.max(1, page - 2); i <= Math.min(count, page + 2); i++) {
      links.push(button(i, 'Страница ' + i + ' из ' + count, i));
    }
    container.innerHTML = count <= 1 ? '' :
      button(page - 1, 'Предыдущая страница', '‹<span>Назад</span>') + links.join('') +
      button(page + 1, 'Следующая страница', '<span>Далее</span>›');
    return items.slice((page - 1) * size, page * size);
  };
}
