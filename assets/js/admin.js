// لوحة التحكم: دخول، تعديل الأسعار، إخفاء/إظهار، إضافة منتجات، متابعة الطلبات
import { loadCatalog, initFirebase, isConfigured, fmtPrice, escapeHtml } from './store.js';

const $ = (sel) => document.querySelector(sel);
let fb = null;
let catalog = [];
const dirty = new Map(); // id -> {price?, hidden?}

const AUTH_ERRORS = {
  'auth/invalid-credential': 'الإيميل أو الباسورد غلط.',
  'auth/wrong-password': 'الإيميل أو الباسورد غلط.',
  'auth/user-not-found': 'مفيش حساب بالإيميل ده.',
  'auth/invalid-email': 'الإيميل مش مكتوب صح.',
  'auth/too-many-requests': 'محاولات كتيرة. استنى شوية وجرب تاني.',
};

function show(el, on = true) { el.hidden = !on; }

function toast(text, ok = true) {
  const t = $('#toast');
  t.textContent = text;
  t.className = 'toast show ' + (ok ? 'ok' : 'err');
  setTimeout(() => t.classList.remove('show'), 3000);
}

async function boot() {
  if (!isConfigured()) {
    show($('#setup-needed'));
    show($('#login-view'), false);
    return;
  }
  fb = await initFirebase();
  if (!fb) {
    show($('#setup-needed'));
    show($('#login-view'), false);
    return;
  }
  fb.authMod.onAuthStateChanged(fb.auth, (user) => {
    show($('#login-view'), !user);
    show($('#dashboard'), !!user);
    show($('#admin-user'), !!user);
    if (user) {
      $('#user-email').textContent = user.email;
      refreshProducts();
      refreshOrders();
    }
  });
  $('#login-form').addEventListener('submit', onLogin);
  $('#logout-btn').addEventListener('click', () => fb.authMod.signOut(fb.auth));
  $('#save-btn').addEventListener('click', saveChanges);
  $('#add-form').addEventListener('submit', onAddProduct);
  $('#products-search').addEventListener('input', renderProducts);
  $('#orders-refresh').addEventListener('click', refreshOrders);
  document.querySelectorAll('.tab-btn').forEach((b) =>
    b.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((x) => x.classList.toggle('active', x === b));
      show($('#tab-products'), b.dataset.tab === 'products');
      show($('#tab-orders'), b.dataset.tab === 'orders');
    })
  );
}

async function onLogin(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  const err = $('#login-error');
  btn.disabled = true;
  err.textContent = '';
  try {
    await fb.authMod.signInWithEmailAndPassword(
      fb.auth,
      e.target.email.value.trim(),
      e.target.password.value
    );
  } catch (ex) {
    err.textContent = AUTH_ERRORS[ex.code] || 'حصل خطأ في تسجيل الدخول. جرب تاني.';
  } finally {
    btn.disabled = false;
  }
}

// ================== المنتجات ==================

async function refreshProducts() {
  catalog = await loadCatalog();
  dirty.clear();
  updateSaveBtn();
  renderProducts();
}

function markDirty(id, patch) {
  dirty.set(String(id), { ...(dirty.get(String(id)) || {}), ...patch });
  updateSaveBtn();
}

function updateSaveBtn() {
  const b = $('#save-btn');
  show(b, dirty.size > 0);
  b.textContent = `حفظ التعديلات (${dirty.size})`;
}

function rowHtml(p) {
  const isCustom = p.custom;
  const baseNote = !isCustom && p.basePrice !== p.price
    ? `<span class="base-price">الكتالوج: ${fmtPrice(p.basePrice)}</span>` : '';
  return `
  <tr data-id="${escapeHtml(String(p.id))}" class="${p.hidden ? 'is-hidden' : ''}">
    <td class="cell-photo">${p.photo ? `<img src="../${escapeHtml(p.photo)}" alt="" loading="lazy">` : '<span class="no-photo-sm">بدون صورة</span>'}</td>
    <td class="cell-title">
      <div class="t">${escapeHtml(p.title)}</div>
      <div class="m"><bdi>${escapeHtml(p.model)}</bdi>${isCustom ? ' · <b>مضاف يدوياً</b>' : ''}</div>
    </td>
    <td class="cell-price">
      <input type="number" min="0" step="1" class="price-input" value="${p.price ?? ''}" placeholder="${isCustom ? 'السعر' : p.basePrice}">
      ${baseNote}
    </td>
    <td class="cell-vis">
      <label class="switch">
        <input type="checkbox" class="vis-input" ${p.hidden ? '' : 'checked'}>
        <span>ظاهر</span>
      </label>
    </td>
    <td class="cell-del">${isCustom ? '<button type="button" class="btn btn-danger btn-sm del-btn">حذف</button>' : ''}</td>
  </tr>`;
}

function renderProducts() {
  const q = ($('#products-search').value || '').trim();
  const list = catalog.filter((p) => !q || p.title.includes(q) || p.model.toLowerCase().includes(q.toLowerCase()));
  $('#products-count').textContent = `${list.length} منتج (${catalog.filter((p) => p.hidden).length} مخفي)`;
  $('#products-tbody').innerHTML = list.map(rowHtml).join('');
}

