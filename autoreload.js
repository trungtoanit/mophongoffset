// Tự tải lại trang khi có commit mới được deploy lên GitHub Pages.
// Mỗi lần deploy, GitHub Pages đổi header Last-Modified của mọi file → so sánh mỗi 5 giây.
// Trang có thể định nghĩa window.canReload() để hoãn reload (đang gõ, đang lưu…).
(function () {
  const INTERVAL = 5000;
  let base = null;

  async function check() {
    if (document.hidden) return;
    try {
      const res = await fetch(`${location.pathname}?_=${Date.now()}`, { method: "HEAD", cache: "no-store" });
      const version = res.headers.get("last-modified") || res.headers.get("etag");
      if (!version) return;
      if (base === null) { base = version; return; }
      if (version !== base && (!window.canReload || window.canReload())) location.reload();
    } catch { /* mất mạng tạm thời: bỏ qua, thử lại lần sau */ }
  }

  check();
  setInterval(check, INTERVAL);
})();
