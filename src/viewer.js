function startStreetViewKP(platform, saved = {}) {
  const {parseStreetViewUrl, coordinateKey, nearestUrl, resultView, retryDelay, WAIT_MS, MIN_INTERVAL_MS, CACHE_MS} = StreetViewKP;
  const validMode = value => ["icon", "compact", "detail"].includes(value);
  const pair = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) ? value : null;
  const settings = {
    position: pair(saved?.position), scale: Number.isFinite(saved?.scale) ? saved.scale : (pair(saved?.size)?.[0] ?? 310) / 310,
    enabled: saved?.enabled !== false, mode: validMode(saved?.mode) ? saved.mode : saved?.collapsed ? "icon" : "compact",
    route: platform.kind === "extension" && typeof saved?.route === "string" && /^[a-z][a-z\d-]{0,39}$/.test(saved.route) ? saved.route : ""
  };
  let stopped = false;
  const host = document.createElement("div");
  host.dataset.streetviewKpClient = platform.kind;
  document.documentElement.append(host);
  const root = host.attachShadow({mode: "closed"});
  root.innerHTML = `
    <style>
      :host{all:initial;position:fixed;top:100px;right:16px;z-index:2147483647;max-width:calc(100vw - 24px);font-family:system-ui,"Meiryo",sans-serif;color:#173523;color-scheme:light}
      :host([hidden]){display:none!important} *{box-sizing:border-box} [hidden]{display:none!important}
      .panel{width:310px;max-width:calc(100vw - 24px);border:1px solid #a7c3b1;border-radius:12px;background:#fff;box-shadow:0 3px 15px #0003;overflow:hidden}
      header{background:#087f3e;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:8px 12px;gap:12px}
      header strong{font-size:17px;overflow-wrap:anywhere}.header-actions{display:flex;gap:4px;flex-shrink:0}.panel.compact{width:max-content}.panel.compact header{gap:8px}.panel.compact header strong{white-space:nowrap}.summary-part + .summary-part:not([hidden])::before{content:" ";white-space:pre}button{font:inherit}button{cursor:pointer;border:1px solid #a7c3b1;background:#fff;color:#126138;border-radius:6px;min-height:32px;padding:4px 9px;font-size:13px}
      header .jump-trigger{min-height:0;min-width:0;padding:0 3px;border:0;font-size:inherit;font-weight:inherit} .jump-trigger{cursor:pointer}.detail-reading .jump-trigger{background:#f6f9f6;border-color:#c3cfc6}.detail-reading .detail-kp{font-size:32px;font-weight:800}.detail-reading .detail-kp::after{content:" KP";font-size:15px;color:#52665a}.jump-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.55fr);gap:10px}.jump-fields label{display:grid;gap:4px;font-size:12px}.jump-fields input,.jump-fields select{font:inherit;font-size:16px;min-width:0;padding:8px;border:1px solid #a7c3b1;border-radius:8px;background:#f6f9f6;color:#173523}.jump-tools{display:grid;gap:6px;margin-top:12px}.jump-tools [type=submit]{background:#087f3e;color:white}.editing .route{text-align:center}.jump-error{color:#a52424;font-size:12px}.jump-title{font-size:14px;font-weight:700;text-align:center;margin:0 0 12px}header button{background:transparent;color:white;border-color:#ffffff80;font-size:15px;min-width:32px}
      header,.launcher,.resize{touch-action:none;user-select:none}header,.launcher{cursor:grab}
      .panel.detail{display:flex;flex-direction:column;position:relative;max-width:var(--detail-max-width);max-height:var(--detail-max-height)}
      .detail-reading{display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:0 8px;margin:6px 0 12px;font-weight:700}.detail-kp{font-size:38px;line-height:1.1;font-variant-numeric:tabular-nums}.route{text-align:center}.panel.detail header{flex-shrink:0}.panel.detail main{overflow:auto;padding-bottom:28px}
      .resize{position:absolute;left:2px;bottom:2px;width:24px;min-height:24px;padding:0;border:0;background:white;cursor:nesw-resize;line-height:1}
      main{padding:12px}.route{font-size:14px;font-weight:700;overflow-wrap:anywhere}.direction{font-weight:700;font-size:14px;white-space:nowrap}
      .status,.note,.coord{font-size:12px;line-height:1.5;margin:6px 0;overflow-wrap:anywhere}.note,.coord{color:#59675e}.error{color:#a52424}
      .controls{display:flex;gap:6px;margin-top:8px}.launcher{display:grid;place-items:center;width:44px;height:44px;padding:0;border:1px solid #a7c3b1;border-radius:50%;background:#087f3e;color:#fff;font-weight:800;box-shadow:0 3px 12px #0003}
      .viewer-link{display:inline-block;padding:6px 10px;border:1px solid #a7c3b1;border-radius:6px;color:#126138;font-size:13px;font-weight:700;text-decoration:none}.coords{font-variant-numeric:tabular-nums}
      .route{font-size:16px;margin:0 0 12px}
      .detail-reading,.jump-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.55fr);gap:10px;margin:0;align-items:stretch}
      .detail-reading .jump-trigger,.jump-fields select,.jump-fields input{height:54px;padding:5px 8px;min-width:0;margin:0;line-height:1;min-height:54px;font-size:20px;font-weight:750;color:#18251f;text-align:left;border:1px solid #c3cfc6;border-radius:8px;background:#f6f9f6}
      .detail-reading .detail-kp,.jump-fields input{font-size:30px;font-variant-numeric:tabular-nums}
      .kp-slot{position:relative;display:grid;min-width:0}.kp-slot input,.kp-slot .detail-kp{width:100%;padding-right:34px}.kp-unit{position:absolute;right:8px;top:50%;transform:translateY(-50%);font-size:13px;color:#52665a;pointer-events:none}
      .detail-reading .detail-kp::after{content:none}
      .jump-tools{display:flex;gap:6px;margin:8px 0 0;min-height:36px}.jump-tools button,.jump-tools a{display:grid;place-items:center;min-height:36px}.jump-tools [type=submit],.jump-tools a{flex:1}.jump-error:empty{display:none}
      .kp-slot:has(.kp-step:not([hidden])) input{padding-right:64px}
      .kp-slot:has(.kp-step:not([hidden])) .kp-unit{right:33px}
      .kp-step{position:absolute;inset:3px 3px 3px auto;width:24px;display:grid;grid-template-rows:1fr 1fr}
      .kp-step button{min-height:0;padding:0;line-height:1;font-size:13px;color:#18251f}
      @media(max-width:600px){:host{top:80px;right:8px}.panel{width:280px}}
    </style>
    <button class="launcher" id="expand" type="button" aria-label="KPパネルを展開" aria-expanded="false" aria-controls="panel" hidden>KP</button>
    <section class="panel" id="panel" aria-label="Street View KP Viewer">
      <header id="drag"><strong id="detail-title" hidden>Street View KP</strong><strong id="compact-reading"><span class="summary-part" id="title">Street View KP</span><button class="summary-part jump-trigger" id="direction" type="button" hidden></button><button class="summary-part jump-trigger" id="kp" type="button" hidden>--</button><span class="summary-part" id="unit" hidden>KP</span></strong><div class="header-actions"><button id="collapse" type="button" aria-label="KPパネルを最小化">−</button><button id="details" type="button" aria-label="詳細を表示" aria-expanded="false" aria-controls="body">＋</button></div></header>
      <main id="body">
        <div class="route" id="route">路線を判定します</div>
        <form id="jump-form">
          <div class="detail-reading jump-fields" id="detail-reading" hidden>
            <button class="jump-trigger" id="detail-direction" type="button"></button>
            <select id="jump-direction" aria-label="方向" hidden><option id="jump-up" value="up"></option><option id="jump-down" value="down"></option></select>
            <div class="kp-slot" id="kp-slot"><button class="jump-trigger detail-kp" id="detail-kp" type="button"></button><input id="jump-kp" aria-label="キロポスト" type="text" inputmode="decimal" autocomplete="off" hidden><span class="kp-unit">KP</span><div class="kp-step" id="kp-step" hidden><button id="kp-up" type="button" aria-label="次の0.1 KP目盛りへ" title="次の0.1 KP目盛りへ">△</button><button id="kp-down" type="button" aria-label="前の0.1 KP目盛りへ" title="前の0.1 KP目盛りへ">▽</button></div></div>
          </div>
          <p class="status" id="status" role="status">地点の取得待ち</p>
          <p class="coord coords" id="coord"></p>
          <div class="jump-tools"><a class="viewer-link" id="viewer" hidden target="_blank" rel="noopener noreferrer">路線図で見る</a><button id="jump-submit" type="submit" hidden>位置を表示</button><button id="jump-cancel" type="button" hidden>キャンセル</button></div>
          <p class="jump-error" id="jump-error" role="alert"></p>
        </form>
      </main>
      <button class="resize" id="resize" type="button" aria-label="詳細表示のサイズ変更（矢印キーでも操作可能）" title="ドラッグでサイズ変更" hidden>◣</button>
    </section>`;
  const $ = id => root.getElementById(id);
  let matched = null, editing = null, jump = null;
  let current = null, currentKey = "", generation = 0, pending = false, readyAt = 0, lastStart = -Infinity, backoffUntil = 0, active = null;
  const cache = new Map();
  const persist = () => platform.save({...settings});
  const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));
  function place() {
    if (!settings.position || host.hidden) return;
    const [x,y] = settings.position;
    host.style.right = "auto";
    host.style.left = clamp(x, 0, window.innerWidth - host.offsetWidth) + "px";
    host.style.top = clamp(y, 0, window.innerHeight - host.offsetHeight) + "px";
  }
  let renderedScale = 1;
  function layout() {
    const panel = $("panel"), detailed = settings.mode === "detail";
    renderedScale = detailed ? clamp(settings.scale, 0.65, 2) : 1;
    panel.style.zoom = detailed ? String(renderedScale) : "";
    panel.style.setProperty("--detail-max-width", Math.max(1, (window.innerWidth - 16) / renderedScale) + "px");
    panel.style.setProperty("--detail-max-height", Math.max(1, (window.innerHeight - 16) / renderedScale) + "px");
    place();
  }
  let iconDragged = false;
  function bindDrag(element, resizing = false) {
    let start;
    element.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || (element !== $("expand") && !resizing && event.target.closest("button"))) return;
      start = {id:event.pointerId, x:event.clientX, y:event.clientY, box:host.getBoundingClientRect(), scale:renderedScale, moved:false};
      if (element === $("expand")) iconDragged = false;
      element.setPointerCapture(event.pointerId);
      event.stopPropagation();
    });
    element.addEventListener("pointermove", event => {
      if (!start || event.pointerId !== start.id) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 5) return;
      start.moved = true;
      event.stopPropagation();
      const {left,top,width,height} = start.box;
      if (resizing) {
        settings.scale = clamp(start.scale * (1 + (-width * dx + height * dy) / (width ** 2 + height ** 2)), 0.65, 2);
        layout();
        settings.position = [left + width - host.getBoundingClientRect().width, top];
      } else {
        settings.position = [
          clamp(left + dx, 0, window.innerWidth - width),
          clamp(top + dy, 0, window.innerHeight - height)
        ];
      }
      layout();
    });
    const finish = event => {
      if (!start || event.pointerId !== start.id) return;
      const moved = start.moved;
      start = null;
      if (!moved) return;
      if (element === $("expand")) iconDragged = true;
      persist();
      event.stopPropagation();
    };
    for (const name of ["pointerup","pointercancel","lostpointercapture"]) element.addEventListener(name, finish);
  }
  bindDrag($("drag"));
  bindDrag($("expand"));
  bindDrag($("resize"), true);
  $("resize").addEventListener("keydown", event => {
    const delta = {ArrowLeft:0.05,ArrowRight:-0.05,ArrowUp:-0.05,ArrowDown:0.05}[event.key];
    if (!delta) return;
    event.preventDefault();
    event.stopPropagation();
    settings.scale = clamp(renderedScale + delta, 0.65, 2);
    layout();
    persist();
  });
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
  observer?.observe(host);
  window.addEventListener("resize", layout);
  function status(text, error = false) { $("status").textContent = text; $("status").classList.toggle("error", error); }
  function clearReading(message) {
    matched = null;
    if (editing) closeEditor();
    $("detail-reading").hidden = true;
    $("kp").textContent = "--"; $("kp").hidden = $("unit").hidden = true; $("direction").textContent = ""; $("direction").hidden = true; $("route").textContent = settings.route ? settings.route.toUpperCase() : "自動判定";
    $("viewer").hidden = true; $("title").textContent = message === "登録路線外" ? message : "Street View KP"; status(message);
  }
  function cancel() { const old = active; active = null; old?.request?.abort(); }
  function applySettings() {
    $("panel").hidden = settings.mode === "icon";
    $("expand").hidden = settings.mode !== "icon";
    $("panel").classList.toggle("compact", settings.mode === "compact");
    const detailed = settings.mode === "detail";
    $("detail-title").hidden = !detailed && !editing;
    $("compact-reading").hidden = detailed || Boolean(editing);
    $("panel").classList.toggle("detail", detailed);
    $("resize").hidden = !detailed;
    $("panel").classList.toggle("editing", Boolean(editing));
    $("body").hidden = !detailed && !editing;
    for (const id of ["detail-direction", "detail-kp", "viewer"]) $(id).hidden = id === "viewer" ? !matched || Boolean(editing) : Boolean(editing);
    for (const id of ["jump-direction", "jump-kp", "jump-submit", "jump-cancel", "kp-step"]) $(id).hidden = !editing;
    $("jump-submit").disabled = $("kp-up").disabled = $("kp-down").disabled = Boolean(jump);
    layout();
    $("details").textContent = detailed ? "▴" : "＋";
    $("details").setAttribute("aria-expanded", String(detailed));
    $("details").setAttribute("aria-label", detailed ? "小表示に戻す" : "詳細を表示");
  }
  function render(data) {
    const view = resultView(data);
    if (view.outside) { clearReading("登録路線外"); return; }
    matched = data;
    $("route").textContent = view.route + (view.section ? ` / ${view.section}` : "");
    $("direction").textContent = view.direction; $("direction").hidden = false; $("kp").textContent = view.kp;
    $("detail-direction").textContent = view.direction;
    $("detail-kp").textContent = view.kp;
    $("detail-reading").hidden = false;
    $("title").textContent = data.route.toUpperCase();
    $("kp").hidden = $("unit").hidden = false;
    status(`本線まで約${view.distance}m${view.ambiguous ? " / 路線・方向の判定が曖昧です" : ""}`);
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
    if (stopped || document.hidden) return;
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
    token.request = platform.request({
      method: "GET", url: nearestUrl(current, settings.route), anonymous: true, timeout: 15000,
      onload(response) {
        if (!finish()) return;
        if (response.status !== 200) {
          const wait = retryDelay(response.status, response.responseHeaders, Date.now());
          if (wait) { backoffUntil = Date.now() + wait; pending = true; }
          clearReading(response.status === 422 ? "登録路線外" : response.status === 404 ? "路線IDを確認してください" : response.status === 429 ? "API利用上限：時間をおいて再試行します" : response.status === 503 ? "API停止中：時間をおいて再試行します" : `APIエラー（${response.status}）`);
          return;
        }
        try {
          const data = JSON.parse(response.responseText); render(data);
          cache.delete(token.key); cache.set(token.key, {time: Date.now(), data});
          if (cache.size > 128) cache.delete(cache.keys().next().value);
        } catch { clearReading("応答を読み取れませんでした。"); }
      },
      onerror: () => failure("通信できません。APIへの接続許可を確認してください。"),
      ontimeout: () => failure("通信がタイムアウトしました。"),
      onabort: () => { if (active === token) active = null; }
    });
  }
  function closeEditor() {
    const trigger = editing;
    editing = null;
    const old = jump;
    jump = null;
    old?.request?.abort();
    applySettings();
    return trigger;
  }
  function editPosition(event) {
    if (!matched || editing) return;
    editing = event.currentTarget;
    const labels = StreetViewKP.directionOptions(matched);
    $("jump-up").textContent = labels.up;
    $("jump-down").textContent = labels.down;
    $("jump-direction").value = matched.direction;
    $("jump-kp").value = resultView(matched).kp;
    $("jump-error").textContent = "";
    applySettings();
    const field = $(editing.id.endsWith("direction") ? "jump-direction" : "jump-kp");
    field.focus();
    if (field.id === "jump-kp") field.select();
  }
  for (const id of ["direction", "kp", "detail-direction", "detail-kp"]) $(id).addEventListener("click", editPosition);
  $("jump-cancel").onclick = () => closeEditor()?.focus();
  $("jump-form").addEventListener("submit", event => {
    event.preventDefault();
    if (!editing || !matched || jump) return;
    const value = $("jump-kp").value.trim();
    const kp = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
    const direction = $("jump-direction").value;
    let url;
    try { url = StreetViewKP.positionUrl({route:matched.route, section:matched.section || "", kp, direction}); }
    catch (error) { $("jump-error").textContent = error.message; return; }
    const token = {request:null};
    jump = token;
    $("jump-submit").disabled = $("kp-up").disabled = $("kp-down").disabled = true;
    $("jump-error").textContent = "";
    const fail = message => {
      if (jump !== token) return;
      jump = null;
      $("jump-submit").disabled = $("kp-up").disabled = $("kp-down").disabled = false;
      $("jump-error").textContent = message;
    };
    token.request = platform.request({
      method:"GET", url, anonymous:true, timeout:15000,
      onload(response) {
        if (jump !== token) return;
        if (response.status !== 200) {
          fail(response.status === 422 ? "この区間で表示できるKPを入力してください。" : "地点を取得できませんでした。");
          return;
        }
        try { location.assign(StreetViewKP.panoramaUrl(JSON.parse(response.responseText).url)); }
        catch (error) { fail(error.message); }
      },
      onerror: () => fail("地点を取得できませんでした。"),
      ontimeout: () => fail("通信がタイムアウトしました。")
    });
  });
  function adjustKp(direction, large = false) {
    if (!editing || jump) return;
    $("jump-kp").value = StreetViewKP.stepKp($("jump-kp").value, direction, large);
    $("jump-error").textContent = "";
  }
  StreetViewKP.bindKpWheel($("kp-slot"), () => Boolean(editing && !jump), adjustKp);
  StreetViewKP.bindKpRepeat($("kp-up"), large => adjustKp(1, large));
  StreetViewKP.bindKpRepeat($("kp-down"), large => adjustKp(-1, large));
  const switchDirection = () => {
    const select = $("jump-direction");
    select.value = StreetViewKP.otherDirection(select.value);
    $("jump-error").textContent = "";
  };
  StreetViewKP.bindKpWheel($("jump-direction"), () => Boolean(editing && !jump), switchDirection);
  for (const id of ["direction", "detail-direction"]) {
    const trigger = $(id);
    StreetViewKP.bindKpWheel(trigger, () => Boolean(matched && !editing && !jump), () => {
      editPosition({currentTarget:trigger});
      switchDirection();
    });
  }
  $("jump-kp").addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault(); event.stopPropagation();
      adjustKp(event.key === "ArrowUp" ? 1 : -1, event.shiftKey);
      return;
    }
    if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); $("jump-form").requestSubmit(); }
  });
  function setMode(mode, focusId) {
    if (editing) closeEditor();
    settings.mode = mode;
    persist();
    applySettings();
    $(focusId).focus({preventScroll: true});
  }
  $("collapse").onclick = () => setMode("icon", "expand");
  $("expand").onclick = event => {
    if (iconDragged && event?.detail) { iconDragged = false; return; }
    setMode("compact", "details");
  };
  $("details").onclick = () => setMode(settings.mode === "detail" ? "compact" : "detail", "details");
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { generation++; cancel(); if (current && settings.enabled) pending = true; }
    else tick();
  });
  window.addEventListener("pagehide", cancel);
  platform.menu?.("KP表示の一時停止 / 再開", () => {
    settings.enabled = !settings.enabled;
    persist();
    invalidate(settings.enabled ? "再開します…" : "一時停止中");
    tick();
  });
  applySettings(); tick(); const timer = setInterval(tick, 500);
  return {
    getState: () => ({enabled:settings.enabled, routeFilter:settings.route, collapsed:settings.mode === "icon", mode:settings.mode, available:Boolean(current), route:$("route").textContent, direction:$("direction").textContent, kp:$("kp").textContent, status:$("status").textContent}),
    setSettings(patch) {
      const route = typeof patch.route === "string" && (!patch.route || /^[a-z][a-z\d-]{0,39}$/.test(patch.route)) ? patch.route : settings.route;
      const enabled = typeof patch.enabled === "boolean" ? patch.enabled : settings.enabled;
      const changed = route !== settings.route || enabled !== settings.enabled;
      settings.route = route; settings.enabled = enabled;
      if (validMode(patch.mode)) settings.mode = patch.mode;
      if ("position" in patch) settings.position = pair(patch.position);
      if (Number.isFinite(patch.scale)) settings.scale = patch.scale;
      applySettings();
      if(changed) { currentKey = ""; invalidate(enabled ? "設定を更新しました…" : "一時停止中"); tick(); }
    },
    stop() { if(stopped)return; stopped=true; generation++; pending=false; cancel(); clearInterval(timer); if (editing) closeEditor(); observer?.disconnect(); window.removeEventListener("resize", layout); host.remove(); }
  };
}
