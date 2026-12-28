const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../highway-kp-streetview.user.js"), "utf8");
const {parseStreetViewUrl: parse, coordinateKey, nearestUrl, resultView, retryDelay} = require("../highway-kp-streetview.user.js");
test("Street View URL variants use the panorama coordinate, never a place pin or camera angle", () => {
  assert.deepEqual(parse("https://www.google.com/maps/@34.4429,134.8736,3a,75y,180h,90t/data=!1e1"), {lat:34.4429,lon:134.8736});
  assert.deepEqual(parse("https://www.google.co.jp/maps/place/Test/@35.1,139.2,27a,75y/data=!3m7!1e1!3m5!3d10!4d20"), {lat:35.1,lon:139.2});
  assert.deepEqual(parse("https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-35.1%2C139.2&heading=180"), {lat:-35.1,lon:139.2});
  assert.deepEqual(parse("https://www.google.com/maps/@35.2,139.3,3a,70y?map_action=pano&viewpoint=10,20"), {lat:35.2,lon:139.3});
  for (const url of ["garbage","https://www.google.com/maps/@35,139,15z", "https://www.google.com/maps/@35,139,100a,35y", "https://www.google.com/maps/@?map_action=pano&pano=unknown", "https://www.google.com/maps/@91,139,3a,75y", "https://evil.test/maps/@35,139,3a,75y"]) assert.equal(parse(url), null, url);
});
test("camera rotation shares a cache key, and no heading or Google URL is sent to the API", () => {
  const a=parse("https://www.google.com/maps/@35,139,3a,75y,10h,90t");
  const b=parse("https://www.google.com/maps/@35,139,3a,75y,250h,80t");
  assert.equal(coordinateKey(a),coordinateKey(b));
  const url=new URL(nearestUrl(a,"c3"));
  assert.deepEqual([...url.searchParams.keys()],["lat","lon","route"]);
  assert.equal(url.hostname,"highway-kp-viewer.pages.dev");
});
test("local KP is displayed, off-road values hidden, malformed responses rejected", () => {
  const data={route:"e6",section:"sendai-tobu",direction:"down",directionLabel:"外回り",kp:320,localKp:20.123456,distanceM:8,ambiguous:true};
  const view=resultView(data);assert.equal(view.kp,"20.123");assert.equal(view.direction,"外回り");assert.equal(view.ambiguous,true);
  assert.equal(resultView({...data,distanceM:101}).outside,true);
  assert.equal(resultView({...data,localKp:0}).kp,"0");
  assert.throws(()=>resultView({...data,localKp:-1}));assert.throws(()=>resultView({route:"e6",kp:20}));
});
test("rate-limit waits respect both server Retry-After and minimum waits", () => {
  assert.equal(retryDelay(429,"Retry-After: 120\r\n",0),120000);
  assert.equal(retryDelay(503,"retry-after: 1",0),30000);
  assert.equal(retryDelay(429,"",0),60000);
  assert.equal(retryDelay(429,"Retry-After: Thu, 01 Jan 1970 00:02:00 GMT",0),120000);
  assert.equal(retryDelay(422,"",0),0);
});

