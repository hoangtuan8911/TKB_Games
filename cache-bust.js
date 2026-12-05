/**
 * TKB Games — cache-bust helper for GitHub Pages.
 *
 * Pages serves HTML with cache-control: max-age=600 (không đổi được).
 * Bookmark/open lại trong cửa sổ đó có thể nhận HTML cũ. Script này:
 *  1) fetch build-info.json kèm ?_=Date.now() (bỏ qua cache CDN/browser)
 *  2) nếu SHA mới hơn bản nhúng trong HTML → location.replace(?v=SHA)
 *     (query khác = cache key khác → Pages trả HTML mới từ origin)
 *  3) tránh vòng lặp khi đã ?v= đúng SHA nhưng HTML vẫn chưa kịp deploy
 *
 * file:// : fetch fail → bỏ qua, app vẫn chạy bình thường.
 */
(function () {
  var metaBuild = document.querySelector('meta[name="tkb-build"]');
  var metaRoot = document.querySelector('meta[name="tkb-root"]');
  var embedded = (metaBuild && metaBuild.getAttribute("content")) || "";
  var root = (metaRoot && metaRoot.getAttribute("content")) || "./";
  if (root.slice(-1) !== "/") root += "/";

  var qs = new URLSearchParams(location.search);
  var urlV = qs.get("v") || "";

  function applyVersion(sha) {
    if (!sha) return;
    qs.set("v", sha);
    var next = location.pathname + "?" + qs.toString() + location.hash;

    // HTML đã khớp bản mới: chỉ đồng bộ query trên URL (không reload).
    if (embedded === sha) {
      if (urlV !== sha) {
        try {
          history.replaceState(null, "", next);
        } catch (e) { /* ignore */ }
      }
      return;
    }

    // HTML cũ nhưng URL đã mang đúng SHA mới → Pages chưa kịp; đừng loop.
    if (urlV === sha) return;

    location.replace(next);
  }

  var infoUrl = root + "build-info.json?_=" + Date.now();
  fetch(infoUrl, { cache: "no-store" })
    .then(function (res) {
      if (!res.ok) throw new Error("build-info " + res.status);
      return res.json();
    })
    .then(function (info) {
      applyVersion(info && info.sha);
    })
    .catch(function () {
      /* offline / file:// / network — giữ nguyên trang */
    });
})();
