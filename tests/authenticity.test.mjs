import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {select,summaries,provinces,exportSamples} from '../web/authenticity/model.mjs';
const data = JSON.parse(readFileSync(new URL('../web/authenticity/samples.json',import.meta.url)));
const base = {search:'',province:'',status:''};

test('fish label and province filters preserve the assessment denominator',()=>{
  assert.deepEqual(select(data,'fish',base).counts,[63,7,0]);
  assert.equal(provinces(data.fish).length,9);
  const ontario = select(data,'fish',{...base,status:'U-I',province:'Ontario'});
  assert.equal(ontario.matches.length,4);
  assert.ok(ontario.total>4);
  const result = select(data,'fish',{...base,search:'   oncoRhynchus Keta ',status:'U-I'});
  assert.equal(result.matches[0].product,'Chum salmon');
  assert.equal(select(data,'fish',{...base,search:'<script>'}).total,0);
});

test('report summaries stay aggregate, and totals reconcile using the juice CSV',()=>{
  const views = [...Object.keys(data),...Object.keys(summaries)].map(k=>select(data,k,base));
  assert.deepEqual([0,1,2].map(i=>views.reduce((sum,v)=>sum+v.counts[i],0)),[550,82,8]);
  assert.equal(views.reduce((sum,v)=>sum+v.matches.length,0),540);
  assert.deepEqual(select(data,'maple-syrup',base).matches,[]);
  assert.deepEqual(select(data,'juice',base).counts,[152,12,8]);
});

test('download quotes cells and neutralizes formula starts',()=>{
  const csv=exportSamples([{...data.fish[0],product:'=test,"fish"'}],'Fish','https://example.com');
  assert.ok(csv.includes("'=test,\x22\x22fish\x22\x22"));
});
