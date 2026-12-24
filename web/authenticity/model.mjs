export const report = 'https://inspection.canada.ca/en/about-cfia/science-and-research-cfia/our-research-and-publications/food-fraud-report-2025#a6';
export const summaries = {
  'maple-syrup': {label:'Maple syrup',question:'Were sugars from other sources added?',counts:[43,0,0]},
  'other-oils': {label:'Other expensive oils',question:'Did the oil meet its claims and show the expected composition?',counts:[49,8,0]}
};
export const codes = ['S','U-I','INV'];
export const names = ['Satisfactory','Unsatisfactory','Investigative'];
export const provinces = rows => Array.from(new Set(rows.map(r=>r.province))).sort();
const fold = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();

export function select(samples, food, filters) {
  const rows = samples[food] || [];
  const q = fold(filters.search.trim());
  const base = rows.filter(row =>
    (!filters.province || row.province === filters.province) &&
    (!q || fold(row.product+' '+row.species).includes(q)));
  const counts = summaries[food]?.counts ?? codes.map(code=>base.filter(r=>r.status===code).length);
  const matches = filters.status ? base.filter(row=>row.status===filters.status) : base;
  return {matches, counts, total:counts.reduce((a,b)=>a+b,0)};
}

export function exportSamples(rows, food, url) {
  function quote(v) {
    const value = /^[=+@\-\t\r\n]/.test(v) ? "'"+v : v;
    return '"'+value.replaceAll('"','""')+'"';
  }
  const header = ['Food','Sample #','Sampling province','Level of trade','Origin or dealer location',
    'Product or floral source','Declared species','Sample assessment','Notes','Original CSV'];
  return [header,...rows.map(r=>[food,r.id,r.province,r.trade,r.origin,r.product,r.species,r.status,r.note,url])]
    .map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
