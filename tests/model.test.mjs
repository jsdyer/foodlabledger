import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {finding,unpack,select,readLink,writeLink,english,resultLabel,exportRows,tally} from '../web/model.mjs';
import {presets} from '../web/config.mjs';

const data = JSON.parse(readFileSync(new URL('../web/ledger.json',import.meta.url),'utf8'));
const rows = unpack(data);

test('all files reconcile by source, assessment, sample type and date',() => {
  assert.equal(rows.length,20486);
  assert.equal(rows[0].date,'2025-03-31');
  assert.equal(rows.at(-1).date,'2024-04-01');
  assert.deepEqual(Object.fromEntries(tally(rows,'kind')),{Product:18541,Environmental:1945});
  assert.deepEqual(Object.fromEntries(tally(rows,'status')),{
    Satisfactory:19790,Unsatisfactory:133,Investigative:76,'No Decision':487
  });
  assert.deepEqual(Object.fromEntries(tally(rows,'group')),{
    seafood:4368,meat:8270,dairy:2982,eggs:1173,fresh:3497,processed:196
  });
  for (const source of data.sources) {
    for (const kind of ['Product','Environmental']) {
      const expected = rows.filter(x => x.group === source.id && x.kind === kind).length;
      if (!expected) continue;
      const view = select(rows,{kind,group:source.id});
      assert.equal(view.tests.reduce((n,[,v])=>n+v,0),expected);
      assert.equal(Array.from(view.counts.values()).reduce((n,v)=>n+v,0),expected);
      assert.equal(view.rows.length,expected);
    }
  }
});

test('food examples and non-default selections come from source values',() => {
  const initial = select(rows,readLink(''));
  assert.equal(initial.rows.length,2179);
  assert.equal(finding(initial),'All tests · 2,129 satisfactory · 20 unsatisfactory · 30 with no decision');
  for (const {food} of presets) assert.equal(select(rows,{food}).invalid,false);
  assert.equal(select(rows,{food:'Oyster'}).rows.length,1270);
  assert.equal(select(rows,{food:'Lettuce'}).rows.length,659);
  assert.equal(select(rows,{food:'Raw Milk Cheese'}).rows.length,461);
  const cheese = select(rows,{food:'Pasteurized Milk Cheese',test:'E. coli count',status:'Unsatisfactory'});
  assert.equal(cheese.total,538);
  assert.equal(cheese.rows.length,15);
  assert.equal(cheese.counts.get('Satisfactory'),523);
  assert.deepEqual(select(rows,readLink(writeLink(cheese.filters))).filters,cheese.filters);
  const all = select(rows,{});
  assert.equal(select(rows,readLink(writeLink(all.filters))).rows.length,18541);
});

test('meat and environmental records use plan names, never guessed product labels',() => {
  const meat = select(rows,{group:'meat'});
  assert.ok(meat.options.plan.length > 1);
  assert.ok(meat.rows.every(r => r.food === '' && r.method && r.test && r.result));
  assert.equal(meat.total,7087);
  const env = select(rows,{kind:'Environmental',group:'meat'});
  assert.equal(env.total,1183);
  assert.ok(env.rows.every(r => r.plan.startsWith('Environment')));
  assert.equal(select(rows,{group:'meat',food:'Oyster'}).invalid,true);
  assert.equal(select(rows,{kind:'Environmental',group:'fresh'}).invalid,true);
});

test('limits, units and single slash result wording survive translation and export',() => {
  const limit = rows.find(r => r.result === '<5' && r.unit === 'CFU/g');
  assert.equal(resultLabel(limit),'<5 CFU/g');
  const nd = rows.find(r => r.result === 'Not Detected / 125 grams');
  assert.equal(resultLabel(nd),'Not Detected / 125 grams');
  assert.equal(english('x / y///z'),'x / y');
  assert.match(exportRows(data,[limit]),/"<5","CFU\/g/);
  assert.match(exportRows(data,[nd]),/Not Detected \/ 125 grams\//);
  assert.equal(exportRows({fields:['Value'],rows:[[0]],values:[['=X("y")']]},[{index:0}]),
    '\uFEFF"Value"\r\n"\'=X(""y"")"\r\n');
});

test('bad metadata and broken deep links do not silently select the requested food',() => {
  assert.throws(()=>unpack({...data,rowCount:1}));
  assert.throws(()=>unpack({...data,rows:data.rows.slice(1)}));
  assert.equal(select(rows,readLink('#food=%3Cb%3E')).invalid,true);
  assert.equal(select(rows,readLink('#kind=invalid')).invalid,true);
  assert.equal(select(rows,readLink('#group=dairy&food=Oyster')).invalid,true);
});
