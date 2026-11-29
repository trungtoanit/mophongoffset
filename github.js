// Đọc / ghi file JSON trong repo qua GitHub API (dùng chung cho các trang).
// Token lưu trong localStorage của trình duyệt, cùng key với trang Doanh thu.
const GH = (() => {
  const REPO = "trungtoanit/mophongoffset", TOKEN_KEY = "mophong_gh_token";
  const shas = {};
  const api = (path) => `https://api.github.com/repos/${REPO}/contents/${path}`;
  const token = () => localStorage.getItem(TOKEN_KEY);
  const headers = () => ({ Accept: "application/vnd.github+json", ...(token() ? { Authorization: `Bearer ${token()}` } : {}) });
  const b64enc = (str) => { let bin = ""; new TextEncoder().encode(str).forEach(b => bin += String.fromCharCode(b)); return btoa(bin); };
  const b64dec = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), c => c.charCodeAt(0)));

  async function load(path) {
    try {
      const res = await fetch(api(path) + "?ref=main", { headers: headers(), cache: "no-store" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`GitHub ${res.status}`);
      const j = await res.json();
      shas[path] = j.sha;
      return JSON.parse(b64dec(j.content));
    } catch {
      // API lỗi / hết lượt → đọc bản tĩnh trên GitHub Pages
      try { return await (await fetch(`${path}?_=${Date.now()}`, { cache: "no-store" })).json(); } catch { return null; }
    }
  }

  async function save(path, obj, message, retry = true) {
    if (!token()) throw new Error("chưa kết nối GitHub");
    const res = await fetch(api(path), {
      method: "PUT", headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify({ message, content: b64enc(JSON.stringify(obj, null, 2) + "\n"), branch: "main", ...(shas[path] ? { sha: shas[path] } : {}) })
    });
    if ((res.status === 409 || res.status === 422) && retry) {
      const r = await fetch(api(path) + "?ref=main", { headers: headers(), cache: "no-store" });
      if (r.ok) shas[path] = (await r.json()).sha;
      return save(path, obj, message, false);
    }
    if (res.status === 401) throw new Error("token sai hoặc đã hết hạn");
    if (res.status === 403 || res.status === 404) {
      const msg = (await res.json().catch(() => ({}))).message || res.status;
      throw new Error(`token chưa có quyền ghi (GitHub: ${msg})`);
    }
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    shas[path] = (await res.json()).content.sha;
  }

  async function connect(t) {
    const res = await fetch(`https://api.github.com/repos/${REPO}`, { headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${t}` } });
    const j = await res.json();
    if (!res.ok || !j.permissions?.push) throw new Error("token không có quyền ghi vào repo");
    localStorage.setItem(TOKEN_KEY, t);
  }

  return { load, save, connect, token, disconnect: () => localStorage.removeItem(TOKEN_KEY) };
})();
