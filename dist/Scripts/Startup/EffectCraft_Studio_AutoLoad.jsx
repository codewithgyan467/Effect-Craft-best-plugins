// EffectCraft Studio Auto-Loader (Silent Startup Registration)
// Pure ES3 / ExtendScript compatible — executes once without modal popups.
(function () {
  var DEFAULT_PLUGINS_HINT = "E:/after effects plugins/dist/Plug-ins";
  var APP_KEY = "EffectCraftStudioHub";

  function getLoadedEcfxCount() {
    var count = 0;
    try {
      var res = app.run("effect.plugins.list", {});
      var list = (res && res.plugins) ? res.plugins : [];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && String(list[i].id || "").indexOf("ecfx.") === 0) count++;
      }
    } catch (ignore) {}
    return count;
  }

  function tryLoadFolder(folderPath) {
    if (!folderPath) return false;
    var norm = String(folderPath).replace(/\\/g, "/");
    try {
      var res = app.run("effect.plugins.load", { folder: norm });
      if (res && ((res.loaded && res.loaded.length > 0) || getLoadedEcfxCount() >= 45)) {
        try {
          if (app.settings && app.settings.saveSetting) {
            app.settings.saveSetting(APP_KEY, "pluginsDir", norm);
          }
        } catch (ignore) {}
        return true;
      }
    } catch (ignore) {}
    return getLoadedEcfxCount() >= 45;
  }

  if (getLoadedEcfxCount() >= 45) return;

  var candidates = [];
  try {
    if (app.settings && app.settings.haveSetting && app.settings.haveSetting(APP_KEY, "pluginsDir")) {
      var saved = app.settings.getSetting(APP_KEY, "pluginsDir");
      if (saved) candidates.push(saved);
    }
  } catch (ignore) {}
  try {
    if (typeof Folder !== "undefined" && Folder.userData) {
      candidates.push(String(Folder.userData.fsName).replace(/\\/g, "/") + "/EffectCraft/Plug-ins");
    }
  } catch (ignore) {}
  candidates.push(DEFAULT_PLUGINS_HINT);
  candidates.push("E:/after effects plugins/dist/Plug-ins");

  for (var c = 0; c < candidates.length; c++) {
    if (tryLoadFolder(candidates[c])) break;
  }
})();
