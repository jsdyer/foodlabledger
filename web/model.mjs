import {presets} from "./config.mjs";

// Column names and order match the normalized CFIA export, including blank IDs.
export const statuses = ['Satisfactory', 'Unsatisfactory', 'Investigative', 'No Decision'];
export const english = s => s.split('//', 1)[0].trim();

export function unpack(data) {
  if (data.schema !== 1 || data.rowCount !== 20486 || data.rows.length !== data.rowCount ||
      data.sources.length !== 6 || data.values.length !== 19) throw Error('Invalid release');
  const terms = data.values.map(column => column.map(english));
  const groups = new Map(data.sources.map(s => [english(s.commodity), s.id]));
  return data.rows.map((row, index) => {
    const get = col => terms[col][row[col]];
    const group = groups.get(get(0));
    if (row.length !== 19 || row.some((n,i) => !Number.isInteger(n) || n < 0 || n >= terms[i].length) ||
        !group || !statuses.includes(get(18)) || !['Product','Environmental'].includes(get(4))) {
      throw Error('Incomplete result');
    }
    return {index, group, kind:get(4), plan:get(5), date:get(9), origin:get(10),
      food:get(12), method:get(14), test:get(15), result:get(16), unit:get(17), status:get(18)};
  }).sort((a,b) => b.date.localeCompare(a.date));
}

export const choices = (rows, field) =>
  Array.from(new Set(rows.map(r => r[field]).filter(Boolean))).sort((a,b) => a.localeCompare(b,'en-CA'));

export function tally(rows, field) {
  const counts = new Map();
  for (const row of rows) counts.set(row[field], (counts.get(row[field]) || 0) + 1);
  return [...counts].sort(([a,x],[b,y]) => y-x || a.localeCompare(b,'en-CA'));
}

export function readLink(hash) {
  const params = new URLSearchParams(hash.replace(/^#/,''));
  if (!params.has('kind') && !['group','food','plan','origin','test','status'].some(k => params.has(k))) {
    return {food:presets[0]?.food};
  }
  return Object.fromEntries(params);
}

export function writeLink(state) {
  const url = new URLSearchParams();
  for (const key of ['kind','group','food','plan','origin','test','status']) {
    if (state[key]) url.set(key,state[key]);
  }
  return '#' + url;
}

export function select(rows, request) {
  const filters = {}, options = {};
  let matches = rows;
  let invalid = false;
  function narrow(key, fallback='') {
    options[key] = choices(matches,key);
    const choice = request[key];
    if (choice && !options[key].includes(choice)) invalid = true;
    filters[key] = choice && options[key].includes(choice) ? choice : fallback;
    if (filters[key]) matches = matches.filter(r => r[key] === filters[key]);
  }
  narrow('kind','Product');
  narrow('group');
  narrow(filters.kind === 'Environmental' || filters.group === 'meat' ? 'plan' : 'food');
  if (request[options.food ? 'plan' : 'food']) invalid = true;
  narrow('origin');
  const tests = tally(matches, 'test');
  narrow('test');
  const total = matches.length;
  const counts = new Map(tally(matches,'status'));
  narrow('status');
  return {filters,options,tests,total,counts,rows:matches,invalid};
}

export function resultLabel(row) {
  return row.unit === 'Not applicable' ? row.result : row.result + ' ' + row.unit;
}

// Quote fields even when they contain CR/LF and shield formula-like text.
function cell(text) {
  const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"','""') + '"';
}

export function exportRows(data, matches) {
  const records = [data.fields.map(cell).join(',')];
  for (const match of matches) {
    records.push(data.rows[match.index].map((id, i) => cell(data.values[i][id])).join(','));
  }
  return '\uFEFF' + records.join('\r\n') + '\r\n';
}

// Name every populated verdict to avoid treating the complement as failures.
export function finding(view) {
  const label = {
    Satisfactory:'satisfactory', Unsatisfactory:'unsatisfactory',
    Investigative:'investigative', 'No Decision':'with no decision'
  };
  const parts = statuses.filter(s => view.counts.has(s)).map(s =>
    view.counts.get(s).toLocaleString('en-CA') + ' ' + label[s]);
  return (view.filters.test || 'All tests') + ' · ' + parts.join(' · ');
}
