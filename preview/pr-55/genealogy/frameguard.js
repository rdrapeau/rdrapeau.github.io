(function () {
  "use strict";

  if (window.top !== window.self) {
    try {
      window.top.location = window.self.location;
    } catch (_) {
      document.documentElement.style.display = "none";
      document.documentElement.textContent = "";
      throw new Error("Framing is not permitted.");
    }
  }

  try {
    var savedScheme = localStorage.getItem("color-scheme");
    if (savedScheme === "light" || savedScheme === "dark") {
      var meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) {
        meta.content = savedScheme;
      }
    }
  } catch (_) {}
})();
