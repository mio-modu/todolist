/* 설치·갱신·오프라인 껍데기.
   앱 본문(index.html)은 건드리지 않는다. 여기서 하는 일은 넷뿐이다.
   1) 서비스 워커를 달아 오프라인으로 돌게 한다
   2) '앱으로 설치' 단추를 띄운다 (iOS 는 안내만)
   3) 새 버전이 받아졌으면 '새로고침' 단추를 띄운다
   4) 처음 켠 사람에게 저장 위치를 한 번 알려 준다 */
(function(){
  "use strict";
  var K = {ios:"ttw.pwa.ioshint", first:"ttw.pwa.hello"};
  var ls = {
    get:function(k){ try{ return localStorage.getItem(k); }catch(_){ return null; } },
    set:function(k,v){ try{ localStorage.setItem(k,v); }catch(_){} }
  };
  var standalone = matchMedia("(display-mode: standalone)").matches
                || matchMedia("(display-mode: minimal-ui)").matches
                || navigator.standalone === true;

  /* ── 작은 띠 하나. 한 번에 하나만 뜬다 ── */
  var box = null;
  function chip(text, actionLabel, onGo){
    close();
    box = document.createElement("div");
    box.id = "pwabar";
    box.setAttribute("role", "status");
    var t = document.createElement("span");
    t.className = "pwabar-t";
    t.textContent = text;
    box.appendChild(t);
    if(actionLabel){
      var go = document.createElement("button");
      go.type = "button";
      go.className = "pwabar-go";
      go.textContent = actionLabel;
      go.addEventListener("click", function(){ try{ onGo(); }catch(_){ close(); } });
      box.appendChild(go);
    }
    var x = document.createElement("button");
    x.type = "button";
    x.className = "pwabar-x";
    x.setAttribute("aria-label", "닫기");
    x.textContent = "✕";
    x.addEventListener("click", close);
    box.appendChild(x);
    document.body.appendChild(box);
    return box;
  }
  function close(){ if(box && box.parentNode) box.parentNode.removeChild(box); box = null; }

  var css = document.createElement("style");
  css.textContent = [
    "#pwabar{position:fixed;left:50%;transform:translateX(-50%);",
    "bottom:calc(env(safe-area-inset-bottom,0px) + 34px);z-index:9999;",
    "display:flex;align-items:center;gap:10px;max-width:min(440px,calc(100vw - 24px));",
    "padding:10px 10px 10px 15px;border-radius:13px;",
    "background:#161d29;border:1px solid #2f3a4c;box-shadow:0 10px 30px -12px rgba(0,0,0,.7);",
    "font:500 13.5px/1.45 'IBM Plex Sans KR',system-ui,sans-serif;color:#d7dde7}",
    "#pwabar .pwabar-t{flex:1 1 auto;min-width:0}",
    "#pwabar button{flex:none;font:inherit;cursor:pointer;border-radius:8px;background:transparent}",
    "#pwabar .pwabar-go{padding:6px 12px;border:1px solid #ffb454;color:#ffb454;font-weight:600;min-height:34px}",
    "#pwabar .pwabar-go:hover{background:rgba(255,180,84,.12)}",
    "#pwabar .pwabar-x{padding:6px 8px;border:0;color:#7d8798;font-size:14px;min-height:34px}",
    "#pwabar .pwabar-x:hover{color:#d7dde7}",
    "@media (max-width:420px){#pwabar{bottom:calc(env(safe-area-inset-bottom,0px) + 30px);",
    "left:12px;right:12px;transform:none;max-width:none}",
    "#pwabar .pwabar-go,#pwabar .pwabar-x{min-height:40px}}"
  ].join("");
  document.head.appendChild(css);

  /* ── 1. 서비스 워커 ── */
  var reg = null;
  function offerUpdate(worker){
    chip("새 버전이 준비됐습니다.", "새로고침", function(){
      close();
      try{ worker.postMessage({type:"skip-waiting"}); }catch(_){ location.reload(); }
    });
  }
  if("serviceWorker" in navigator){
    addEventListener("load", function(){
      navigator.serviceWorker.register("sw.js").then(function(r){
        reg = r;
        if(r.waiting && navigator.serviceWorker.controller) offerUpdate(r.waiting);
        r.addEventListener("updatefound", function(){
          var w = r.installing;
          if(!w) return;
          w.addEventListener("statechange", function(){
            /* controller 가 있어야 '갱신'이다. 없으면 첫 설치다 */
            if(w.state === "installed" && navigator.serviceWorker.controller) offerUpdate(w);
          });
        });
      }).catch(function(){ /* http 나 비지원 브라우저. 앱은 그대로 돈다 */ });
      /* 첫 설치 때도 controllerchange 가 뜬다. 그때 새로고침하면
         켜자마자 화면이 한 번 깜빡인다 — 갱신일 때만 다시 그린다. */
      var had = !!navigator.serviceWorker.controller, reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", function(){
        if(!had || reloaded) return; reloaded = true; location.reload();
      });
    });
  }

  /* 저장소를 지우지 말아 달라고 부탁한다. 할 일 목록이 캐시 청소에 날아가면 안 된다 */
  try{
    if(navigator.storage && navigator.storage.persist && navigator.storage.persisted){
      navigator.storage.persisted().then(function(ok){ if(!ok) navigator.storage.persist(); });
    }
  }catch(_){}

  /* ── 2. 설치 ── */
  var prompt = null;
  addEventListener("beforeinstallprompt", function(e){
    e.preventDefault();
    prompt = e;
    if(standalone) return;
    chip("홈 화면에 앱으로 둘 수 있습니다.", "설치", function(){
      close();
      prompt.prompt();
      prompt.userChoice.then(function(){ prompt = null; });
    });
  });
  addEventListener("appinstalled", function(){ prompt = null; close(); });

  /* iOS 사파리에는 설치 단추가 없다. 길만 알려 준다 */
  var iOS = /iP(hone|ad|od)/.test(navigator.platform || "")
         || (navigator.userAgent.indexOf("Mac") > -1 && "ontouchend" in document);
  if(iOS && !standalone && !ls.get(K.ios)){
    setTimeout(function(){
      if(box) return;
      ls.set(K.ios, "1");
      chip("공유 → ‘홈 화면에 추가’ 를 누르면 앱이 됩니다.", null, null);
    }, 2600);
  }

  /* ── 3. 처음 켠 사람에게 ── */
  if(!ls.get(K.first)){
    ls.set(K.first, "1");
    var empty = true;
    try{
      var raw = localStorage.getItem("ttw.tasks.v1");
      empty = !raw || raw === "{}" || Object.keys(JSON.parse(raw)).length === 0;
    }catch(_){}
    if(empty) setTimeout(function(){
      if(box) return;
      chip("이 앱은 이 기기에 저장합니다. 쓰던 목록은 톱니바퀴 → ‘백업 파일에서 되살리기’ 로 가져오세요.", null, null);
    }, 1400);
  }

  /* ── 4. 바로가기 (?go=brief / ?go=add) ── */
  try{
    var go = new URLSearchParams(location.search).get("go");
    if(go === "brief" || go === "add"){
      setTimeout(function(){
        document.dispatchEvent(new KeyboardEvent("keydown", {
          key: go === "brief" ? "b" : "k", metaKey: true, bubbles: true, cancelable: true
        }));
      }, 700);
      history.replaceState(null, "", location.pathname);
    }
  }catch(_){}
})();
