export const bannerDefaults = ['1438-0', '1467-0', '1340-0'];

export function bannerPhoto({photos, works}, index) {
  const key = 'banner-' + index;
  if (photos[key]) return key;
  const preferred = bannerDefaults[index];
  return photos[preferred] ? preferred : works[index % works.length].images[0];
}

export function paginator(container, target, render) {
  const size = 20;
  let page = Number(container.dataset.page) || 1;
  container.onclick = event => {
    const button = event.target.closest('button, a[data-page]');
    if (!button || button.disabled) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    page = Number(button.dataset.page || button.value);
    render();
    target.scrollIntoView({block: 'start'});
    target.focus({preventScroll: true});
  };
  return (items, reset = false, linkPages = false) => {
    const count = Math.ceil(items.length / size);
    page = reset ? 1 : Math.max(1, Math.min(page, count));
    if (container.dataset.page) {
      const address = new URL(location.href);
      if (page === 1 || !linkPages) address.searchParams.delete('page');
      else address.searchParams.set('page', page);
      if (address.href !== location.href) history.replaceState(null, '', address);
    }
    container.hidden = count <= 1;
    const button = (number, label, content) => {
      if (linkPages && number !== page && number >= 1 && number <= count) {
        const path = number === 1 ? '/' : '/?page=' + number;
        return `<a href="${path}#gallery" data-page="${number}" aria-label="${label}">${content}</a>`;
      }
      return `<button value="${number}" aria-label="${label}" ${number === page ? 'aria-current="page"' : ''}
        ${number < 1 || number > count ? 'disabled' : ''}>${content}</button>`;
    };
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
