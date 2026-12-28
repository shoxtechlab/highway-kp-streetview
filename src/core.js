const StreetViewKP = (() => {
  "use strict";
  const API = "https://highway-kp-viewer.pages.dev/api/nearest";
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
  function positionUrl({route, direction, kp, section = ""}) {
    if (!/^[a-z][a-z\d-]{0,39}$/.test(route || "") || !["up", "down"].includes(direction)
        || !Number.isFinite(kp) || kp < 0 || (section && !/^[a-z\d][a-z\d-]{0,79}$/.test(section))) {
      throw new Error("位置の指定を確認してください。");
    }
    const url = new URL("/api/position", API);
    url.search = new URLSearchParams({route, direction, kp});
    if (section) url.searchParams.set("section", section);
    return url.href;
  }
  function directionOptions(data) {
    const pairs = [["上り","下り"],["内回り","外回り"],["東行","西行"],["東行き","西行き"],["北行","南行"],["北行き","南行き"]];
    const labels = {up:"上り", down:"下り", ...data.directionLabels};
    if (!["up","down"].includes(data.direction) || !data.directionLabel) return labels;
    labels[data.direction] = data.directionLabel;
    const other = data.direction === "up" ? "down" : "up";
    const names = pairs.find(pair => pair.includes(data.directionLabel));
    if (names && !data.directionLabels?.[other]) labels[other] = names.find(name => name !== data.directionLabel);
    return labels;
  }
  function panoramaUrl(value) {
    const url = new URL(value);
    if (url.origin !== "https://www.google.com" || url.pathname !== "/maps/@"
        || url.searchParams.get("map_action") !== "pano" || !parseStreetViewUrl(url.href)) {
      throw new Error("ストリートビューのリンクを取得できませんでした。");
    }
    return url.href;
  }
  function stepKp(text, direction, large = false) {
      const input = text.trim();
      const parsed = /^\d+(?:\.\d*)?$/.test(input) ? Number(input) : 0;
      const kp = Number.isFinite(parsed) ? parsed : 0;
      if (large) {
          const decimals = Math.min(input.split(".")[1]?.length ?? 0, 12);
          return Math.max(0, kp + direction).toFixed(decimals);
      }
      const tenths = kp * 10;
      const rounded = Math.round(tenths);
      const onMark = Math.abs(tenths - rounded) < 1e-9;
      const next = onMark ? rounded + direction : direction > 0 ? Math.ceil(tenths) : Math.floor(tenths);
      return (Math.max(0, next) / 10).toFixed(2);
  }

  function bindKpWheel(field, canAdjust, adjust) {
    let remainder = 0, lastAt = -Infinity, lastShift = false;
    field.addEventListener("wheel", event => {
      const shift = Boolean(event.shiftKey);
      const horizontal = event.deltaX || 0;
      const delta = shift && !event.deltaY ? horizontal : event.deltaY;
      if (!event.cancelable || event.ctrlKey || event.altKey || event.metaKey || !delta || !canAdjust()
          || (!shift && Math.abs(horizontal) >= Math.abs(delta))) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.timeStamp - lastAt > 180 || shift !== lastShift || Math.sign(remainder) !== Math.sign(delta)) remainder = 0;
      lastAt = event.timeStamp;
      lastShift = shift;
      remainder += event.deltaMode ? Math.sign(delta) * 48 : delta;
      if (Math.abs(remainder) < 48) return;
      adjust(remainder < 0 ? 1 : -1, shift);
      remainder = 0;
    }, { passive: false });
    field.addEventListener("mouseleave", () => { remainder = 0; });
  }

  function otherDirection(value) {
    return value === "up" ? "down" : "up";
  }

  function bindKpRepeat(button, adjust) {
    let delay, repeat, repeated = false;
    function stop() {
      clearTimeout(delay);
      clearInterval(repeat);
    }
    button.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || button.disabled) return;
      stop();
      repeated = false;
      button.setPointerCapture(event.pointerId);
      delay = setTimeout(() => {
        if (button.disabled) return;
        repeated = true;
        adjust(event.shiftKey);
        repeat = setInterval(() => { if (button.disabled || button.closest("[hidden]")) stop(); else adjust(event.shiftKey); }, 75);
      }, 330);
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) {
      button.addEventListener(event, stop);
    }
    button.onclick = event => {
      if (!event?.detail || !repeated) adjust(event?.shiftKey);
      repeated = false;
    };
  }

  function retryDelay(status, headers, now) {
    if (![429, 503].includes(status)) return 0;
    const value = /^retry-after:\s*(.+)$/im.exec(headers || "")?.[1]?.trim();
    const seconds = value && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) * 1000 : Date.parse(value || "") - now;
    return Math.max(status === 429 ? 60000 : 30000, Number.isFinite(seconds) ? seconds : 0);
  }
  return {parseStreetViewUrl, coordinateKey, nearestUrl, resultView, positionUrl, directionOptions, panoramaUrl, stepKp, bindKpWheel, bindKpRepeat, otherDirection, retryDelay, WAIT_MS, MIN_INTERVAL_MS, CACHE_MS};
})();
