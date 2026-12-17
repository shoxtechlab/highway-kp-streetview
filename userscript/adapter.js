if (typeof module === "object" && module.exports) {
  module.exports = StreetViewKP;
} else {
  const marker = "data-streetview-kp-extension";
  let controller = null, suppressed = false;
  const suppress = () => {
    suppressed = true;
    controller?.stop();
    controller = null;
  };
  // The extension claims the document before loading settings. This also handles late injection.
  document.addEventListener("streetview-kp-extension-ready", suppress);
  if (document.documentElement.hasAttribute(marker)) suppress();
  if (!suppressed) controller = startStreetViewKP({
    kind: "userscript",
    save: value => GM_setValue("streetview-kp-settings-v1", value),
    request: options => GM_xmlhttpRequest(options),
    menu: (...args) => GM_registerMenuCommand(...args)
  }, GM_getValue("streetview-kp-settings-v1", {}));
}
