"use strict";
const $=id=>document.getElementById(id);
let settings={};
async function showState() {
  try {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const state=await chrome.tabs.sendMessage(tab.id,{type:"get-state"});
    $("status").textContent=state.available?state.status:"Googleマップでストリートビューを開いてください。";
    $("reading").textContent=`${state.direction || ""} ${state.kp || "--"} KP`;
    $("route").textContent=state.available?state.route:"";
  } catch {$("status").textContent="Googleマップを開いて再読み込みしてください。";}
}
async function save(patch) {
  // Read fresh settings so a simultaneous panel change is not overwritten by an old popup snapshot.
  const result=await chrome.storage.local.get("settings");settings={...(result.settings||{}),...patch};
  await chrome.storage.local.set({settings});
  $("status").textContent=patch.enabled===false?"一時停止しました。":"設定を保存しました。";
}
$("enabled").addEventListener("change",()=>void save({enabled:$("enabled").checked}).catch(()=>{$("status").textContent="設定を保存できませんでした。";}));
$("filter").addEventListener("submit",event=>{
  event.preventDefault();const route=$("routeInput").value.trim().toLowerCase();
  if(route&&!/^[a-z][a-z\d-]{0,39}$/.test(route)){$("status").textContent="路線IDを確認してください。";return;}
  void save({route}).catch(()=>{$("status").textContent="設定を保存できませんでした。";});
});
chrome.storage.local.get("settings").then(result=>{
  settings=result.settings||{};$("enabled").checked=settings.enabled!==false;$("routeInput").value=settings.route||"";return showState();
}).catch(()=>{$("status").textContent="拡張機能を再読み込みしてください。";});
