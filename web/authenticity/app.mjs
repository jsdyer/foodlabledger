import {report,summaries,codes,names,provinces,select,exportSamples} from './model.mjs';

const $ = id => document.getElementById(id);
function el(tag,text='') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function link(text,url) {
  const a = el('a',text);
  a.href = url;
  return a;
}
async function load(name) {
  const response = await fetch('./'+name+'.json');
  if (!response.ok) throw new Error(name);
  return response.json();
}
const shapes = ['ok','bad','review'];
const fields = ['search','province','status'];

function start([samples,sources]) {
  const foods = {...sources,...summaries};
  let food, filtered, shown, status;
  const buttons = new Map();
  for (const [key,source] of Object.entries(foods)) {
    const button = el('button',source.label);
    button.onclick = () => {
      const url = new URL(location.href);
      url.search = new URLSearchParams({food:key});
      url.hash = '';
      history.pushState(null,'',url);
      restore();
    };
    buttons.set(key,button);
    $('foods').append(button);
  }
  function state() {
    return {search:$('search').value,province:$('province').value,status};
  }
  function renderRows() {
    const source = foods[food];
    for (const row of filtered.slice(shown,shown+10)) {
      const entry = el('details'), head = el('summary'), dl = el('dl');
      head.append(el('b',row.product),el('div',row.province),el('div',row.species || row.origin),
                  el('span',names[codes.indexOf(row.status)]));
      const pairs = [
        ['Sample #',row.id],['Assessment',row.status+' · '+names[codes.indexOf(row.status)]],
        [food==='honey'?'Declared floral source':'Name on label',row.product],['Declared species',row.species],
        ['Sampled in',row.province],['Level of trade',row.trade],
        [food==='olive-oil'?'Declared origin or dealer location':'Origin',row.origin],['CFIA notes',row.note]
      ];
      for (const [key,value] of pairs) if (value) dl.append(el('dt',key),el('dd',value));
      const original = el('dd');
      original.append(link('Find '+row.id+' in the original CSV',source.url));
      dl.append(el('dt','Source'),original);
      entry.append(head,dl);
      $('list').append(entry);
      shown++;
    }
    $('more').hidden = shown>=filtered.length;
    $('more').textContent = 'Show more samples ('+shown+' of '+filtered.length+')';
  }
  function choose(code) {
    status = status === code ? '' : code;
    update();
    $('keys').querySelector('[data-code="'+code+'"]')?.focus({preventScroll:true});
  }
  function update(save=true) {
    const filters = state();
    if (save) {
      const url = new URL(location.href);
      url.search = new URLSearchParams({food});
      // Keep free text in the fragment so servers only receive the food category.
      url.hash = new URLSearchParams(Object.entries(filters).filter(([,value])=>value)).toString();
      history.replaceState(null,'',url);
    }
    const {matches,counts,total} = select(samples,food,filters);
    const summary = Object.hasOwn(summaries,food);
    const source = foods[food];
    filtered = matches;
    $('message').textContent = '';
    $('subject').textContent = source.label+' · '+(summary?'Report totals':'Targeted samples');
    $('question').textContent = source.question;
    $('base').textContent = total ? counts[1]+' of '+total+' unsatisfactory'+
      (filters.province?' · '+filters.province:'') : 'No samples match. Try clearing your filters.';
    $('marks').replaceChildren();
    $('keys').replaceChildren();
    counts.forEach((n,i)=>{
      const code=codes[i];
      for (let j=0;j<n;j++) {
        const mark=el('i');
        mark.className = shapes[i]+(status && status!==code ? ' dim' : '');
        $('marks').append(mark);
      }
      const key=el('button'), symbol=el('i');
      symbol.className=shapes[i];
      key.append(symbol,el('span',names[i]),el('b',n+(total?' · '+(100*n/total).toFixed(1)+'%':'')));
      key.dataset.code = code;
      key.setAttribute('aria-pressed',status===code);
      key.disabled = !n && status!==code;
      key.onclick = ()=>choose(code);
      $('keys').append(key);
    });
    const selected = status ? names[codes.indexOf(status)].toLowerCase()+' ' : '';
    const n = summary ? (status?counts[codes.indexOf(status)]:total) : matches.length;
    $('resultTitle').textContent = n+' '+selected+'sample'+(n===1?'':'s');
    $('how').textContent = summary ? 'Summary only. CFIA reports totals for this food in its chart by commodity. No individual records are included here.' :
      'Choose an assessment above to filter the list. Choose it again to see all matching samples. Open a row for its sample number.'+
      (food==='honey'?' Names show the declared floral source.':'');
    $('citation').replaceChildren(link('CFIA report · '+source.label+' · 2024–25',report));
    if (!summary) $('citation').append(' · ',link('Original '+source.label.toLowerCase()+' CSV',source.url));
    if (food==='juice') $('citation').append(' · The CSV has one fewer investigative result than the report chart. See the source notes below.');
    $('list').replaceChildren();
    $('csv').hidden = summary || !n;
    shown=0;
    renderRows();
  }
  function restore() {
    const key=new URLSearchParams(location.search).get('food');
    food = Object.hasOwn(foods,key) ? key : 'fish';
    const summary = Object.hasOwn(summaries,food);
    for (const [name,button] of buttons) button.setAttribute('aria-pressed',food===name);
    const filters = new URLSearchParams(location.hash.slice(1));
    $('filters').hidden = summary;
    const places=provinces(samples[food] || []);
    $('province').replaceChildren(new Option('All provinces',''),...places.map(v=>new Option(v,v)));
    if (places.includes(filters.get('province'))) $('province').value = filters.get('province');
    $('search').placeholder = food==='fish'?'Try snapper or Gadus':food==='honey'?'Try wildflower':'Search '+foods[food].label.toLowerCase();
    $('search').value = summary?'':(filters.get('search') || '').slice(0,80);
    status = codes.includes(filters.get('status')) ? filters.get('status') : '';
    update(false);
  }
  $('reset').onclick=()=>{ $('search').value=''; $('province').value=''; status=''; update(); };
  for (const id of fields.slice(0,2)) $(id).oninput=()=>{status='';update();};
  $('more').onclick=renderRows;
  $('copy').onclick=async()=>{
    try { await navigator.clipboard.writeText(location.href); $('message').textContent='Link copied.'; }
    catch { $('message').textContent='Copy this page’s address to share the selected results.'; }
  };
  $('csv').onclick=()=>{
    const source=foods[food];
    const blob = new Blob(['\ufeff',exportSamples(filtered,source.label,source.url)],{type:'text/csv;charset=utf-8'});
    const a=link('CSV',URL.createObjectURL(blob));
    a.download='cfia-'+food+'-2024-25.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  window.addEventListener('popstate',restore);
  restore();
  $('interactive').hidden=false;
  $('loading').hidden=true;
}
Promise.all(['samples','sources'].map(load)).then(start).catch(()=>{
  $('loading').textContent='Couldn’t load the samples. Reload or use the CFIA report below.';
});