function harness(extensionPresent = false) {
  let now=100000,tick,requests=[],saved;
  const elements=new Map(),menus=[];
  const element=()=>({style:{setProperty(){}},setPointerCapture(){},textContent:"",hidden:false,disabled:false,value:"",focus(){},select(){},classList:{toggle(){},add(){}},setAttribute(){},addEventListener(type,cb){this[type]=cb;},append(){}});
  const root={set innerHTML(value){},getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);}};
  const host=element();host.dataset={};host.offsetWidth=260;host.offsetHeight=160;host.getBoundingClientRect=()=>({left:100,top:100,width:260,height:160});host.remove=()=>{host.removed=true;};host.attachShadow=()=>root;
  const doc={hidden:false,documentElement:{append(){},hasAttribute(){return extensionPresent;}},createElement:()=>host,addEventListener(type,cb){this[type]=cb;}};
  const location={assign(url){this.href=url;},href:"https://www.google.com/maps/@35,139,3a,75y,10h,90t"};
  const context={URL,URLSearchParams,console,document:doc,location,Date:{now:()=>now,parse:Date.parse},window:{innerWidth:800,innerHeight:600,addEventListener(){},removeEventListener(){}},
    GM_getValue:()=>({}),GM_setValue(_key,value){saved=value;},GM_registerMenuCommand(_name,cb){menus.push(cb);},setInterval(cb){tick=cb;return 1;},clearInterval(){tick=()=>{};},
    GM_xmlhttpRequest(options){const request={options,aborted:false,abort(){this.aborted=true;options.onabort();}};requests.push(request);return request;}};
  vm.runInNewContext(source,context);
  return {elements,menus,get saved(){return saved;},doc,location,requests,host,advance(ms){now+=ms;tick?.();},tick:()=>tick?.(),reply(i,data,status=200,headers=""){requests[i].options.onload({status,responseText:JSON.stringify(data),responseHeaders:headers});}};
}
const response={route:"e28",direction:"down",kp:44.4,localKp:44.4,distanceM:5};
test("runtime waits, avoids idle/rotation calls and discards stale responses during movement", () => {
  const h=harness();assert.equal(h.requests.length,0);h.advance(901);assert.equal(h.requests.length,1);
  h.location.href="https://www.google.com/maps/@35.1,139.1,3a,75y";h.tick();assert.equal(h.requests[0].aborted,true);
  h.reply(0,response);assert.equal(h.elements.get("kp").textContent,"--");
  h.advance(3000);assert.equal(h.requests.length,2);h.reply(1,response);assert.equal(h.elements.get("kp").textContent,"44.4");
  h.location.href="https://www.google.com/maps/@35.1,139.1,3a,75y,250h,80t";
  h.advance(60000);assert.equal(h.requests.length,2);
});
test("runtime stops in hidden tabs, paused state and normal maps; rate limits delay retries", () => {
  const h=harness();h.advance(901);h.reply(0,{},429,"Retry-After: 120");
  h.advance(5000);assert.equal(h.requests.length,1);
  h.advance(120000);assert.equal(h.requests.length,2);h.reply(1,response);
  h.menus[0]();h.location.href="https://www.google.com/maps/@35.2,139.2,3a,75y";h.advance(5000);assert.equal(h.requests.length,2);
  h.menus[0]();h.doc.hidden=true;h.doc.visibilitychange();h.advance(5000);assert.equal(h.requests.length,2);
  h.doc.hidden=false;h.doc.visibilitychange();h.advance(1000);assert.equal(h.requests.length,3);
  h.location.href="https://www.google.com/maps/@35.2,139.2,15z";h.tick();assert.equal(h.requests[2].aborted,true);
  h.reply(2,response);assert.equal(h.elements.get("kp").textContent,"--");
});

test("extension wins in either load order; userscript stops display, monitoring and in-flight API", () => {
  const before=harness(true);before.advance(10000);assert.equal(before.requests.length,0);
  const after=harness();after.advance(1000);assert.equal(after.requests.length,1);
  after.doc["streetview-kp-extension-ready"]();assert.equal(after.requests[0].aborted,true);assert.equal(after.host.removed,true);
  after.reply(0,response);after.advance(60000);assert.equal(after.requests.length,1);
});

test("overlay switches among three sizes and keeps the outside label visible in compact mode", () => {
  const h=harness(), el=id=>h.elements.get(id);
  assert.equal(el("body").hidden,true);
  el("collapse").onclick();
  assert.equal(el("panel").hidden,true);
  assert.equal(el("expand").hidden,false);
  el("expand").onclick();
  el("details").onclick();
  assert.equal(el("body").hidden,false);
  el("details").onclick();
  assert.equal(el("body").hidden,true);
  h.advance(901);
  h.reply(0,response);
  assert.deepEqual(["title","direction","kp"].map(id=>el(id).textContent),["E28","下り","44.4"]);
  el("details").onclick();
  assert.equal(el("detail-title").hidden,false);
  assert.equal(el("compact-reading").hidden,true);
  assert.equal(el("detail-kp").textContent,"44.4");
  el("details").onclick();
  h.location.href="https://www.google.com/maps/@35.2,139.2,3a,75y";
  h.tick();h.advance(5000);h.reply(1,{},422);
  assert.equal(el("title").textContent,"登録路線外");
  assert.equal(el("kp").hidden,true);
  assert.equal(el("viewer").hidden,true);
});

