// صفحة تفاصيل المنتج
import { loadCatalog, visibleProducts, fmtPrice, whatsappLink, mountOrderForm, escapeHtml } from './store.js';

function specRow(label, value) {
  if (!value) return '';
  return `<tr><th>${label}</th><td>${escapeHtml(value)}</td></tr>`;
}

// نص متعدد الأسطر: كل سطر في سطر، مع فصل الفقرات
function lines(text) {
  return escapeHtml(text || '').replace(/\n/g, '<br>');
}

async function main() {
  const id = new URLSearchParams(location.search).get('id');
  const all = await loadCatalog();
  const p = all.find((x) => String(x.id) === String(id) && !x.hidden);
  const root = document.getElementById('product-root');
  document.getElementById('product-loading').hidden = true;

  if (!p) {
    root.innerHTML = `
      <div class="not-found">
        <h1>المنتج ده مش موجود</h1>
        <p>يمكن اتشال من الكتالوج. اتصفح باقي المنتجات أو كلمنا واتساب.</p>
        <a class="btn btn-primary" href="index.html#products">كل المنتجات</a>
      </div>`;
    return;
  }

  document.title = `${p.title} | تكييفات مصر`;
  const img = p.photo
    ? `<img src="${escapeHtml(p.photo)}" alt="${escapeHtml(p.title)}">`
    : `<div class="no-photo">صورة قريباً</div>`;

  root.innerHTML = `
    <nav class="breadcrumb" aria-label="المسار">
      <a href="index.html">الرئيسية</a> <span>/</span>
      <a href="index.html#products">المنتجات</a> <span>/</span>
      <span>${escapeHtml(p.brand)} ${escapeHtml(p.model)}</span>
    </nav>
    <div class="product-layout">
      <div class="product-photo card">${img}</div>
      <div class="product-info">
        <span class="card-brand">${escapeHtml(p.brand)}${p.typ === 'داكت' ? ' · داكت' : ''}</span>
        <h1>${escapeHtml(p.title)}</h1>
        <div class="product-price"><bdi>${fmtPrice(p.price)}</bdi></div>
        <table class="specs">
          <tbody>
            ${specRow('الماركة', p.brand)}
            ${specRow('الموديل', p.model)}
            ${specRow('القدرة', p.cap ? p.cap + ' حصان' : '')}
            ${specRow('النوع', p.typ)}
            ${specRow('التشغيل', p.temp)}
            ${specRow('اللون', p.color)}
            ${specRow('المميزات', p.feats && p.feats.length ? p.feats.join('، ') : '')}
            ${specRow('سعة التبريد', p.det && p.det.coolCap)}
            ${specRow('سعة التدفئة', p.det && p.det.heatCap)}
            ${specRow('الفئة', p.det && p.det.series)}
            ${specRow('بلد المنشأ', p.det && p.det.origin)}
            ${specRow('الضمان', (p.det && p.det.warranty) || '5 سنين من العربي جروب')}
          </tbody>
        </table>
        <div class="product-actions">
          <a class="btn btn-wa btn-lg" href="${whatsappLink(p)}" target="_blank" rel="noopener">اطلب على واتساب</a>
          <a class="btn btn-primary btn-lg" href="#order">اطلب بفورم الموقع</a>
        </div>
      </div>
    </div>
    ${
      p.det
        ? `
    <section class="product-det">
      <h2>وصف المنتج</h2>
      <div class="card desc-card">${lines(p.det.desc)}</div>
      <h2>المواصفات الفنية</h2>
      <table class="specs">
        <tbody>
          ${specRow('الماركة', p.brand)}
          ${specRow('الموديل', p.model)}
          ${specRow('النوع', p.typ)}
          ${specRow('القدرة', p.cap ? p.cap + ' حصان' : '')}
          ${specRow('نظام التشغيل', p.temp)}
          ${specRow('اللون', p.color)}
          ${specRow('الفئة', p.det.series)}
          ${specRow('مستوى كفاءة الطاقة', p.det.eerClass)}
          ${specRow('سعة التبريد', p.det.coolCap)}
          ${specRow('سعة التدفئة', p.det.heatCap)}
          ${specRow('بلد المنشأ', p.det.origin)}
          ${specRow('الضمان', p.det.warranty)}
        </tbody>
      </table>
      ${
        p.det.dims || p.det.weights
          ? `<h2>الأبعاد والوزن</h2>
      <table class="specs">
        <tbody>
          ${p.det.dims ? `<tr><th>الأبعاد</th><td>${lines(p.det.dims)}</td></tr>` : ''}
          ${p.det.weights ? `<tr><th>الأوزان</th><td>${lines(p.det.weights)}</td></tr>` : ''}
        </tbody>
      </table>`
          : ''
      }
    </section>`
        : ''
    }`;

  // منتجات مشابهة: نفس الماركة والقدرة الأول، وبعدين نفس الماركة
  const sameCap = visibleProducts(all).filter((x) => x.id !== p.id && x.brand === p.brand && x.cap === p.cap);
  const sameBrand = visibleProducts(all).filter((x) => x.id !== p.id && x.brand === p.brand && x.cap !== p.cap);
  const related = [...sameCap, ...sameBrand].slice(0, 4);
  if (related.length) {
    document.getElementById('related').innerHTML = `
      <h2>منتجات مشابهة</h2>
      <div class="grid grid-related">
        ${related
          .map(
            (r) => `
          <article class="card">
            <a class="card-photo" href="product.html?id=${encodeURIComponent(r.id)}">${r.photo ? `<img loading="lazy" src="${escapeHtml(r.photo)}" alt="${escapeHtml(r.title)}">` : '<div class="no-photo">صورة قريباً</div>'}</a>
            <div class="card-body">
              <a class="card-title" href="product.html?id=${encodeURIComponent(r.id)}">${escapeHtml(r.title)}</a>
              <div class="card-price"><bdi>${fmtPrice(r.price)}</bdi></div>
            </div>
          </article>`
          )
          .join('')}
      </div>`;
  }

  mountOrderForm(document.getElementById('order-root'), all, p.id);
}

main();
