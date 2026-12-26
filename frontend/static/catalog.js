export const bannerDefaults = ['1438-0', '1467-0', '1340-0'];

export function bannerPhoto({photos, works}, index) {
  const key = 'banner-' + index;
  if (photos[key]) return key;
  const preferred = bannerDefaults[index];
  return photos[preferred] ? preferred : works[index % works.length].images[0];
}

export function paginator(container, target, render) {
  const size = 12;
  let page = 1;
  container.onclick = event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    page += Number(button.value);
    render();
    target.scrollIntoView({block: 'start'});
    target.focus({preventScroll: true});
  };
  return (items, reset = false) => {
    const count = Math.ceil(items.length / size);
    page = reset ? 1 : Math.max(1, Math.min(page, count));
    container.hidden = count <= 1;
    container.innerHTML = count <= 1 ? '' :
      `<button class="secondary" value="-1" ${page === 1 ? 'disabled' : ''}>‹ Назад</button>
       <span aria-live="polite">${page} из ${count}</span>
       <button class="secondary" value="1" ${page === count ? 'disabled' : ''}>Далее ›</button>`;
    return items.slice((page - 1) * size, page * size);
  };
}
