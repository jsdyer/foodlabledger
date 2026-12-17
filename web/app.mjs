import {finding, unpack, select, readLink, writeLink, exportRows, english, statuses, resultLabel} from './model.mjs';

import {presets, pageSize, testLimit} from "./config.mjs";

const byId = id => document.getElementById(id);
const fmt = v => v.toLocaleString('en-CA');
const resultCount = n => fmt(n) + (n === 1 ? ' result' : ' results');

const names = {Product:'Food products', Environmental:'Processing environment'};
const explanations = {
  Satisfactory:'These results met CFIA’s criteria for that analysis.',
  Unsatisfactory:'These results fell outside CFIA’s criteria. A lab finding alone cannot confirm a recall.',
  Investigative:'CFIA flagged these results for investigation. The files give no follow-up decision.',
  'No Decision':'CFIA gave no verdict for these rows. The lab measurements are still available below.'
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action, pressed) {
  const node = element('button', label);
  node.type = 'button';
  node.onclick = action;
  if (pressed !== undefined) node.setAttribute('aria-pressed', String(pressed));
  return node;
}

function dropdown(id, values, selected, hint, label=x=>x) {
  const field = byId(id);
  field.replaceChildren(...values.map(v => new Option(label(v), v)));
  if (hint) field.prepend(new Option(hint, ''));
  field.value = selected;
  field.disabled = values.length <= 1 && !hint;
  field.title = field.selectedOptions[0]?.textContent || '';
}

