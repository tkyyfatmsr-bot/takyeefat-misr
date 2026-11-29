// صفحة الكتالوج الرئيسية: شبكة المنتجات + الفلاتر + البحث + الترتيب
import { loadCatalog, visibleProducts, fmtPrice, whatsappLink, mountOrderForm, escapeHtml } from './store.js';

const state = {
  all: [],
  filters: { brand: new Set(), cap: new Set(), typ: new Set(), temp: new Set() },
  search: '',
  sort: 'default',
};

const CAP_ORDER = ['1.5', '2.25', '3', '4', '5'];
const BRAND_ORDER = ['شارب', 'تورنيدو'];

function rank(arr, v) {
  const i = arr.indexOf(v);
  return i === -1 ? 99 : i;
}

function sortList(list) {
  const s = state.sort;
  const arr = [...list];
  if (s === 'price-asc') arr.sort((a, b) => (a.price ?? 9e9) - (b.price ?? 9e9));
  else if (s === 'price-desc') arr.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
  else
    arr.sort(
      (a, b) =>
        rank(BRAND_ORDER, a.brand) - rank(BRAND_ORDER, b.brand) ||
        rank(CAP_ORDER, a.cap) - rank(CAP_ORDER, b.cap) ||
        (b.price ?? 0) - (a.price ?? 0)
    );
  return arr;
}

function applyFilters() {
  const q = state.search.trim();
  return state.all.filter((p) => {
    if (p.hidden) return false;
    const f = state.filters;
    if (f.brand.size && !f.brand.has(p.brand)) return false;
    if (f.cap.size && !f.cap.has(p.cap)) return false;
    if (f.typ.size && !f.typ.has(p.typ)) return false;
    if (f.temp.size && !f.temp.has(p.temp)) return false;
    if (q && !(p.title.includes(q) || p.model.toLowerCase().includes(q.toLowerCase()))) return false;
    return true;
  });
}

function cardHtml(p) {
  const img = p.photo
    ? `<img loading="lazy" src="${escapeHtml(p.photo)}" alt="${escapeHtml(p.title)}">`
    : `<div class="no-photo">صورة قريباً</div>`;
  return `
  <article class="card">
    <a class="card-photo" href="product.html?id=${encodeURIComponent(p.id)}" aria-label="${escapeHtml(p.title)}">${img}</a>
    <div class="card-body">
      <span class="card-brand">${escapeHtml(p.brand)}${p.typ === 'داكت' ? ' · داكت' : ''}</span>
      <a class="card-title" href="product.html?id=${encodeURIComponent(p.id)}">${escapeHtml(p.title)}</a>
      <div class="card-model"><bdi>${escapeHtml(p.model)}</bdi></div>
      <div class="card-price"><bdi>${fmtPrice(p.price)}</bdi></div>
      <div class="card-actions">
        <a class="btn btn-primary" href="product.html?id=${encodeURIComponent(p.id)}">التفاصيل</a>
        <a class="btn btn-wa" href="${whatsappLink(p)}" target="_blank" rel="noopener">اطلب واتساب</a>
      </div>
    </div>
  </article>`;
}

function render() {
  const list = sortList(applyFilters());
  const grid = document.getElementById('grid');
  const empty = document.getElementById('empty');
  const count = document.getElementById('count');
  grid.innerHTML = list.map(cardHtml).join('');
  empty.hidden = list.length > 0;
  count.textContent = `منتج: ${list.length}`;
}

function filterGroup(key, label, values) {
  const items = values
    .map((v) => {
      const n = state.all.filter((p) => !p.hidden && p[key] === v).length;
      if (!n) return '';
      return `<label class="filter-item"><input type="checkbox" data-group="${key}" value="${escapeHtml(v)}"> ${escapeHtml(v)} <span class="n">${n}</span></label>`;
    })
    .join('');
  if (!items) return '';
  return `
  <details class="filter-group" open>
    <summary>${label}</summary>
    <div class="filter-items">${items}</div>
  </details>`;
}

function renderFilters() {
  const box = document.getElementById('filters-body');
  const vals = (k) => [...new Set(state.all.filter((p) => !p.hidden).map((p) => p[k]).filter(Boolean))];
  const caps = vals('cap').sort((a, b) => rank(CAP_ORDER, a) - rank(CAP_ORDER, b));
  const brands = vals('brand').sort((a, b) => rank(BRAND_ORDER, a) - rank(BRAND_ORDER, b));
  box.innerHTML =
    filterGroup('brand', 'الماركة', brands) +
    filterGroup('cap', 'قوة التكييف بالحصان', caps) +
    filterGroup('typ', 'النوع', vals('typ')) +
    filterGroup('temp', 'التشغيل', vals('temp'));
  box.addEventListener('change', (e) => {
    const cb = e.target.closest('input[type="checkbox"]');
    if (!cb) return;
    const set = state.filters[cb.dataset.group];
    cb.checked ? set.add(cb.value) : set.delete(cb.value);
    render();
  });
  document.getElementById('clear-filters').addEventListener('click', () => {
    Object.values(state.filters).forEach((s) => s.clear());
    box.querySelectorAll('input[type="checkbox"]').forEach((c) => (c.checked = false));
    render();
  });
}

async function main() {
  state.all = await loadCatalog();
  document.getElementById('catalog-loading').hidden = true;
  renderFilters();
  render();

  document.getElementById('sort').addEventListener('change', (e) => {
    state.sort = e.target.value;
    render();
  });
  document.getElementById('search').addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
    if (state.search.trim()) document.getElementById('products').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.getElementById('filters-toggle').addEventListener('click', () => {
    document.getElementById('filters').classList.toggle('open');
  });
  document.getElementById('filters-done').addEventListener('click', () => {
    document.getElementById('filters').classList.remove('open');
  });

  mountOrderForm(document.getElementById('order-root'), state.all, null);
}

main();