test("overlay drag keeps the icon collapsed and saves detailed panel geometry", () => {
  const h=harness(), el=id=>h.elements.get(id);
  const pointer=(x,y)=>({clientX:x,clientY:y,isPrimary:true,button:0,pointerId:1,target:{closest:()=>null},stopPropagation(){}});
  el("collapse").onclick();
  el("expand").pointerdown(pointer(100,100));
  el("expand").pointermove(pointer(140,150));
  el("expand").pointerup(pointer(140,150));
  el("expand").onclick({detail:1});
  assert.equal(el("panel").hidden,true);
  assert.equal(h.host.style.left,"140px");
  assert.equal(h.host.style.top,"150px");
  el("expand").pointerdown(pointer(140,150));
  el("expand").pointerup(pointer(140,150));
  el("expand").onclick({detail:1});
  assert.equal(el("panel").hidden,false);
  el("details").onclick();
  el("resize").pointerdown({...pointer(100,260),target:{closest:()=>el("resize")}});
  el("resize").pointermove(pointer(40,300));
  el("resize").pointerup(pointer(40,300));
  assert.ok(h.saved.scale > 1.2 && h.saved.scale < 1.3);
  assert.equal(el("panel").style.zoom,String(h.saved.scale));
  el("details").onclick();
  assert.equal(el("panel").style.zoom,"");
  el("details").onclick();
  assert.equal(el("panel").style.zoom,String(h.saved.scale));
});

test("position editor supports road-specific direction names and preserves the local section", () => {
  const h=harness(), el=id=>h.elements.get(id);
  h.advance(901);
  h.reply(0,{...response,route:"c4",section:"keno-east",direction:"down",directionLabel:"外回り"});
  el("direction").click({currentTarget:{id:"direction"}});
  assert.equal(el("jump-up").textContent,"内回り");
  assert.equal(el("jump-down").textContent,"外回り");
  el("jump-kp").value="44.45";
  el("kp-up").onclick();
  assert.equal(el("jump-kp").value,"44.50");
  el("kp-down").onclick();
  assert.equal(el("jump-kp").value,"44.40");
  el("jump-kp").keydown({key:"ArrowUp",shiftKey:true,preventDefault(){},stopPropagation(){}});
  assert.equal(el("jump-kp").value,"45.40");
  const wheel=(deltaY,timeStamp)=>el("kp-slot").wheel({deltaY,deltaX:0,timeStamp,cancelable:true,preventDefault(){},stopPropagation(){}});
  el("jump-kp").value="44.45";
  wheel(-26,1); assert.equal(el("jump-kp").value,"44.45");
  wheel(-26,2); assert.equal(el("jump-kp").value,"44.50");
  wheel(100,3); assert.equal(el("jump-kp").value,"44.40");
  el("kp-slot").wheel({deltaX:-120,deltaY:0,shiftKey:true,timeStamp:4,cancelable:true,preventDefault(){},stopPropagation(){}});
  assert.equal(el("jump-kp").value,"45.40");
  el("kp-down").onclick({shiftKey:true});
  assert.equal(el("jump-kp").value,"44.40");
  el("jump-direction").wheel({deltaX:0,deltaY:120,timeStamp:5,cancelable:true,preventDefault(){},stopPropagation(){}});
  assert.equal(el("jump-direction").value,"up");
  assert.equal(h.requests.length,1);
  el("jump-kp").value="44.4";
  el("jump-direction").value="up";
  el("jump-form").submit({preventDefault(){}});
  const url=new URL(h.requests[1].options.url);
  assert.equal(url.pathname,"/api/position");
  assert.equal(url.searchParams.get("kp"),"44.4");
  assert.equal(url.searchParams.get("direction"),"up");
  assert.equal(url.searchParams.get("section"),"keno-east");
  h.reply(1,{url:"https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=35,139"});
  assert.match(h.location.href,/map_action=pano/);
  const east=harness();
  east.advance(901);east.reply(0,{...response,route:"e50",directionLabel:"東行"});
  east.elements.get("kp").click({currentTarget:{id:"kp"}});
  assert.equal(east.elements.get("jump-up").textContent,"西行");
});