function initialize(data) {
  const rows = unpack(data);
  const sources = new Map(data.sources.map(s => [s.id, s]));
  let view, page = 0, expanded = false;

  for (const s of sources.values()) {
    const item = element('li');
    const link = element('a', s.label + ' CSV');
    link.href = s.url;
    item.append(link, ' · ' + resultCount(s.rowCount));
    byId('files').append(item);
  }

  function change(filters, focusId) {
    const next = select(rows, filters);
    const hash = writeLink(next.filters);
    if (location.hash !== hash) history.pushState(null, '', hash);
    render(next);
    if (focusId) byId(focusId)?.focus({preventScroll:true});
  }

  function toggle(key, value, focusId) {
    const filters = {...view.filters};
    filters[key] = filters[key] === value ? '' : value;
    if (key === 'test') filters.status = '';
    change(filters,focusId);
  }

  function drawTests() {
    const {tests, filters} = view;
    const active = tests.findIndex(([name]) => name === filters.test);
    const limit = expanded ? tests.length : testLimit;
    const list = byId('tests');
    list.replaceChildren();
    const denominator = tests.reduce((sum,[,n]) => sum + n,0);
    tests.forEach(([name,n],i) => {
      if (i >= limit && i !== active) return;
      const id = 'test-' + i;
      const row = button('', () => toggle('test',name,id), name === filters.test);
      row.id = id;
      const track = element('span',undefined,'track');
      const fill = element('span');
      fill.style.width = (n / denominator * 100) + '%';
      track.append(fill);
      row.append(element('span', name),element('b', fmt(n)),track);
      list.append(row);
    });
    const extra = tests.length - testLimit - (active >= testLimit ? 1 : 0);
    byId('moreTests').hidden = extra <= 0;
    byId('moreTests').textContent = expanded ? 'Show fewer tests' : 'Show ' + extra + (extra === 1 ? ' more test' : ' more tests');
    byId('moreTests').setAttribute('aria-expanded',String(expanded));
    byId('testHint').textContent = resultCount(denominator) + ' across ' + tests.length +
      (tests.length === 1 ? ' test. ' : ' tests. ') +
      (filters.test ? 'Select again to clear.' : 'Select a test to explore.');
  }

  function drawAssessments() {
    const {filters,total,counts} = view;
    byId('base').textContent = resultCount(total) + ' · ' + (filters.test || 'All tests');
    const list = byId('statuses');
    list.replaceChildren();
    statuses.forEach((name,i) => {
      const n = counts.get(name) || 0;
      const id = 'status-' + i;
      const choice = button('', () => toggle('status',name,id), filters.status === name);
      choice.id = id;
      choice.disabled = !n;
      choice.append(element('span',name), element('b',fmt(n)));
      list.append(choice);
    });
    byId('meaning').textContent = explanations[filters.status] ||
      'Select a label to filter the records below. The counts here include all assessments.';
  }

  function record(r) {
    const values = data.rows[r.index].map((v,i) => english(data.values[i][v]));
    const card = element('details');
    const title = element('summary');
    const subject = r.kind === 'Environmental' ? 'Environment · ' + sources.get(r.group).label :
      r.food || sources.get(r.group).label;
    const who = element('div',subject);
    who.append(element('small',r.origin + ' · ' + r.date));
    title.append(who,element('div',r.test), element('strong',resultLabel(r)), element('span',r.status));
    const details = element('dl');
    for (const [name,value] of [
      ['Sample plan',r.plan],['Plan number',values[1]],['Category',values[0]],
      ['Sample source',names[r.kind]],['Origin',r.origin + ' · ' + values[3]],
      ['Analysis type',values[13]],['Method',r.method],['Lab result',r.result],['Unit',r.unit],
      ['CFIA assessment',r.status],['System ID',values[6]],['Job laboratory number',values[7]],
      ['Inspection sample number',values[8] || 'Not supplied']
    ]) details.append(element('dt',name), element('dd',value));
    const source = element('a','Original CFIA file · ' + sources.get(r.group).label + ' ↓');
    source.href = sources.get(r.group).url;
    card.append(title,details,source);
    return card;
  }

  function showPage(n, jump=false) {
    page = n;
    const first = n * pageSize;
    const chunk = view.rows.slice(first,first+pageSize);
    byId('list').replaceChildren(...chunk.map(record));
    byId('range').textContent = fmt(first+1) + '–' + fmt(first+chunk.length) + ' of ' + fmt(view.rows.length);
    byId('prev').disabled = page === 0;
    byId('next').disabled = first + chunk.length >= view.rows.length;
    if (jump) {
      byId('recordTitle').focus({preventScroll:true});
      byId('recordTitle').scrollIntoView({block:'start'});
    }
  }

  function render(next) {
    if (next.tests.length !== view?.tests.length) expanded = false;
    view = next;
    const {options,filters} = view;
    const {kind,group,food,plan,origin,test,status} = filters;
    const env = kind === 'Environmental';
    dropdown('kind',options.kind,kind,'',v=>names[v]);
    dropdown('group',options.group,group,'All categories',v=>sources.get(v).label);
    byId('subject').textContent = options.food ? 'Food' : 'Sampling plan';
    if (options.food) dropdown('choice',options.food,food,'All foods');
    else dropdown('choice',options.plan,plan,'All plans');
    dropdown('origin',options.origin,origin,'All origins');
    const note = byId('note');
    note.hidden = !env && group !== 'meat' && Boolean(group || food);
    note.textContent = env ? 'These results come from processing environments, such as swabs taken in facilities. They are separate from food tests.' :
      group === 'meat' ? 'CFIA omits product types in the meat file. Choose a sampling plan to explore what inspectors examined.' :
      'Looking for meat? Select Meat & poultry under Category to choose a sampling plan.';
    byId('warning').hidden = !view.invalid;
    byId('reset').setAttribute('aria-pressed', String(kind === 'Product' && !group && !food && !origin && !test && !status));
    byId('message').textContent = '';
    for (const preset of document.querySelectorAll('[data-food]')) {
      preset.setAttribute('aria-pressed',String(food === preset.dataset.food && !group && !origin && !test && !status));
    }
    const subject = food || plan || sources.get(group)?.label || (env ? 'All processing environments' : 'All foods');
    byId('headline').textContent = subject + (env && group && !plan ? ' · Environment' : '') +
      (origin ? ' · ' + origin : '');
    byId('finding').textContent = finding(view);
    drawTests();
    drawAssessments();
    byId('recordTitle').textContent = 'Lab records · ' + fmt(view.rows.length);
    byId('active').replaceChildren(element('span',subject + (origin ? ' · ' + origin : '') + ' · Newest first'));
    for (const [key,value] of [['test',test],['status',status]]) {
      if (value) byId('active').append(button('Clear ' + value + ' ×',() => toggle(key,value,'recordTitle')));
    }
    showPage(0);
  }

  byId('moreTests').onclick = () => {expanded = !expanded; drawTests();};
  byId('prev').onclick = () => showPage(page-1,true);
  byId('next').onclick = () => showPage(page+1,true);
  byId('reset').onclick = () => change({});
  for (const {food, label} of presets) {
    if (!rows.some(row => row.food === food && row.kind === 'Product')) continue;
    const preset = button(label, () => change({food}));
    preset.dataset.food = food;
    byId('reset').before(preset);
  }
  byId('kind').onchange = e => change({kind:e.target.value});
  byId('group').onchange = e => change({kind:view.filters.kind,group:e.target.value});
  byId('choice').onchange = e => change({kind:view.filters.kind,group:view.filters.group,
    [view.options.food ? 'food' : 'plan']:e.target.value});
  byId('origin').onchange = e => change({...view.filters,origin:e.target.value,test:'',status:''});
  byId('share').onclick = async () => {
    const url = new URL(location.href);
    url.hash = writeLink(view.filters);
    try {
      await navigator.clipboard.writeText(url.href);
      byId('message').textContent = 'Link copied';
    } catch {
      window.prompt('Copy this link',url.href);
    }
  };
  byId('csv').onclick = () => {
    const file = new Blob([exportRows(data,view.rows)],{type:'text/csv;charset=utf-8'});
    const link = element('a');
    link.href = URL.createObjectURL(file);
    link.download = 'cfia-results-2024-25.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),30000);
  };
  const restore = () => {
    if (location.hash !== '#main') render(select(rows, readLink(location.hash)));
  };
  window.addEventListener('hashchange',restore);
  document.querySelector('.skip').onclick = event => {
    event.preventDefault();
    byId('main').setAttribute('tabindex','-1');
    byId('main').focus();
  };
  render(select(rows,readLink(location.hash)));
  byId('explorer').hidden = false;
  byId('loading').hidden = true;
}

try {
  byId("loading").hidden = false;
  const response = await fetch(new URL('./ledger.json',import.meta.url));
  if (!response.ok) throw Error('Data unavailable');
  initialize(await response.json());
} catch {
  byId('loading').textContent = 'Couldn’t load the lab results. Reload this page or use the official CFIA dataset below.';
  byId('loading').setAttribute('role','alert');
}
