// Tính lịch trả gốc + lãi của các khoản vay (dùng chung cho trang Khoản vay và trang Doanh thu).
// Số tiền lưu theo VND. Tháng dạng "YYYY-MM".
const LOANS = (() => {
  const FILE = "data/loans.json";
  const SAP_DEN_HAN = 30;  // còn ≤ 30 ngày → "Sắp đến hạn"

  const ym = (d) => d ? String(d).slice(0, 7) : "";
  const addM = (k, n) => { const d = new Date(+k.slice(0, 4), +k.slice(5) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const diffM = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5) - +a.slice(5));  // số tháng từ a đến b
  const nowKey = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`; };
  const n = (v) => Math.max(0, +v || 0);

  const duNo = (l) => Math.max(0, n(l.giaiNgan) - n(l.gocDaTra));
  const hanMucCon = (l) => n(l.hanMuc) ? Math.max(0, n(l.hanMuc) - duNo(l)) : 0;
  const traCuoiKy = (l) => l.cachTraGoc === "cuoiky" || l.hinhThuc === "Thấu chi";
  // đáo hạn lại: đến hạn thì vay lại khoản mới cùng số tiền → không phát sinh tiền gốc phải trả (0đ), lãi vẫn tính tiếp
  const daoHanLai = (l) => l.cachTraGoc === "daohan" && l.hinhThuc !== "Thấu chi";

  // Danh sách tháng trả gốc (tăng dần), trong khoảng (tháng giải ngân, tháng đáo hạn]
  // lịch gốc riêng theo hợp đồng: { "YYYY-MM": số tiền gốc } (gốc không đều giữa các kỳ)
  const lichGoc = (l) => l.lichGoc && typeof l.lichGoc === "object" && Object.keys(l.lichGoc).length ? l.lichGoc : null;

  function gocDates(l) {
    const lg = lichGoc(l); if (lg) return Object.keys(lg).filter(k => n(lg[k]) > 0).sort();
    if (daoHanLai(l)) return [];
    const end = ym(l.ngayDaoHan);
    if (!end) {
      // chưa có ngày đáo hạn nhưng có số gốc cố định mỗi kỳ → trả dần đến hết dư nợ
      const g = n(l.gocTraTiep); if (!g || traCuoiKy(l)) return [];
      const ky = Math.max(1, Math.round(+l.kyTraGoc || 1)), anchor = ym(l.capNhat) || nowKey(), start = ym(l.ngayGiaiNgan);
      const out = []; let con = Math.ceil(duNo(l) / g - 1e-9);
      for (let k = ym(l.ngayTraGocTiep) || anchor; con > 0 && out.length < 600; k = addM(k, ky)) {
        if (k >= anchor) { out.push(k); con--; } else if (!start || k > start) out.push(k);
      }
      return out;
    }
    if (traCuoiKy(l)) return [end];
    const start = ym(l.ngayGiaiNgan) || addM(end, -120), ky = Math.max(1, Math.round(+l.kyTraGoc || 1));
    const anchor = ym(l.ngayTraGocTiep) || end, out = new Set([end]);
    // lùi / tiến từ mốc theo kỳ, giữ các tháng nằm trong (start, end]
    for (let k = anchor; k > start; k = addM(k, -ky)) if (k <= end) out.add(k);
    for (let k = addM(anchor, ky); k <= end; k = addM(k, ky)) out.add(k);
    return [...out].sort();
  }

  // Lịch trả theo tháng: { "YYYY-MM": { goc, lai, phi, duNoDau } }
  // Mốc là tháng cập nhật số liệu (dư nợ = giải ngân − gốc đã trả tại tháng đó). Trước mốc: suy ngược theo cùng mức gốc/kỳ.
  function schedule(l) {
    const out = {}, rate = n(l.laiSuat) / 100 / 12, dates = gocDates(l);
    // lãi suất mới (nếu có) áp dụng từ tháng điều chỉnh lãi trở đi
    const kDC = n(l.laiSuatMoi) && ym(l.ngayDieuChinhLai), rateAt = (k) => kDC && k >= kDC ? n(l.laiSuatMoi) / 100 / 12 : rate;
    const lg = lichGoc(l);
    const anchor = ym(l.capNhat) || nowKey(), start = ym(l.ngayGiaiNgan), end = ym(l.ngayDaoHan) || (lg ? dates[dates.length - 1] : "");
    const bal0 = duNo(l), future = dates.filter(d => d >= anchor);
    const gocKy = n(l.gocTraTiep) || (future.length ? bal0 / future.length : 0);
    const gocOf = (k) => lg ? n(lg[k]) : gocKy;
    const from = start ? addM(start, 1) : lg && dates[0] < anchor ? dates[0] : anchor, to = (daoHanLai(l) ? "" : end) || addM(anchor, 120);
    // dư nợ đầu tháng mốc; tính ngược cho các tháng trước mốc
    let bal = bal0;
    const past = dates.filter(d => d < anchor && (!start || d > start)).reverse();
    const balAt = {};  // dư nợ đầu tháng, trước khi trả gốc tháng đó
    let b = bal0;
    for (let k = addM(anchor, -1); k >= from; k = addM(k, -1)) {
      if (past.includes(k)) b = Math.min(n(l.giaiNgan) || Infinity, b + gocOf(k));
      balAt[k] = b;
    }
    for (let k = from; k <= to; k = addM(k, 1)) {
      const db = k < anchor ? balAt[k] : bal;
      if (db <= 0 && k >= anchor) break;
      const lai = db * rateAt(k);
      let goc = 0;
      if (dates.includes(k)) goc = k >= anchor ? (k === end ? bal : Math.min(bal, gocOf(k))) : Math.min(db, gocOf(k));
      if (k >= anchor) bal = Math.max(0, bal - goc);
      out[k] = { goc, lai, phi: 0, duNoDau: db };
    }
    if (start && n(l.phiKhac)) (out[start] ||= { goc: 0, lai: 0, phi: 0, duNoDau: n(l.giaiNgan) }).phi = n(l.phiKhac);
    return out;
  }

  const month = (l, k) => { const s = schedule(l)[k]; return s ? { ...s, tong: s.goc + s.lai + s.phi } : { goc: 0, lai: 0, phi: 0, tong: 0, duNoDau: 0 }; };

  function soNgayConLai(l) {
    if (!l.ngayDaoHan) return null;
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((new Date(l.ngayDaoHan + "T00:00:00") - t) / 864e5);
  }
  function tinhTrang(l) {
    if (l.giaiNgan && duNo(l) === 0) return "Đã tất toán";
    const d = soNgayConLai(l);
    if (d === null) return "Bình thường";
    if (d < 0) return daoHanLai(l) ? "Bình thường" : "Quá hạn";
    if (d <= SAP_DEN_HAN) return "Sắp đến hạn";
    return "Bình thường";
  }
  // kỳ trả gốc tiếp theo kể từ tháng này
  function gocTiep(l) {
    const s = schedule(l), k0 = nowKey();
    const k = Object.keys(s).sort().find(k => k >= k0 && s[k].goc > 0);
    return k ? { thang: k, goc: s[k].goc } : null;
  }

  return { FILE, lichGoc, daoHanLai, schedule, month, duNo, hanMucCon, soNgayConLai, tinhTrang, gocTiep, gocDates, nowKey, addM, ym };
})();
