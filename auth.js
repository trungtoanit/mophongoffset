// Xác thực phía client (site tĩnh trên GitHub Pages).
// Lưu ý: chỉ là lớp chặn cơ bản, không thay thế xác thực phía server.
const AUTH_KEY = "mophong_auth";
// SHA-256 của "username:password" tài khoản mặc định
const DEFAULT_HASH = "f5aee9439f352ff346134a8d96acba2ded42405a4fff9494e2582013d1078b47";

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function login(username, password) {
  const hash = await sha256(`${username.trim()}:${password}`);
  if (hash === DEFAULT_HASH) {
    sessionStorage.setItem(AUTH_KEY, JSON.stringify({ user: username.trim(), at: Date.now() }));
    return true;
  }
  return false;
}

function currentUser() {
  try { return JSON.parse(sessionStorage.getItem(AUTH_KEY))?.user || null; } catch { return null; }
}

function requireAuth() {
  if (!currentUser()) location.replace("login.html");
}

function logout() {
  sessionStorage.removeItem(AUTH_KEY);
  location.replace("login.html");
}
