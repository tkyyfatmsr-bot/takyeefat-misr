// =====================================================
//  إعدادات الموقع — ده الملف الوحيد اللي هتحتاج تعدل فيه
//  الخطوات بالتفصيل موجودة في ملف README.md
// =====================================================

// 1) بيانات Firebase:
// من لوحة Firebase ← إعدادات المشروع ← تطبيق الويب ← انسخ القيم هنا
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA4teYl8f-ZWVtjUV2zV_339gxUK7-gNEU",
  authDomain: "takyeefat-misr.firebaseapp.com",
  projectId: "takyeefat-misr",
  storageBucket: "takyeefat-misr.firebasestorage.app",
  messagingSenderId: "1030186171745",
  appId: "1:1030186171745:web:98633b077cf818b591d920",
};

// 2) الإيميل اللي هتوصلك عليه الطلبات
const OWNER_EMAIL = "tkyyfatmsr@gmail.com";

// 3) طريقة وصول الطلبات على إيميلك:
//    "trigger-email" = إضافة Firebase الرسمية Trigger Email
//                      (محتاجة ترقية المشروع لخطة Blaze - التفاصيل في README)
//    "emailjs"       = خدمة EmailJS (خطة مجانية 200 إيميل في الشهر)
//    "none"          = الطلبات بتتسجل في لوحة التحكم بس، من غير إيميل
const ORDER_EMAIL_METHOD = "none";

// 4) لو اخترت "emailjs" املا البيانات دي من حسابك على emailjs.com
const EMAILJS = {
  publicKey: "",
  serviceId: "",
  templateId: "",
};

export { FIREBASE_CONFIG, OWNER_EMAIL, ORDER_EMAIL_METHOD, EMAILJS };
