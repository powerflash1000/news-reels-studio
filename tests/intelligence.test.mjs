import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sources = JSON.parse(read('config/intelligence.json'));
test('directory contains distinct sources and HTTPS links',()=>{
  for(const field of ['id','url']) assert.equal(new Set(sources.map(s=>s[field])).size,sources.length);
  for(const s of sources){assert.ok(s.name && s.description && s.category); assert.equal(new URL(s.url).protocol,'https:');}
  assert.ok(new Set(sources.map(s=>s.category)).size>=5);
});
test('search, category, favorites and reset',async()=>{
  const elements = new Map();
  function node(){return {value:'',setAttribute(){},focus(){},add(){},replaceChildren(...children){this.children=children;}};}
  const get = id => elements.get(id);
  for(const [,id] of read('intelligence.html').matchAll(/\bid="([^"]+)"/g)) elements.set(id,node());
  get('source').content={firstElementChild:{cloneNode(){const parts={};return {querySelector:k=>parts[k]??=node()};}}};
  const storage=new Map();
  runInNewContext(read('js/intelligence.js'),{document:{getElementById:get},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},fetch:async path=>({ok:true,json:async()=>path==='config/sources.json'?{}:sources}),Option:class {},URL,queueMicrotask});
  await new Promise(resolve=>setImmediate(resolve));
  const results=()=>get('cards').children;
  assert.equal(results().length,sources.length);
  get('query').value='ويكي ليكس';get('query').oninput();
  assert.equal(results().length,1);
  results()[0].querySelector('button').onclick();
  assert.deepEqual(JSON.parse([...storage.values()][0]),['wikileaks']);
  get('query').value='';get('saved').onclick();assert.equal(results().length,1);
  get('category').value='مناقصات';get('category').onchange();assert.equal(results().length,0);
  get('filters').onreset({preventDefault(){}});assert.equal(get('category').value,'');assert.equal(results().length,sources.length);
});
