// مؤشرات (daghti) - Service Worker
// ارفع رقم الكاش مع كل تحديث، ومعه APP_BUILD في index.html (نفس الرقم)
const CACHE_NAME = 'daghti-v18';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];
// مكتبة عرض ملفات PDF (نسخة ثابتة 6.5.438). تُنقل من الكاش السابق بدل تنزيلها مع كل تحديث.
// إذا تغيّرت نسختها يتغيّر اسم المجلد هنا وفي index.html
// ملفات wasm للأوراق الممسوحة ضوئياً (صور داخل PDF)
const LIBS = ['pdf.min.mjs', 'pdf.worker.min.mjs', 'jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm'].map((f) => './pdfjs/' + f);
const addLib = (c, u) => caches.match(u).then((hit) => hit ? c.put(u, hit) : c.add(new Request(u, { cache: 'no-cache' })));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => 
    c.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' })))
      // تعذّر تنزيل المكتبة لا يوقف التحديث، وتُحفظ عند أول استخدام
      .then(() => Promise.all(LIBS.map((u) => addLib(c, u).catch(() => {}))))
  ).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('daghti-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // لا نتدخل في طلبات Gemini
  if (url.searchParams.has('u')) return; // فحص الإصدار الجديد يذهب للشبكة دائماً

  // الصفحة: الشبكة أولاً ثم الكاش (حتى تصل التحديثات بسرعة)
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req.url, { cache: 'no-cache' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // باقي الملفات: الكاش أولاً
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