function bindProductsTable() {
  $('#products-tbody').addEventListener('input', (e) => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    if (e.target.classList.contains('price-input')) {
      markDirty(tr.dataset.id, { price: e.target.value === '' ? null : Number(e.target.value) });
    }
  });
  $('#products-tbody').addEventListener('change', (e) => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    if (e.target.classList.contains('vis-input')) {
      markDirty(tr.dataset.id, { hidden: !e.target.checked });
      tr.classList.toggle('is-hidden', !e.target.checked);
      e.target.nextElementSibling.textContent = e.target.checked ? 'ظاهر' : 'مخفي';
    }
  });
  $('#products-tbody').addEventListener('click', async (e) => {
    const btn = e.target.closest('.del-btn');
    if (!btn) return;
    const tr = btn.closest('tr');
    const p = catalog.find((x) => String(x.id) === tr.dataset.id);
    if (!p || !confirm(`حذف "${p.title}" نهائياً؟`)) return;
    btn.disabled = true;
    try {
      await fb.fs.deleteDoc(fb.fs.doc(fb.db, 'customProducts', String(p.id).slice(2)));
      catalog = catalog.filter((x) => x !== p);
      renderProducts();
      toast('اتحذف المنتج');
    } catch (ex) {
      console.warn(ex);
      toast('مشكلة في الحذف، جرب تاني', false);
      btn.disabled = false;
    }
  });
}

async function saveChanges() {
  const btn = $('#save-btn');
  btn.disabled = true;
  try {
    for (const [id, patch] of dirty) {
      if (id.startsWith('c-')) {
        await fb.fs.setDoc(fb.fs.doc(fb.db, 'customProducts', id.slice(2)), patch, { merge: true });
      } else {
        await fb.fs.setDoc(fb.fs.doc(fb.db, 'overrides', id), patch, { merge: true });
      }
      const p = catalog.find((x) => String(x.id) === id);
      if (p) {
        if ('price' in patch) p.price = patch.price ?? p.basePrice;
        if ('hidden' in patch) p.hidden = patch.hidden;
      }
    }
    dirty.clear();
    updateSaveBtn();
    renderProducts();
    toast('اتحفظت التعديلات وظهرت على الموقع');
  } catch (ex) {
    console.warn(ex);
    toast('حصلت مشكلة في الحفظ، جرب تاني', false);
  } finally {
    btn.disabled = false;
  }
}

async function onAddProduct(e) {
  e.preventDefault();
  const f = e.target;
  const btn = f.querySelector('button[type="submit"]');
  btn.disabled = true;
  const doc = {
    title: f.title.value.trim(),
    brand: f.brand.value === '__other' ? f.brandOther.value.trim() : f.brand.value,
    cap: f.cap.value,
    typ: f.typ.value,
    temp: f.temp.value,
    model: f.model.value.trim(),
    color: f.color.value.trim(),
    feats: f.feats.value.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
    price: f.price.value ? Number(f.price.value) : null,
    photoURL: f.photoURL.value.trim(),
    hidden: false,
    createdAt: fb.fs.serverTimestamp(),
  };
  try {
    await fb.fs.addDoc(fb.fs.collection(fb.db, 'customProducts'), doc);
    f.reset();
    show($('#add-panel'), false);
    await refreshProducts();
    toast('اتضاف المنتج وهيظهر على الموقع');
  } catch (ex) {
    console.warn(ex);
    toast('حصلت مشكلة في الإضافة، جرب تاني', false);
  } finally {
    btn.disabled = false;
  }
}

// ================== الطلبات ==================

async function refreshOrders() {
  const box = $('#orders-list');
  box.innerHTML = '<p class="muted">جاري التحميل...</p>';
  try {
    const q = fb.fs.query(fb.fs.collection(fb.db, 'orders'), fb.fs.orderBy('createdAt', 'desc'), fb.fs.limit(100));
    const snap = await fb.fs.getDocs(q);
    if (snap.empty) {
      box.innerHTML = '<p class="muted">لسه مفيش طلبات.</p>';
      return;
    }
    box.innerHTML = snap.docs
      .map((doc) => {
        const o = doc.data();
        const when = o.createdAt?.toDate ? o.createdAt.toDate().toLocaleString('ar-EG') : '';
        return `
        <div class="order-card ${o.handled ? 'handled' : ''}" data-id="${doc.id}">
          <div class="order-head">
            <b>${escapeHtml(o.name || '')}</b>
            <a href="tel:${escapeHtml(o.phone || '')}" class="order-phone"><bdi>${escapeHtml(o.phone || '')}</bdi></a>
            <span class="order-when">${when}</span>
          </div>
          <div class="order-product">${escapeHtml(o.product || 'استشارة عامة')}</div>
          ${o.notes ? `<div class="order-notes">${escapeHtml(o.notes)}</div>` : ''}
          <label class="order-handled"><input type="checkbox" ${o.handled ? 'checked' : ''}> تم التعامل معاه</label>
        </div>`;
      })
      .join('');
  } catch (ex) {
    console.warn(ex);
    box.innerHTML = '<p class="muted">تعذر تحميل الطلبات. جرب تحديث.</p>';
  }
}

function bindOrders() {
  $('#orders-list').addEventListener('change', async (e) => {
    const card = e.target.closest('.order-card');
    if (!card || e.target.type !== 'checkbox') return;
    try {
      await fb.fs.updateDoc(fb.fs.doc(fb.db, 'orders', card.dataset.id), { handled: e.target.checked });
      card.classList.toggle('handled', e.target.checked);
    } catch (ex) {
      console.warn(ex);
      e.target.checked = !e.target.checked;
      toast('مشكلة في التحديث', false);
    }
  });
}

$('#add-toggle').addEventListener('click', () => show($('#add-panel'), $('#add-panel').hidden));
bindProductsTable();
bindOrders();
boot();
