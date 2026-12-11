/* 떠 있는 투두 — 오프라인 껍데기.
   앱이 HTML 한 장이라 캐시 전략도 한 장짜리로 끝난다.

   SHELL 은 빌드마다 이름이 바뀐다(6da1db75e5). 그래서 새 빌드가 올라오면
   헌 캐시를 통째로 버리고 새로 담는다 — 반쯤 낡은 파일이 섞이는 일이 없다.
   새 워커는 스스로 자리를 빼앗지 않는다. 사람이 '새로고침' 을 눌러야 바뀐다. */
var V = "6da1db75e5";
var SHELL = "ttw-shell-" + V;   /* 앱 본체. 빌드마다 새로 */
var RUN = "ttw-run-1";          /* 글꼴 등 바깥 것. 빌드와 무관 */

var FILES = [
  "./", "./index.html", "./app.webmanifest", "./pwa.js",
  "./icons/icon-32.png", "./icons/icon-180.png",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png"
];

self.addEventListener("install", function(e){
  e.waitUntil(caches.open(SHELL).then(function(c){
    /* 하나가 404 여도 설치 전체가 깨지지 않게 따로따로 담는다 */
    return Promise.all(FILES.map(function(f){
      return c.add(new Request(f, {cache: "reload"})).catch(function(){});
    }));
  }));
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(ks){
      return Promise.all(ks.map(function(k){
        if(k !== SHELL && k !== RUN) return caches.delete(k);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("message", function(e){
  if(e.data && e.data.type === "skip-waiting") self.skipWaiting();
});

function fromShell(path){
  return caches.open(SHELL).then(function(c){ return c.match(path); });
}

self.addEventListener("fetch", function(e){
  var req = e.request;
  if(req.method !== "GET") return;
  var url;
  try{ url = new URL(req.url); }catch(_){ return; }

  /* 창을 여는 요청은 쿼리(?go=brief)가 붙어도 늘 같은 한 장이다 */
  if(req.mode === "navigate"){
    e.respondWith(
      fromShell("./index.html")
        .then(function(hit){ return hit || fetch(req); })
        .catch(function(){ return fetch(req); })
    );
    return;
  }

  /* 내 파일 — 캐시 먼저, 없으면 받아서 담는다 */
  if(url.origin === location.origin){
    e.respondWith(
      caches.match(req).then(function(hit){
        if(hit) return hit;
        return fetch(req).then(function(res){
          if(res && res.ok && res.type === "basic"){
            var copy = res.clone();
            caches.open(RUN).then(function(c){ c.put(req, copy); });
          }
          return res;
        });
      })
    );
    return;
  }

  /* 바깥 것(글꼴) — 있는 것을 바로 주고, 뒤에서 조용히 갱신한다 */
  if(/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
    e.respondWith(
      caches.open(RUN).then(function(c){
        return c.match(req).then(function(hit){
          var net = fetch(req).then(function(res){
            if(res && (res.ok || res.type === "opaque")) c.put(req, res.clone());
            return res;
          }).catch(function(){ return hit; });
          return hit || net;
        });
      })
    );
  }
});
