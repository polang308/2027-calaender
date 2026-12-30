// 열 때마다 최신 파일을 먼저 받아 온다. 인터넷이 없거나 4초 넘게 걸리면 저장해 둔 파일로 연다
const C='y2027-1',CORE=['./','index.html','art.json','manifest.webmanifest','icon-180.png','icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'no-cache'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('y2027-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  const font=/^fonts\.(googleapis|gstatic)\.com$/.test(u.host);if(u.origin!==location.origin&&!font)return;
  if(u.pathname.endsWith('/version.json'))return;
  e.respondWith((async()=>{
    const c=await caches.open(C),key=font?e.request:u.origin+u.pathname,old=await c.match(key);
    if(old&&font)return old; // 글꼴은 바뀌지 않으므로 저장해 둔 것을 쓴다
    const net=fetch(font?e.request:new Request(u.href,{cache:'no-cache'})).then(async r=>{if(r.ok||r.type==='opaque')await c.put(key,r.clone());return r});
    if(!old)return net;
    e.waitUntil(net.catch(()=>{}));
    return Promise.race([net.then(r=>r.ok?r:old).catch(()=>old),new Promise(r=>setTimeout(()=>r(old),4000))]);
  })());
});

// 밤 알림. 언제 울릴지는 구글 앱스 스크립트가 정하고, 문구는 여기서 시각을 보고 고른다
const TEN=['오늘은 무슨 색이었어요?','한 조각 칠할 시간이에요','오늘 하루를 색 하나로 고른다면?','오늘의 색을 남겨 볼까요?','하루를 한 조각으로 접어 둘 시간이에요','오늘은 어떤 색이 어울려요?','오늘 조각은 어디에 칠해질까요?'];
self.addEventListener('push',e=>{
  const t=new Date(),h=t.getHours(),m=t.getMinutes(),late=h===23&&m>=25;
  const body=late?'오늘 조각이 아직 하얘요. 자정 전에 색 하나만 골라요!':h===22||h===23?TEN[Math.floor(t/864e5)%TEN.length]:'알림이 잘 켜졌어요. 밤 10시에 만나요!';
  e.waitUntil(self.registration.showNotification('2027 한 장',{body,icon:'icon-192.png',tag:'y2027',renotify:true,lang:'ko'}));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(a=>a[0]?a[0].focus():clients.openWindow('./')))});
