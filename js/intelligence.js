const byId = id => document.getElementById(id);
const filters=byId('filters'), category=byId('category'), query=byId('query');
const saved=byId('saved'), cards=byId('cards'), count=byId('count'), retry=byId('retry');
const key='nrs.intelligence.favorites.v1';
let sources=null, onlySaved=false;
const favorites=new Set();
function warnStorage(){
  byId('notice').hidden=false;
  byId('notice').textContent='في مشكلة في التخزين. تغييرات المفضلة ممكن تضيع لما تقفل الصفحة.';
}
try { JSON.parse(localStorage.getItem(key)||'[]').forEach(id=>favorites.add(id)); } catch { warnStorage(); }
const normalize=text=>text.toLowerCase().normalize('NFKD').replace(/[ـ\p{M}]/gu,'').replace(/ى/g,'ي');
function render(){
  saved.setAttribute('aria-pressed',String(onlySaved));
  if(!sources) return;
  const words=normalize(query.value).trim().split(/\s+/);
  const results=sources.filter(s=>(!category.value || category.value===s.category) && (!onlySaved || favorites.has(s.id)) && words.every(word=>s.search.includes(word)));
  saved.textContent=`★ المفضلة (${sources.filter(s=>favorites.has(s.id)).length})`;
  count.textContent=results.length ? `ظاهر ${results.length} من ${sources.length} مصدر وخلاصة` : onlySaved && !favorites.size ? 'لسه مفيش مصادر محفوظة.' : 'مفيش نتائج. جرّب كلمة تانية أو امسح الفلاتر.';
  cards.replaceChildren(...results.map(s=>{
    const card=byId('source').content.firstElementChild.cloneNode(true);
    card.querySelector('small').textContent=s.category;
    card.querySelector('h3').textContent=s.name;
    card.querySelector('p').textContent=s.description;
    const link=card.querySelector('a');
    link.href=s.url;
    if(s.feed) link.textContent='افتح الخلاصة ↗';
    const button=card.querySelector('button');
    button.id='favorite-'+s.id;
    button.textContent=favorites.has(s.id)?'★ محفوظ':'☆ احفظ';
    button.setAttribute('aria-label','المفضلة · '+s.name);
    button.setAttribute('aria-pressed',String(favorites.has(s.id)));
    button.onclick=()=>{
      if(favorites.has(s.id)) favorites.delete(s.id); else favorites.add(s.id);
      try {localStorage.setItem(key,JSON.stringify([...favorites]));} catch {warnStorage();}
      render();
      (byId(button.id)||saved).focus({preventScroll:true});
    };
    return card;
  }));
}
async function json(path){
  const response=await fetch(path);
  if(!response.ok) throw Error('Unavailable');
  return response.json();
}
function expand(base,config){
  const labels=new Map((config.categories||[]).map(c=>[c.id,c.label]));
  const feeds=(config.feeds||[]).filter(f=>!['onthisday','wikitop'].includes(f.fmt)).map(f=>({
    id:'feed-'+f.id,name:f.name,url:f.url,feed:true,category:labels.get(f.category)||f.category,
    description:`خلاصة الاستوديو · ${f.lang||''} · ${f.region||''} · ${new URL(f.url).hostname}`
  }));
  const channels=(config.youtube||[]).filter(y=>y.handle).map(y=>({id:'yt-'+y.handle,name:y.name,category:'قنوات يوتيوب',description:'لرصد الأفكار. راجع المصدر الأصلي قبل النشر.',url:'https://www.youtube.com/@'+encodeURIComponent(y.handle)}));
  const seen=new Set();
  return [...base,...feeds,...channels].filter(s=>{
    if(!/^https:\/\//i.test(s.url)||seen.has(s.url)) return false;
    seen.add(s.url);return true;
  }).map(s=>({...s,search:normalize([s.name,s.category,s.description,s.url].join(' '))}));
}
async function load(){
  retry.hidden=true;
  count.textContent='بنحمّل الدليل…';
  try {
    const [base,config]=await Promise.all([json('config/intelligence.json'),json('config/sources.json').catch(()=>null)]);
    sources=expand(base,config||{});
    category.length=1;
    for(const name of new Set(sources.map(s=>s.category))) category.add(new Option(name,name));
    render();
    if(!config){count.textContent+=' · تحميل خلاصات الاستوديو فشل';retry.hidden=false;}
  } catch {
    sources=null;count.textContent='مقدرناش نحمّل دليل المصادر.';retry.hidden=false;
  }
}
filters.onsubmit=event=>event.preventDefault();
filters.onreset=event=>{event.preventDefault();query.value='';category.value='';onlySaved=false;render();};
query.oninput=category.onchange=render;
saved.onclick=()=>{onlySaved=!onlySaved;render();};
retry.onclick=load;
load();

async function latest(){
  const panel=document.createElement('section');
  panel.className='card';
  panel.innerHTML=`<h3>آخر التحقيقات والوثائق والمناقصات</h3>
    <p class="muted" role="status">بنحمّل آخر نسخة…</p>
    <details><summary>حالة التجميع</summary><ul></ul></details>
    <div class="bar"><input type="search" aria-label="بحث في النتائج" placeholder="دوّر في العناوين والملخصات"><select aria-label="نوع النتيجة"><option value="">كل الأنواع</option><option>تحقيقات</option><option>وثائق</option><option>مناقصات</option></select></div>
    <div class="list"></div><button class="btn ghost">اعرض أكتر</button>`;
  filters.before(panel);
  const get=selector=>panel.querySelector(selector);
  const message=get('p'), more=get('button'), list=get('.list');
  more.hidden=true;
  try {
    const data=await json('data/intelligence.json');
    const items=data.items.filter(i=>/^https:\/\//i.test(i.url)&&(!i.deadline||Date.parse(i.deadline)>Date.now()));
    for(const h of data.health){
      const li=document.createElement('li');
      li.textContent=`${h.source} · ${h.status==='error'?'فشل التحديث':h.status==='empty'?'مفيش نتائج جديدة':h.count+' نتيجة في آخر سحب'}`;
      get('ul').append(li);
    }
    let limit=6;
    function show(){
      const words=normalize(get('input').value).trim().split(/\s+/), type=get('select').value;
      const rows=items.filter(i=>(!type||type===i.category)&&words.every(w=>normalize([i.source,i.title,i.summary].join(' ')).includes(w)));
      message.textContent=`آخر محاولة تحديث ${new Date(data.generatedAt).toLocaleString('ar-EG')} · ${rows.length} نتيجة · راجع حالة الإعلان والموعد عند الجهة الأصلية.`;
      list.replaceChildren(...rows.slice(0,limit).map(i=>{
        const card=byId('source').content.firstElementChild.cloneNode(true);
        card.querySelector('button').remove();
        card.querySelector('small').textContent=[i.category,i.source,i.published?.slice(0,10),i.deadline&&'آخر موعد '+new Date(i.deadline).toLocaleString('ar-EG',{timeZoneName:'short'})].filter(Boolean).join(' · ');
        card.querySelector('h3').textContent=i.title;
        const summary=card.querySelector('p');summary.dir='auto';summary.textContent=i.summary;
        card.querySelector('a').href=i.url;
        return card;
      }));
      more.hidden=limit>=rows.length;
    }
    get('input').oninput=get('select').onchange=()=>{limit=6;show();};
    more.onclick=()=>{limit+=12;show();};show();
  } catch {
    panel.replaceChildren(message,more);message.textContent='نتائج التجميع مش متاحة دلوقتي. تقدر تستخدم الدليل تحت.';
    more.hidden=false;more.textContent='جرّب تاني';more.onclick=()=>{panel.remove();latest();};
  }
}
if(document.createElement) latest();
