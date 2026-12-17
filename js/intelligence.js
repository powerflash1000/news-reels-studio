const byId = id => document.getElementById(id);
const filters = byId('filters'), category = byId('category'), query = byId('query');
const saved = byId('saved'), cards = byId('cards'), count = byId('count'), retry = byId('retry');
const key = 'nrs.intelligence.favorites.v1';
let sources = null, onlySaved = false;
const favorites = new Set();
function warnStorage() {
  byId('notice').hidden = false;
  byId('notice').textContent = 'في مشكلة في التخزين. تغييرات المفضلة ممكن تضيع لما تقفل الصفحة.';
}
try {
  const ids = JSON.parse(localStorage.getItem(key) || '[]');
  if (!Array.isArray(ids)) throw new Error('Invalid favorites');
  ids.forEach(id => favorites.add(id));
} catch { warnStorage(); }

const normalize = text => text.toLowerCase().normalize('NFKD').replace(/[ـ\p{M}]/gu, '').replace(/ى/g, 'ي');
function render() {
  saved.setAttribute('aria-pressed', String(onlySaved));
  if (!sources) return;
  const words = normalize(query.value).trim().split(/\s+/);
  const results = sources.filter(s => (!category.value || category.value === s.category)
    && (!onlySaved || favorites.has(s.id)) && words.every(word => s.search.includes(word)));
  saved.textContent = `★ المفضلة (${sources.filter(s => favorites.has(s.id)).length})`;
  count.textContent = results.length ? `ظاهر ${results.length} من ${sources.length} مصدر` : onlySaved && !favorites.size ? 'لسه مفيش مصادر محفوظة. افتح كل المصادر واضغط على النجمة.' : 'مفيش نتائج. جرّب كلمة تانية أو امسح الفلاتر.';
  cards.replaceChildren(...results.map(s => {
    const card = byId('source').content.firstElementChild.cloneNode(true);
    card.querySelector('small').textContent = s.category;
    card.querySelector('h3').textContent = s.name;
    card.querySelector('p').textContent = s.description;
    card.querySelector('a').href = s.url;
    const button = card.querySelector('button');
    button.id = 'favorite-' + s.id;
    button.textContent = favorites.has(s.id) ? '★ محفوظ' : '☆ احفظ';
    button.setAttribute('aria-label', 'المفضلة · ' + s.name);
    button.setAttribute('aria-pressed', String(favorites.has(s.id)));
    button.onclick = () => {
      if (favorites.has(s.id)) favorites.delete(s.id);
      else favorites.add(s.id);
      try { localStorage.setItem(key, JSON.stringify([...favorites])); } catch { warnStorage(); }
      render();
      (byId(button.id) || saved).focus({preventScroll:true});
    };
    return card;
  }));
}
async function load() {
  retry.hidden = true;
  count.textContent = 'بنحمّل الدليل…';
  try {
    const response = await fetch('config/intelligence.json');
    if (!response.ok) throw new Error('Directory unavailable');
    sources = (await response.json()).map(s => {
      if (new URL(s.url).protocol !== 'https:') throw new Error('Invalid link');
      return {...s, search:normalize([s.name,s.category,s.description,s.url].join(' '))};
    });
    category.length = 1;
    for (const name of new Set(sources.map(s => s.category))) category.add(new Option(name, name));
    render();
  } catch {
    sources = null;
    count.textContent = 'مقدرناش نحمّل دليل المصادر.';
    retry.hidden = false;
  }
}
filters.onsubmit = event => event.preventDefault();
filters.onreset = () => { onlySaved = false; queueMicrotask(render); };
query.oninput = category.onchange = render;
saved.onclick = () => { onlySaved = !onlySaved; render(); };
retry.onclick = load;
load();
