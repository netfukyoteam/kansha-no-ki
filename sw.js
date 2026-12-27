// 感謝の木：ホーム画面アプリ（PWA）用のサービスワーカー
// ・ページ本体（index.html）は「まずネットから最新を取り、つながらない時だけ保存版」
// ・画像は「保存版をすぐ表示し、裏で最新に更新」
// ・投稿の送受信（Google Apps Script）には一切触れない
const VERSION = "kansha-v12";
const CORE = ["./", "./index.html", "./manifest.webmanifest",
  "./images/stage1.jpg?v=20261227", "./images/stage2.jpg?v=20261227", "./images/stage3.jpg?v=20261227", "./images/stage4.jpg?v=20261227", "./images/stage5.jpg?v=20261227b",
  "./images/chars/logo.png", "./images/icons/icon-192.png"];

// 入れ直すときは cache:"reload" で、ブラウザに残った古い画像を使わず必ずサーバーから取り直す
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(CORE.map(u => c.add(new Request(u, {cache:"reload"})).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;   // 外部（投稿の送受信など）は素通し
  if (req.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/")) {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSION).then(s => s.put(req, c)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match("./index.html"))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(s => s.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
