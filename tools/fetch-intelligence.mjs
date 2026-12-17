import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const clean = value => String(value || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#8217;/g,'’').replace(/\s+/g,' ').trim();
export function rss(xml) {
  return (xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi)||[]).map(block=>{
    const get = tag => clean(block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`,'i'))?.[1]);
    return {title:get('title'),url:get('link'),published:get('pubDate'),summary:get('description')};
  });
}
export function notices(body) {
  return JSON.parse(body).releases.flatMap(({tender:t,date,buyer})=>{
    if (!t || t.status!=='active') return [];
    const url = t.documents?.find(d=>d.url?.startsWith('https://www.contractsfinder.service.gov.uk/Notice/'))?.url || (t.id && `https://www.contractsfinder.service.gov.uk/Notice/${encodeURIComponent(t.id)}`);
    return [{title:t.title,url,published:date,deadline:t.tenderPeriod?.endDate,summary:[buyer?.name,t.description].filter(Boolean).join(' · ')}];
  });
}
const jobs = [
  ['ICIJ','تحقيقات','https://www.icij.org/feed/',rss],
  ['ProPublica','تحقيقات','https://www.propublica.org/feeds/propublica/main',rss],
  ['The Black Vault','وثائق','https://www.theblackvault.com/documentarchive/feed/',rss],
  ['Federal Register','وثائق','https://www.federalregister.gov/api/v1/documents.json?order=newest&per_page=25',body=>JSON.parse(body).results.map(d=>({title:d.title,url:d.html_url,summary:d.abstract,published:d.publication_date}))],
  ['Contracts Finder UK','مناقصات','https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?limit=100&stages=tender',notices]
];
const iso = d => Number.isFinite(Date.parse(d)) ? new Date(d).toISOString() : null;
export async function collect(previous=[],request=fetch) {
  const items = new Map(previous.map(i=>[i.url,i]));
  const health = await Promise.all(jobs.map(async ([source,category,endpoint,parse])=>{
    let count=0;
    try {
      const res=await request(endpoint,{signal:AbortSignal.timeout(20000)});
      if (!res.ok) throw Error('HTTP '+res.status);
      for(const row of parse(await res.text())) {
        let url;
        try {url=new URL(row.url);} catch {continue;}
        const title=clean(row.title).slice(0,350);
        if (!title || url.protocol!=='https:' || url.username || url.password) continue;
        url.hash='';
        const item={source,category,title,url:url.href,summary:clean(row.summary).slice(0,450),published:iso(row.published),deadline:iso(row.deadline)};
        if ((items.get(url.href)?.published||'') <= (item.published||'')) items.set(url.href,item);
        count++;
      }
      return {source,count,status:count?'ok':'empty'};
    } catch {return {source,count,status:'error'};}
  }));
  const counts=new Map();
  const kept=[...items.values()].filter(i=>!i.deadline || Date.parse(i.deadline)>Date.now()).sort((a,b)=>(b.published||'').localeCompare(a.published||'')).filter(i=>{
    counts.set(i.source,(counts.get(i.source)||0)+1);
    return counts.get(i.source)<=250;
  });
  return {generatedAt:new Date().toISOString(),health,items:kept};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const path='data/intelligence.json';
  let previous=[];
  try {previous=JSON.parse(await readFile(path,'utf8')).items;} catch(e){if(e.code!=='ENOENT') throw e;}
  const data=await collect(previous);
  console.table(data.health);
  await writeFile(path,JSON.stringify(data,null,1)+'\n');
}
