// وظائف مشتركة: الاتصال بـ Firebase، دمج الكتالوج مع تعديلات لوحة التحكم، إرسال الطلبات
import { PRODUCTS } from './data.js';
import { FIREBASE_CONFIG, OWNER_EMAIL, ORDER_EMAIL_METHOD, EMAILJS } from './config.js';

const FB_VERSION = '10.12.2';
const WA_NUMBER = '201129656466';

let _fb = null;

export function isConfigured() {
  return !!FIREBASE_CONFIG.apiKey && !String(FIREBASE_CONFIG.apiKey).includes('PASTE');
}

export async function initFirebase() {
  if (_fb !== null) return _fb;
  if (!isConfigured()) { _fb = false; return _fb; }
  try {
    const [appMod, fsMod, authMod] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-firestore.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-auth.js`),
    ]);
    const app = appMod.initializeApp(FIREBASE_CONFIG);
    _fb = { fs: fsMod, authMod, db: fsMod.getFirestore(app), auth: authMod.getAuth(app) };
  } catch (e) {
    console.warn('تعذر الاتصال بـ Firebase', e);
    _fb = false;
  }
  return _fb;
}

export function fmtPrice(n) {
  if (n === null || n === undefined || n === '' || isNaN(Number(n))) return 'السعر عند الطلب';
  return Number(n).toLocaleString('en-US') + ' ج.م';
}

function normCustom(docId, d) {
  return {
    id: 'c-' + docId,
    custom: true,
    brand: d.brand || '',
    cap: String(d.cap ?? ''),
    typ: d.typ || 'اسبليت',
    temp: d.temp || '',
    title: d.title || '',
    model: d.model || '',
    color: d.color || '',
    feats: Array.isArray(d.feats)
      ? d.feats
      : String(d.feats || '').split(/[،,]/).map((s) => s.trim()).filter(Boolean),
    price: d.price ?? null,
    basePrice: null,
    photo: d.photoURL || '',
    hidden: !!d.hidden,
  };
}

// يرجع الكتالوج كامل: الأساسي + تعديلات الأسعار والإخفاء + المنتجات المضافة من لوحة التحكم
export async function loadCatalog() {
  const base = PRODUCTS.map((p) => ({ ...p, custom: false, hidden: false, basePrice: p.price }));
  const fb = await initFirebase();
  if (!fb) return base;
  try {
    const [ovSnap, cuSnap] = await Promise.all([
      fb.fs.getDocs(fb.fs.collection(fb.db, 'overrides')),
      fb.fs.getDocs(fb.fs.collection(fb.db, 'customProducts')),
    ]);
    const ov = {};
    ovSnap.forEach((doc) => { ov[doc.id] = doc.data(); });
    const merged = base.map((p) => {
      const o = ov[String(p.id)];
      if (!o) return p;
      return {
        ...p,
        price: o.price !== undefined && o.price !== null && o.price !== '' ? Number(o.price) : p.price,
        hidden: !!o.hidden,
      };
    });
    cuSnap.forEach((doc) => merged.push(normCustom(doc.id, doc.data())));
    return merged;
  } catch (e) {
    console.warn('تعذر تحميل التعديلات، هنعرض الكتالوج الأساسي', e);
    return base;
  }
}

export function visibleProducts(list) {
  return list.filter((p) => !p.hidden);
}

export function whatsappLink(product) {
  const text = product
    ? `السلام عليكم، عايز أستفسر عن: ${product.title} - السعر المعروض ${fmtPrice(product.price)}`
    : 'السلام عليكم، عايز أستفسر عن التكييفات المتاحة والأسعار.';
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function photoSrc(p) {
  return p.photo || '';
}

// ================== فورم الطلب ==================

export async function submitOrder({ name, phone, productLabel, notes }) {
  const fb = await initFirebase();
  if (!fb) throw new Error('not-configured');
  const order = {
    name,
    phone,
    product: productLabel || '',
    notes: notes || '',
    handled: false,
    createdAt: fb.fs.serverTimestamp(),
  };
  const ref = await fb.fs.addDoc(fb.fs.collection(fb.db, 'orders'), order);

  // إشعار على الإيميل (حسب الطريقة المختارة في config.js)
  try {
    if (ORDER_EMAIL_METHOD === 'trigger-email' && OWNER_EMAIL && !OWNER_EMAIL.includes('PASTE')) {
      const body =
        `طلب جديد من موقع تكييفات مصر\n\n` +
        `الاسم: ${name}\n` +
        `الموبايل: ${phone}\n` +
        `المنتج: ${productLabel || '-'}\n` +
        `ملاحظات: ${notes || '-'}\n`;
      await fb.fs.addDoc(fb.fs.collection(fb.db, 'mail'), {
        to: OWNER_EMAIL,
        message: { subject: `طلب جديد من الموقع: ${name} - ${phone}`, text: body },
      });
    } else if (ORDER_EMAIL_METHOD === 'emailjs' && EMAILJS.publicKey) {
      await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: EMAILJS.serviceId,
          template_id: EMAILJS.templateId,
          user_id: EMAILJS.publicKey,
          template_params: { to_email: OWNER_EMAIL, name, phone, product: productLabel || '-', notes: notes || '-' },
        }),
      });
    }
  } catch (e) {
    console.warn('الطلب اتسجل لكن إشعار الإيميل فشل', e);
  }
  return ref.id;
}

// يبني فورم الطلب ويربطه بإرسال Firestore — مستخدم في الصفحة الرئيسية وصفحة المنتج
export function mountOrderForm(root, products, preselectedId) {
  const fbReady = isConfigured();
  const visible = visibleProducts(products);

  if (!fbReady) {
    root.innerHTML = `
      <div class="order-fallback">
        <p>فورم الطلب المباشر بيشتغل بعد ضبط إعدادات Firebase. دلوقتي اطلب مباشرة على واتساب:</p>
        <a class="btn btn-wa btn-lg" href="${whatsappLink(null)}" target="_blank" rel="noopener">اطلب على واتساب</a>
      </div>`;
    return;
  }

  const options = visible
    .map((p) => `<option value="${escapeHtml(p.title)}" ${String(p.id) === String(preselectedId) ? 'selected' : ''}>${escapeHtml(p.title)} - ${fmtPrice(p.price)}</option>`)
    .join('');

  root.innerHTML = `
    <form id="order-form" class="order-form">
      <div class="form-row">
        <label>الاسم
          <input type="text" name="name" required placeholder="اسمك الكريم" autocomplete="name">
        </label>
        <label>رقم الموبايل
          <input type="tel" name="phone" required placeholder="01xxxxxxxxx" autocomplete="tel" inputmode="tel" pattern="[0-9+ ]{8,15}">
        </label>
      </div>
      <label>المنتج المطلوب
        <select name="product">
          <option value="">مش متأكد / عايز استشارة</option>
          ${options}
        </select>
      </label>
      <label>ملاحظات (اختياري)
        <textarea name="notes" rows="3" placeholder="منطقتك، عدد الأجهزة، أي تفاصيل تانية"></textarea>
      </label>
      <button type="submit" class="btn btn-primary btn-lg">إرسال الطلب</button>
      <p class="form-msg" role="status"></p>
      <p class="form-note">بعد إرسال الطلب هنكلمك نأكد السعر النهائي وتفاصيل التوصيل والتركيب قبل أي التزام.</p>
    </form>`;

  const form = root.querySelector('#order-form');
  const msg = form.querySelector('.form-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    msg.textContent = 'جاري إرسال الطلب...';
    msg.className = 'form-msg';
    const data = new FormData(form);
    try {
      await submitOrder({
        name: String(data.get('name') || '').trim(),
        phone: String(data.get('phone') || '').trim(),
        productLabel: String(data.get('product') || ''),
        notes: String(data.get('notes') || '').trim(),
      });
      form.reset();
      msg.textContent = 'وصلنا طلبك بنجاح. هنكلمك قريب على الرقم اللي سجلته.';
      msg.classList.add('ok');
    } catch (err) {
      console.warn(err);
      msg.textContent = 'حصلت مشكلة في الإرسال. جرب تاني أو اطلب مباشرة على واتساب.';
      msg.classList.add('err');
    } finally {
      btn.disabled = false;
    }
  });
}

export function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export { PRODUCTS, WA_NUMBER };
