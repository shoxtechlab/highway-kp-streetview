// ==UserScript==
// @name         Street View KP Viewer
// @namespace    https://github.com/shoxtechlab/highway-kp-streetview
// @version      0.1.0-beta.1
// @description  GoogleストリートビューのURL座標から、収録路線・方向・路線KPを表示します。
// @author       shoxtechlab
// @match        https://www.google.com/maps
// @match        https://www.google.com/maps/*
// @match        https://www.google.co.jp/maps
// @match        https://www.google.co.jp/maps/*
// @noframes
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      highway-kp-viewer.pages.dev
// @homepageURL  https://github.com/shoxtechlab/highway-kp-streetview
// @supportURL   https://github.com/shoxtechlab/highway-kp-streetview/issues
// @downloadURL  https://raw.githubusercontent.com/shoxtechlab/highway-kp-streetview/main/highway-kp-streetview.user.js
// @updateURL    https://raw.githubusercontent.com/shoxtechlab/highway-kp-streetview/main/highway-kp-streetview.user.js
// ==/UserScript==

(() => {
  "use strict";
  const API = "https://highway-kp-viewer.pages.dev/api/nearest";
  const SETTINGS_KEY = "streetview-kp-settings-v1";
  const WAIT_MS = 900, MIN_INTERVAL_MS = 3000, CACHE_MS = 180000, MAX_DISTANCE_M = 100;

  function parseStreetViewUrl(raw) {
    let url;
    try { url = new URL(raw); } catch { return null; }
    if (!/^www\.google\.(com|co\.jp)$/.test(url.hostname) || !url.pathname.startsWith("/maps/")) return null;
    let decoded;
    try { decoded = decodeURIComponent(url.pathname + url.search + url.hash); } catch { return null; }
    const coordinate = "(-?\\d+(?:\\.\\d+)?)";
    const actual = decoded.match(new RegExp("@" + coordinate + "," + coordinate + ",\\d+(?:\\.\\d+)?a(?:,|/|$)"));
    const isPano = Boolean((actual && /,3a(?:,|\/|$)/.test(actual[0])) || /!1e1(?:!|$)/.test(decoded) || url.searchParams.get("map_action") === "pano");
    if (!isPano) return null;
    // @ is preferred over viewpoint: a launch URL may keep its original viewpoint after movement.
    const at = actual || decoded.match(new RegExp("@" + coordinate + "," + coordinate + "(?:,|/|$)"));
    const viewpoint = (url.searchParams.get("viewpoint") || "").match(new RegExp("^" + coordinate + "," + coordinate + "$"));
    const match = at || viewpoint;
    if (!match) return null;
    const lat = Number(match[1]), lon = Number(match[2]);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }

  function coordinateKey(point, route = "") {
    return point ? `${point.lat.toFixed(7)},${point.lon.toFixed(7)}|${route}` : "";
  }
  function nearestUrl(point, route = "") {
    const url = new URL(API);
    url.searchParams.set("lat", String(point.lat)); url.searchParams.set("lon", String(point.lon));
    if (route) url.searchParams.set("route", route);
    // Camera heading is a viewing angle, not travel direction. Do not send heading/speed.
    return url.href;
  }
  function resultView(data) {
    const kp = typeof data?.localKp === "number" ? data.localKp : data?.kp;
    if (!data || !Number.isFinite(kp) || kp < 0 || !Number.isFinite(data.distanceM) || data.distanceM < 0 || typeof data.route !== "string") {
      throw new Error("API応答の形式を確認できません。");
    }
    if (data.distanceM > MAX_DISTANCE_M) return { outside: true, distance: Math.round(data.distanceM) };
    const direction = data.directionLabel || ({up: "上り", down: "下り"}[data.direction]) || "方向不明";
    return {
      outside: false, route: data.routeName || data.route.toUpperCase(), section: data.section || "",
      direction, kp: String(Number(kp.toFixed(3))), distance: Math.round(data.distanceM), ambiguous: Boolean(data.ambiguous)
    };
  }
  function retryDelay(status, headers, now) {
    if (![429, 503].includes(status)) return 0;
    const value = /^retry-after:\s*(.+)$/im.exec(headers || "")?.[1]?.trim();
    const seconds = value && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) * 1000 : Date.parse(value || "") - now;
    return Math.max(status === 429 ? 60000 : 30000, Number.isFinite(seconds) ? seconds : 0);
  }
  // Pure helpers are exported only in Node's test environment; no page globals are exposed.
  if (typeof module === "object" && module.exports) {
    module.exports = {parseStreetViewUrl, coordinateKey, nearestUrl, resultView, retryDelay}; return;
  }

  const saved = GM_getValue(SETTINGS_KEY, {});
  const settings = {
    enabled: saved?.enabled !== false, collapsed: Boolean(saved?.collapsed),
    route: typeof saved?.route === "string" && /^[a-z][a-z\d-]{0,39}$/.test(saved.route) ? saved.route : ""
  };
  const host = document.createElement("div");
  document.documentElement.append(host);
  const root = host.attachShadow({mode: "closed"});
  root.innerHTML = `
    <style>
      :host{all:initial;position:fixed;top:100px;right:16px;z-index:2147483647;max-width:calc(100vw - 24px);font-family:system-ui,"Meiryo",sans-serif;color:#173523;color-scheme:light}
      :host([hidden]){display:none!important} *{box-sizing:border-box} [hidden]{display:none!important}
      .panel{width:310px;max-width:calc(100vw - 24px);border:1px solid #a7c3b1;border-radius:12px;background:#fff;box-shadow:0 3px 15px #0003;overflow:hidden}
      header{background:#087f3e;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:8px 12px;gap:12px}
      header strong{font-size:14px}button,input{font:inherit}button{cursor:pointer;border:1px solid #a7c3b1;background:#fff;color:#126138;border-radius:6px;min-height:32px;padding:4px 9px;font-size:13px}
      header button{background:transparent;color:white;border-color:#ffffff80;font-size:15px;min-width:32px}
      main{padding:12px}.route{font-size:14px;font-weight:700;overflow-wrap:anywhere}.reading{display:flex;align-items:baseline;gap:8px;margin:5px 0}.kp{font-size:32px;font-weight:800;line-height:1.3}.unit{font-size:14px}.direction{font-weight:700;font-size:15px}
      .status,.note,.coord{font-size:12px;line-height:1.5;margin:6px 0;overflow-wrap:anywhere}.note,.coord{color:#59675e}.error{color:#a52424}
      .controls{display:flex;gap:6px;margin-top:8px}.filter{display:flex;align-items:center;gap:6px;margin-top:10px;font-size:12px}.filter input{width:120px;min-width:0;border:1px solid #a7c3b1;border-radius:5px;padding:6px;font-size:13px}
      a{color:#126138}.coords{font-variant-numeric:tabular-nums}
      @media(max-width:600px){:host{top:80px;right:8px}.panel{width:280px}.kp{font-size:28px}}
    </style>
    <section class="panel" aria-label="Street View KP Viewer">
      <header><strong id="title">Street View KP</strong><button id="collapse" type="button" aria-label="折りたたむ">−</button></header>
      <main id="body">
        <div class="route" id="route">路線を判定します</div>
        <div class="reading"><span class="direction" id="direction"></span><span class="kp" id="kp">--</span><span class="unit">KP</span></div>
        <p class="status" id="status" role="status">地点の取得待ち</p>
        <p class="coord coords" id="coord"></p>
        <div class="controls"><button id="toggle" type="button">一時停止</button><button id="refresh" type="button">更新</button><a id="viewer" hidden target="_blank" rel="noopener noreferrer">路線図</a></div>
        <form id="filter" class="filter"><label for="routeInput">路線ID</label><input id="routeInput" placeholder="自動 / e28" maxlength="40" autocomplete="off"><button type="submit">適用</button></form>
        <p class="note">URL座標に基づく参考値です。表示地点の座標をKP Viewer APIへ送信します。</p>
      </main>
    </section>`;
  const $ = id => root.getElementById(id);
  let current = null, currentKey = "", generation = 0, pending = false, readyAt = 0, lastStart = -Infinity, backoffUntil = 0, active = null;
  const cache = new Map();
  const persist = () => GM_setValue(SETTINGS_KEY, {...settings});
  function status(text, error = false) { $("status").textContent = text; $("status").classList.toggle("error", error); }
  function clearReading(message) {
    $("kp").textContent = "--"; $("direction").textContent = ""; $("route").textContent = settings.route ? settings.route.toUpperCase() : "自動判定";
    $("viewer").hidden = true; $("title").textContent = "Street View KP"; status(message);
  }
  function cancel() { const old = active; active = null; old?.request?.abort(); }
  function applySettings() {
    $("body").hidden = settings.collapsed; $("collapse").textContent = settings.collapsed ? "+" : "−";
    $("collapse").setAttribute("aria-label", settings.collapsed ? "展開する" : "折りたたむ");
    $("collapse").setAttribute("aria-expanded", String(!settings.collapsed));
    $("toggle").textContent = settings.enabled ? "一時停止" : "再開";
    $("refresh").disabled = !settings.enabled;
  }
  function render(data) {
    const view = resultView(data);
    if (view.outside) { clearReading(`収録本線外（最寄り線形まで約${view.distance}m）`); return; }
    $("route").textContent = view.route + (view.section ? ` / ${view.section}` : "");
    $("direction").textContent = view.direction; $("kp").textContent = view.kp;
    $("title").textContent = `${data.route.toUpperCase()} ${view.kp} KP`;
    status(`線形まで約${view.distance}m${view.ambiguous ? " / 路線・方向の判定が曖昧です" : " / 座標からの推定"}`);
    const link = new URL("https://highway-kp-viewer.pages.dev/viewer");
    link.searchParams.set("route", data.route); link.searchParams.set("direction", data.direction || "down");
    // Viewer URL uses its internal route axis; the overlay itself always shows local KP.
    if (Number.isFinite(data.routeKp ?? data.kp)) link.searchParams.set("kp", String(data.routeKp ?? data.kp));
    $("viewer").href = link.href; $("viewer").hidden = false;
  }
  function invalidate(message) {
    generation++; cancel(); pending = Boolean(current && settings.enabled); readyAt = Date.now() + WAIT_MS;
    clearReading(message);
  }
  function tick() {
    if (document.hidden) return;
    const point = parseStreetViewUrl(location.href), key = coordinateKey(point, settings.route);
    host.hidden = !point;
    if (key !== currentKey) {
      current = point; currentKey = key;
      $("coord").textContent = point ? `${point.lat.toFixed(7)}, ${point.lon.toFixed(7)}` : "";
      invalidate(settings.enabled ? "移動後の座標を確認中…" : "一時停止中");
    }
    if (!current || !settings.enabled || !pending || active || Date.now() < Math.max(readyAt, lastStart + MIN_INTERVAL_MS, backoffUntil)) return;
    const cached = cache.get(currentKey);
    if (cached && Date.now() - cached.time < CACHE_MS) { pending = false; render(cached.data); return; }
    const token = {key: currentKey, generation, request: null}; active = token; pending = false; lastStart = Date.now();
    status("検索中…");
    const finish = () => {
      if (active !== token) return false;
      active = null;
      return settings.enabled && !document.hidden && generation === token.generation && currentKey === token.key
        && coordinateKey(parseStreetViewUrl(location.href), settings.route) === token.key;
    };
    const failure = message => { if (finish()) { clearReading(message); $("status").classList.add("error"); } };
    token.request = GM_xmlhttpRequest({
      method: "GET", url: nearestUrl(current, settings.route), anonymous: true, timeout: 15000,
      onload(response) {
        if (!finish()) return;
        if (response.status !== 200) {
          const wait = retryDelay(response.status, response.responseHeaders, Date.now());
          if (wait) { backoffUntil = Date.now() + wait; pending = true; }
          clearReading(response.status === 422 ? "この付近に収録路線がありません" : response.status === 404 ? "路線IDを確認してください" : response.status === 429 ? "API利用上限：時間をおいて再試行します" : response.status === 503 ? "API停止中：時間をおいて再試行します" : `APIエラー（${response.status}）`);
          return;
        }
        try {
          const data = JSON.parse(response.responseText); render(data);
          cache.delete(token.key); cache.set(token.key, {time: Date.now(), data});
          if (cache.size > 128) cache.delete(cache.keys().next().value);
        } catch { clearReading("応答を読み取れませんでした。更新で再試行してください。"); }
      },
      onerror: () => failure("通信できません。Tampermonkeyの接続許可を確認してください。"),
      ontimeout: () => failure("通信がタイムアウトしました。更新で再試行してください。"),
      onabort: () => { if (active === token) active = null; }
    });
  }
  $("routeInput").value = settings.route;
  $("filter").addEventListener("submit", event => {
    event.preventDefault(); const value = $("routeInput").value.trim().toLowerCase();
    if (value && !/^[a-z][a-z\d-]{0,39}$/.test(value)) { status("路線IDはe28、e1aなどの英数字・ハイフンで入力してください。", true); return; }
    settings.route = value; persist(); currentKey = ""; tick();
  });
  $("collapse").onclick = () => { settings.collapsed = !settings.collapsed; persist(); applySettings(); };
  $("toggle").onclick = () => { settings.enabled = !settings.enabled; persist(); invalidate(settings.enabled ? "再開します…" : "一時停止中"); applySettings(); tick(); };
  $("refresh").onclick = () => { if (!settings.enabled) return; cache.delete(currentKey); invalidate("更新待ち…"); tick(); };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { generation++; cancel(); if (current && settings.enabled) pending = true; }
    else tick();
  });
  window.addEventListener("pagehide", cancel);
  GM_registerMenuCommand("KP表示の一時停止 / 再開", () => $("toggle").click());
  applySettings(); tick(); setInterval(tick, 500);
})();
