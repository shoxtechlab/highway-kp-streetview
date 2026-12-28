(() => {
  const marker = "data-streetview-kp-extension";
  document.documentElement.setAttribute(marker, "active");
  document.dispatchEvent(new Event("streetview-kp-extension-ready"));
  let controller = null, sequence = 0;
  let snapshot = {};
  const request = options => {
    const id = `${Date.now()}-${++sequence}`;
    const url = new URL(options.url);
    let cancelled = false;
    const route = url.searchParams.get("route") || "";
    const message = url.pathname === "/api/position"
      ? {type:"position", id, route, kp:Number(url.searchParams.get("kp")), direction:url.searchParams.get("direction"), section:url.searchParams.get("section") || ""}
      : {type:"nearest", id, route, lat:Number(url.searchParams.get("lat")), lon:Number(url.searchParams.get("lon"))};
    chrome.runtime.sendMessage(message)
      .then(response => { if (!cancelled) !response || response.networkError || !Number.isInteger(response.status) ? options.onerror() : options.onload(response); })
      .catch(() => { if (!cancelled) options.onerror(); });
    return {abort() {cancelled=true; void chrome.runtime.sendMessage({type:"cancel",id}).catch(()=>{}); options.onabort?.();}};
  };
  // Subscribe before the async read so popup changes cannot be lost during initialization.
  chrome.storage.onChanged.addListener((changes,area) => {
    if (area !== "local" || !changes.settings) return;
    snapshot = changes.settings.newValue || {};
    controller?.setSettings(snapshot);
  });
  chrome.runtime.onMessage.addListener((message,sender,sendResponse) => {
    if(sender.id !== chrome.runtime.id || message?.type !== "get-state") return;
    sendResponse(controller?.getState() || {status:"起動中…"});
  });
  chrome.storage.local.get("settings").then(result => {
    snapshot = {...(result.settings || {}), ...snapshot};
    controller = startStreetViewKP({kind:"extension",request,save(value) {
      snapshot=value;void chrome.storage.local.set({settings:value});
    }},snapshot);
  }).catch(() => {
    // Keep the userscript suppressed even if initialization fails: never issue duplicate requests.
    console.warn("Street View KP: settings could not be loaded. Reload this page.");
  });
})();
