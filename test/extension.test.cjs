const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const root=require("node:path").resolve(__dirname,"..");
const source=fs.readFileSync(root+"/extension/service-worker.js","utf8");
function background(fetchImpl) {
  let listener;
  const context={URL,console,Date,Map,Number,JSON,AbortController,setTimeout,clearTimeout,fetch:fetchImpl,chrome:{runtime:{id:"this-extension",onMessage:{addListener(fn){listener=fn;}}}}};
  vm.runInNewContext(source,context);
  const sender={id:"this-extension",url:"https://www.google.com/maps/@35,139,3a,75y",frameId:0,tab:{id:1}};
  return {sender,send:(message,from=sender)=>new Promise(resolve=>{const wait=listener(message,from,resolve);if(wait!==true && !["nearest","cancel"].includes(message?.type))resolve();if(from!==sender && wait!==true)resolve();})};
}
test("Manifest V3 limits permissions to storage, Maps injection and the fixed API host",()=>{
  const manifest=JSON.parse(fs.readFileSync(root+"/extension/manifest.json"));
  assert.equal(manifest.manifest_version,3);assert.deepEqual(manifest.permissions,["storage"]);
  assert.deepEqual(manifest.host_permissions,["https://highway-kp-viewer.pages.dev/*"]);
  assert.ok(!manifest.externally_connectable);assert.ok(!manifest.web_accessible_resources);
  for(const path of [manifest.background.service_worker,manifest.action.default_popup,...manifest.content_scripts[0].js])assert.ok(fs.existsSync(root+"/extension/"+path));
});
test("background rejects untrusted senders and invalid queries; accepts only a constructed nearest URL",async()=>{
  const calls=[];
  const bg=background(async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify({route:"e28",localKp:10,kp:10,distanceM:3}),{status:200});});
  const message={type:"nearest",id:"request-1",lat:35,lon:139,route:"e28"};
  assert.equal(await bg.send(message,{...bg.sender,url:"https://evil.test/"}),undefined);
  assert.equal(await bg.send(message,{...bg.sender,frameId:1}),undefined);
  assert.equal((await bg.send({...message,lat:91})).status,400);
  assert.equal(calls.length,0);
  assert.equal((await bg.send(message)).status,200);
  assert.equal(calls[0].url,"https://highway-kp-viewer.pages.dev/api/nearest?lat=35&lon=139&route=e28");
  assert.equal(calls[0].options.credentials,"omit");assert.equal(calls[0].options.redirect,"error");
  await bg.send({...message,id:"request-2"});assert.equal(calls.length,1);
});
test("API backoff is shared by extension tabs",async()=>{
  let calls=0;
  const bg=background(async()=>{calls++;return new Response("",{status:429,headers:{"Retry-After":"120"}});});
  const message={type:"nearest",id:"request-1",lat:35,lon:139,route:""};
  assert.equal((await bg.send(message)).status,429);
  assert.equal((await bg.send({...message,id:"request-2",lat:36})).status,429);
  assert.equal(calls,1);
});
test("cancellation aborts the matching request and never another tab's request",async()=>{
  let signal;
  const bg=background(async(url,options)=>{signal=options.signal;return await new Promise((resolve,reject)=>signal.addEventListener("abort",()=>reject(new Error("aborted"))));});
  const pending=bg.send({type:"nearest",id:"one",lat:35,lon:139,route:""});
  await bg.send({type:"cancel",id:"wrong"});assert.equal(signal.aborted,false);
  await bg.send({type:"cancel",id:"one"});assert.equal(signal.aborted,true);assert.equal((await pending).networkError,true);
});
