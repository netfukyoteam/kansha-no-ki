// 感謝の木：ホーム画面アプリ（PWA）用のサービスワーカー
// ・ページ本体（index.html）は「まずネットから最新を取り、つながらない時だけ保存版」
// ・木の背景画像も「まずネットに確認（変わっていなければ短い返事だけ）、つながらない時だけ保存版」
// ・ほかの画像は「保存版をすぐ表示し、裏で最新に更新」
// ・ブラウザに残った古いファイルを使わないよう、ネットへは cache:"no-cache"（毎回サーバーに確認）で取りに行く
// ・投稿の送受信（Google Apps Script）には一切触れない
const VERSION = "kansha-v24";
const CORE = ["./", "./index.html", "./manifest.webmanifest",
  "./images/stage1.jpg?v=20261230", "./images/stage2.jpg?v=20261230b", "./images/stage3.jpg?v=20261230", "./images/stage4.jpg?v=20261230", "./images/stage5.jpg?v=20261230c",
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
  const fresh = () => fetch(req, {cache:"no-cache"}).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(s => s.put(req, c)); } return r; });
  if (req.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/")) {
    e.respondWith(fresh().catch(() => caches.match(req).then(r => r || caches.match("./index.html"))));
    return;
  }
  if (/\/images\/stage\d\.jpg$/.test(url.pathname)) {   // 木の背景：差し替えたらすぐ新しい絵に
    e.respondWith(fresh().catch(() => caches.match(req)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fresh().catch(() => hit);
    return hit || net;
  }));
});
