import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {collect} from '../tools/fetch-intelligence.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('combined directory uses real project settings',()=>{
 const code=read('js/intelligence.js');
 const expand=runInNewContext(code.slice(code.indexOf('const normalize='),code.indexOf('async function load()'))+'\nexpand',{URL});
 const rows=expand(JSON.parse(read('config/intelligence.json')),JSON.parse(read('config/sources.json')));
 console.log('Directory entries',rows.length,'hosts',new Set(rows.map(r=>new URL(r.url).hostname)).size);
 assert.ok(rows.length>200);
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 assert.ok(rows.every(r=>r.name && r.category));
});
test('collects three categories, rejects unsafe links, drops expired tenders and preserves history on failure',async()=>{
 const request=async url=>({ok:true,text:async()=>{
   if(url.includes('contractsfinder'))return JSON.stringify({releases:['2000','2099'].map(id=>({date:'2026-01-01',tender:{id,status:'active',title:'Tender',tenderPeriod:{endDate:id+'-12-31'}}}))});
   if(url.includes('federalregister'))return JSON.stringify({results:[{title:'Document',html_url:'https://example.org/doc'}]});
   if(url.includes('blackvault'))throw Error('offline');
   return '<rss><item><title>Title</title><link>https://example.org/story</link></item><item><title>Bad</title><link>javascript:bad</link></item></rss>';
 }});
 const first=await collect([],request);
 assert.equal(first.items.length,3);
 assert.equal(new Set(first.items.map(i=>i.category)).size,3);
 assert.equal(first.health.filter(h=>h.status==='error').length,1);
 const next=await collect(first.items,async()=>({ok:false}));
 assert.deepEqual(next.items,first.items);
});
