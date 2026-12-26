/* Course / certificate page opened from the Android app (/app-lesson sets the flag): the site's own
 * menu, breadcrumb and footer go away, because the app has its own bar and tabs. */
(function () {
  try { if (sessionStorage.getItem("bgFromApp") !== "1") return; } catch (e) { return; }
  document.documentElement.classList.add("bg-in-app");
  var css = document.createElement("style");
  css.textContent =
    ".bg-in-app #site-header,.bg-in-app #site-footer,.bg-in-app .cd-crumb,.bg-in-app #toTop,.bg-in-app #drmInAppTip," +
    // The app's own course page already shows these.
    ".bg-in-app .is-owned .cd-head,.bg-in-app .is-owned .cd-learn-card,.bg-in-app .is-owned .cd-about-card,.bg-in-app .is-owned .cd-community-card,.bg-in-app .is-owned .faq-block{display:none!important}" +
    ".bg-in-app,.bg-in-app body{background:#f8fafc!important}" +
    ".bg-in-app .page{padding-top:8px!important}";
  document.head.appendChild(css);

  // Inside the app a download link does nothing by itself: the app saves the file (lesson_screen.dart).
  var app = window.BizgarhApp;
  if (!app || !app.postMessage) return;
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var name = this.download;
    if (!name || !(this.href.indexOf("blob:") === 0 || this.origin === location.origin)) return click.call(this);
    fetch(this.href).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.blob();
    }).then(function (blob) {
      var reader = new FileReader();
      reader.onload = function () { app.postMessage(JSON.stringify({ name: name, data: reader.result })); };
      reader.readAsDataURL(blob);
    }).catch(function () {
      if (typeof toast === "function") toast("Could not download the file. Try again.");
    });
  };
})();
