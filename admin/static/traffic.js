const $ = selector => document.querySelector(selector);
const metrics = {
  views:'Просмотры', visitors:'Браузеры', works:'Работы', articles:'Статьи',
  orders:'Заказать', contacts:'Написать'
};
const pairs = {views:'visitors', works:'articles', orders:'contacts'};
const labels = {
  small:'До 768 px', medium:'768–1023 px', large:'От 1024 px',
  search:'Поиск', social:'Соцсети', external:'Другие сайты', direct:'Прямые и неизвестные', internal:'Со страниц сайта'
};
const date = day => day.split('-').reverse().join('.');
const number = value => value.toLocaleString('ru');
const sum = (rows,key) => rows.reduce((n,row)=>n+row[key],0);
const trend = $('#trend');
const slider = $('#dayIndex');
let rows = [];
function node(tag,text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function totals(days, previous) {
  const panel = $('#totals');
  panel.replaceChildren();
  for (const [key,label] of Object.entries(metrics)) {
    const average = key === 'visitors';
    const titles = {visitors:'Браузеров в день',works:'Открытия работ',articles:'Просмотры статей',orders:'Клики «Заказать»',contacts:'Клики «Написать»'};
    const value = period => sum(period,key) / (average ? period.length : 1);
    const now = value(days), before = value(previous);
    const box = node('div', titles[key] || label);
    const delta = before ? Math.round((now / before - 1) * 100) : null;
    const comparison = delta === null ? '' : ' · ' + (delta > 0 ? '+' : '') + delta + '%';
    const previousLabel = previous.some(row=>row.views) ? 'Было ' + number(+before.toFixed(2)) + comparison : 'Нет сравнения';
    box.append(node('strong',number(+now.toFixed(2))),node('small',previousLabel));
    panel.append(box);
  }
}

function draw() {
  const width = trend.clientWidth;
  if (!width || !rows.length) return;
  const first = $('#series').value;
  const keys = [first,pairs[first]];
  const max = Math.max(2, ...rows.flatMap(row=>keys.map(key=>row[key])));
  const step = Math.ceil(max/4);
  const ceiling = step*4;
  const left = String(ceiling).length*8+9;
  const x = i => left+(width-left-20)*i/(rows.length-1);
  const y = n => 168-148*n/ceiling;
  const index = +slider.value;
  const current = rows[index];
  const parts = [];
  for (let n=0;n<=ceiling;n+=step) {
    parts.push(`<path d="M${left} ${y(n)}H${width-20}" stroke="var(--line)"/><text x="${left-6}" y="${y(n)+4}" text-anchor="end">${n}</text>`);
  }
  const intervals = width<490 ? 3 : 6;
  for(let n=0;n<=intervals;n++) {
    const i=Math.round(n*(rows.length-1)/intervals);
    parts.push(`<text x="${Math.max(18,x(i))}" y="190" text-anchor="middle">${date(rows[i].day).slice(0,5)}</text>`);
  }
  parts.push(`<path d="M${x(index)} 10V168" stroke="var(--soft)" stroke-dasharray="3 4"/>`);
  $('#legend').replaceChildren();
  keys.forEach((key,i)=>{
    const color = i ? 'var(--second)' : 'var(--pink)';
    const points = rows.map((row,j)=>x(j)+','+y(row[key])).join(' ');
    parts.push(`<polyline points="${points}" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" fill="none" ${i?'stroke-dasharray="5 3"':''}/>
      <circle cx="${x(index)}" cy="${y(current[key])}" r="${i?3:5}" fill="${color}"/>`);
    $('#legend').append(node('span',metrics[key]));
  });
  trend.innerHTML = parts.join('');
  $('#dataPoint').textContent = [date(current.day), ...keys.map(k=>metrics[k]+' '+number(current[k]))].join(' · ');
}
new ResizeObserver(draw).observe(trend);
$('#series').onchange = slider.oninput = draw;
trend.onpointermove = trend.onpointerdown = event => {
  if (event.pointerType === 'touch' && event.type === 'pointermove') return;
  const left = +trend.querySelector('text').getAttribute('x')+6;
  slider.value = Math.round((event.clientX-trend.getBoundingClientRect().left-left)/(trend.clientWidth-left-20)*(rows.length-1));
  draw();
};

function ranking(groups) {
  const target = $('#rankings');
  target.replaceChildren();
  const names = {work:'Открытия работ',order:'Клики «Заказать» по работам',article:'Просмотры статей',source:'Источники просмотров',screen:'Ширина экрана'};
  for(const [key,title] of Object.entries(names)) {
    const entries = groups[key];
    const box = document.createElement('section');
    box.className='panel';
    box.append(node('h3',title));
    if (!entries.length) box.append(node('small','За этот период данных нет.'));
    for (const item of entries) {
      const row = document.createElement('div');
      const bar = document.createElement('progress');
      bar.max=entries[0].count;
      bar.value=item.count;
      const label = ['screen','source'].includes(key) ? labels[item.label] : item.label;
      bar.setAttribute('aria-label',label);
      row.append(node('span',label),node('b',number(item.count)),bar);
      box.append(row);
    }
    target.append(box);
  }
}

function table(days) {
  const columns = ['Дата',...Object.values(metrics)];
  const data = days.map(row=>[date(row.day),...Object.keys(metrics).map(k=>row[k])]);
  const tr = (values,tag) => {
    const row = document.createElement('tr');
    row.append(...values.map(v=>node(tag,v)));
    return row;
  };
  $('#traffic thead').replaceChildren(tr(columns,'th'));
  $('#traffic tbody').replaceChildren(...data.map(values=>tr(values,'td')));
  $('#downloadReport').onclick = () => {
    const csv = [columns,...data].map(line=>line.join(';')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    link.download = 'Craftulaura-'+days[0].day+'-'+days.length+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
}

export async function loadTraffic() {
  const period = $('#period');
  if (period.disabled) return;
  const status = $('#trafficStatus');
  period.disabled = $('#reloadTraffic').disabled = $('#downloadReport').disabled = true;
  status.textContent = 'Загрузка…';
  try {
    const response = await fetch('/admin/traffic?days='+period.value);
    if (!response.ok) throw Error();
    const {days,previous,ranking:groups} = await response.json();
    rows = [...days].reverse();
    slider.max = rows.length-1;
    slider.value = rows.length-1;
    const today = days[0];
    $('#todayStats').textContent = 'Сегодня · Просмотры ' + number(today.views) + ' · Браузеры ' + number(today.visitors) +
      ' · Клики в Telegram ' + number(today.orders + today.contacts);
    const span = list => date(list.at(-1).day)+' — '+date(list[0].day);
    $('#dates').textContent = span(days)+' · Сравнение с периодом '+span(previous)+'. Сегодняшний день ещё не завершён (МСК).';
    totals(days,previous);
    ranking(groups);
    table(days);
    $('#report').hidden = false;
    draw();
    status.textContent = '';
    $('#downloadReport').disabled = false;
  } catch {
    $('#report').hidden = true;
    status.textContent = 'Не удалось получить статистику. Обновите страницу и проверьте вход в редактор.';
  } finally {
    period.disabled = $('#reloadTraffic').disabled = false;
  }
}
$('#reloadTraffic').onclick = $('#period').onchange = loadTraffic;
