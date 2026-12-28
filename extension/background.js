"use strict";
const requests = new Map(), cache = new Map();
let blockedUntil = 0;
function mapsSender(sender) {
  try {const u=new URL(sender.url);return sender.id===chrome.runtime.id && Number.isInteger(sender.tab?.id) && sender.frameId===0 && /^www\.google\.(com|co\.jp)$/.test(u.hostname) && u.protocol==="https:" && /^\/maps(?:\/|$)/.test(u.pathname);}catch{return false;}
}
function validQuery(message) {
  return typeof message.id==="string" && /^[\w-]{1,80}$/.test(message.id) && typeof message.lat==="number" && Number.isFinite(message.lat) && Math.abs(message.lat)<=90
    && typeof message.lon==="number" && Number.isFinite(message.lon) && Math.abs(message.lon)<=180
    && typeof message.route==="string" && (!message.route || /^[a-z][a-z\d-]{0,39}$/.test(message.route));
}
function validPosition(message) {
  try { return typeof message.id === "string" && /^[\w-]{1,80}$/.test(message.id) && Boolean(StreetViewKP.positionUrl(message)); } catch { return false; }
}
if(typeof module==="object" && module.exports)module.exports={mapsSender,validQuery};
else chrome.runtime.onMessage.addListener((message,sender,sendResponse) => {
  if(!mapsSender(sender) || !["nearest","position","cancel"].includes(message?.type)) return;
  const tabKey=`${sender.tab.id}:${sender.frameId}`;
  if(message.type==="cancel") {
    const current=requests.get(tabKey);
    if(current?.id===message.id)current.controller.abort();
    sendResponse({ok:true});return;
  }
  const position = message.type === "position";
  if(!(position ? validPosition(message) : validQuery(message))) {sendResponse({status:400,responseText:"",responseHeaders:""});return;}
  void (async()=>{
    const now=Date.now();
    if(now<blockedUntil)return {status:429,responseText:"",responseHeaders:`Retry-After: ${Math.ceil((blockedUntil-now)/1000)}`};
    const key=position ? StreetViewKP.positionUrl(message) : StreetViewKP.coordinateKey(message,message.route);
    const cached=cache.get(key);
    if(cached && now-cached.time<StreetViewKP.CACHE_MS)return cached.response;
    requests.get(tabKey)?.controller.abort();
    const controller=new AbortController(), entry={id:message.id,controller};requests.set(tabKey,entry);
    const timer=setTimeout(()=>controller.abort(),15000);
    try {
      // URL is constructed here from validated numbers: no arbitrary URLs, cookies or auth headers.
      const r=await fetch(position ? key : StreetViewKP.nearestUrl(message,message.route),{credentials:"omit",cache:"no-store",redirect:"error",signal:controller.signal});
      const response={status:r.status,responseText:await r.text(),responseHeaders:`Retry-After: ${r.headers.get("Retry-After") || ""}`};
      if(r.status===200) {
        // Validate before caching. Never use a previous coordinate's result after errors.
        const data=JSON.parse(response.responseText);
        if (position) StreetViewKP.panoramaUrl(data.url); else StreetViewKP.resultView(data);
        cache.delete(key);cache.set(key,{time:Date.now(),response});
        if(cache.size>128)cache.delete(cache.keys().next().value);
      }
      blockedUntil=Math.max(blockedUntil,Date.now()+StreetViewKP.retryDelay(r.status,response.responseHeaders,Date.now()));
      return response;
    } finally {clearTimeout(timer);if(requests.get(tabKey)===entry)requests.delete(tabKey);}
  })().then(sendResponse).catch(()=>sendResponse({networkError:true}));
  return true;
});
