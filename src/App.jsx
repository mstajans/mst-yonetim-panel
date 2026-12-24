import React, { useState, useEffect } from "react";

const BACKEND_URL = "https://mst-backend-mauve.vercel.app";

// ============================================================
// REKLAM HARCAMA KAPISI — PANEL TARAFI (24 Ağustos 2026)
// Backend'deki TOTP kapısıyla eşleşir: para harcatan / reklam
// aktifleştiren uçlara istek giderken kullanıcıdan 6 haneli authenticator
// kodu istenir ve "x-mst-totp" başlığıyla gönderilir. Kod yalnız hesap
// sahibinin telefonundadır; panel de yapay zekâ da bu kodu üretemez.
// ============================================================

// Riskli uç mu? Öyleyse insana okunur işlem adını döndürür, değilse null.
function riskliReklamUcu(path, options) {
  const p = String(path || "");
  if (/\/reklam\/kampanya\/[^/]+\/onayla/.test(p)) return "kampanya yayınlama";
  if (p.includes("/reklam/metinden-reklam")) return "metinden reklam kurma";
  if (p.includes("/reklam/organik-reklamlastir")) return "organik gönderiyi reklamlaştırma";
  if (p.includes("/reklam/advantage-kur")) return "Advantage+ kampanya kurma";
  if (p.includes("/reklam/deney-kur")) return "A/B deney kurma";
  if (p.includes("/reklam/aksiyon-uygula")) {
    // Yalnız bütçe artıran aksiyon TOTP ister; duraklatma/kitle onaysız akar.
    try {
      const g = typeof options?.body === "string" ? JSON.parse(options.body) : (options?.body || {});
      if (g?.aksiyon?.tur === "butce_kaydir") return "bütçe artırma";
    } catch { /* gövde okunamadıysa güvenli tarafta kal: isteme */ }
    return null;
  }
  return null;
}

// 6 haneli onay kodunu soran, söze bağlı (promise) küçük modal.
// Vanilla DOM — React ağacından bağımsız çalışır, her yerden çağrılabilir.
function reklamOnayKoduIste(islemAdi) {
  return new Promise((resolve) => {
    if (typeof document === "undefined") { resolve(null); return; }
    const ort = document.createElement("div");
    ort.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(6,10,20,.72);"
      + "display:flex;align-items:center;justify-content:center;padding:20px;"
      + "font-family:system-ui,Segoe UI,Roboto,sans-serif";
    ort.innerHTML =
      '<div style="width:100%;max-width:380px;background:#151D30;border:1px solid #24304a;'
      + 'border-radius:16px;padding:22px;color:#F7F5EF">'
      + '<div style="font-size:16px;font-weight:600;margin-bottom:6px">Reklam onayı gerekli</div>'
      + '<div style="font-size:13px;color:#9fb0c9;line-height:1.55;margin-bottom:14px">Bu işlem gerçek '
      + 'para harcatır ya da reklamı yayına alır (<b style="color:#C5A367">' + (islemAdi || "reklam işlemi")
      + '</b>). Authenticator uygulamandaki 6 haneli kodu gir.</div>'
      + '<input id="mstTotpInput" inputmode="numeric" autocomplete="one-time-code" maxlength="6" '
      + 'placeholder="______" style="width:100%;text-align:center;letter-spacing:8px;font-size:22px;'
      + 'padding:12px;border-radius:10px;border:1px solid #24304a;background:#0b1120;color:#F7F5EF">'
      + '<div id="mstTotpHata" style="color:#e06a6a;font-size:12px;min-height:16px;margin-top:6px"></div>'
      + '<div style="display:flex;gap:10px;margin-top:8px">'
      + '<button id="mstTotpIptal" style="flex:1;background:transparent;color:#9fb0c9;border:1px solid #24304a;'
      + 'border-radius:10px;padding:11px;font-size:14px;cursor:pointer">İptal</button>'
      + '<button id="mstTotpOnay" style="flex:1;background:#C5A367;color:#1a1200;border:0;'
      + 'border-radius:10px;padding:11px;font-weight:600;font-size:14px;cursor:pointer">Onayla</button>'
      + '</div></div>';
    document.body.appendChild(ort);
    const inp = ort.querySelector("#mstTotpInput");
    const hata = ort.querySelector("#mstTotpHata");
    const kapat = (deger) => { try { document.body.removeChild(ort); } catch {} resolve(deger); };
    inp.addEventListener("input", () => { inp.value = inp.value.replace(/\D/g, "").slice(0, 6); });
    const onayla = () => {
      const kod = (inp.value || "").replace(/\D/g, "");
      if (kod.length !== 6) { hata.textContent = "6 haneli kodu gir."; return; }
      kapat(kod);
    };
    ort.querySelector("#mstTotpOnay").addEventListener("click", onayla);
    ort.querySelector("#mstTotpIptal").addEventListener("click", () => kapat(null));
    ort.addEventListener("keydown", (e) => {
      if (e.key === "Enter") onayla();
      else if (e.key === "Escape") kapat(null);
    });
    setTimeout(() => inp.focus(), 30);
  });
}

// ============ Ortak tema (mobil yazar uygulamasıyla aynı marka dili) ============
// ============================================================
// AÇIK TEMA — modern, yüksek okunabilirlik
// Not: Anahtar isimleri (cyan, textLight vb.) eskiden kalma;
// değerleri açık temaya göre yeniden tanımlandı. İsimleri
// değiştirmedim ki kodun tamamı çalışmaya devam etsin.
// ============================================================
// GÜNCELLENDİ (6 Ağu 2026, kullanıcı talebi — "2001 hissi veriyor, 2026'ya
// geçir"): Eski tema (Arial, düz beyaz/mavi) MST'nin aday tarafındaki
// (App.jsx) lacivert/altın kimliğiyle hiç bağlantısı yoktu. Yeni palet bu
// kimliği (koyulaştırılmış altın vurgu) açık zeminde kullanıyor — panel
// hâlâ uzun süre bakılan, veri yoğun bir arayüz olduğu için açık temada
// kalıyor, ama artık "MST'ye ait" görünüyor.
const THEME = {
  bg: "#F7F6F3",           // sayfa zemini — sıcak, yumuşak bej-gri
  panelBg: "#FFFFFF",      // kart/panel zemini — beyaz
  panelBgAlt: "#FBFAF8",   // input/ikincil zemin
  sidebarBg: "#FFFFFF",    // sol menü — beyaz
  border: "#E7E2D8",       // kenarlık — sıcak, yumuşak
  divider: "#F0ECE3",      // ince ayırıcı
  cyan: "#A9762F",         // ANA VURGU — MST altını (koyulaştırılmış, açık zeminde okunaklı)
  secondary: "#6B4BA8",    // ikincil vurgu — mor (değişmedi)
  textLight: "#181510",    // ANA METİN — sıcak koyu ton
  textMuted: "#6B6558",    // ikincil metin
  textFaint: "#A39C8C",    // soluk metin (etiketler)
  success: "#1B7F4B",
  successBg: "rgba(27,127,75,0.10)",
  warn: "#A66A00",
  warnBg: "rgba(166,106,0,0.10)",
  danger: "#B3261E",
  dangerBg: "rgba(179,38,30,0.10)",
  onAccent: "#FFFFFF",
  // YENİ: altın vurgunun yumuşak arka planı — rozet/kart şeritleri için
  cyanBg: "rgba(169,118,47,0.10)",
  altinAcik: "#C9A24B",
};

// Tüm panelde kullanılacak yazı tipleri — Arial yerine modern bir üçlü:
// başlıklar için aday tarafıyla ORTAK olan Cormorant Garamond (marka
// tutarlılığı), gövde için Inter, veri/rakam için JetBrains Mono.
const FONT = "'Inter', -apple-system, 'Segoe UI', sans-serif";
const FONT_DISPLAY = "'Cormorant Garamond', Georgia, serif";
const FONT_MONO = "'JetBrains Mono', 'Consolas', monospace";

// Google Fonts'u belgeye enjekte eder — panelin HTML kabuğuna (index.html)
// erişimimiz yok, bu yüzden React tarafından çalışma zamanında ekleniyor.
// Yalnızca bir kez eklenir (id kontrolüyle tekrar eklenmesi önlenir).
function fontlariYukle() {
  if (typeof document === "undefined" || document.getElementById("mst-panel-fontlar")) return;
  const link = document.createElement("link");
  link.id = "mst-panel-fontlar";
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Capriola&display=swap";
  document.head.appendChild(link);
}

// Bildirim türlerine göre ikonlar
const BILDIRIM_IKON = {
  dekont: "💳", indirimli: "🏷️", reklam: "📣", ceviri: "🌐",
  siparis: "🛍️", destek: "💬", odul: "🎁",
};


// Admin (koyu tema) reklam grafik paleti
const RG_ADMIN = {
  text: THEME.textLight, muted: THEME.textMuted, faint: THEME.textFaint,
  grid: THEME.divider, panel: THEME.panelBg,
  spend: THEME.cyan, imp: THEME.secondary, click: THEME.warn, sale: THEME.success, accent: THEME.cyan,
};

// ReklamGrafikleri — bağımlılıksız saf SVG reklam grafikleri.
// Hem admin (koyu) hem yazar (Veridian açık) panelinde kullanılır.
// Renkler C (palet) prop'undan gelir: { text, muted, faint, grid, panel,
//   spend, imp, click, sale, accent }.

// ---- yardımcılar ----
const fmt = (n) => Number(n || 0).toLocaleString("tr-TR");
const fmtK = (n) => {
  n = Number(n || 0);
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(".0", "") + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(".0", "") + "B";
  return String(Math.round(n));
};
const kisaTarih = (t) => { // "2026-06-14" -> "14/06"
  if (!t) return "";
  const p = String(t).split("-");
  return p.length === 3 ? `${p[2]}/${p[1]}` : t;
};

// ============ ÇizgiTrend: zaman içinde bir metrik ============
function CizgiTrend({ gunluk = [], metrik = "spend", renk, etiket, C, yukseklik = 150 }) {
  const veri = gunluk.filter((g) => g && g.tarih);
  if (veri.length < 2) return <BosGrafik C={C} not="Trend için en az 2 günlük veri gerekli." h={yukseklik} />;
  const W = 640, H = yukseklik, padL = 44, padR = 12, padT = 12, padB = 24;
  const iw = W - padL - padR, ih = H - padT - padB;
  const vals = veri.map((g) => Number(g[metrik] || 0));
  const max = Math.max(...vals, 1);
  const x = (i) => padL + (veri.length === 1 ? iw / 2 : (i / (veri.length - 1)) * iw);
  const y = (v) => padT + ih - (v / max) * ih;
  const cizgi = veri.map((g, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(vals[i]).toFixed(1)}`).join(" ");
  const alan = `${cizgi} L${x(veri.length - 1).toFixed(1)},${(padT + ih).toFixed(1)} L${x(0).toFixed(1)},${(padT + ih).toFixed(1)} Z`;
  const gid = `grad_${metrik}_${Math.random().toString(36).slice(2, 7)}`;
  const etiketAdim = Math.ceil(veri.length / 6);
  const yTicks = [0, 0.5, 1];
  return (
    <div>
      <div style={{ fontSize: 12, color: C.muted, marginBottom: 4, fontWeight: 600 }}>{etiket}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={renk} stopOpacity="0.28" />
            <stop offset="100%" stopColor={renk} stopOpacity="0" />
          </linearGradient>
        </defs>
        {yTicks.map((t, i) => {
          const yy = padT + ih - t * ih;
          return (
            <g key={i}>
              <line x1={padL} y1={yy} x2={W - padR} y2={yy} stroke={C.grid} strokeWidth="1" />
              <text x={padL - 6} y={yy + 3} textAnchor="end" fontSize="9" fill={C.faint} fontFamily="monospace">{fmtK(max * t)}</text>
            </g>
          );
        })}
        <path d={alan} fill={`url(#${gid})`} />
        <path d={cizgi} fill="none" stroke={renk} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {veri.map((g, i) => (
          <circle key={i} cx={x(i)} cy={y(vals[i])} r="2.4" fill={renk} />
        ))}
        {veri.map((g, i) => (i % etiketAdim === 0 || i === veri.length - 1) ? (
          <text key={"t" + i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="9" fill={C.faint} fontFamily="monospace">{kisaTarih(g.tarih)}</text>
        ) : null)}
      </svg>
    </div>
  );
}

// ============ Huni: Gösterim -> Tıklama -> Satış ============
function Huni({ impressions = 0, clicks = 0, conversions = 0, C }) {
  const asamalar = [
    { ad: "Gösterim", v: Number(impressions || 0), renk: C.imp },
    { ad: "Tıklama", v: Number(clicks || 0), renk: C.click },
    { ad: "Satış", v: Number(conversions || 0), renk: C.sale },
  ];
  const max = Math.max(...asamalar.map((a) => a.v), 1);
  const W = 640, barH = 34, gap = 16, padT = 6;
  const H = padT + asamalar.length * (barH + gap);
  const minW = 40;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
      {asamalar.map((a, i) => {
        const w = minW + (a.v / max) * (W - minW - 4);
        const yy = padT + i * (barH + gap);
        const x0 = (W - w) / 2;
        const oncekiV = i > 0 ? asamalar[i - 1].v : null;
        const oran = oncekiV && oncekiV > 0 ? ((a.v / oncekiV) * 100).toFixed(1) : null;
        return (
          <g key={i}>
            <rect x={x0} y={yy} width={w} height={barH} rx="6" fill={a.renk} fillOpacity="0.9" />
            <text x={W / 2} y={yy + barH / 2 - 2} textAnchor="middle" fontSize="12" fontWeight="700" fill="#FFFFFF">{a.ad}</text>
            <text x={W / 2} y={yy + barH / 2 + 11} textAnchor="middle" fontSize="10" fill="#FFFFFF" fillOpacity="0.9" fontFamily="monospace">{fmt(a.v)}</text>
            {oran != null && (
              <text x={W - 4} y={yy - 4} textAnchor="end" fontSize="9.5" fill={C.muted} fontFamily="monospace">↓ %{oran}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ============ Bar: kampanyaları karşılaştır ============
function KarsilastirmaBar({ kampanyalar = [], metrik = "spend", etiket, renk, C }) {
  const veri = kampanyalar.map((k) => ({ ad: k.name || k.kampanya || "—", v: Number(k[metrik] || 0) }))
    .filter((d) => d.v > 0).sort((a, b) => b.v - a.v).slice(0, 8);
  if (!veri.length) return <BosGrafik C={C} not="Karşılaştırma için veri yok." h={120} />;
  const max = Math.max(...veri.map((d) => d.v), 1);
  const satirH = 30, padT = 6;
  const W = 640, H = padT + veri.length * satirH;
  const etiketW = 150, barX = etiketW + 8, barMaxW = W - barX - 60;
  return (
    <div>
      <div style={{ fontSize: 12, color: C.muted, marginBottom: 4, fontWeight: 600 }}>{etiket}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
        {veri.map((d, i) => {
          const yy = padT + i * satirH;
          const w = (d.v / max) * barMaxW;
          const kisaAd = d.ad.length > 22 ? d.ad.slice(0, 21) + "…" : d.ad;
          return (
            <g key={i}>
              <text x={etiketW} y={yy + satirH / 2 + 3} textAnchor="end" fontSize="10.5" fill={C.text}>{kisaAd}</text>
              <rect x={barX} y={yy + 5} width={Math.max(w, 2)} height={satirH - 12} rx="4" fill={renk} fillOpacity="0.85" />
              <text x={barX + Math.max(w, 2) + 6} y={yy + satirH / 2 + 3} fontSize="10" fill={C.muted} fontFamily="monospace">{fmtK(d.v)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ============ Özet kartlar: ROAS, tık maliyeti vb. ============
function OzetKartlar({ spend = 0, impressions = 0, clicks = 0, conversions = 0, C }) {
  const s = Number(spend || 0), imp = Number(impressions || 0), cl = Number(clicks || 0), cv = Number(conversions || 0);
  const roas = s > 0 ? (cv / s) : 0;           // satış / harcama (adet bazlı)
  const cpc = cl > 0 ? (s / cl) : 0;            // tıklama başına maliyet
  const cpa = cv > 0 ? (s / cv) : 0;            // satış başına maliyet
  const ctr = imp > 0 ? (cl / imp) * 100 : 0;   // tıklama oranı
  const kartlar = [
    { etiket: "ROAS (satış/harcama)", deger: roas.toFixed(3), alt: "1₺ başına satış", renk: C.sale },
    { etiket: "Tık. Başına Maliyet", deger: cpc.toFixed(2) + "₺", alt: "CPC", renk: C.click },
    { etiket: "Satış Başına Maliyet", deger: cv > 0 ? cpa.toFixed(2) + "₺" : "—", alt: "CPA", renk: C.spend },
    { etiket: "Tıklama Oranı", deger: "%" + ctr.toFixed(2), alt: "CTR", renk: C.imp },
  ];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10 }}>
      {kartlar.map((k, i) => (
        <div key={i} style={{ background: C.panel, border: `1px solid ${C.grid}`, borderRadius: 10, padding: "12px 14px" }}>
          <div style={{ fontSize: 10.5, color: C.muted, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.4 }}>{k.etiket}</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: k.renk, fontFamily: FONT_MONO, lineHeight: 1 }}>{k.deger}</div>
          <div style={{ fontSize: 10, color: C.faint, marginTop: 4 }}>{k.alt}</div>
        </div>
      ))}
    </div>
  );
}

function BosGrafik({ C, not, h = 120 }) {
  return (
    <div style={{ height: h, display: "flex", alignItems: "center", justifyContent: "center", color: C.faint, fontSize: 12, background: C.panel, border: `1px dashed ${C.grid}`, borderRadius: 10 }}>{not}</div>
  );
}

// ============ Tüm dashboard: kampanya toplamı + günlük seri ============
// Birden çok kampanyanın gunluk serilerini birleştirir (tarih bazında toplar).
function birlestirGunluk(kampanyalar = []) {
  const harita = {};
  kampanyalar.forEach((k) => (k.gunluk || []).forEach((g) => {
    if (!g || !g.tarih) return;
    if (!harita[g.tarih]) harita[g.tarih] = { tarih: g.tarih, spend: 0, impressions: 0, clicks: 0, conversions: 0 };
    harita[g.tarih].spend += Number(g.spend || 0);
    harita[g.tarih].impressions += Number(g.impressions || 0);
    harita[g.tarih].clicks += Number(g.clicks || 0);
    harita[g.tarih].conversions += Number(g.conversions || 0);
  }));
  return Object.values(harita).sort((a, b) => a.tarih.localeCompare(b.tarih));
}

function ReklamDashboard({ kampanyalar = [], C, baslik = "Reklam Performansı" }) {
  const toplam = kampanyalar.reduce((a, k) => ({
    spend: a.spend + Number(k.spend || 0),
    impressions: a.impressions + Number(k.impressions || 0),
    clicks: a.clicks + Number(k.clicks || 0),
    conversions: a.conversions + Number(k.conversions || 0),
  }), { spend: 0, impressions: 0, clicks: 0, conversions: 0 });
  const gunluk = birlestirGunluk(kampanyalar);
  const cokKampanya = kampanyalar.filter((k) => Number(k.spend || 0) > 0).length > 1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <OzetKartlar {...toplam} C={C} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22 }}>
        <div style={{ background: C.panel, border: `1px solid ${C.grid}`, borderRadius: 12, padding: 16 }}>
          <CizgiTrend gunluk={gunluk} metrik="spend" renk={C.spend} etiket="Harcama Trendi (son 30 gün)" C={C} />
        </div>
        <div style={{ background: C.panel, border: `1px solid ${C.grid}`, borderRadius: 12, padding: 16 }}>
          <CizgiTrend gunluk={gunluk} metrik="conversions" renk={C.sale} etiket="Satış Trendi (son 30 gün)" C={C} />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: cokKampanya ? "1fr 1fr" : "1fr", gap: 22 }}>
        <div style={{ background: C.panel, border: `1px solid ${C.grid}`, borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 8, fontWeight: 600 }}>Dönüşüm Hunisi</div>
          <Huni {...toplam} C={C} />
        </div>
        {cokKampanya && (
          <div style={{ background: C.panel, border: `1px solid ${C.grid}`, borderRadius: 12, padding: 16 }}>
            <KarsilastirmaBar kampanyalar={kampanyalar} metrik="spend" etiket="Kampanya Karşılaştırma (harcama)" renk={C.spend} C={C} />
          </div>
        )}
      </div>
    </div>
  );
}


const PLATFORMS = [
  { key: "mst", label: "MST Yayıncılık", badgeBg: THEME.cyan, badgeFg: THEME.onAccent },
  { key: "trendyol", label: "Trendyol", badgeBg: "#0A0A0A", badgeFg: "#FF6A00" },
  { key: "n11", label: "N11", badgeBg: "#5B21B6", badgeFg: "#FFFFFF" },
  { key: "hepsiburada", label: "Hepsiburada", badgeBg: "#FFFFFF", badgeFg: "#FF6000" },
  { key: "pazarama", label: "Pazarama", badgeBg: "#0F2A5C", badgeFg: "#FF2D87" },
  { key: "idefix", label: "İdefix", badgeBg: "#FFFFFF", badgeFg: "#111111" },
];

// Yazarın onayını gerektiren adımlar — admin panelden tamamlayamaz
const ONAY_ADIMLARI = ["kapak", "yazar_onay"];

// API ile senkronlanmayan platformlar — satış ELLE girilir (toplu bildirim gelir)
const MANUEL_PLATFORMLAR = [
  { key: "kitapyurdu", label: "Kitapyurdu", badgeBg: "#1D7A3C", badgeFg: "#FFFFFF" },
  { key: "dr", label: "D&R", badgeBg: "#FFFFFF", badgeFg: "#E4032E" },
];

// 17 ADIMLI YAYIN SÜRECİ — backend ile birebir aynı sıra
const PIPELINE_STAGES = [
  { key: "teslim", label: "Kitap Teslim Alındı" },
  { key: "isbn", label: "ISBN Alımı" },
  { key: "kapak", label: "Kapak Tasarımı", onay: true },
  { key: "tanitim_video", label: "Tanıtım Videosu (Yakında)" },
  { key: "editor", label: "Editörlük Süreci" },
  { key: "bandrol", label: "Bandrol Alımı" },
  { key: "redaksiyon", label: "Redaksiyon", opsiyonel: true },
  { key: "mizanpaj", label: "Mizanpaj / Baskıya Hazırlık" },
  { key: "yazar_onay", label: "Yazar Onayı (Kapak + Editörlük)", onay: true },
  { key: "baskiya_gonderim", label: "Baskıya Gönderim" },
  { key: "satis_video", label: "Satış Videosu Hazırlığı" },
  { key: "on_satis", label: "Ön Satışa Açılma" },
  { key: "depo_giris", label: "Matbaadan Depoya Giriş" },
  { key: "hediye_gonderim", label: "Hediye Kitap Gönderimi" },
  { key: "normal_satis", label: "Normal Satışa Açılma" },
  { key: "dagitim", label: "Dağıtım Ağlarına Yükleme" },
  { key: "yayin", label: "Yayında" },
];

function clonePipeline() {
  return PIPELINE_STAGES.map((s) => ({ ...s, status: "beklemede", approved: s.key === "kapak" ? false : undefined }));
}

// ============ Örnek veri (gerçek admin API'ları bağlanana kadar) ============
const SEED_AUTHORS = [
  {
    id: "zekiye.dogan", name: "Zekiye Doğan", email: "zekiye@example.com", plan: "vip", status: "aktif",
    wallet: { balance: 4200, pendingReceipts: [{ id: "r1", date: "2026-06-30", amount: 3000, note: "Havale dekontu — İş Bankası", file: "dekont_r1.jpg" }] },
    books: [
      { id: "mechul-tren", title: "Meçhul Tren", totalSold: 932, coverApproved: true,
        stock: { mst: 356, trendyol: 189, n11: 214, hepsiburada: 132, pazarama: 41 },
        pipeline: PIPELINE_STAGES.map((s) => ({ ...s, status: "tamamlandi", approved: s.key === "kapak" ? true : undefined })) },
    ],
  },
  {
    id: "oguz.korkut", name: "Oğuz Korkut", email: "oguz@example.com", plan: "standart", status: "aktif",
    wallet: { balance: 0, pendingReceipts: [] },
    books: [
      { id: "desifre", title: "Deşifre", totalSold: 0, coverApproved: false,
        stock: { mst: 0, trendyol: 0, n11: 0, hepsiburada: 0, pazarama: 0 },
        pipeline: clonePipeline().map((s, i) => ({ ...s, status: i < 2 ? "tamamlandi" : i === 2 ? "devam" : "beklemede" })) },
    ],
  },
  {
    id: "elif.demir", name: "Elif Demir", email: "elif@example.com", plan: "profesyonel", status: "aktif",
    wallet: { balance: 650, pendingReceipts: [{ id: "r2", date: "2026-07-01", amount: 1000, note: "Havale dekontu — Garanti BBVA", file: "dekont_r2.jpg" }] },
    books: [
      { id: "kayip-liman", title: "Kayıp Liman", totalSold: 53, coverApproved: true,
        stock: { mst: 8, trendyol: 22, n11: 4, hepsiburada: 9, pazarama: 3 },
        pipeline: PIPELINE_STAGES.map((s) => ({ ...s, status: "tamamlandi", approved: s.key === "kapak" ? true : undefined })) },
    ],
  },
];

// GÜNCELLENDİ (25 Ağu 2026): 9 paket. Eski değerler (standart) alias olarak korunur.
const PLAN_LABELS = {
  dijital: "Dijital Yazar Üyeliği", gorunur: "Görünür Yazar Üyeliği",
  cocuk: "MST Çocuk Kampanya", kademeli: "Kademeli Yayın", baslangic: "Başlangıç Yayın",
  profesyonel: "Profesyonel Büyüme", vip: "VIP Uluslararası Yazar", prestij: "Prestij Yazar Markası",
  sifir_pesin: "Sıfır Peşin Ortak Yayın",
  standart: "Başlangıç Yayın", // eski alias
};
// Paket seçim listesi (admin dropdown'ları) — kod + etiket + fiyat etiketi.
const PAKET_SECENEKLERI = [
  { kod: "dijital", ad: "Dijital Yazar Üyeliği", fiyatEtiket: "1.490₺/ay" },
  { kod: "gorunur", ad: "Görünür Yazar Üyeliği", fiyatEtiket: "3.490₺/ay" },
  { kod: "cocuk", ad: "MST Çocuk Kampanya", fiyatEtiket: "9.900₺" },
  { kod: "kademeli", ad: "Kademeli Yayın", fiyatEtiket: "19.900₺" },
  { kod: "baslangic", ad: "Başlangıç Yayın", fiyatEtiket: "29.900₺" },
  { kod: "profesyonel", ad: "Profesyonel Büyüme", fiyatEtiket: "59.900₺" },
  { kod: "vip", ad: "VIP Uluslararası Yazar", fiyatEtiket: "99.900₺'den" },
  { kod: "prestij", ad: "Prestij Yazar Markası", fiyatEtiket: "179.000₺'den" },
  { kod: "sifir_pesin", ad: "Sıfır Peşin Ortak Yayın", fiyatEtiket: "Peşin yok" },
];

// ============ Küçük yardımcı bileşenler ============
function Badge({ children, fg, bg }) {
  return <span style={{ fontSize: 11, color: fg, background: bg, borderRadius: 20, padding: "3px 10px", fontWeight: 600 }}>{children}</span>;
}

function Btn({ children, onClick, variant = "primary", small, disabled, className, title, style }) {
  // Netlik (24 Ağu): "görünmez düğme" kalmasın — her varyantın belirgin
  // dolgusu/kenarı/gölgesi var. ghost artık şeffaf değil, hafif dolgulu.
  const styles = {
    primary: { bg: THEME.cyan, fg: THEME.onAccent, border: "1px solid transparent", shadow: "0 2px 8px rgba(0,0,0,.28)" },
    ghost:   { bg: "rgba(255,255,255,.06)", fg: THEME.textLight, border: `1px solid ${THEME.border}`, shadow: "0 1px 3px rgba(0,0,0,.18)" },
    danger:  { bg: THEME.dangerBg, fg: THEME.danger, border: "1px solid rgba(255,107,107,.45)", shadow: "0 1px 4px rgba(0,0,0,.2)" },
    success: { bg: THEME.successBg, fg: THEME.success, border: "1px solid rgba(89,227,157,.45)", shadow: "0 1px 4px rgba(0,0,0,.2)" },
  }[variant];
  return (
    <button onClick={onClick} disabled={disabled} title={title} className={className} style={{
      background: styles.bg, color: styles.fg, border: styles.border, borderRadius: 8,
      padding: small ? "7px 13px" : "10px 17px", fontSize: small ? 12 : 13, fontWeight: 600,
      letterSpacing: ".01em", cursor: disabled ? "not-allowed" : "pointer",
      boxShadow: disabled ? "none" : styles.shadow, opacity: disabled ? 0.45 : 1, fontFamily: "inherit",
      display: "inline-flex", alignItems: "center", gap: 7, ...(style || {}),
    }}>{children}</button>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 5, letterSpacing: "0.03em" }}>{label}</div>
      {children}
    </div>
  );
}

const inputStyle = { width: "100%", background: THEME.panelBgAlt, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "9px 10px", fontSize: 13, boxSizing: "border-box", fontFamily: "inherit" };

// ============ Giriş ekranı ============
function AdminLogin({ onLogin }) {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!email.trim() || !pass.trim()) { setError("E-posta ve şifre gerekli."); return; }
    setLoading(true); setError("");
    try {
      const res = await fetch(`${BACKEND_URL}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password: pass }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Giriş başarısız."); setLoading(false); return; }
      onLogin({ token: data.token, admin: data.admin });
    } catch {
      setError("Sunucuya bağlanılamadı.");
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: THEME.bg, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT }}>
      <div style={{ width: 360, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 28 }}>
        <div style={{ fontFamily: FONT, fontSize: 20, fontWeight: 800, color: THEME.textLight, marginBottom: 2 }}>MST Yayıncılık</div>
        <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 22, letterSpacing: "0.05em" }}>YÖNETİM PANELİ</div>
        <Field label="E-POSTA">
          <input style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@mstyayincilik.com" onKeyDown={(e) => e.key === "Enter" && submit()} />
        </Field>
        <Field label="ŞİFRE">
          <input type="password" style={inputStyle} value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        </Field>
        {error && <div style={{ color: THEME.danger, fontSize: 12, marginBottom: 10 }}>{error}</div>}
        <div style={{ marginTop: 6 }}>
          <Btn onClick={submit} disabled={loading}>{loading ? "Giriş yapılıyor..." : "Giriş Yap"}</Btn>
        </div>
      </div>
    </div>
  );
}

// ============ Genel Bakış ============
// ============ Yönetim Paneli AI Asistanı ============
// Panelin kendi yapay zekası: sistemdeki veriyi okur, analiz ve geliştirme notu üretir.
const ASISTAN_HAZIR_SORULAR = [
  { etiket: "Bugün neye bakmalıyım?", soru: "Sistemdeki verilere bakarak bugün önceliklendirmem gereken en kritik 3 şeyi söyle. Her biri için ne yapmam gerektiğini de yaz." },
  { etiket: "Uygulama geliştirme notları", soru: "Yazarların uygulamayı nasıl kullandığına ve AI menajere hangi konuları sorduğuna bakarak uygulamada eksik olan özellikleri, bozuk görünen akışları ve fırsatları başlıklar halinde listele. Her madde için neden böyle düşündüğünü kısaca açıkla." },
  { etiket: "Satışı nasıl artırırım?", soru: "Satış verisine, platform dağılımına ve yazar davranışına bakarak satışı artırmak için somut öneriler ver. Hangi kitaplara ve hangi yazarlara odaklanmam gerektiğini söyle." },
  { etiket: "Riskli yazarlar", soru: "Uzaklaşan, ilgisi azalan veya memnuniyetsizlik sinyali veren yazarlar konusunda ne yapmalıyım? Geri kazanma planı öner." },
  { etiket: "Veri sağlığı", soru: "Verilerde tutarsızlık, eksiklik veya şüpheli görünen bir şey var mı? ISBN'siz kitaplar, hiç satmayan kitaplar ve platform eşleşmeleri açısından değerlendir." },
];


// ============ SATIŞ DAĞILIMI — hangi kitaptan, hangi platformdan ============
// Genel Bakış'ta yalnız toplam satış görünüyordu. Bu bileşen kırılımı açar.
//
// VERİ DÜRÜSTLÜĞÜ: rakamlar gerçek sipariş kaydından değil, başlangıç stoğu
// ile güncel stok FARKINDAN hesaplanıyor. Bu, 4 Ağustos'taki hayali 1000
// satış olayının kaynağıydı — o yüzden uyarı her zaman görünür (madde 9).
// DEĞİŞTİRİLDİ (17 Ağu 2026, Bedirhan: "sadece son gelen sipariş görünse
// yeterli. stok düşmüş, nereden düşmüş, niye düşmüş bilelim yeter"):
//
// Önceki hâl 69 kitaplık tam tabloyu açıyordu — istenen bu değildi. Artık
// varsayılan görünüm SON HAREKETLER: hangi kitap, hangi platform, kaç adet,
// neden. Tam döküm hâlâ var ama kapalı duruyor.
//
// Hareketler, book_stock üzerindeki veritabanı tetikleyicisinden gelir —
// yani gerçekten olmuş olaylar. Satış dağılımı ise hesaplanmış rakam;
// ikisi ayrı ayrı ve farklı etiketlerle gösteriliyor (madde 9).
function SatisDagilimi({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [hareket, setHareket] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [dokumAcik, setDokumAcik] = useState(false);
  const [tumHareket, setTumHareket] = useState(false);
  const [hata, setHata] = useState("");

  const yenile = async () => {
    try {
      const [rh, rv] = await Promise.all([
        authFetch("/api/admin/stok-hareketleri?limit=50"),
        authFetch("/api/admin/satis-dagilimi"),
      ]);
      const [dh, dv] = await Promise.all([rh.json(), rv.json()]);
      if (dh.ok) setHareket(dh);
      if (dv.ok) setVeri(dv); else if (!dh.ok) setHata(dv.error || "Veri alınamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setYukleniyor(false); }
  };

  useEffect(() => { yenile(); }, []);

  if (yukleniyor) return null;
  if (hata) return (
    <div style={{ marginTop: 18, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "12px 16px", fontSize: 12, color: THEME.textMuted }}>
      Stok bilgisi yüklenemedi: {hata}
    </div>
  );

  const zaman = (t) => {
    if (!t) return "";
    const d = new Date(t), fark = (Date.now() - d.getTime()) / 1000;
    if (fark < 60) return "az önce";
    if (fark < 3600) return `${Math.floor(fark / 60)} dk önce`;
    if (fark < 86400) return `${Math.floor(fark / 3600)} saat önce`;
    return d.toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  const hepsi = hareket?.hareketler || [];
  const liste = tumHareket ? hepsi : hepsi.slice(0, 6);
  const son = hepsi[0];

  return (
    <div style={{ marginTop: 18, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>Stok Hareketi</div>
        <div style={{ fontSize: 11.5, color: THEME.textMuted }}>stok nereden, niye düştü</div>
        <div onClick={yenile} style={{ marginLeft: "auto", fontSize: 11.5, color: "#3E8ED0", cursor: "pointer" }}>⟳ Yenile</div>
      </div>

      {/* ---- SON HAREKET: tek bakışta cevap ---- */}
      {son ? (
        <div style={{ marginTop: 12, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "12px 14px" }}>
          <div style={{ fontSize: 10.5, color: THEME.textMuted, letterSpacing: ".05em", textTransform: "uppercase" }}>Son hareket · {zaman(son.tarih)}</div>
          <div style={{ marginTop: 6, fontSize: 15, color: THEME.textLight, fontWeight: 700 }}>
            {son.kitap}
            <span style={{ fontWeight: 400, color: THEME.textMuted, fontSize: 13 }}> — {son.platformAdi}</span>
          </div>
          <div style={{ marginTop: 6, display: "flex", gap: 18, flexWrap: "wrap", alignItems: "baseline" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 14, color: THEME.textLight }}>
              Stok {son.oncekiStok == null ? "—" : son.oncekiStok} → {son.yeniStok}
              {son.degisim != null && son.degisim !== 0 && (
                <b style={{ marginLeft: 8, color: son.degisim < 0 ? "#E06C6C" : "#4FAF7A" }}>
                  {son.degisim > 0 ? "+" : ""}{son.degisim}
                </b>
              )}
            </div>
            {son.satisDegisim ? (
              <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: THEME.textMuted }}>
                Satış {son.satisDegisim > 0 ? "+" : ""}{son.satisDegisim}
              </div>
            ) : null}
          </div>
          <div style={{ marginTop: 8, fontSize: 12, color: son.sebepBilinmiyor ? "#e0ac79" : THEME.textLight }}>
            <span style={{ color: THEME.textMuted }}>Neden: </span>
            {son.sebepBilinmiyor ? "kaynak kaydedilmemiş — bu değişikliği yapan yol henüz sebep yazmıyor" : son.sebep}
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 12, padding: "11px 13px", borderRadius: 7, fontSize: 12, lineHeight: 1.55,
          background: "rgba(62,142,208,.07)", border: "1px solid rgba(62,142,208,.25)", color: "#9dc6e8" }}>
          <b>Henüz hareket kaydı yok.</b> Stok geçmişi 17 Ağustos 2026'da tutulmaya başladı; öncesine ait kayıt yok.
          İlk stok değişikliğinden (sipariş, senkron ya da elle giriş) sonra burada görünecek.
        </div>
      )}

      {/* ---- Önceki hareketler ---- */}
      {hepsi.length > 1 && (
        <div style={{ marginTop: 10 }}>
          {liste.slice(1).map((h) => (
            <div key={h.id} style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "7px 2px", borderTop: `1px solid ${THEME.border}`, fontSize: 12 }}>
              <div style={{ minWidth: 74, color: THEME.textMuted, fontSize: 11 }}>{zaman(h.tarih)}</div>
              <div style={{ flex: 1, color: THEME.textLight }}>
                {h.kitap} <span style={{ color: THEME.textMuted }}>· {h.platformAdi}</span>
                {h.sebep && <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>{h.sebep}</div>}
              </div>
              <div style={{ fontFamily: FONT_MONO, color: h.degisim < 0 ? "#E06C6C" : h.degisim > 0 ? "#4FAF7A" : THEME.textMuted }}>
                {h.degisim == null ? "yeni kayıt" : `${h.degisim > 0 ? "+" : ""}${h.degisim}`}
              </div>
              <div style={{ fontFamily: FONT_MONO, color: THEME.textMuted, minWidth: 46, textAlign: "right" }}>→ {h.yeniStok}</div>
            </div>
          ))}
          {hepsi.length > 6 && (
            <div onClick={() => setTumHareket(!tumHareket)} style={{ marginTop: 8, fontSize: 12, color: "#3E8ED0", cursor: "pointer" }}>
              {tumHareket ? "▴ Daha az" : `▾ Son ${hepsi.length} hareketin tamamı`}
            </div>
          )}
        </div>
      )}

      {/* ---- Tam döküm: artık kapalı geliyor ---- */}
      {veri && veri.kitaplar.length > 0 && (
        <div style={{ marginTop: 14, borderTop: `1px solid ${THEME.border}`, paddingTop: 12 }}>
          <div onClick={() => setDokumAcik(!dokumAcik)} style={{ fontSize: 12.5, color: "#3E8ED0", cursor: "pointer" }}>
            {dokumAcik ? "▴ Tam satış dökümünü gizle" : `▾ Tam satış dökümü (${veri.kitapSayisi} kitap, ${veri.genelToplam.toLocaleString("tr-TR")} adet)`}
          </div>

          {dokumAcik && <SatisDokumu veri={veri} />}
        </div>
      )}
    </div>
  );
}

// Tam döküm — istendiğinde açılır. İçerik değişmedi, sadece varsayılan
// olarak kapalı.
function SatisDokumu({ veri }) {
  const [hepsi, setHepsi] = useState(false);
  const enCok = veri.kitaplar[0]?.toplamSatis || 1;
  const gosterilen = hepsi ? veri.kitaplar : veri.kitaplar.slice(0, 8);

  return (
    <div style={{ marginTop: 10 }}>
      {/* Hesaplanan sayı, doğrulanmış sayı gibi gösterilmiyor. */}
      <div style={{ padding: "8px 11px", borderRadius: 6, fontSize: 11, lineHeight: 1.5,
        background: "rgba(255,138,61,.08)", border: "1px solid rgba(255,138,61,.28)", color: "#e0ac79" }}>
        <b>Hesaplanmış rakam — gerçek sipariş kaydı değil.</b> Başlangıç stoğu ile güncel stok farkından türetilir.
        Bir pazaryerinde ürün yayından kalkarsa stok 0 döner ve sahte satış görünebilir.
        Yukarıdaki "Stok Hareketi" listesi ise gerçek olaylardır.
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        {veri.platformlar.map((pl) => (
          <div key={pl.platform} style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 7, padding: "8px 12px", minWidth: 110 }}>
            <div style={{ fontSize: 17, fontWeight: 800, fontFamily: FONT_MONO, color: THEME.textLight }}>{pl.satis.toLocaleString("tr-TR")}</div>
            <div style={{ fontSize: 10.5, color: THEME.textMuted, letterSpacing: ".03em", textTransform: "capitalize" }}>{pl.platform}</div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 14, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ color: THEME.textMuted, textAlign: "left" }}>
              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Kitap</th>
              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Yazar</th>
              <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>Satış</th>
              <th style={{ padding: "6px 8px", fontWeight: 600, textAlign: "right" }}>Stok</th>
              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Hangi siteden</th>
            </tr>
          </thead>
          <tbody>
            {gosterilen.map((k) => (
              <tr key={k.kitapId} style={{ borderTop: `1px solid ${THEME.border}` }}>
                <td style={{ padding: "8px", color: THEME.textLight, fontWeight: 600 }}>
                  {k.kitap}
                  <div style={{ height: 3, borderRadius: 2, marginTop: 4, background: THEME.border }}>
                    <div style={{ height: "100%", borderRadius: 2, background: "#4FAF7A",
                      width: `${Math.max(2, (k.toplamSatis / enCok) * 100)}%` }} />
                  </div>
                </td>
                <td style={{ padding: "8px", color: THEME.textMuted }}>{k.yazar || "—"}</td>
                <td style={{ padding: "8px", textAlign: "right", fontFamily: FONT_MONO, fontWeight: 700, color: THEME.textLight }}>
                  {k.toplamSatis.toLocaleString("tr-TR")}
                </td>
                <td style={{ padding: "8px", textAlign: "right", fontFamily: FONT_MONO, color: k.toplamStok === 0 ? "#e0ac79" : THEME.textMuted }}>
                  {k.toplamStok}
                </td>
                <td style={{ padding: "8px", color: THEME.textMuted }}>
                  {k.platformlar.filter((pp) => pp.satis > 0).length === 0
                    ? <span style={{ opacity: .6 }}>satış yok</span>
                    : k.platformlar.filter((pp) => pp.satis > 0)
                        .sort((a, b) => b.satis - a.satis)
                        .map((pp) => (
                          <span key={pp.platform} style={{ display: "inline-block", marginRight: 6, marginBottom: 3,
                            background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 20, padding: "2px 9px", fontSize: 11 }}>
                            <span style={{ textTransform: "capitalize" }}>{pp.platform}</span>
                            {" "}<b style={{ color: THEME.textLight }}>{pp.satis}</b>
                          </span>
                        ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {veri.kitaplar.length > 8 && (
        <div onClick={() => setHepsi(!hepsi)} style={{ marginTop: 10, fontSize: 12, color: "#3E8ED0", cursor: "pointer" }}>
          {hepsi ? "▴ Daha az göster" : `▾ Tüm ${veri.kitaplar.length} kitabı göster`}
        </div>
      )}
    </div>
  );
}

function PanelAsistani({ authFetch }) {
  const [cevap, setCevap] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [hata, setHata] = useState("");
  const [soru, setSoru] = useState("");
  const [sonSoru, setSonSoru] = useState("");

  const sor = async (metin) => {
    const s = String(metin || "").trim();
    if (!s || calisiyor) return;
    setCalisiyor(true); setHata(""); setCevap(null); setSonSoru(s);
    try {
      const r = await authFetch("/api/admin/asistan", { method: "POST", body: JSON.stringify({ soru: s }) });
      const d = await r.json();
      if (d.ok) setCevap(d.cevap);
      else setHata(d.error || "Asistan yanıt veremedi.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  return (
    <div style={{ marginTop: 18, background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: "16px 18px" }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: THEME.textLight, marginBottom: 3 }}>MST Asistanı</div>
      <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 12, lineHeight: 1.5, maxWidth: 700 }}>
        Sistemdeki tüm veriyi (yazarlar, kitaplar, satışlar, talepler, uygulama kullanımı) okur ve yorumlar.
        Grafik okuyup yorumu sen yapma — sor, o söylesin.
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 12 }}>
        {ASISTAN_HAZIR_SORULAR.map((h) => (
          <Btn key={h.etiket} small variant="ghost" disabled={calisiyor} onClick={() => sor(h.soru)}>{h.etiket}</Btn>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input
          value={soru} onChange={(e) => setSoru(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { sor(soru); setSoru(""); } }}
          placeholder="Ya da kendi sorunu yaz: 'Hangi yazarım en çok kazandırıyor?'"
          style={{ flex: 1, background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "9px 12px", fontSize: 13, fontFamily: "inherit" }}
        />
        <Btn disabled={calisiyor || !soru.trim()} onClick={() => { sor(soru); setSoru(""); }}>Sor</Btn>
      </div>

      {calisiyor && (
        <div style={{ fontSize: 12.5, color: THEME.textMuted, padding: "10px 0" }}>
          Veriler okunuyor ve analiz ediliyor... (10-20 saniye)
        </div>
      )}
      {hata && (
        <div style={{ fontSize: 12.5, color: THEME.danger, background: THEME.dangerBg, borderRadius: 6, padding: "10px 12px" }}>{hata}</div>
      )}
      {cevap && !calisiyor && (
        <div style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "14px 16px" }}>
          <div style={{ fontSize: 10.5, color: THEME.textFaint, marginBottom: 8 }}>SORU: {sonSoru}</div>
          <div style={{ fontSize: 13.5, color: THEME.textLight, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{cevap}</div>
        </div>
      )}
    </div>
  );
}

// ============ Yazar Aktifliği — Genel Bakış paneli ============
// Amaç: kim aktif, kim uzaklaşıyor, kim kayıp. Geri dönüşüm kampanyasının hedef listesi buradan çıkar.
const SEGMENT_GORUNUM = {
  aktif:         { ad: "Aktif",          alt: "son 7 gün",     renk: "#2E7D32" },
  ilgisiAzalan:  { ad: "İlgisi azalan",  alt: "8-30 gün",      renk: "#C9A227" },
  uyuyan:        { ad: "Uyuyan",         alt: "31-90 gün",     renk: "#E07B39" },
  kayip:         { ad: "Kayıp",          alt: "90+ gün",       renk: "#C0392B" },
  hicGirmemis:   { ad: "Hiç girmemiş",   alt: "kayıt yok",     renk: "#7A7A7A" },
};

function AktiflikPaneli({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState("");
  const [acikSegment, setAcikSegment] = useState(null);

  useEffect(() => {
    let iptal = false;
    authFetch("/api/admin/aktiflik-ozet")
      .then((r) => r.json())
      .then((d) => { if (!iptal) { if (d.ok) setVeri(d); else setHata(d.error || "Aktiflik verisi okunamadı."); } })
      .catch(() => { if (!iptal) setHata("Sunucuya ulaşılamadı."); })
      .finally(() => { if (!iptal) setYukleniyor(false); });
    return () => { iptal = true; };
  }, []);

  if (yukleniyor) return <div style={{ marginTop: 18, fontSize: 12.5, color: THEME.textMuted }}>Yazar aktifliği yükleniyor...</div>;
  if (hata) return (
    <div style={{ marginTop: 18, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 16px", fontSize: 12.5, color: THEME.textMuted }}>
      <b style={{ color: THEME.textLight }}>Yazar Aktifliği</b> — {hata}
    </div>
  );
  if (!veri) return null;

  const segmentler = Object.entries(SEGMENT_GORUNUM);
  const toplamKayit = Object.values(veri.segmentler).reduce((t, n) => t + n, 0);
  const listelenen = acikSegment ? veri.yazarlar.filter((y) => {
    const harita = { aktif: "aktif", ilgisiAzalan: "ilgisi_azalan", uyuyan: "uyuyan", kayip: "kayip", hicGirmemis: "hic_girmemis" };
    return y.segment === harita[acikSegment];
  }) : [];

  return (
    <div style={{ marginTop: 18, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 16px" }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight, marginBottom: 3 }}>Yazar Aktifliği</div>
      <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 12, lineHeight: 1.5 }}>
        Uygulamayı kim kullanıyor, kim uzaklaşıyor. Bir kutuya tıklayınca o gruptaki yazarlar listelenir —
        geri dönüşüm kampanyasının hedef listesi budur.
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 10 }}>
        {segmentler.map(([anahtar, g]) => {
          const sayi = veri.segmentler[anahtar] || 0;
          const secili = acikSegment === anahtar;
          return (
            <div key={anahtar} onClick={() => setAcikSegment(secili ? null : anahtar)}
              style={{ background: secili ? THEME.panelBgAlt : THEME.bg, border: `1px solid ${secili ? g.renk : THEME.border}`,
                borderRadius: 8, padding: "10px 12px", cursor: "pointer" }}>
              <div style={{ fontSize: 20, fontWeight: 800, fontFamily: FONT_MONO, color: g.renk }}>{sayi}</div>
              <div style={{ fontSize: 10.5, color: THEME.textLight, marginTop: 2 }}>{g.ad}</div>
              <div style={{ fontSize: 9.5, color: THEME.textFaint }}>{g.alt}</div>
            </div>
          );
        })}
      </div>

      {toplamKayit > 0 && veri.ilgiAlanlari.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 6 }}>SON 30 GÜN — EN ÇOK KULLANILAN ALANLAR</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {veri.ilgiAlanlari.map((a) => (
              <span key={a.alan} style={{ fontSize: 11, padding: "4px 9px", borderRadius: 20, background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, color: THEME.textLight }}>
                {a.alan} <span style={{ color: THEME.textFaint }}>· {a.yazar} yazar</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {acikSegment && (
        <div style={{ marginTop: 12, borderTop: `1px solid ${THEME.border}`, paddingTop: 10 }}>
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 8 }}>
            {SEGMENT_GORUNUM[acikSegment].ad} — {listelenen.length} yazar
          </div>
          {listelenen.length === 0 ? (
            <div style={{ fontSize: 12, color: THEME.textFaint }}>Bu grupta yazar yok.</div>
          ) : (
            <div style={{ display: "grid", gap: 6 }}>
              {listelenen.map((y) => (
                <div key={y.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, padding: "6px 10px", background: THEME.bg, borderRadius: 6, border: `1px solid ${THEME.border}` }}>
                  <span style={{ color: THEME.textLight }}>{y.name} <span style={{ color: THEME.textFaint, fontSize: 11 }}>{PLAN_LABELS[y.plan] || y.plan}</span></span>
                  <span style={{ color: THEME.textMuted, fontFamily: FONT_MONO, fontSize: 11.5 }}>
                    {y.gecenGun === null ? "hiç giriş yok" : `${y.gecenGun} gün önce`}
                    {y.aiSoru30 > 0 && <span style={{ color: THEME.cyan }}>{" · "}{y.aiSoru30} AI sorusu</span>}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {toplamKayit === 0 && (
        <div style={{ marginTop: 10, fontSize: 11.5, color: THEME.warn }}>
          Henüz aktivite kaydı yok. SQL-yazar-aktivite.sql çalıştırıldıysa, yazarlar uygulamaya girdikçe veri birikmeye başlar.
        </div>
      )}
    </div>
  );
}

function Overview({ authors, onSyncAll, authFetch }) {
  const [idefixTest, setIdefixTest] = useState(null);   // { ok, text, detay }
  const [idefixBusy, setIdefixBusy] = useState(false);

  // EKLENDİ (5 Ağu 2026, kullanıcı sorusu — "yapay zekası gerçek mi test
  // mi, ne durumda"): daha önce bu bilgi yalnızca kodda görülebiliyordu.
  const [aiDurum, setAiDurum] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const aiDurumYukle = async (baglantiDene) => {
    if (aiBusy) return;
    setAiBusy(true);
    try {
      const r = await authFetch(`/api/admin/ai-durum${baglantiDene ? "?baglantiDene=1" : ""}`);
      setAiDurum(await r.json());
    } catch { setAiDurum({ hata: true }); }
    finally { setAiBusy(false); }
  };
  useEffect(() => { aiDurumYukle(false); }, []); // eslint-disable-line

  const [saglik, setSaglik] = useState(null);
  const [saglikBusy, setSaglikBusy] = useState(false);

  const saglikKontrol = async () => {
    if (saglikBusy) return;
    setSaglikBusy(true); setSaglik(null);
    try {
      const r = await authFetch("/api/admin/saglik-kontrol");
      const d = await r.json();
      setSaglik(d.ok ? d : { durum: "sorunlu", ozet: d.error || "Kontrol yapılamadı.", bulgular: [] });
    } catch { setSaglik({ durum: "sorunlu", ozet: "Sunucuya ulaşılamadı.", bulgular: [] }); }
    finally { setSaglikBusy(false); }
  };

  const idefixKontrol = async () => {
    if (idefixBusy) return;
    setIdefixBusy(true); setIdefixTest(null);
    try {
      const r = await authFetch("/api/admin/idefix-test");
      const d = await r.json();
      if (d.ok) {
        const satirlar = [];
        if (d.ornek?.length) {
          satirlar.push(...d.ornek.map((o) => `${o.ad || "(adsız)"} — ISBN: ${o.isbn || "yok"} — stok: ${o.stok}`));
        }
        // Ürün gelmediyse ham yanıtı göster — sebebini anlamak için
        if (!d.toplamUrun) {
          if (d.hamYanit) {
            satirlar.push("── İdefix'in döndüğü yanıt ──");
            satirlar.push(`Yapı: ${d.hamYanit.yapi}`);
            if (d.hamYanit.anahtarlar?.length) satirlar.push(`Alanlar: ${d.hamYanit.anahtarlar.join(", ")}`);
            if (d.hamYanit.ornekVeri) satirlar.push(`Ham veri: ${d.hamYanit.ornekVeri}`);
          }
          if (d.hamHata) {
            satirlar.push("── İstek hatası ──");
            satirlar.push(`HTTP ${d.hamHata.durum || "?"} — ${d.hamHata.mesaj || ""}`);
            if (d.hamHata.govde) satirlar.push(d.hamHata.govde);
          }
          if (!d.hamYanit && !d.hamHata) satirlar.push("(İdefix boş yanıt döndü — envanterde satışa açık ürün görünmüyor)");
        }
        setIdefixTest({ ok: true, text: d.mesaj, detay: satirlar.join("\n") });
      } else {
        setIdefixTest({
          ok: false,
          text: d.error || "Bağlantı kurulamadı.",
          detay: [d.httpDurum ? `HTTP ${d.httpDurum}` : null, d.detay].filter(Boolean).join("\n"),
        });
      }
    } catch {
      setIdefixTest({ ok: false, text: "Sunucuya ulaşılamadı." });
    } finally { setIdefixBusy(false); }
  };

  const totalBooks = authors.reduce((s, a) => s + a.books.length, 0);
  const pendingCovers = authors.reduce((s, a) => s + a.books.filter((b) => !b.coverApproved).length, 0);
  const pendingPayments = authors.reduce((s, a) => s + a.wallet.pendingReceipts.length, 0);
  const totalSold = authors.reduce((s, a) => s + a.books.reduce((s2, b) => s2 + b.totalSold, 0), 0);
  const cards = [
    { label: "TOPLAM YAZAR", value: authors.length },
    { label: "TOPLAM KİTAP", value: totalBooks },
    { label: "TOPLAM SATIŞ", value: totalSold },
    { label: "BEKLEYEN KAPAK ONAYI", value: pendingCovers, warn: pendingCovers > 0 },
    { label: "BEKLEYEN ÖDEME ONAYI", value: pendingPayments, warn: pendingPayments > 0 },
  ];

  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState(null); // { ok, text }
  const runSync = async () => {
    if (syncing) return;
    setSyncing(true); setSyncMsg(null);
    try {
      const res = await onSyncAll();
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const adet = data.updated ?? data.count ?? data.synced ?? data.guncellenen;
        let metin = adet != null ? `Senkronizasyon tamamlandı — ${adet} kayıt güncellendi.` : "Senkronizasyon tamamlandı.";
        // Platform bazında eşleşme raporu
        if (data.eslesme) {
          const e = data.eslesme, c = data.cekilenUrun || {};
          const isim = { mst: "MST", pazarama: "Pazarama", trendyol: "Trendyol", hepsiburada: "Hepsiburada", n11: "N11", idefix: "İdefix" };
          const satirlar = Object.keys(isim).map((k) => {
            const eslesen = e[k] || 0, cekilen = c[k] || 0;
            const uyari = cekilen > 0 && eslesen === 0 ? "  ⚠ hiç eşleşmedi" : "";
            return `${isim[k].padEnd(13)} ${String(eslesen).padStart(3)}/${e.toplamKitap} kitap eşleşti (${cekilen} ürün çekildi)${uyari}`;
          });
          if (e.temizlenenBayatKayit) {
            satirlar.push("", `⚠ ${e.temizlenenBayatKayit} bayat stok kaydı temizlendi (artık eşleşmeyen platformlar)`);
          }
          if (e.hicEslesmeyenOrnekler?.length) {
            satirlar.push("", "Hiçbir platformda eşleşmeyen kitaplar:", ...e.hicEslesmeyenOrnekler.map((o) => `  • ${o}`));
          }
          metin += "\n\n" + satirlar.join("\n");
        }
        setSyncMsg({ ok: true, text: metin });
      } else {
        setSyncMsg({ ok: false, text: data.error || "Senkronizasyon başarısız oldu." });
      }
    } catch {
      setSyncMsg({ ok: false, text: "Sunucuya ulaşılamadı. Bağlantıyı kontrol edin." });
    } finally {
      setSyncing(false);
    }
  };

  const aiRenk = aiDurum?.baglantiTesti?.krediYetersizMi ? THEME.danger
    : aiDurum?.gercekAIcalisiyorMu ? THEME.success : (aiDurum?.testModuAcikMi ? THEME.warn : THEME.danger);
  const aiMetin = !aiDurum ? "Kontrol ediliyor…"
    : aiDurum.hata ? "Kontrol edilemedi"
    : aiDurum.baglantiTesti?.krediYetersizMi ? "KREDİ TÜKENDİ — hemen yükleme gerekiyor"
    : aiDurum.testModuAcikMi ? "TEST MODU — sahte cevap dönüyor, gerçek değil"
    : !aiDurum.anahtarTanimliMi ? "API anahtarı tanımlı değil — sistem çalışmıyor"
    : "GERÇEK — Anthropic API'sine bağlı";

  return (
    <div>
      {/* AI DURUMU (5 Ağu 2026, genişletildi 6 Ağu 2026 — "kredi ne durumda
          onu nasıl kontrol edeceğiz" sorusuna cevap) — "yapay zekası gerçek
          mi test mi, kredisi bitti mi" sorusuna her zaman görülebilir bir
          cevap. NOT: Anthropic'in kalan bakiyeyi (₺ tutarı) sorgulayan bir
          public API'si yok — o rakam yalnızca console.anthropic.com'da,
          giriş yaparak görülebilir. Burada gösterilen "kredi tükendi" tespiti,
          GERÇEK bir istek atıp Anthropic'in döndürdüğü spesifik hatayı
          okumaya dayanır — tahmini bir rakam değildir. Eser inceleme, AI
          Menajer ve AI takip sorusu AYNI anahtarı paylaştığı için tek kontrol
          üçünü de kapsar. */}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8,
                    padding: "14px 18px", marginBottom: 16, display: "flex", alignItems: "center",
                    justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 9, height: 9, borderRadius: "50%", background: aiRenk, flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: THEME.textLight }}>AI Sistemleri — {aiMetin}</div>
            <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>
              Model: {aiDurum?.model || "claude-sonnet-4-6"} · Eser inceleme, AI Menajer, AI takip sorusu (tek anahtar)
              {aiDurum?.baglantiTesti && (
                aiDurum.baglantiTesti.basarili
                  ? ` · Bağlantı testi: ${aiDurum.baglantiTesti.gecikmeMs}ms'de yanıt verdi`
                  : aiDurum.baglantiTesti.krediYetersizMi
                    ? ` · Anthropic hesabındaki kredi bitti — console.anthropic.com/settings/billing üzerinden yükleme yapılmalı`
                    : ` · Bağlantı testi BAŞARISIZ: ${aiDurum.baglantiTesti.hata}`
              )}
            </div>
            {aiDurum?.baglantiTesti?.krediYetersizMi && (
              <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 3 }}>
                Not: kalan bakiye tutarını (₺) panelden gösteremiyoruz — Anthropic bunun için herkese açık bir API sunmuyor, yalnızca console'da manuel görülebiliyor.
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn small variant="ghost" disabled={aiBusy} onClick={() => aiDurumYukle(false)}>Yenile</Btn>
          <Btn small disabled={aiBusy || !aiDurum?.anahtarTanimliMi || aiDurum?.testModuAcikMi}
            onClick={() => aiDurumYukle(true)}>Gerçek Bağlantıyı Dene</Btn>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
        <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, margin: 0 }}>Genel Bakış</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {syncMsg && (
            <pre style={{
              fontSize: 11.5, color: syncMsg.ok ? THEME.textLight : THEME.danger,
              background: syncMsg.ok ? THEME.panelBgAlt : THEME.dangerBg,
              border: `1px solid ${syncMsg.ok ? THEME.border : THEME.danger}`,
              borderRadius: 6, padding: "9px 12px", margin: 0, maxWidth: 460,
              fontFamily: FONT_MONO, whiteSpace: "pre-wrap", lineHeight: 1.55,
            }}>{syncMsg.text}</pre>
          )}
          <Btn onClick={runSync} disabled={syncing}>
            {syncing ? "Senkronize ediliyor…" : "↻ Tüm Sistemi Şimdi Senkronize Et"}
          </Btn>
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 16, lineHeight: 1.5 }}>
        Pazaryerlerindeki (Trendyol, N11, Hepsiburada, Pazarama, WooCommerce) güncel satış ve stok verilerini ISBN eşleştirmesiyle hemen çeker. Otomatik senkronizasyon zaten günde bir kez çalışır; yeni bir ürün yüklediyseniz beklemeden bu butonu kullanabilirsiniz.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        {cards.map((c) => (
          <div key={c.label} style={{ background: THEME.panelBg, border: `1px solid ${c.warn ? "rgba(255,138,61,.35)" : THEME.border}`, borderRadius: 8, padding: 16 }}>
            <div style={{ fontSize: 24, fontWeight: 800, fontFamily: FONT_MONO, color: c.warn ? THEME.warn : THEME.textLight }}>{c.value}</div>
            <div style={{ fontSize: 10.5, color: THEME.textMuted, marginTop: 4, letterSpacing: "0.04em" }}>{c.label}</div>
          </div>
        ))}
      </div>

      {/* EKLENDİ (17 Ağu 2026, Bedirhan: "stok düşüyor ama hangi kitaptan
          geldi sipariş veya hangi siteden geldi göremiyorum"):
          TOPLAM SATIŞ kartı tek bir sayıydı; kırılım veride vardı ama hiç
          gösterilmiyordu. */}
      <SatisDagilimi authFetch={authFetch} />

      <PanelAsistani authFetch={authFetch} />

      <AktiflikPaneli authFetch={authFetch} />

      {/* SİSTEM SAĞLIK KONTROLÜ */}
      <div style={{ marginTop: 18, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight }}>Sistem Sağlık Kontrolü</div>
            <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 2 }}>
              Telif tutarsızlığı, bayat stok, eksik veri gibi sessiz hataları tarar
            </div>
          </div>
          <Btn small disabled={saglikBusy} onClick={saglikKontrol}>
            {saglikBusy ? "Taranıyor..." : "Kontrol Et"}
          </Btn>
        </div>
        {saglik && (
          <div style={{ marginTop: 12 }}>
            <div style={{
              padding: "9px 12px", borderRadius: 6, fontSize: 12.5, fontWeight: 600,
              background: saglik.durum === "saglikli" ? THEME.successBg : saglik.durum === "uyarili" ? THEME.warnBg : THEME.dangerBg,
              color: saglik.durum === "saglikli" ? THEME.success : saglik.durum === "uyarili" ? THEME.warn : THEME.danger,
              border: `1px solid ${saglik.durum === "saglikli" ? THEME.success : saglik.durum === "uyarili" ? THEME.warn : THEME.danger}`,
            }}>
              {saglik.durum === "saglikli" ? "✓ " : saglik.durum === "uyarili" ? "⚠ " : "✗ "}{saglik.ozet}
              {saglik.incelenenKitap != null && (
                <span style={{ fontWeight: 400, opacity: 0.85 }}> ({saglik.incelenenKitap} kitap incelendi)</span>
              )}
            </div>
            {(saglik.bulgular || []).map((b, i) => (
              <div key={i} style={{
                marginTop: 8, padding: "9px 12px", borderRadius: 6, fontSize: 12,
                background: THEME.panelBgAlt,
                borderLeft: `3px solid ${b.seviye === "hata" ? THEME.danger : THEME.warn}`,
              }}>
                <div style={{ fontWeight: 600, color: b.seviye === "hata" ? THEME.danger : THEME.warn }}>
                  {b.seviye === "hata" ? "✗" : "⚠"} {b.baslik}
                  {b.sayi > 0 && <span style={{ marginLeft: 6, fontWeight: 400 }}>({b.sayi} kayıt)</span>}
                </div>
                <div style={{ color: THEME.textMuted, marginTop: 3, lineHeight: 1.55 }}>{b.detay}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* İDEFİX BAĞLANTI TESTİ */}
      <div style={{ marginTop: 18, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight }}>İdefix Bağlantısı</div>
            <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 2 }}>
              API bilgilerinin doğru çalıştığını kontrol eder
            </div>
          </div>
          <Btn small variant="ghost" disabled={idefixBusy} onClick={idefixKontrol}>
            {idefixBusy ? "Kontrol ediliyor..." : "Bağlantıyı Test Et"}
          </Btn>
        </div>
        {idefixTest && (
          <div style={{
            marginTop: 12, padding: "10px 12px", borderRadius: 6, fontSize: 12.5, lineHeight: 1.6,
            background: idefixTest.ok ? THEME.successBg : THEME.dangerBg,
            border: `1px solid ${idefixTest.ok ? THEME.success : THEME.danger}`,
            color: idefixTest.ok ? THEME.success : THEME.danger,
          }}>
            <div style={{ fontWeight: 600 }}>{idefixTest.ok ? "✓ " : "✗ "}{idefixTest.text}</div>
            {idefixTest.detay && (
              <pre style={{ margin: "8px 0 0", fontSize: 11, fontFamily: FONT_MONO, color: THEME.textMuted, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                {idefixTest.detay}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============ Kullanıcı (Admin) Yönetimi ============
// ═══════════════════════════════════════════════════════════════════════
// YAZAR STÜDYO TAKİBİ — 19 Ağustos 2026
//
// Asıl soru "kim hangi adımda" değil, "KİM NE KADARDIR BEKLİYOR". Tıkanan
// yazarı ancak o şikâyet edince öğrenmek sürecin en pahalı hatası: yazar
// üç hafta bekler, kimse fark etmez, sonra telefon gelir.
//
// Eşikler (3 gün sarı, 7 gün kırmızı) SUNUCUDA hesaplanıyor — panel ile
// rapor aynı sayıyı söylesin diye.
// ═══════════════════════════════════════════════════════════════════════
function YazarStudyoTakip({ authFetch }) {
  const [veri, setVeri] = React.useState(null);
  const [yukleniyor, setYukleniyor] = React.useState(true);
  const [mesaj, setMesaj] = React.useState(null);
  const [calisan, setCalisan] = React.useState(null);

  const yukle = React.useCallback(async () => {
    try {
      const r = await authFetch("/api/admin/yazar-studyo/projeler");
      const d = await r.json();
      setVeri(r.ok ? d : null);
      if (!r.ok) setMesaj({ ok: false, text: d.error || "Yüklenemedi." });
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setYukleniyor(false); }
  }, [authFetch]);
  React.useEffect(() => { yukle(); }, [yukle]);

  const hatirlat = async (id, yazarAdi) => {
    setCalisan(id); setMesaj(null);
    try {
      const r = await authFetch(`/api/admin/yazar-studyo/${id}/hatirlat`, { method: "POST", body: "{}" });
      const d = await r.json();
      setMesaj(r.ok ? { ok: true, text: `${yazarAdi || "Yazara"} hatırlatma gönderildi.` }
                    : { ok: false, text: d.error || "Gönderilemedi." });
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setCalisan(null); }
  };

  // ── SÜRECİ BAŞLATMA (22 Ağu 2026) ──
  // Bu kutu olmadan sistemin tamamı ölüydü: sunucu tarafı hazırdı ama
  // yazarın ekranını açan tek uç hiçbir yerden çağrılmıyordu. Yazar giriş
  // yapıp "süreciniz henüz başlamadı" yazısını görüyordu, o kadar.
  //
  // İSTEK ÜZERİNE açılıyor — listeler her takip ekranı açılışında değil,
  // yalnız yeni bir süreç başlatılacağı zaman çekiliyor.
  const [baslatAcik, setBaslatAcik] = React.useState(false);
  const [baslatVeri, setBaslatVeri] = React.useState(null);
  const [baslatYukleniyor, setBaslatYukleniyor] = React.useState(false);
  const [seciliYazar, setSeciliYazar] = React.useState("");
  const [seciliEser, setSeciliEser] = React.useState("");
  // ── Stil örnekleri: bir kez üret (24 Ağu 2026) ──
  const [stilAcik, setStilAcik] = React.useState(false);
  const [stilDurum, setStilDurum] = React.useState(null);   // { toplam, uretilen, stiller:[] }
  const [stilYukleniyor, setStilYukleniyor] = React.useState(false);
  const [stilUretimAktif, setStilUretimAktif] = React.useState(false);
  const [stilSuanki, setStilSuanki] = React.useState("");
  const stilDurumCek = async () => {
    setStilYukleniyor(true);
    try {
      const r = await authFetch("/api/admin/yazar-studyo/stiller");
      const d = await r.json();
      if (r.ok) setStilDurum(d);
    } catch { /* sessiz */ }
    finally { setStilYukleniyor(false); }
  };
  // Serverless 60 sn sınırı için TEK TEK üret: her stil ayrı istek.
  // Zaten üretilmiş olanı sunucu atlar; yani yarıda kalırsa kaldığından sürer.
  const stilleriUret = async () => {
    setStilUretimAktif(true); setMesaj(null);
    try {
      let d = stilDurum;
      if (!d) { await stilDurumCek(); d = stilDurum; }
      const r0 = await authFetch("/api/admin/yazar-studyo/stiller");
      d = await r0.json();
      const eksik = (d.stiller || []).filter((s) => !s.gorselUrl);
      if (!eksik.length) { setMesaj({ ok: true, text: "Tüm stil örnekleri zaten üretilmiş." }); setStilUretimAktif(false); return; }
      let biten = 0, basarisiz = 0, sonHata = "";
      for (let i = 0; i < eksik.length; i++) {
        const s = eksik[i];
        setStilSuanki(`${s.ad} (${i + 1}/${eksik.length})`);
        try {
          const rr = await authFetch("/api/admin/yazar-studyo/stiller/uret", {
            method: "POST", body: JSON.stringify({ kodlar: [s.kod] }),
          });
          const dd = await rr.json().catch(() => ({}));
          if (!rr.ok) {
            // Yetki/kurulum hatası tüm döngüde aynı olur — boşuna sürdürme, dur.
            sonHata = dd.error || `Sunucu ${rr.status} döndü`;
            setMesaj({ ok: false, text: `Üretim durduruldu: ${sonHata}` });
            break;
          }
          if (dd.uretildi?.length) biten += dd.uretildi.length;
          if (dd.basarisiz?.length) { basarisiz += dd.basarisiz.length; sonHata = dd.basarisiz[0]?.hata || sonHata; }
          await stilDurumCek();
        } catch (e) { basarisiz++; sonHata = e?.message || sonHata; }
      }
      setStilSuanki("");
      await stilDurumCek();
      if (biten && !basarisiz && !sonHata) setMesaj({ ok: true, text: `${biten} stil örneği üretildi.` });
      else if (biten) setMesaj({ ok: true, text: `${biten} üretildi, ${basarisiz} başarısız${sonHata ? " — " + sonHata : ""}.` });
      else setMesaj({ ok: false, text: `Hiç üretilemedi${sonHata ? " — " + sonHata : ""}.` });
    } catch (e) { setMesaj({ ok: false, text: "Üretim hatası: " + (e?.message || "") }); }
    finally { setStilUretimAktif(false); }
  };
  const baslatVeriCek = async () => {
    setBaslatYukleniyor(true); setMesaj(null);
    try {
      const r = await authFetch("/api/admin/yazar-studyo/baslatilabilir");
      const d = await r.json();
      if (r.ok) setBaslatVeri(d);
      else setMesaj({ ok: false, text: d.error || "Listeler alınamadı." });
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setBaslatYukleniyor(false); }
  };
  const surecBaslat = async () => {
    setCalisan("baslat"); setMesaj(null);
    try {
      const r = await authFetch("/api/admin/yazar-studyo/otomatik-baslat", {
        method: "POST",
        body: JSON.stringify({ authorId: Number(seciliYazar), adayEserId: Number(seciliEser) }),
      });
      const d = await r.json();
      if (!r.ok) {
        // Sunucunun "not" alanı sebebi anlatıyor (zaten açılmış, metin
        // silinmiş, karakter çıkmadı…). Yutmuyoruz.
        setMesaj({ ok: false, text: [d.error, d.not].filter(Boolean).join(" ") });
        return;
      }
      // Sunucunun uyarıları (ölçek çıpası eksik karakterler) GİZLENMİYOR:
      // çıpası olmayan karakter sayfadan sayfaya küçülüp büyür ve bu,
      // yazar onayladıktan sonra düzeltilemez.
      setMesaj({ ok: true, text: [
        `Süreç başlatıldı — ${d.karakterSayisi ?? "?"} karakter çıkarıldı. Yazar artık stil seçebilir.`,
        ...(d.uyarilar || []),
      ].join(" ") });
      setBaslatAcik(false); setSeciliYazar(""); setSeciliEser("");
      await yukle(); await baslatVeriCek();
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setCalisan(null); }
  };

  // ── SAYFALARI YAZARLA PAYLAŞMA (22 Ağu 2026) ──
  // Yazarın sayfa ekranı ve yorum kutusu vardı; onları GÖRÜNÜR yapan uç
  // hiçbir düğmeye bağlı değildi. Yani "her yorum cevaplanır" sözünün
  // verildiği ekran hiç açılamıyordu.
  const [kitapProjeleri, setKitapProjeleri] = React.useState(null);
  const [paylasAcik, setPaylasAcik] = React.useState(null);   // stüdyo proje id
  const [paylasSecim, setPaylasSecim] = React.useState("");
  const kitapProjeleriCek = async () => {
    try {
      const r = await authFetch("/api/admin/kitap-studyo/projeler");
      const d = await r.json();
      setKitapProjeleri(r.ok ? (d.projeler || []) : []);
    } catch { setKitapProjeleri([]); }
  };
  const sayfalariPaylas = async (studyoId) => {
    setCalisan(`p${studyoId}`); setMesaj(null);
    try {
      const r = await authFetch(`/api/admin/yazar-studyo/${studyoId}/sayfalari-paylas`, {
        method: "POST", body: JSON.stringify({ kitapProjeId: Number(paylasSecim) }),
      });
      const d = await r.json();
      if (!r.ok) { setMesaj({ ok: false, text: [d.error, d.not].filter(Boolean).join(" ") }); return; }
      setMesaj({ ok: true, text: d.ilkPaylasimMi
        ? `${d.paylasilanSayfa} sayfa çifti paylaşıldı, yazara bildirim gitti.`
        : `${d.paylasilanSayfa} sayfa çifti güncellendi (yazar zaten haberdardı, tekrar bildirim gönderilmedi).` });
      setPaylasAcik(null); setPaylasSecim("");
      await yukle();
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setCalisan(null); }
  };

  // ── Maliyet ──
  // İSTEK ÜZERİNE yükleniyor: takip ekranı her açıldığında 5000 satırlık
  // bir toplama yaptırmanın anlamı yok, bu soru her gün sorulmuyor.
  const [maliyet, setMaliyet] = React.useState(null);
  const [maliyetYukleniyor, setMaliyetYukleniyor] = React.useState(false);
  const maliyetYukle = async () => {
    setMaliyetYukleniyor(true); setMesaj(null);
    try {
      const r = await authFetch("/api/admin/yazar-studyo/maliyet");
      const d = await r.json();
      if (r.ok) setMaliyet(d); else setMesaj({ ok: false, text: d.error || "Maliyet raporu alınamadı." });
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setMaliyetYukleniyor(false); }
  };
  // Görsel üretim maliyetleri kuruşun altında olabiliyor. 3 haneye
  // yuvarlamak gerçek gideri "$0.000" diye gösterip yok sayar.
  const usdYaz = (v) => {
    const n = Number(v || 0);
    if (n === 0) return "$0";
    if (n < 0.001) return `$${n.toFixed(6)}`;
    if (n < 1) return `$${n.toFixed(4)}`;
    return `$${n.toFixed(2)}`;
  };

  // ── Devralma talebini kapatma ──
  // İki yol: ek revize hakkı vermek ya da elden hazırlanmış çizimi yüklemek.
  // "Bakıldı" deyip kapatmak YOK — yazarın elinde somut bir şey olmalı.
  const [devirSira, setDevirSira] = React.useState(null);   // "projeId:sira"
  const [devirEkHak, setDevirEkHak] = React.useState(1);
  const [devirUrl, setDevirUrl] = React.useState("");
  const [devirMesaj, setDevirMesaj] = React.useState("");
  const devirGonder = async (projeId, sira) => {
    setCalisan(`d${projeId}:${sira}`); setMesaj(null);
    try {
      const govde = devirUrl.trim()
        ? { gorselUrl: devirUrl.trim(), mesaj: devirMesaj.trim() }
        : { ekHak: Number(devirEkHak) || 1, mesaj: devirMesaj.trim() };
      const r = await authFetch(`/api/admin/yazar-studyo/${projeId}/karakter/${sira}/devral`,
        { method: "POST", body: JSON.stringify(govde) });
      const d = await r.json();
      if (!r.ok) { setMesaj({ ok: false, text: d.error || "Kapatılamadı." }); return; }
      setMesaj({ ok: true, text: "Talep kapatıldı, yazara bildirim gitti." });
      setDevirSira(null); setDevirUrl(""); setDevirMesaj(""); setDevirEkHak(1);
      await yukle();
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setCalisan(null); }
  };

  // Ürün sağlığı raporu da istek üzerine: her açılışta tüm projeleri
  // taramanın günlük takip ekranında yeri yok.
  const [istatistik, setIstatistik] = React.useState(null);
  const [istatYukleniyor, setIstatYukleniyor] = React.useState(false);
  const istatYukle = async () => {
    setIstatYukleniyor(true); setMesaj(null);
    try {
      const r = await authFetch("/api/admin/yazar-studyo/istatistik");
      const d = await r.json();
      if (r.ok) setIstatistik(d); else setMesaj({ ok: false, text: d.error || "Rapor alınamadı." });
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setIstatYukleniyor(false); }
  };

  // ── Sayfa yorumları (Faz 4.2) ──
  // Cevaplanmamış yorumlar takip ekranının parçası: yazar yorum bıraktı
  // ve kimse bakmadıysa, verdiğimiz "her yorum cevaplanır" sözü boşa çıkar.
  const [yorumlar, setYorumlar] = React.useState(null);
  const [yorumYukleniyor, setYorumYukleniyor] = React.useState(false);
  const [acikYanit, setAcikYanit] = React.useState(null);
  const [yanitMetni, setYanitMetni] = React.useState("");
  const yorumlariYukle = React.useCallback(async () => {
    setYorumYukleniyor(true);
    try {
      const r = await authFetch("/api/admin/yazar-studyo/yorumlar");
      const d = await r.json();
      setYorumlar(r.ok ? d : null);
    } catch { /* takip ekranının geri kalanı çalışmaya devam etsin */ }
    finally { setYorumYukleniyor(false); }
  }, [authFetch]);
  React.useEffect(() => { yorumlariYukle(); }, [yorumlariYukle]);

  const yorumKapat = async (id, durum) => {
    // "uygulanmadi" gerekçesiz kapatılamıyor — sunucu da reddediyor,
    // arayüz de sormadan göndermiyor.
    if (durum === "uygulanmadi" && yanitMetni.trim().length < 10) {
      setMesaj({ ok: false, text: "Uygulanmayan yorumu gerekçesiz kapatamazsınız." });
      return;
    }
    setCalisan(`y${id}`); setMesaj(null);
    try {
      const r = await authFetch(`/api/admin/yazar-studyo/yorum/${id}`,
        { method: "POST", body: JSON.stringify({ durum, yanit: yanitMetni.trim() }) });
      const d = await r.json();
      if (!r.ok) { setMesaj({ ok: false, text: d.error || "Kapatılamadı." }); return; }
      setMesaj({ ok: true, text: "Yorum kapatıldı, yazara bildirim gitti." });
      setAcikYanit(null); setYanitMetni("");
      await yorumlariYukle();
    } catch { setMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setCalisan(null); }
  };

  const ASAMA = { stil: "Stil seçimi bekliyor", karakter: "Karakter onayı bekliyor",
    kapak: "Kapak seçimi bekliyor", tamamlandi: "Tamamlandı" };
  const RENK = { kritik: THEME.danger, uyari: THEME.warn, yok: THEME.textMuted };

  if (yukleniyor) return <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor…</div>;

  const o = veri?.ozet || {};
  const kutu = (etiket, deger, renk) => (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8,
      padding: "12px 16px", minWidth: 130 }}>
      <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 4 }}>{etiket}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: renk || THEME.textLight, fontFamily: FONT_MONO }}>{deger}</div>
    </div>
  );

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 6 }}>Yazar Stüdyo Takibi</h2>
      <div style={{ color: THEME.textMuted, fontSize: 12.5, marginBottom: 18 }}>
        Yazarlar kendi kitaplarının stilini seçiyor ve karakterlerini onaylıyor.
        Bu ekran kimin nerede <b>tıkandığını</b> gösterir — {veri?.esikler?.uyariGun ?? 3} günden fazla
        bekleyen sarı, {veri?.esikler?.kritikGun ?? 7} günden fazla bekleyen kırmızı.
      </div>

      {mesaj && (
        <div style={{ marginBottom: 16, fontSize: 13, padding: "10px 14px", borderRadius: 8,
          color: mesaj.ok ? THEME.success : THEME.danger, background: THEME.panelBg,
          border: `1px solid ${mesaj.ok ? THEME.success : THEME.danger}` }}>{mesaj.text}</div>
      )}


      {/* ── STİL ÖRNEKLERİ — BİR KEZ ÜRET ────────────────────────────
          Yazarın stil seçtiği ekran için 25 sabit örnek. Bir kez üretilir,
          bir daha çizdirilmez. Serverless 60 sn sınırı için TEK TEK üretilir;
          zaten üretilmiş olan atlanır (yarıda kalırsa kaldığından sürer). */}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`,
        borderRadius: 10, padding: "13px 16px", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <b style={{ color: THEME.textLight, fontSize: 13.5 }}>Stil örnekleri (bir kez üret)</b>
          <span style={{ color: THEME.textMuted, fontSize: 12 }}>
            Yazarın stil seçebilmesi için gereken sabit örnekler.
          </span>
          <span style={{ flex: 1 }} />
          {stilDurum && (
            <span style={{ fontSize: 12, color: (stilDurum.uretilen >= stilDurum.toplam) ? THEME.success : THEME.warn }}>
              {stilDurum.uretilen}/{stilDurum.toplam} üretildi
            </span>
          )}
          <Btn small variant="ghost" onClick={() => {
            const acilacak = !stilAcik;
            setStilAcik(acilacak);
            if (acilacak && !stilDurum) stilDurumCek();
          }}>{stilAcik ? "Kapat" : "Aç"}</Btn>
        </div>

        {stilAcik && (
          <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
            <div style={{ fontSize: 12, color: THEME.warn, lineHeight: 1.55 }}>
              Her stil bir görsel üretir — <b>ücret doğurur</b>, ama yalnız bir kez.
              Zaten üretilmiş stiller atlanır; üretim yarıda kalırsa tekrar basınca kaldığından sürer.
            </div>
            {stilYukleniyor && <div style={{ fontSize: 12.5, color: THEME.textMuted }}>Durum yükleniyor…</div>}
            {stilUretimAktif && (
              <div style={{ fontSize: 12.5, color: THEME.textLight }}>
                Üretiliyor… {stilSuanki && <b style={{ color: THEME.cyan || THEME.textLight }}>{stilSuanki}</b>}
              </div>
            )}
            {/* Küçük önizleme ızgarası: üretilmiş olanlar görsel, olmayanlar yer tutucu. */}
            {stilDurum?.stiller && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(84px,1fr))", gap: 8 }}>
                {stilDurum.stiller.map((s) => (
                  <div key={s.kod} title={s.ad} style={{
                    borderRadius: 8, overflow: "hidden", border: `1px solid ${THEME.border}`,
                    background: THEME.bg, aspectRatio: "1/1", position: "relative" }}>
                    {s.gorselUrl ? (
                      <img src={s.gorselUrl} alt={s.ad} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center",
                        fontSize: 10, color: THEME.textMuted, textAlign: "center", padding: 4 }}>{s.ad}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <Btn small disabled={stilUretimAktif || (stilDurum && stilDurum.uretilen >= stilDurum.toplam)}
                onClick={stilleriUret}>
                {stilUretimAktif ? "Üretiliyor…"
                  : (stilDurum && stilDurum.uretilen >= stilDurum.toplam) ? "Tümü üretildi ✓"
                  : "Eksik stilleri üret"}
              </Btn>
              <Btn small variant="ghost" onClick={stilDurumCek}>⟳ Durumu yenile</Btn>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 22 }}>
        {kutu("Toplam", o.toplam ?? 0)}
        {kutu("Stil bekleyen", o.stilBekleyen ?? 0)}
        {kutu("Karakter bekleyen", o.karakterBekleyen ?? 0)}
        {kutu("Kapak bekleyen", o.kapakBekleyen ?? 0)}
        {kutu("Tamamlanan", o.tamamlanan ?? 0, THEME.success)}
        {kutu("TIKANAN", o.tikanan ?? 0, o.tikanan ? THEME.danger : THEME.textMuted)}
        {kutu("Revize hakkı dolan", o.hakkiDolan ?? 0, o.hakkiDolan ? THEME.warn : THEME.textMuted)}
        {kutu("Devir bekleyen", o.devralmaBekleyen ?? 0, o.devralmaBekleyen ? THEME.danger : THEME.textMuted)}
      </div>

      {(veri?.projeler || []).length === 0 && (
        <div style={{ color: THEME.textMuted, fontSize: 13, background: THEME.panelBg,
          border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 20 }}>
          Henüz yazar stüdyo süreci başlatılmamış.
        </div>
      )}

      {(veri?.projeler || []).map((p) => (
        <div key={p.id}
          className={`mst-kart mst-giris${!p.tikanma && p.asama !== "tamamlandi" ? " mst-calisiyor" : ""}`}
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
          gap: 14, flexWrap: "wrap", background: THEME.panelBg, borderRadius: 8, marginBottom: 8,
          padding: "13px 16px",
          border: `1px solid ${p.tikanma === "kritik" ? THEME.danger
            : p.tikanma === "uyari" ? THEME.warn : THEME.border}` }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <b style={{ color: THEME.textLight, fontSize: 14 }}>{p.yazarAdi || `Yazar #${p.authorId}`}</b>
              <span style={{ color: THEME.textMuted, fontSize: 13 }}>{p.kitapAdi || "(kitap adı yok)"}</span>
            </div>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 5 }}>
              {ASAMA[p.asama] || p.asama}
              {p.stilAdi && <> · stil: <b style={{ color: THEME.textLight }}>{p.stilAdi}</b></>}
              {p.karakterSayisi > 0 && <> · karakter: <b style={{ color: THEME.textLight }}>{p.onaylanan}/{p.karakterSayisi}</b> onaylı</>}
              {p.toplamRevize > 0 && <> · {p.toplamRevize} revize</>}
            </div>
            {p.hakkiDolan > 0 && (
              <div style={{ color: THEME.warn, fontSize: 12, marginTop: 5 }}>
                ⚠ {p.hakkiDolan} karakterde revize hakkı doldu ve hâlâ onaylanmadı — yazar tıkanmış olabilir.
              </div>
            )}

            {/* ── DEVRALMA TALEPLERİ ────────────────────────────────────
                Yazar "siz yapın" dedi. Bu satır görünmezse çıkış kapısı
                duvara açılmış bir kapı olur. */}
            {(p.devralmaBekleyen || []).map((d) => (
              <div key={d.sira} style={{ marginTop: 8, padding: "10px 12px", borderRadius: 8,
                background: THEME.bg, border: `1px solid ${THEME.warn}` }}>
                <div style={{ fontSize: 12.5, color: THEME.warn }}>
                  <b>Devralma talebi — {d.ad}</b>
                </div>
                <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 4, lineHeight: 1.55 }}>
                  “{d.istek}”
                </div>
                {d.gorselUrl && (
                  <a href={d.gorselUrl} target="_blank" rel="noreferrer"
                    style={{ fontSize: 12, color: THEME.cyan }}>Son çizimi aç</a>
                )}
                {devirSira !== `${p.id}:${d.sira}` ? (
                  <div style={{ marginTop: 8 }}>
                    <Btn small variant="ghost" onClick={() => { setDevirSira(`${p.id}:${d.sira}`); setDevirUrl(""); setDevirMesaj(""); }}>
                      Talebi kapat
                    </Btn>
                  </div>
                ) : (
                  <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                    <div style={{ fontSize: 11.5, color: THEME.textMuted }}>
                      Ya ek revize hakkı verin (istem düzeltildiyse) ya da elden hazırladığınız
                      çizimin https adresini girin. Adres girilirse ek hak dikkate alınmaz.
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, color: THEME.textMuted }}>Ek revize hakkı</span>
                      <input type="number" min={1} max={5} value={devirEkHak}
                        onChange={(e) => setDevirEkHak(e.target.value)}
                        style={{ width: 64, padding: "6px 8px", borderRadius: 6, fontSize: 13,
                          background: THEME.bg, border: `1px solid ${THEME.border}`, color: THEME.textLight }} />
                    </div>
                    <input value={devirUrl} onChange={(e) => setDevirUrl(e.target.value)}
                      placeholder="https://… elden hazırlanan çizimin adresi (isteğe bağlı)"
                      style={{ padding: "8px 10px", borderRadius: 6, fontSize: 13,
                        background: THEME.bg, border: `1px solid ${THEME.border}`, color: THEME.textLight }} />
                    <input value={devirMesaj} onChange={(e) => setDevirMesaj(e.target.value)}
                      placeholder="Yazara iletilecek kısa not (isteğe bağlı)"
                      style={{ padding: "8px 10px", borderRadius: 6, fontSize: 13,
                        background: THEME.bg, border: `1px solid ${THEME.border}`, color: THEME.textLight }} />
                    <div style={{ display: "flex", gap: 8 }}>
                      <Btn small disabled={calisan === `d${p.id}:${d.sira}`}
                        onClick={() => devirGonder(p.id, d.sira)}>
                        {calisan === `d${p.id}:${d.sira}` ? "…" : "Gönder"}
                      </Btn>
                      <Btn small variant="ghost" onClick={() => setDevirSira(null)}>Vazgeç</Btn>
                    </div>
                  </div>
                )}
              </div>
            ))}

          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 11, color: THEME.textMuted }}>bekleme</div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 16, fontWeight: 700, color: RENK[p.tikanma] }}>
                {p.asama === "tamamlandi" ? "—" : `${p.beklemeGun} gün`}
              </div>
            </div>
            {p.asama !== "tamamlandi" && (
              <Btn small variant={p.tikanma === "kritik" ? "danger" : "ghost"}
                disabled={calisan === p.id} onClick={() => hatirlat(p.id, p.yazarAdi)}>
                {calisan === p.id ? "…" : "Hatırlat"}
              </Btn>
            )}
          </div>
        </div>
      ))}

      {/* ── SAYFA YORUMLARI ─────────────────────────────────────────────
          Yazara "her yorum cevaplanır" sözü verildi. O söz ancak bu
          listeye bakılırsa tutulur. */}
      {(yorumlar?.yorumlar || []).length > 0 && (
        <div style={{ marginTop: 26, background: THEME.panelBg, border: `1px solid ${THEME.warn}`,
          borderRadius: 8, padding: "16px 18px" }}>
          <b style={{ color: THEME.textLight, fontSize: 14 }}>
            Cevap bekleyen sayfa yorumu: {yorumYukleniyor ? "…" : yorumlar.bekleyen}
          </b>
          <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 3, marginBottom: 12 }}>
            Yazara her yorumun cevaplanacağı söylendi. Uygulanmayan yorum gerekçesiz kapatılamaz.
          </div>
          {yorumlar.yorumlar.map((y) => (
            <div key={y.id} style={{ padding: "11px 13px", borderRadius: 8, marginBottom: 8,
              background: THEME.bg, border: `1px solid ${THEME.border}` }}>
              <div style={{ fontSize: 12.5, color: THEME.textMuted }}>
                <b style={{ color: THEME.textLight }}>{y.yazarAdi || `Yazar #${y.authorId}`}</b>
                {" · "}{y.kitapAdi || "(kitap adı yok)"}{" · "}{y.sira + 1}. sayfa çifti
              </div>
              <div style={{ fontSize: 13, color: THEME.textLight, marginTop: 6, lineHeight: 1.55 }}>
                “{y.yorum}”
              </div>
              {acikYanit !== y.id ? (
                <div style={{ marginTop: 9 }}>
                  <Btn small variant="ghost" onClick={() => { setAcikYanit(y.id); setYanitMetni(""); }}>
                    Cevapla ve kapat
                  </Btn>
                </div>
              ) : (
                <div style={{ marginTop: 9, display: "grid", gap: 8 }}>
                  <input value={yanitMetni} onChange={(e) => setYanitMetni(e.target.value)}
                    placeholder="Yazara iletilecek not (uygulanmadıysa zorunlu)"
                    style={{ padding: "8px 10px", borderRadius: 6, fontSize: 13,
                      background: THEME.panelBg, border: `1px solid ${THEME.border}`, color: THEME.textLight }} />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Btn small disabled={calisan === `y${y.id}`} onClick={() => yorumKapat(y.id, "uygulandi")}>
                      Uygulandı
                    </Btn>
                    <Btn small variant="ghost" disabled={calisan === `y${y.id}`}
                      onClick={() => yorumKapat(y.id, "uygulanmadi")}>
                      Uygulanmadı
                    </Btn>
                    <Btn small variant="ghost" onClick={() => setAcikYanit(null)}>Vazgeç</Btn>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── ÜRÜN SAĞLIĞI ────────────────────────────────────────────────
          Hangi stiller seçiliyor, yazarlar en çok neyi düzelttiriyor.
          İkinci soru daha değerli: cevap sürekli aynı başlıksa sorun
          revizede değil karakter çıkarımındadır. */}
      <div style={{ marginTop: 26, background: THEME.panelBg, border: `1px solid ${THEME.border}`,
        borderRadius: 8, padding: "16px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <b style={{ color: THEME.textLight, fontSize: 14 }}>Ürün sağlığı</b>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 3 }}>
              Stil seçim dağılımı ve revize deseni. Veri biriktikçe anlamlanır.
            </div>
          </div>
          <Btn small variant="ghost" disabled={istatYukleniyor} onClick={istatYukle}>
            {istatYukleniyor ? "…" : istatistik ? "Yenile" : "Raporu getir"}
          </Btn>
        </div>

        {istatistik && (
          <div style={{ marginTop: 16 }}>
            {/* Yorumlar EN ÜSTTE: ham sayı kimseyi harekete geçirmiyor. */}
            {(istatistik.yorumlar || []).map((y, i) => (
              <div key={i} style={{ fontSize: 12.5, color: THEME.textLight, background: THEME.bg,
                border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 13px",
                marginBottom: 8, lineHeight: 1.55 }}>{y}</div>
            ))}

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "14px 0" }}>
              {kutu("Kitap", istatistik.ozet?.proje ?? 0)}
              {kutu("Karakter", istatistik.ozet?.karakterSayisi ?? 0)}
              {kutu("Karakter başına revize", istatistik.ozet?.karakterBasinaRevize ?? 0)}
              {kutu("Kapak yenileyen", istatistik.ozet?.kapakYenileyen ?? 0)}
              {kutu("Devir talebi", istatistik.ozet?.devralmaTalebi ?? 0,
                istatistik.ozet?.devralmaTalebi ? THEME.warn : THEME.textMuted)}
            </div>

            <div style={{ fontSize: 12, color: THEME.textMuted, margin: "0 0 6px" }}>
              Stil seçimi ({istatistik.ozet?.stilSecen ?? 0} kitap)
            </div>
            {(istatistik.stiller || []).map((s) => (
              <div key={s.kod} style={{ display: "flex", alignItems: "center", gap: 10, padding: "3px 0" }}>
                <span style={{ fontSize: 12.5, width: 160, color: s.adet ? THEME.textLight : THEME.textFaint }}>
                  {s.ad}
                </span>
                <span style={{ flex: 1, height: 8, background: THEME.bg, borderRadius: 4, overflow: "hidden" }}>
                  <span style={{ display: "block", height: "100%", width: `${s.yuzde}%`,
                    background: s.adet ? THEME.cyan : "transparent" }} />
                </span>
                <span style={{ fontFamily: FONT_MONO, fontSize: 12, width: 70, textAlign: "right",
                  color: s.adet ? THEME.textMuted : THEME.textFaint }}>
                  {s.adet} · %{s.yuzde}
                </span>
              </div>
            ))}

            <div style={{ fontSize: 12, color: THEME.textMuted, margin: "18px 0 6px" }}>
              Revize istekleri ({istatistik.revize?.toplamIstek ?? 0} istek)
            </div>
            {(istatistik.revize?.etiketler || []).map((e) => (
              <div key={e.kod} style={{ display: "flex", alignItems: "center", gap: 10, padding: "3px 0" }}>
                <span style={{ fontSize: 12.5, width: 160, color: e.adet ? THEME.textLight : THEME.textFaint }}>
                  {e.ad}
                </span>
                <span style={{ flex: 1, height: 8, background: THEME.bg, borderRadius: 4, overflow: "hidden" }}>
                  <span style={{ display: "block", height: "100%", width: `${e.yuzde}%`,
                    background: e.adet ? THEME.secondary : "transparent" }} />
                </span>
                <span style={{ fontFamily: FONT_MONO, fontSize: 12, width: 70, textAlign: "right",
                  color: e.adet ? THEME.textMuted : THEME.textFaint }}>
                  {e.adet} · %{e.yuzde}
                </span>
              </div>
            ))}
            {/* Yöntemi gizlemek, yaklaşık bir sayıyı kesinmiş gibi göstermek olurdu. */}
            <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 8, lineHeight: 1.5 }}>
              {istatistik.revize?.yontem}
              {istatistik.revize?.siniflanamayan > 0
                && ` ${istatistik.revize.siniflanamayan} istek hiçbir başlığa girmedi.`}
            </div>
          </div>
        )}
      </div>

      {/* ── MALİYET ─────────────────────────────────────────────────────
          "Bu kitap bize kaça mal oldu?" Ücretli ek revizeye fiyat
          konacaksa cevabı buradan gelmeli — tahminden değil. */}
      <div style={{ marginTop: 26, background: THEME.panelBg, border: `1px solid ${THEME.border}`,
        borderRadius: 8, padding: "16px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <b style={{ color: THEME.textLight, fontSize: 14 }}>Üretim maliyeti</b>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 3 }}>
              Yazar ve kitap başına ölçülen görsel üretim gideri. Fiyat, Kitap Stüdyosu &gt; Fiyat ayarından okunuyor.
            </div>
          </div>
          <Btn small variant="ghost" disabled={maliyetYukleniyor} onClick={maliyetYukle}>
            {maliyetYukleniyor ? "…" : maliyet ? "Yenile" : "Raporu getir"}
          </Btn>
        </div>

        {maliyet && (
          <div style={{ marginTop: 16 }}>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
              {kutu("Üretim", maliyet.genel?.adet ?? 0)}
              {kutu("Toplam", usdYaz(maliyet.genel?.usd), THEME.textLight)}
              {kutu("Başarısız", maliyet.genel?.basarisiz ?? 0,
                maliyet.genel?.basarisiz ? THEME.warn : THEME.textMuted)}
              {kutu("Ölçülemeyen", maliyet.genel?.olculemeyen ?? 0,
                maliyet.genel?.olculemeyen ? THEME.warn : THEME.textMuted)}
            </div>

            {/* Eksikliği SÖYLEMEK zorunlu: ölçülemeyen üretim 0 sayılırsa
                toplam olduğundan ucuz görünür ve fiyat yanlış konur. */}
            {maliyet.not && (
              <div style={{ color: THEME.warn, fontSize: 12.5, marginBottom: 14 }}>⚠ {maliyet.not}</div>
            )}
            {maliyet.sinir && (
              <div style={{ color: THEME.warn, fontSize: 12.5, marginBottom: 14 }}>⚠ {maliyet.sinir}</div>
            )}

            <div style={{ fontSize: 12, color: THEME.textMuted, margin: "0 0 6px" }}>Kitap başına</div>
            {(maliyet.projeler || []).length === 0 && (
              <div style={{ color: THEME.textMuted, fontSize: 12.5 }}>Henüz kayıt yok.</div>
            )}
            {(maliyet.projeler || []).map((p) => (
              <div key={p.projeId} style={{ display: "flex", justifyContent: "space-between", gap: 12,
                flexWrap: "wrap", padding: "8px 0", borderBottom: `1px solid ${THEME.border}` }}>
                <div style={{ fontSize: 13, color: THEME.textLight }}>
                  {p.kitapAdi || `Proje #${p.projeId}`}
                  <span style={{ color: THEME.textMuted }}> · {p.yazarAdi || `Yazar #${p.authorId}`}</span>
                  <div style={{ color: THEME.textMuted, fontSize: 11.5, marginTop: 2 }}>
                    {p.adet} üretim
                    {Object.entries(p.amaclar || {}).map(([k, v]) => ` · ${k}: ${v}`).join("")}
                    {p.olculemeyen > 0 && ` · ${p.olculemeyen} ölçülemedi`}
                  </div>
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 14, color: THEME.textLight }}>{usdYaz(p.usd)}</div>
              </div>
            ))}

            <div style={{ fontSize: 12, color: THEME.textMuted, margin: "18px 0 6px" }}>Yazar başına</div>
            {(maliyet.yazarlar || []).map((yz) => (
              <div key={String(yz.authorId)} style={{ display: "flex", justifyContent: "space-between",
                gap: 12, padding: "6px 0", fontSize: 13 }}>
                <span style={{ color: THEME.textLight }}>
                  {yz.yazarAdi || (yz.authorId == null ? "Yazara bağlı değil" : `Yazar #${yz.authorId}`)}
                  <span style={{ color: THEME.textMuted }}> · {yz.adet} üretim</span>
                </span>
                <span style={{ fontFamily: FONT_MONO, color: THEME.textLight }}>{usdYaz(yz.usd)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function KullaniciYonetimi({ authFetch }) {
  const [admins, setAdmins] = React.useState([]);
  const [benimId, setBenimId] = React.useState(null);
  const [msg, setMsg] = React.useState(null);
  // Yeni admin formu
  const [yAd, setYAd] = React.useState("");
  const [yEmail, setYEmail] = React.useState("");
  const [ySifre, setYSifre] = React.useState("");
  // Kendi şifre değiştirme
  const [eski, setEski] = React.useState("");
  const [yeni, setYeni] = React.useState("");
  // EKLENDİ (19 Ağu 2026): backend'de /admin/tasarimcilar uçları (listele,
  // ekle, sil) baştan beri vardı ama panelde KARŞILIĞI YOKTU — yani
  // tasarim.mstyayincilik.com yayına alınsa bile oraya girecek hesabı
  // açmanın hiçbir yolu yoktu. Tasarımcı yönetimi bilerek yöneticinin
  // ekranında duruyor: hesabı yalnız yönetici açar ve yalnız yönetici siler.
  const [tasarimcilar, setTasarimcilar] = React.useState([]);
  const [tAd, setTAd] = React.useState("");
  const [tEmail, setTEmail] = React.useState("");
  const [tSifre, setTSifre] = React.useState("");

  const yukle = async () => {
    try {
      const r = await authFetch("/api/admin/admins");
      const d = await r.json();
      setAdmins(d.admins || []); setBenimId(d.benimId);
    } catch { setAdmins([]); }
  };
  const tasarimcilariYukle = async () => {
    try {
      const r = await authFetch("/api/admin/tasarimcilar");
      const d = await r.json();
      setTasarimcilar(d.tasarimcilar || []);
    } catch { setTasarimcilar([]); }
  };
  React.useEffect(() => { yukle(); tasarimcilariYukle(); }, []);

  const tasarimciEkle = async () => {
    setMsg(null);
    const r = await authFetch("/api/admin/tasarimcilar", {
      // Alan adları backend'in beklediği gibi: ad / eposta / sifre.
      // (name/email gönderilirse uç 400 "Ad ve e-posta gerekli" döner —
      //  test-tasarimci-hesap.js bu uyumu koruyor.)
      method: "POST", body: JSON.stringify({ ad: tAd, eposta: tEmail, sifre: tSifre }) });
    const d = await r.json();
    if (d.ok) {
      setMsg({ ok: true, text: `Tasarımcı hesabı açıldı: ${d.tasarimci?.email || tEmail}. Bu hesap tasarim.mstyayincilik.com'a girer; yönetim paneline GİREMEZ.` });
      setTAd(""); setTEmail(""); setTSifre(""); tasarimcilariYukle();
    } else setMsg({ ok: false, text: d.error });
  };
  const tasarimciSil = async (id, ad) => {
    if (!window.confirm(`${ad} adlı tasarımcının erişimini kapatmak istediğine emin misin?\n\nHesap silinir; ürettiği kitap projeleri SİLİNMEZ.`)) return;
    const r = await authFetch(`/api/admin/tasarimcilar/${id}`, { method: "DELETE" });
    const d = await r.json();
    if (d.ok) { setMsg({ ok: true, text: `${ad} erişimi kapatıldı.` }); tasarimcilariYukle(); }
    else setMsg({ ok: false, text: d.error });
  };

  const adminEkle = async () => {
    setMsg(null);
    const r = await authFetch("/api/admin/admins", { method: "POST", body: JSON.stringify({ name: yAd, email: yEmail, sifre: ySifre }) });
    const d = await r.json();
    if (d.ok) { setMsg({ ok: true, text: d.mesaj }); setYAd(""); setYEmail(""); setYSifre(""); yukle(); }
    else setMsg({ ok: false, text: d.error });
  };
  const sifreDegistir = async () => {
    setMsg(null);
    const r = await authFetch("/api/admin/change-password", { method: "PATCH", body: JSON.stringify({ eskiSifre: eski, yeniSifre: yeni }) });
    const d = await r.json();
    if (d.ok) { setMsg({ ok: true, text: "Şifren değiştirildi." }); setEski(""); setYeni(""); }
    else setMsg({ ok: false, text: d.error });
  };
  const adminSil = async (id, ad) => {
    if (!window.confirm(`${ad} adlı admini silmek istediğine emin misin?`)) return;
    const r = await authFetch(`/api/admin/admins/${id}`, { method: "DELETE" });
    const d = await r.json();
    if (d.ok) { setMsg({ ok: true, text: d.mesaj }); yukle(); }
    else setMsg({ ok: false, text: d.error });
  };

  const inp = { width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 7, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, fontSize: 13, marginBottom: 8 };

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 18 }}>Kullanıcı Yönetimi</h2>
      {msg && <div style={{ marginBottom: 16, fontSize: 13, color: msg.ok ? THEME.success : THEME.danger, background: THEME.panelBg, border: `1px solid ${msg.ok ? THEME.success : THEME.danger}`, borderRadius: 8, padding: "10px 14px" }}>{msg.text}</div>}

      {/* Mevcut adminler */}
      <div style={{ color: THEME.textMuted, fontSize: 12, fontWeight: 600, marginBottom: 10 }}>YÖNETİCİLER</div>
      {admins.map((a) => (
        <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "12px 16px", marginBottom: 8 }}>
          <div>
            <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{a.name} {a.id === benimId && <span style={{ color: THEME.cyan, fontSize: 11 }}>(sen)</span>}</div>
            <div style={{ color: THEME.textMuted, fontSize: 12.5 }}>{a.email}</div>
          </div>
          {a.id !== benimId && <Btn small variant="danger" onClick={() => adminSil(a.id, a.name)}>Sil</Btn>}
        </div>
      ))}

      {/* Yeni admin ekle */}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 10, padding: 18, marginTop: 22 }}>
        <div style={{ color: THEME.cyan, fontWeight: 700, fontSize: 14, marginBottom: 12 }}>+ Yeni Yönetici Ekle</div>
        <input style={inp} placeholder="İsim" value={yAd} onChange={(e) => setYAd(e.target.value)} />
        <input style={inp} placeholder="E-posta" value={yEmail} onChange={(e) => setYEmail(e.target.value)} />
        <input style={inp} type="password" placeholder="Şifre (en az 8 hane)" value={ySifre} onChange={(e) => setYSifre(e.target.value)} />
        <Btn small variant="success" onClick={adminEkle}>Yönetici Ekle</Btn>
      </div>

      {/* Tasarımcı hesapları */}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 18, marginTop: 22 }}>
        <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14, marginBottom: 4 }}>Tasarımcı Hesapları</div>
        <div style={{ color: THEME.textMuted, fontSize: 12, lineHeight: 1.6, marginBottom: 12 }}>
          Bu hesaplar yalnız <b>tasarim.mstyayincilik.com</b>'a girer ve yalnız kitap stüdyosunu görür.
          Satış, stok, sözleşme, telif, yazar verisi ve reklam bütçesine erişemezler — sınır sunucuda,
          arayüzde değil.
        </div>

        {tasarimcilar.length === 0 && (
          <div style={{ color: THEME.textMuted, fontSize: 12.5, marginBottom: 12 }}>
            Henüz tasarımcı hesabı yok.
          </div>
        )}
        {tasarimcilar.map((t) => (
          <div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
            background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 8,
            padding: "10px 14px", marginBottom: 8 }}>
            <div>
              <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 13.5 }}>{t.name}</div>
              <div style={{ color: THEME.textMuted, fontSize: 12 }}>{t.email}</div>
            </div>
            <Btn small variant="danger" onClick={() => tasarimciSil(t.id, t.name)}>Erişimi Kapat</Btn>
          </div>
        ))}

        <div style={{ borderTop: `1px solid ${THEME.border}`, marginTop: 12, paddingTop: 14 }}>
          <div style={{ color: THEME.textLight, fontWeight: 600, fontSize: 13, marginBottom: 10 }}>+ Yeni Tasarımcı</div>
          <input style={inp} placeholder="İsim" value={tAd} onChange={(e) => setTAd(e.target.value)} />
          <input style={inp} placeholder="E-posta" value={tEmail} onChange={(e) => setTEmail(e.target.value)} />
          <input style={inp} type="password" placeholder="Şifre (en az 8 hane)" value={tSifre} onChange={(e) => setTSifre(e.target.value)} />
          <Btn small variant="success" onClick={tasarimciEkle}>Tasarımcı Hesabı Aç</Btn>
        </div>
      </div>

      {/* Kendi şifreni değiştir */}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 18, marginTop: 16 }}>
        <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14, marginBottom: 12 }}>Kendi Şifreni Değiştir</div>
        <input style={inp} type="password" placeholder="Mevcut şifren" value={eski} onChange={(e) => setEski(e.target.value)} />
        <input style={inp} type="password" placeholder="Yeni şifre (en az 8 hane)" value={yeni} onChange={(e) => setYeni(e.target.value)} />
        <Btn small variant="primary" onClick={sifreDegistir}>Şifreyi Güncelle</Btn>
      </div>
    </div>
  );
}

// ============ İndirimli Alım Özeti (denetim) ============
function IndirimliOzet({ session, authFetch }) {
  const [ozet, setOzet] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    let iptal = false;
    authFetch("/api/admin/indirimli-ozet")
      .then((r) => r.json())
      .then((d) => { if (!iptal) { setOzet(d.ozet || []); setLoading(false); } })
      .catch(() => { if (!iptal) setLoading(false); });
    return () => { iptal = true; };
  }, []);
  const toplam = ozet.reduce((s, o) => s + Number(o.toplam_indirimli_adet || 0), 0);
  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 6 }}>Hediye & İndirimli Alım Özeti</h2>
      <div style={{ color: THEME.textMuted, fontSize: 12.5, marginBottom: 18 }}>
        Bu adetler yazarların telif, puan ve ödül hesabına <b>sayılmaz</b>. Toplam indirimli: <b style={{ color: THEME.cyan }}>{toplam} adet</b>
      </div>
      {loading && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}
      {!loading && ozet.length === 0 && (
        <div style={{ color: THEME.textMuted, fontSize: 13, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 20 }}>
          Henüz indirimli alım kaydı yok.
        </div>
      )}
      {ozet.map((o) => (
        <div key={o.author_id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 18px", marginBottom: 8 }}>
          <div>
            <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{o.yazar}</div>
            <div style={{ color: THEME.textFaint, fontSize: 11, marginTop: 3 }}>
              {o.talep_sayisi} kayıt{o.son_alim ? ` · son: ${new Date(o.son_alim).toLocaleDateString("tr-TR")}` : ""}
            </div>
          </div>
          <div style={{ color: THEME.cyan, fontFamily: FONT_MONO, fontSize: 16, fontWeight: 700 }}>{o.toplam_indirimli_adet} adet</div>
        </div>
      ))}
    </div>
  );
}

// ============ İndirimli kitap talepleri ============
function DiscountRequests({ requests, loading, onApprove, onReject, authors, onManualAdd }) {
  const [mAuthor, setMAuthor] = React.useState("");
  const [mBook, setMBook] = React.useState("");
  const [mQty, setMQty] = React.useState("");
  const [mTur, setMTur] = React.useState("indirimli");
  const [mSebep, setMSebep] = React.useState("");
  const [mNote, setMNote] = React.useState("");
  const [mMsg, setMMsg] = React.useState(null);
  const [saving, setSaving] = React.useState(false);

  // Seçili yazarın kitapları (kitap seçimi için)
  const seciliYazar = (authors || []).find((a) => String(a.id) === String(mAuthor));
  const yazarKitaplari = seciliYazar?.books || [];

  const kaydet = async () => {
    if (!mAuthor) { setMMsg({ ok: false, text: "Yazar seçin." }); return; }
    if (!mBook) { setMMsg({ ok: false, text: "Kitap seçin. Kayıt hangi kitaba ait olduğu belirtilmeli." }); return; }
    if (!mQty) { setMMsg({ ok: false, text: "Adet girin." }); return; }
    setSaving(true); setMMsg(null);
    const r = await onManualAdd({ authorId: mAuthor, bookId: mBook, quantity: parseInt(mQty, 10), note: mNote, tur: mTur, sebep: mSebep });
    setSaving(false);
    if (r?.ok) { setMMsg({ ok: true, text: r.mesaj || "Kaydedildi." }); setMQty(""); setMNote(""); setMSebep(""); setMAuthor(""); setMBook(""); }
    else setMMsg({ ok: false, text: r?.error || "Kaydedilemedi." });
  };

  // Yazar değişince kitap seçimini sıfırla
  React.useEffect(() => { setMBook(""); }, [mAuthor]);

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 18 }}>Hediye Gönderim & İndirimli Talepler</h2>

      {/* MANUEL GİRİŞ — telefon/yüz yüze indirimli satışlar için */}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 10, padding: 18, marginBottom: 22 }}>
        <div style={{ color: THEME.cyan, fontWeight: 700, fontSize: 14, marginBottom: 4 }}>+ Manuel Hediye / İndirimli Alım Girişi</div>
        <div style={{ color: THEME.textMuted, fontSize: 12, marginBottom: 14 }}>
          Telefon/yüz yüze indirimli satılan kitapları buradan gir. Bu adetler yazarın telif, puan ve ödül hesabına <b>sayılmaz</b> (çifte kazanç önlenir).
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div style={{ flex: "2 1 200px" }}>
            <label style={{ color: THEME.textMuted, fontSize: 11, display: "block", marginBottom: 4 }}>Yazar</label>
            <select value={mAuthor} onChange={(e) => setMAuthor(e.target.value)} style={{ width: "100%", padding: "9px 10px", borderRadius: 7, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, fontSize: 13 }}>
              <option value="">Yazar seç...</option>
              {(authors || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div style={{ flex: "2 1 200px" }}>
            <label style={{ color: THEME.textMuted, fontSize: 11, display: "block", marginBottom: 4 }}>Kitap</label>
            <select value={mBook} onChange={(e) => setMBook(e.target.value)} disabled={!mAuthor} style={{ width: "100%", padding: "9px 10px", borderRadius: 7, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: mAuthor ? THEME.textLight : THEME.textFaint, fontSize: 13 }}>
              <option value="">{mAuthor ? (yazarKitaplari.length ? "Kitap seç..." : "Bu yazarın kitabı yok") : "Önce yazar seçin"}</option>
              {yazarKitaplari.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
          </div>
          <div style={{ flex: "1 1 90px" }}>
            <label style={{ color: THEME.textMuted, fontSize: 11, display: "block", marginBottom: 4 }}>Adet</label>
            <input type="number" min="1" value={mQty} onChange={(e) => setMQty(e.target.value)} placeholder="0" style={{ width: "100%", boxSizing: "border-box", padding: "9px 10px", borderRadius: 7, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, fontSize: 13 }} />
          </div>
          <div style={{ flex: "1 1 130px" }}>
            <label style={{ color: THEME.textMuted, fontSize: 11, display: "block", marginBottom: 4 }}>Tür</label>
            <select value={mTur} onChange={(e) => setMTur(e.target.value)} style={{ width: "100%", padding: "9px 10px", borderRadius: 7, border: `1px solid ${mTur === "hediye" ? THEME.warn : THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, fontSize: 13, fontWeight: 600 }}>
              <option value="indirimli">🏷️ İndirimli</option>
              <option value="hediye">🎁 Hediye</option>
            </select>
          </div>
          <div style={{ flex: "2 1 160px" }}>
            <label style={{ color: THEME.textMuted, fontSize: 11, display: "block", marginBottom: 4 }}>Sebep</label>
            <input value={mSebep} onChange={(e) => setMSebep(e.target.value)} placeholder={mTur === "hediye" ? "Örn: fuar standı" : "Örn: yazar talebi"} style={{ width: "100%", boxSizing: "border-box", padding: "9px 10px", borderRadius: 7, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, fontSize: 13 }} />
          </div>
          <div style={{ flex: "2 1 160px" }}>
            <label style={{ color: THEME.textMuted, fontSize: 11, display: "block", marginBottom: 4 }}>Not (opsiyonel)</label>
            <input value={mNote} onChange={(e) => setMNote(e.target.value)} placeholder="Örn: imza günü" style={{ width: "100%", boxSizing: "border-box", padding: "9px 10px", borderRadius: 7, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, fontSize: 13 }} />
          </div>
          <Btn small variant="success" onClick={kaydet} disabled={saving}>{saving ? "..." : "Kaydet"}</Btn>
        </div>
        {/* Türün telife etkisi — yanlış giriş yapılmasın diye açıkça yazıyoruz */}
        <div style={{ marginTop: 8, fontSize: 11.5, color: mTur === "hediye" ? THEME.warn : THEME.textMuted, background: mTur === "hediye" ? THEME.warnBg : "transparent", padding: mTur === "hediye" ? "6px 10px" : 0, borderRadius: 6 }}>
          {mTur === "hediye"
            ? "🎁 Hediye: Telif hesabından düşülür (gerçek satış değil). Stoğu MST sitesinden ELLE düşmeyi unutmayın."
            : "🏷️ İndirimli: Telif hesabından düşülür. Stoğu MST sitesinden elle düşmeyi unutmayın."}
        </div>
        {mMsg && <div style={{ marginTop: 10, fontSize: 12.5, color: mMsg.ok ? THEME.success : THEME.danger }}>{mMsg.text}</div>}
      </div>

      <div style={{ color: THEME.textMuted, fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Uygulamadan Gelen Talepler</div>
      {loading && requests.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}
      {!loading && requests.length === 0 && (
        <div style={{ color: THEME.textMuted, fontSize: 13, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 20 }}>
          Bekleyen talep yok.
        </div>
      )}
      {requests.map((r) => (
        <div key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 18px", marginBottom: 10 }}>
          <div>
            <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{r.author_name}</div>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 2 }}>
              {r.book_title || "Kitap belirtilmemiş"} · <span style={{ color: THEME.cyan, fontFamily: FONT_MONO }}>{r.quantity} adet</span>
            </div>
            {r.note && <div style={{ color: THEME.textFaint, fontSize: 12, marginTop: 4, fontStyle: "italic" }}>"{r.note}"</div>}
            <div style={{ color: THEME.textFaint, fontSize: 10.5, marginTop: 4 }}>{new Date(r.created_at).toLocaleDateString("tr-TR")}</div>
          </div>
          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            <Btn small variant="success" onClick={() => onApprove(r.id)}>Onayla</Btn>
            <Btn small variant="danger" onClick={() => onReject(r.id)}>Reddet</Btn>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============ Kapsamlı Reklam Başvuruları (Hat 2) ============
// Yazar başvurur → burada kalem kalem teklif hazırlanır → yazar onaylar → yürütülür → rapor.
// Komisyon yok; kalemler yazara olduğu gibi gösterilir.
const TEKLIF_DURUM = {
  basvuru:     { ad: "Yeni başvuru",  renk: "#C0392B" },
  teklif_hazir:{ ad: "Teklif iletildi", renk: "#C9A24B" },
  onaylandi:   { ad: "Yazar onayladı", renk: "#2E7D32" },
  reddedildi:  { ad: "Reddedildi",    renk: "#7A7A7A" },
  yurutuluyor: { ad: "Yürütülüyor",   renk: "#2D6A4F" },
  tamamlandi:  { ad: "Tamamlandı",    renk: "#7A7A7A" },
  iptal:       { ad: "İptal",         renk: "#7A7A7A" },
};

// ───────────────────────────────────────────────────────────────────────
// İNDİRME DOSYA ADI
//
// Tarayıcı `a.download` niteliğinde ASCII dışı karakter gördüğünde bazı
// ortamlarda niteliği tümden yok sayıyor ve dosya "download" adıyla
// iniyor (Chromium'da doğrulandı). Ayrıca Türkçe adlı dosyalar e-kitap
// okuyuculara ve matbaa FTP'lerine aktarılırken bozuluyor. Bu yüzden
// indirilen her dosyanın adını ASCII'ye çeviriyoruz — ekranda görünen
// kitap adı elbette Türkçe kalıyor, değişen yalnızca dosya adı.
// ───────────────────────────────────────────────────────────────────────
const ASCII_HARF = { ç: "c", Ç: "C", ğ: "g", Ğ: "G", ı: "i", I: "I", İ: "I", i: "i",
  ö: "o", Ö: "O", ş: "s", Ş: "S", ü: "u", Ü: "U", â: "a", Â: "A", î: "i", Î: "I", û: "u", Û: "U" };
function dosyaAdiSadelestir(ad, yedek) {
  const temiz = String(ad || "")
    .replace(/[çÇğĞıIİiöÖşŞüÜâÂîÎûÛ]/g, (h) => ASCII_HARF[h] || h)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 _-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/ /g, "-")
    .replace(/-+/g, "-")
    .slice(0, 90)
    .replace(/^-|-$/g, "");
  return temiz || yedek || "dosya";
}

// ============ SENKRON UYARILARI — ani stok düşüşü karantinası ============
// Ürün pazaryerinde yayından kalkarsa API stok 0 döndürür ve sistem bunu
// "hepsi satıldı" sanır. Bu ekran o kayıtları yazmadan önce insana sorar.
function SenkronUyarilari({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [gecmis, setGecmis] = useState([]);
  const [mesaj, setMesaj] = useState("");
  const [notlar, setNotlar] = useState({});
  const [calisiyor, setCalisiyor] = useState(false);
  const [gecmisAcik, setGecmisAcik] = useState(false);

  const kutu = { background: THEME.cardBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 16, marginBottom: 14 };
  const inputStyle = { background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "8px 11px", fontSize: 13, fontFamily: "inherit", width: "100%", boxSizing: "border-box" };

  const yukle = async () => {
    try {
      const r = await authFetch("/api/admin/senkron-uyarilari");
      setVeri(await r.json());
      const g = await authFetch("/api/admin/senkron-uyari-gecmisi");
      setGecmis((await g.json()).gecmis || []);
    } catch { setMesaj("Sunucuya ulaşılamadı."); }
  };
  useEffect(() => { yukle(); }, []);

  const karar = async (id, tip) => {
    if (calisiyor) return; setCalisiyor(true); setMesaj("");
    try {
      const r = await authFetch(`/api/admin/senkron-uyarilari/${id}/${tip}`, {
        method: "POST", body: JSON.stringify({ not: notlar[id] || "" }) });
      const v = await r.json();
      setMesaj(v.ok
        ? (tip === "onayla"
            ? `Onaylandı — stok ${v.yazilanStok} yazıldı, ${v.hesaplananSatis} satış hesaplandı.`
            : `Reddedildi — stok ${v.korunanStok} olarak korundu.`)
        : (v.error || "İşlem yapılamadı."));
      if (v.ok) yukle();
    } catch { setMesaj("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, margin: 0 }}>Senkron Uyarıları</h2>
        <button onClick={yukle} style={{ ...inputStyle, width: "auto", cursor: "pointer" }}>Yenile</button>
      </div>
      <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 14 }}>
        Bir pazaryerinde stok aniden düşerse sistem <b>yazmayı bekletir</b>. Bu genellikle ürünün
        yayından kalktığı veya listeden düştüğü anlamına gelir — satış değil. Onaylayana kadar
        mevcut stok korunur.
      </div>
      {mesaj && <div style={{ ...kutu, color: THEME.cyan, fontSize: 13 }}>{mesaj}</div>}

      <div style={kutu}>
        <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
          Onay bekleyen ({veri?.toplam ?? 0})
        </div>
        {!veri?.uyarilar?.length && (
          <div style={{ color: THEME.textMuted, fontSize: 13 }}>Bekleyen uyarı yok — senkron temiz.</div>
        )}
        {(veri?.uyarilar || []).map(u => (
          <div key={u.id} style={{ padding: "11px 6px", borderTop: `1px solid ${THEME.border}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ color: THEME.textLight, fontSize: 13.5, fontWeight: 600 }}>{u.title}</div>
                <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
                  {u.platform} · stok <b style={{ color: THEME.textLight }}>{u.onceki_stok}</b>
                  {" → "}<b style={{ color: "#C0392B" }}>{u.gelen_stok}</b>
                  {u.baslangic_stok != null && ` · başlangıç ${u.baslangic_stok}`}
                  {u.isbn && ` · ISBN ${u.isbn}`}
                </div>
                <div style={{ fontSize: 11.5, color: "#C0392B", marginTop: 3 }}>
                  {u.sebep === "sifira_dustu"
                    ? "Stok sıfıra düştü — ürün yayından kalkmış olabilir"
                    : `Ani düşüş (%${u.dusus_orani}) — olağandışı`}
                </div>
                {u.baslangic_stok != null && (
                  <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 3 }}>
                    Onaylarsanız <b>{Math.max(0, u.baslangic_stok - u.gelen_stok)}</b> satış hesaplanacak.
                  </div>
                )}
              </div>
            </div>
            <input value={notlar[u.id] || ""} onChange={e => setNotlar({ ...notlar, [u.id]: e.target.value })}
              placeholder="Not (ör. pazaryerinde kontrol edildi, ürün pasif)" style={{ ...inputStyle, marginTop: 8, marginBottom: 6 }} />
            <div style={{ display: "flex", gap: 8 }}>
              <button disabled={calisiyor} onClick={() => karar(u.id, "reddet")}
                style={{ background: "#2E7D32", color: "#FFFFFF", border: "none", borderRadius: 4,
                         padding: "8px 16px", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
                Reddet — stoğu koru
              </button>
              <button disabled={calisiyor} onClick={() => karar(u.id, "onayla")}
                style={{ background: "transparent", color: "#C0392B", border: "1px solid #C0392B", borderRadius: 4,
                         padding: "8px 16px", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
                Onayla — gerçek satış
              </button>
            </div>
          </div>
        ))}
        {veri?.uyarilar?.length > 0 && (
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 10, paddingTop: 8, borderTop: `1px solid ${THEME.border}` }}>
            Emin değilseniz <b>Reddet</b> seçin — stok korunur, bir sonraki senkronda tekrar sorulur.
            Onaylamak hayali satış ve telif üretebilir.
          </div>
        )}
      </div>

      <div style={kutu}>
        <div onClick={() => setGecmisAcik(!gecmisAcik)}
          style={{ display: "flex", justifyContent: "space-between", cursor: "pointer" }}>
          <span style={{ color: THEME.textLight, fontWeight: 700, fontSize: 13 }}>Karar geçmişi ({gecmis.length})</span>
          <span style={{ color: THEME.textMuted }}>{gecmisAcik ? "▾" : "▸"}</span>
        </div>
        {gecmisAcik && (gecmis.length ? gecmis.map(g => (
          <div key={g.id} style={{ padding: "7px 4px", borderTop: `1px solid ${THEME.border}`, fontSize: 12 }}>
            <span style={{ color: THEME.textLight }}>{g.title}</span>
            <span style={{ color: THEME.textMuted }}> · {g.platform} · {g.onceki_stok} → {g.gelen_stok} · </span>
            <span style={{ color: g.durum === "onaylandi" ? "#C9A227" : "#2E7D32", fontWeight: 700 }}>
              {g.durum === "onaylandi" ? "onaylandı" : "reddedildi"}
            </span>
            <span style={{ color: THEME.textMuted }}> · {g.karar_veren}</span>
            {g.karar_notu && <div style={{ color: THEME.textMuted, fontSize: 11.5 }}>{g.karar_notu}</div>}
          </div>
        )) : <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 6 }}>Henüz karar verilmemiş.</div>)}
      </div>
    </div>
  );
}

// ============ Demo Hesaplar — yazar adayı satış provası ============
// Satış ekibi aday için kişisel demo oluşturur, bağlantıyı gönderir.
// Adayın hangi adıma kadar geldiği takip edilir — nerede bıraktığı görünür.
const DEMO_DURUM = {
  gonderildi:       { ad: "Gönderildi",   renk: "#7A7A7A" },
  acildi:           { ad: "Açıldı",       renk: "#C9A227" },
  form_dolduruldu:  { ad: "Form doldurdu", renk: "#C0392B" },
  sozlesmeye_gecti: { ad: "Sözleşmeye geçti", renk: "#2E7D32" },
  kaybedildi:       { ad: "Kaybedildi",   renk: "#7A7A7A" },
};
const DEMO_ADIMLAR = ["Karşılama", "Pano", "Yayın süreci", "Telif", "Tanıtım", "Danışman", "Paketler", "Başvuru"];

function VersiyonSkorboard({ authFetch }) {
  const [skorlar, setSkorlar] = React.useState([]);
  const [yukleniyor, setYukleniyor] = React.useState(true);

  React.useEffect(() => {
    authFetch("/api/admin/versiyon-skor")
      .then(r => r.json())
      .then(d => { setSkorlar(d.skorlar || []); setYukleniyor(false); })
      .catch(() => setYukleniyor(false));
  }, []);

  const YAKLASIM_RENK = { A:"rgba(201,162,75,.8)", B:"rgba(80,180,120,.8)", C:"rgba(100,160,220,.8)", D:"rgba(220,100,100,.8)", E:"rgba(180,120,220,.8)" };
  const YAKLASIM_AD = { A:"Prestij", B:"Veri", C:"Merak", D:"Risk", E:"Topluluk" };

  return (
    <div style={{ padding: "20px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: THEME.textLight, marginBottom: 4 }}>Versiyon Test Skorboard</div>
          <div style={{ fontSize: 12, color: THEME.textMuted }}>Hangi karşılama versiyonu daha çok dosya göndertiyor?</div>
        </div>
        <button onClick={() => authFetch("/api/admin/versiyon-skor").then(r=>r.json()).then(d=>setSkorlar(d.skorlar||[]))}
          style={{ padding: "6px 14px", border: `1px solid ${THEME.border}`, background: "none", color: THEME.textMuted, fontSize: 12, cursor: "pointer" }}>
          Yenile
        </button>
      </div>

      {yukleniyor ? (
        <div style={{ textAlign: "center", color: THEME.textMuted, padding: 40 }}>Yükleniyor...</div>
      ) : skorlar.length === 0 ? (
        <div style={{ textAlign: "center", color: THEME.textMuted, padding: 40 }}>
          Henüz veri yok. Sistem çalışmaya başladığında skorlar burada görünecek.
        </div>
      ) : (
        <div>
          {/* Özet kartlar */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 8, marginBottom: 24 }}>
            {["A","B","C","D","E"].map(harf => {
              const grp = skorlar.filter(s => s.versiyon_id?.startsWith(harf));
              const topGorulme = grp.reduce((s,r) => s + Number(r.gorulme||0), 0);
              const topDosya = grp.reduce((s,r) => s + Number(r.dosya||0), 0);
              const oran = topGorulme > 0 ? Math.round(100*topDosya/topGorulme) : 0;
              return (
                <div key={harf} style={{ padding: "12px 10px", background: "rgba(245,240,228,.04)", border: `1px solid ${THEME.border}`, textAlign: "center" }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: YAKLASIM_RENK[harf] }}>{oran}%</div>
                  <div style={{ fontSize: 9, letterSpacing: ".2em", color: THEME.textMuted, marginTop: 4 }}>{YAKLASIM_AD[harf]}</div>
                  <div style={{ fontSize: 10, color: THEME.textMuted }}>{topGorulme} kişi</div>
                </div>
              );
            })}
          </div>

          {/* Detay tablo */}
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${THEME.border}` }}>
                {["Versiyon", "Yaklaşım", "Görüldü", "Tıklandı", "Dosya Gönderdi", "Dosya Oranı", "Sözleşme"].map(h => (
                  <th key={h} style={{ padding: "8px 10px", textAlign: "left", color: THEME.textMuted, fontWeight: 400 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {skorlar.map((s, i) => {
                const harf = s.versiyon_id?.[0] || "A";
                const oran = Number(s.dosya_oran || 0);
                return (
                  <tr key={i} style={{ borderBottom: `1px solid ${THEME.border}` }}>
                    <td style={{ padding: "8px 10px", fontWeight: 700, color: YAKLASIM_RENK[harf] }}>{s.versiyon_id}</td>
                    <td style={{ padding: "8px 10px", color: THEME.textMuted }}>{YAKLASIM_AD[harf] || harf}</td>
                    <td style={{ padding: "8px 10px" }}>{s.gorulme}</td>
                    <td style={{ padding: "8px 10px" }}>{s.tiklama}</td>
                    <td style={{ padding: "8px 10px", color: Number(s.dosya) > 0 ? "#6DBF8A" : THEME.textMuted, fontWeight: Number(s.dosya) > 0 ? 700 : 400 }}>{s.dosya}</td>
                    <td style={{ padding: "8px 10px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{ width: 60, height: 4, background: "rgba(245,240,228,.1)", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${Math.min(100, oran*3)}%`, background: oran > 20 ? "#6DBF8A" : oran > 10 ? "#C9A24B" : "rgba(245,240,228,.3)" }} />
                        </div>
                        <span style={{ color: oran > 10 ? "#6DBF8A" : THEME.textMuted }}>%{oran}</span>
                      </div>
                    </td>
                    <td style={{ padding: "8px 10px", color: Number(s.sozlesme) > 0 ? "rgba(201,162,75,.9)" : THEME.textMuted, fontWeight: Number(s.sozlesme) > 0 ? 700 : 400 }}>{s.sozlesme}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


// ============ Stüdyo arayüz temelleri (19 Ağu 2026) ============
// Denetim maddeleri 33-42, 47-52: panelde geri bildirim yalnız iki yolla
// veriliyordu — kırmızı bir hata satırı (kolayca gözden kaçıyor) ve
// window.confirm (tarayıcının kendi kutusu; sekmeyi kilitliyor, biçimlenemiyor,
// mobilde "bu site tekrar sormasın" ile SESSİZCE kapatılabiliyor — o zaman
// silme onayı hiç sorulmadan "hayır" sayılıyordu).
//
// Buradaki üç parça bunu değiştiriyor:
//   BildirimYigini  — sağ altta yığılan, kendiliğinden kapanan bildirimler
//   OnayKutusu      — uygulama içi onay penceresi (Promise döndürür)
//   kucukGorsel     — 512 px küçük önizleme adresi (madde 44)

const STUDYO_CSS_ID = "mst-studyo-stil";
const STUDYO_CSS = `
@keyframes mstGir { from { opacity: 0; transform: translateY(8px) scale(.98) } to { opacity: 1; transform: none } }
@keyframes mstPerde { from { opacity: 0 } to { opacity: 1 } }
.mst-bildirim { animation: mstGir 180ms cubic-bezier(.16,1,.3,1) }
.mst-perde { animation: mstPerde 140ms ease-out }
.mst-kutu { animation: mstGir 200ms cubic-bezier(.16,1,.3,1) }
.mst-spread-kart { content-visibility: auto; contain-intrinsic-size: auto 620px }
.mst-tus { font: 600 11px/1 ui-monospace, monospace; background: #F1EDE4; border: 1px solid #DCD5C6;
           border-bottom-width: 2px; border-radius: 5px; padding: 3px 6px; color: #4a4a46 }
@media (prefers-reduced-motion: reduce) { .mst-bildirim, .mst-perde, .mst-kutu { animation: none } }
`;
function studyoStiliYukle() {
  if (typeof document === "undefined" || document.getElementById(STUDYO_CSS_ID)) return;
  const s = document.createElement("style");
  s.id = STUDYO_CSS_ID; s.textContent = STUDYO_CSS;
  document.head.appendChild(s);
}

const BILDIRIM_RENK = {
  bilgi:   { zemin: "#EFF6FF", kenar: "#3E8ED0", yazi: "#12395c", ikon: "i" },
  basari:  { zemin: "#EEFBF3", kenar: "#4FAF7A", yazi: "#175c39", ikon: "✓" },
  uyari:   { zemin: "#FFF8EC", kenar: "#F4A83E", yazi: "#6b4708", ikon: "!" },
  hata:    { zemin: "#FEF1F3", kenar: "#C0392B", yazi: "#7A1327", ikon: "✕" },
};

function BildirimYigini({ liste, kapat }) {
  if (!liste.length) return null;
  return (
    <div
      role="status" aria-live="polite"
      style={{ position: "fixed", right: 18, bottom: 18, zIndex: 4000, display: "flex",
               flexDirection: "column", gap: 8, maxWidth: "min(380px, calc(100vw - 36px))" }}>
      {liste.map((b) => {
        const r = BILDIRIM_RENK[b.tur] || BILDIRIM_RENK.bilgi;
        return (
          <div key={b.id} className="mst-bildirim"
            style={{ background: r.zemin, borderLeft: `4px solid ${r.kenar}`, color: r.yazi,
                     borderRadius: 10, padding: "11px 12px 11px 13px", boxShadow: "0 8px 24px rgba(0,0,0,.16)",
                     display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, lineHeight: 1.45 }}>
            <span aria-hidden="true"
              style={{ flexShrink: 0, width: 18, height: 18, borderRadius: 999, background: r.kenar,
                       color: "#FFFFFF", fontSize: 11, fontWeight: 700, display: "grid", placeItems: "center", marginTop: 1 }}>
              {r.ikon}
            </span>
            <div style={{ flex: 1, minWidth: 0, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{b.mesaj}</div>
            <button type="button" onClick={() => kapat(b.id)} aria-label="Bildirimi kapat"
              style={{ background: "none", border: "none", color: r.yazi, opacity: .5, cursor: "pointer",
                       fontSize: 15, lineHeight: 1, padding: 0, flexShrink: 0 }}>×</button>
          </div>
        );
      })}
    </div>
  );
}

// Uygulama içi onay kutusu. window.confirm'den farkları:
//  · sekmeyi kilitlemez, biçimlenebilir, tehlikeli işlemi kırmızı gösterir
//  · Esc = iptal, Enter = onay, açılışta odak onay butonuna gider
//  · tarayıcı "tekrar sorma" ile susturamaz — silme onayı hep sorulur
function OnayKutusu({ istek, cevapla }) {
  const onayRef = React.useRef(null);
  React.useEffect(() => {
    if (!istek) return;
    onayRef.current?.focus();
    const tus = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cevapla(false); }
      if (e.key === "Enter" && (e.target?.tagName !== "TEXTAREA")) { e.preventDefault(); cevapla(true); }
    };
    window.addEventListener("keydown", tus, true);
    return () => window.removeEventListener("keydown", tus, true);
  }, [istek, cevapla]);
  if (!istek) return null;
  const tehlike = !!istek.tehlike;
  return (
    <div className="mst-perde" role="dialog" aria-modal="true" aria-label={istek.baslik || "Onay"}
      onMouseDown={(e) => { if (e.target === e.currentTarget) cevapla(false); }}
      style={{ position: "fixed", inset: 0, zIndex: 4200, background: "rgba(18,18,20,.55)",
               display: "grid", placeItems: "center", padding: 16, backdropFilter: "blur(2px)" }}>
      <div className="mst-kutu"
        style={{ background: "#FFFFFF", borderRadius: 16, maxWidth: 480, width: "100%", overflow: "hidden",
                 boxShadow: "0 24px 60px rgba(0,0,0,.35)", color: "#18181a" }}>
        <div style={{ height: 5, background: tehlike ? "#C0392B" : "#3E8ED0" }} />
        <div style={{ padding: "18px 20px 4px" }}>
          <h3 style={{ fontFamily: "'Fredoka', sans-serif", fontSize: 17, margin: "0 0 8px" }}>
            {istek.baslik || (tehlike ? "Emin misin?" : "Onay")}
          </h3>
          <div style={{ fontSize: 13.5, lineHeight: 1.6, color: "#4a4a46", whiteSpace: "pre-wrap" }}>{istek.mesaj}</div>
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", padding: "16px 20px 18px" }}>
          <button type="button" onClick={() => cevapla(false)}
            style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13, background: "#F1EDE4",
                     color: "#4a4a46", border: "none", padding: "10px 18px", borderRadius: 100, cursor: "pointer" }}>
            {istek.iptalEtiketi || "Vazgeç"}
          </button>
          <button type="button" ref={onayRef} onClick={() => cevapla(true)}
            style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13,
                     background: tehlike ? "#C0392B" : "#3E8ED0", color: "#FFFFFF", border: "none",
                     padding: "10px 18px", borderRadius: 100, cursor: "pointer" }}>
            {istek.onayEtiketi || "Evet, devam et"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Klavye kısayolları listesi — hem yardım penceresi hem de gerçek bağlama
// aynı kaynaktan okuyor; ekranda yazan kısayolun çalışmama ihtimali yok.
const STUDYO_KISAYOLLARI = [
  { tus: "?",       ne: "Bu listeyi aç / kapat" },
  { tus: "Esc",     ne: "Açık pencereyi kapat (görüntüleyici, depo, prompt, onay)" },
  { tus: "Ctrl+S",  ne: "Projeyi kaydet" },
  { tus: "←  →",    ne: "Önizlemede önceki / sonraki sayfa" },
  { tus: "G",       ne: "Görsel deposunu aç" },
  { tus: "P",       ne: "Baskı önizlemesini aç / kapat" },
];

function KisayolYardimi({ acik, kapat }) {
  if (!acik) return null;
  return (
    <div className="mst-perde" role="dialog" aria-modal="true" aria-label="Klavye kısayolları"
      onMouseDown={(e) => { if (e.target === e.currentTarget) kapat(); }}
      style={{ position: "fixed", inset: 0, zIndex: 4100, background: "rgba(18,18,20,.55)",
               display: "grid", placeItems: "center", padding: 16 }}>
      <div className="mst-kutu"
        style={{ background: "#FFFFFF", borderRadius: 16, maxWidth: 440, width: "100%", padding: "20px 22px",
                 boxShadow: "0 24px 60px rgba(0,0,0,.35)", color: "#18181a" }}>
        <h3 style={{ fontFamily: "'Fredoka', sans-serif", fontSize: 17, margin: "0 0 14px" }}>Klavye kısayolları</h3>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <tbody>
            {STUDYO_KISAYOLLARI.map((k) => (
              <tr key={k.tus}>
                <td style={{ padding: "6px 12px 6px 0", whiteSpace: "nowrap", width: 1 }}>
                  <span className="mst-tus">{k.tus}</span>
                </td>
                <td style={{ padding: "6px 0", color: "#4a4a46" }}>{k.ne}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ textAlign: "right", marginTop: 16 }}>
          <button type="button" onClick={kapat}
            style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13, background: "#F1EDE4",
                     color: "#4a4a46", border: "none", padding: "9px 18px", borderRadius: 100, cursor: "pointer" }}>
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// EPUB ÜRETİMİ (19 Ağustos 2026)
//
// Aynı kitabı e-kitap olarak da satabilmek için. Trendyol, D&R, İdefix ve
// Kitapyurdu e-kitap rafları EPUB istiyor; PDF kabul etmiyorlar ya da
// okuyucu deneyimi kötü oluyor.
//
// TARAYICIDA üretiliyor, sunucuda değil: sayfa görselleri zaten panelde
// yükleniyor (PDF için de öyle), sunucuya taşımak hem Vercel süre sınırını
// zorlar hem de aynı dosyaları iki kez indirmek olurdu.
//
// EPUB bir ZIP'tir ama İKİ KATI KURALI vardır:
//   1) `mimetype` dosyası arşivin İLK girdisi olmalı,
//   2) ve SIKIŞTIRILMAMIŞ (stored) saklanmalı.
// Bu iki kural tutmazsa dosya "geçersiz EPUB" sayılır ve raflar reddeder.
// Aşağıdaki yazıcı ikisini de garanti ediyor (bkz. sikistir:false).
// ═══════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════
// YAZAR STÜDYOSU — 19 Ağustos 2026
//
// Yazarın gördüğü yüz. Tasarımcı arayüzünden bilerek AYRI: tasarımcı
// onlarca düğmeli bir tezgâh görüyor, yazar ise üç adımlık, tek seferde
// tek karar isteyen sade bir yol görüyor.
//
// Sinematik giriş yalnız süs değil: yazar buraya "kitabım gerçekten
// yapılıyor" duygusuyla giriyor ve ilk kararını (stil) o duyguyla veriyor.
// Ama gösteriş işi yavaşlatmamalı — perde atlanabiliyor, bir kez görülen
// açılış aynı oturumda tekrar oynamıyor ve hareketi azaltılmış cihazlarda
// hiç oynamıyor (prefers-reduced-motion).
// ═══════════════════════════════════════════════════════════════════════

const YAZAR_ACILIS_CSS_ID = "mst-yazar-acilis";
const YAZAR_ACILIS_CSS = `
@keyframes mstPerdeAc { from { opacity: 1 } to { opacity: 0; visibility: hidden } }
@keyframes mstYaziGir { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: none } }
@keyframes mstIsikKay { from { transform: translateX(-60%) rotate(8deg) } to { transform: translateX(160%) rotate(8deg) } }
@keyframes mstNefes { 0%,100% { transform: scale(1) } 50% { transform: scale(1.04) } }
/* Perde rengi de TEMADAN geliyor: ham hex yazılırsa tema değiştiğinde
   açılış eski renklerde kalır ve uygulamayla uyumsuz görünür. */
.mst-acilis { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center;
  background: radial-gradient(120% 90% at 50% 40%, var(--yuzey2) 0%, var(--zemin) 62%, rgba(0,0,0,.72) 100%);
  overflow: hidden; }
.mst-acilis-isik { position: absolute; top: -20%; left: 0; width: 40%; height: 140%;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,.055), transparent);
  animation: mstIsikKay 2.6s ease-in-out forwards; }
.mst-acilis-govde { position: relative; text-align: center; padding: 0 24px; max-width: 720px; }
.mst-acilis-govde > * { animation: mstYaziGir .9s cubic-bezier(.2,.7,.3,1) both; }
.mst-acilis-govde > *:nth-child(1) { animation-delay: .15s }
.mst-acilis-govde > *:nth-child(2) { animation-delay: .75s }
.mst-acilis-govde > *:nth-child(3) { animation-delay: 1.45s }
.mst-acilis-govde > *:nth-child(4) { animation-delay: 2.15s }
.mst-acilis-marka { animation: mstNefes 3.4s ease-in-out infinite; }
.mst-kapaniyor { animation: mstPerdeAc .7s ease forwards; }
@media (prefers-reduced-motion: reduce) {
  .mst-acilis-isik { display: none }
  .mst-acilis-govde > * { animation: none !important }
  .mst-acilis-marka { animation: none !important }
}
`;
function yazarAcilisStiliYukle() {
  if (typeof document === "undefined" || document.getElementById(YAZAR_ACILIS_CSS_ID)) return;
  const s = document.createElement("style");
  s.id = YAZAR_ACILIS_CSS_ID; s.textContent = YAZAR_ACILIS_CSS;
  document.head.appendChild(s);
}

function YazarAcilis({ ad, kitapAdi, kapat }) {
  const [kapaniyor, setKapaniyor] = React.useState(false);
  React.useEffect(() => { yazarAcilisStiliYukle(); }, []);

  // Perde kendiliğinden kapanıyor; yazar beklemek zorunda değil.
  React.useEffect(() => {
    const azHareket = typeof window !== "undefined" && window.matchMedia
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sure = azHareket ? 900 : 4200;
    const t = setTimeout(() => setKapaniyor(true), sure);
    return () => clearTimeout(t);
  }, []);
  React.useEffect(() => {
    if (!kapaniyor) return;
    const t = setTimeout(kapat, 700);
    return () => clearTimeout(t);
  }, [kapaniyor, kapat]);

  // Boşluk / Esc / tıklama ile atlanabiliyor.
  React.useEffect(() => {
    const tus = (e) => { if (e.key === "Escape" || e.key === " " || e.key === "Enter") setKapaniyor(true); };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
  }, []);

  return (
    <div className={`mst-acilis${kapaniyor ? " mst-kapaniyor" : ""}`} onClick={() => setKapaniyor(true)}
      role="dialog" aria-label="MST Tasarım Stüdyo açılışı">
      <div className="mst-acilis-isik" />
      <div className="mst-acilis-govde">
        <div className="mst-acilis-marka" style={{ marginBottom: 26 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="var(--ana)" strokeWidth="1.4"
            strokeLinecap="round" strokeLinejoin="round" width="64" height="64" aria-hidden="true">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          </svg>
        </div>
        <div style={{ fontSize: 13, letterSpacing: ".28em", textTransform: "uppercase", color: "var(--metin3)" }}>
          MST Yayıncılık
        </div>
        <h1 style={{ fontFamily: "var(--f-baslik)", fontSize: "clamp(30px, 6vw, 56px)", lineHeight: 1.1,
          margin: "18px 0 0", letterSpacing: "-.03em", color: "var(--metin)" }}>
          {kitapAdi ? <>“{kitapAdi}”<br />resimleniyor.</> : <>Kitabınız<br />resimleniyor.</>}
        </h1>
        <p style={{ fontSize: "clamp(14px, 2.2vw, 18px)", color: "var(--metin2)", lineHeight: 1.7,
          margin: "22px auto 0", maxWidth: 520 }}>
          {ad ? `${ad}, ` : ""}bu noktadan sonra kitabın görünüşüne siz karar veriyorsunuz.
          Önce çizim stilini seçeceksiniz, sonra karakterlerinizi tek tek onaylayacaksınız.
        </p>
      </div>
      <div style={{ position: "absolute", bottom: 28, fontSize: 12, color: "var(--metin3)" }}>
        geçmek için tıklayın
      </div>
    </div>
  );
}

// ── Adım göstergesi ────────────────────────────────────────────────────
function YazarAdimlar({ asama }) {
  const adimlar = [
    ["stil", "Çizim stili"],
    ["karakter", "Karakterler"],
    ["kapak", "Kapak"],
    ["tamamlandi", "Sayfa üretimi"],
  ];
  const suan = adimlar.findIndex(([k]) => k === asama);
  return (
    <ol style={{ display: "flex", gap: 0, listStyle: "none", padding: 0, margin: "0 0 28px",
      flexWrap: "wrap" }}>
      {adimlar.map(([kod, ad], i) => {
        const gecti = i < suan, aktif = i === suan;
        return (
          <li key={kod} style={{ display: "flex", alignItems: "center", gap: 10, paddingRight: 18 }}>
            <span style={{ width: 26, height: 26, borderRadius: "var(--r-tam)", display: "grid",
              placeItems: "center", fontSize: 12.5, fontWeight: 700,
              background: gecti ? "var(--iyi-zemin)" : aktif ? "var(--ana)" : "var(--yuzey2)",
              border: `1px solid ${gecti ? "var(--iyi-kenar)" : aktif ? "var(--ana)" : "var(--kenar)"}`,
              color: gecti ? "var(--iyi)" : aktif ? "var(--ana-uzeri)" : "var(--metin3)" }}>
              {gecti ? "✓" : i + 1}
            </span>
            <span style={{ fontSize: 13.5, fontWeight: aktif ? 700 : 500,
              color: aktif ? "var(--metin)" : gecti ? "var(--iyi)" : "var(--metin3)" }}>{ad}</span>
            {i < adimlar.length - 1 && (
              <span style={{ width: 30, height: 1, background: "var(--kenar)", marginLeft: 8 }} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ── Kapak seçimi ───────────────────────────────────────────────────────
// Üç alternatif, AYNI stilde, farklı kurguda. Yazarın burada vereceği
// karar "hangi çizgi" değil (o kilitli), "hangi kurgu".
//
// Çizimlerde YAZI YOK ve bu her ekranda söyleniyor: yazar kapağı görüp
// "adı nerede?" diye sormasın, sonradan açıklanan bir eksiklik gibi
// durmasın.
function YazarKapakSecimi({ kapak, kitapAdi, calisiyor, onUret, onSec }) {
  const secenekler = kapak?.secenekler || [];
  const secili = kapak?.secim;
  const onayli = !!kapak?.onayliMi;

  return (
    <div>
      <h2 style={{ fontFamily: "var(--f-baslik)", fontSize: 22, margin: "0 0 6px", letterSpacing: "-.02em" }}>
        {onayli ? "Kitabınızın kapağı" : "Kitabınızın kapağı hangi kurguda olsun?"}
      </h2>
      <p style={{ fontSize: 14, color: "var(--metin2)", lineHeight: 1.7, margin: "0 0 6px", maxWidth: 700 }}>
        {onayli
          ? <>Seçtiğiniz kapak kaydedildi. Kitabınızın adı ve adınız dizgi aşamasında kapağa basılacak.</>
          : <>Üç seçeneğin üçü de <b>sizin seçtiğiniz çizgide</b>. Değişen tek şey <b>kurgu</b>:
              karaktere ne kadar yakından baktığımız. Onayladığınız karakterler kapakta aynen kullanılıyor.</>}
      </p>
      <p style={{ fontSize: 13, color: "var(--uyari)", lineHeight: 1.7, margin: "0 0 18px", maxWidth: 700 }}>
        {kapak?.yaziNotu}
      </p>

      {secenekler.length === 0 && !onayli && (
        <div style={{ padding: "18px 20px", borderRadius: "var(--r-b)", background: "var(--yuzey)",
          border: "1px solid var(--kenar)" }}>
          <p style={{ fontSize: 13.5, color: "var(--metin2)", lineHeight: 1.7, margin: "0 0 14px" }}>
            Hazır olduğunuzda {(kapak?.kurgular || []).length} kapak kurgusunu birlikte hazırlıyoruz.
            Bu biraz sürebilir — üç ayrı çizim yapılıyor.
          </p>
          <button type="button" onClick={onUret} disabled={calisiyor}
            style={{ padding: "11px 20px", borderRadius: "var(--r-o)", border: "1px solid var(--ana)",
              background: "var(--ana)", color: "var(--ana-uzeri)", fontWeight: 600, fontSize: 13.5,
              opacity: calisiyor ? .6 : 1 }}>
            {calisiyor ? "Kapaklar hazırlanıyor…" : "Kapak seçeneklerimi hazırla"}
          </button>
        </div>
      )}

      {secenekler.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16 }}>
          {secenekler.map((s) => {
            const buSecili = onayli && secili === s.sira;
            const kurgu = (kapak?.kurgular || []).find((x) => x.kod === s.kurguKod);
            return (
              <div key={s.sira} style={{ background: "var(--yuzey)", borderRadius: "var(--r-b)",
                border: `2px solid ${buSecili ? "var(--ana)" : "var(--kenar)"}`, overflow: "hidden",
                boxShadow: buSecili ? "0 0 0 3px var(--ana-zemin)" : "none",
                opacity: onayli && !buSecili ? .45 : 1 }}>
                <div style={{ aspectRatio: "2 / 3", background: "var(--yuzey2)", display: "grid", placeItems: "center" }}>
                  {s.gorselUrl
                    ? <img src={s.gorselUrl} alt={`${s.kurguAd} kurgusunda kapak önerisi`}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    : <span style={{ fontSize: 12.5, color: "var(--metin3)", padding: 16, textAlign: "center" }}>
                        {s.hata || "Çizilemedi"}
                      </span>}
                </div>
                <div style={{ padding: "13px 15px" }}>
                  <b style={{ fontSize: 14.5 }}>{s.kurguAd}</b>
                  {kurgu?.aciklama && (
                    <p style={{ fontSize: 12.5, color: "var(--metin2)", lineHeight: 1.55, margin: "5px 0 0" }}>
                      {kurgu.aciklama}
                    </p>
                  )}
                  {buSecili && (
                    <div style={{ marginTop: 10, fontSize: 12.5, fontWeight: 700, color: "var(--iyi)" }}>
                      ✓ Kapağınız bu
                    </div>
                  )}
                  {!onayli && s.gorselUrl && (
                    <button type="button" onClick={() => onSec(s)} disabled={calisiyor}
                      // DEĞİŞTİ (23 Ağu 2026): üçü de altın doluydu. Üç
                      // birincil düğme yan yana durunca hiçbiri birincil
                      // olmuyor; göz hangisine bakacağını bilemiyor ve
                      // ekranın gerçek kararı (hangi KURGU) yerine düğmeler
                      // öne çıkıyordu. Artık düğmeler sessiz; altın,
                      // seçildikten sonra kartın çerçevesinde beliriyor.
                      style={{ marginTop: 11, width: "100%", padding: "9px 14px", borderRadius: "var(--r-kk)",
                        border: "1px solid var(--kenar)", background: "var(--yuzey)", color: "var(--metin)",
                        fontWeight: 600, fontSize: 13 }}>
                      Bu kapağı seçiyorum
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Yenileme hakkı SAYIYLA söyleniyor — stil ve revizede olduğu gibi.
          Sınırın var olduğunu tıklamadan önce bilmek gerekir. */}
      {secenekler.length > 0 && !onayli && (
        <div style={{ marginTop: 18 }}>
          {kapak.kalanSetHakki > 0 ? (
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <button type="button" onClick={onUret} disabled={calisiyor}
                style={{ padding: "9px 16px", borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
                  background: "var(--yuzey2)", color: "var(--metin)", fontWeight: 600, fontSize: 13 }}>
                {calisiyor ? "Hazırlanıyor…" : "Hiçbiri olmadı, yeni seçenekler hazırla"}
              </button>
              <span style={{ fontSize: 12.5, color: "var(--uyari)" }}>
                Bu hakkı <b>{kapak.kalanSetHakki} kez</b> daha kullanabilirsiniz; yeni set gelince
                bunlar kaybolur.
              </span>
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: "var(--uyari)", lineHeight: 1.6 }}>
              Yeni set hakkınız kalmadı. Yukarıdaki seçeneklerden birini seçin — kapak, dizgide
              kitabın adıyla birlikte son hâlini alacak.
            </div>
          )}
        </div>
      )}

      {kitapAdi && !onayli && (
        <p style={{ fontSize: 12.5, color: "var(--metin3)", marginTop: 16 }}>
          Dizgide kapağa basılacak ad: <b style={{ color: "var(--metin2)" }}>{kitapAdi}</b>
        </p>
      )}
    </div>
  );
}

// ── Paylaşım kartı ─────────────────────────────────────────────────────
// Kitabı biten yazarın paylaşabileceği kart. Paylaşılan her kart ücretsiz
// reklam — ama kart HİÇBİR ÜRETİM YAPMIYOR: tarayıcıda, elde olan kapak
// görselinden çiziliyor. Tek kuruş harcamıyor.
//
// Kartın üzerindeki cümle DOĞRU olmak zorunda. Kapak onaylandığında kitap
// henüz satışta değil; "kitabım çıktı" yazan bir kart yazara yalan
// söyletir. Bu yüzden seçenekler o an gerçekten doğru olan cümleler.
const PAYLASIM_CUMLELERI = [
  { kod: "kapak", metin: "Kitabımın kapağı hazır" },
  { kod: "yolda", metin: "Kitabım yolda" },
  { kod: "hazirlaniyor", metin: "Kitabım hazırlanıyor" },
];
const KART_GENISLIK = 1080, KART_YUKSEKLIK = 1350;

function YazarPaylasimKarti({ kapakUrl, kitapAdi, yazarAdi }) {
  const [cumle, setCumle] = React.useState(PAYLASIM_CUMLELERI[0].kod);
  const [calisiyor, setCalisiyor] = React.useState(false);
  const [hata, setHata] = React.useState("");
  const [onizleme, setOnizleme] = React.useState(null);
  if (!kapakUrl) return null;

  const kartCiz = async () => {
    setCalisiyor(true); setHata(""); setOnizleme(null);
    try {
      // Font gerçekten ÇİZİLİYOR mu? document.fonts.check() güvenilmez:
      // font yüklenememişken bile true dönebiliyor (bunu bu kartı
      // görüntüleyerek yakaladım — check true diyordu, canvas serif
      // çiziyordu). Bu yüzden ÖLÇÜYORUZ: aynı metin, bir kez istenen
      // fontla bir kez yalnız yedekle. Genişlikler aynıysa font yoktur.
      let fontVar = false;
      try {
        if (document.fonts) { await document.fonts.load('64px "Capriola"'); }
        const o = document.createElement("canvas").getContext("2d");
        const ornek = "ĞÜŞİÖÇ kitabımın kapağı WWWiii";
        o.font = '64px monospace';
        const yedek = o.measureText(ornek).width;
        o.font = '64px "Capriola", monospace';
        fontVar = Math.abs(o.measureText(ornek).width - yedek) > 0.5;
      } catch { fontVar = false; }

      const gorsel = await new Promise((coz, red) => {
        const im = new Image();
        im.crossOrigin = "anonymous";
        im.onload = () => coz(im);
        im.onerror = () => red(new Error("Kapak görseli yüklenemedi."));
        im.src = kapakUrl;
      });

      const c = document.createElement("canvas");
      c.width = KART_GENISLIK; c.height = KART_YUKSEKLIK;
      const ctx = c.getContext("2d");

      ctx.fillStyle = "#F7F6F3";
      ctx.fillRect(0, 0, KART_GENISLIK, KART_YUKSEKLIK);

      const yaziAilesi = fontVar ? '"Capriola", Georgia, serif' : "Georgia, serif";
      ctx.textAlign = "center";

      // ÖNCE YAZI ÖLÇÜLÜYOR, SONRA KAPAK YERLEŞTİRİLİYOR.
      // Tersi yapıldığında (kapak sabit yükseklikte, yazı altına) üç
      // satırlık bir kitap adı yazar adını künyenin üstüne bindiriyordu.
      // Bunu kartı gerçekten çizip bakarak gördüm; hesapla değil.
      const USTBOSLUK = 150, ARA = 78, KUNYE_ALANI = 110;
      let punto = 62, satirlar = [];
      const sar = (p) => {
        ctx.font = `${p}px ${yaziAilesi}`;
        const kelimeler = String(kitapAdi || "Kitabım").split(/\s+/);
        const cikti = []; let satir = "";
        for (const k of kelimeler) {
          const deneme = satir ? `${satir} ${k}` : k;
          if (ctx.measureText(deneme).width > 860 && satir) { cikti.push(satir); satir = k; }
          else satir = deneme;
        }
        if (satir) cikti.push(satir);
        return cikti;
      };
      while (punto > 34) { satirlar = sar(punto); if (satirlar.length <= 3) break; punto -= 6; }
      satirlar = satirlar.slice(0, 3);
      const yaziBloku = satirlar.length * (punto + 12) + 26 + 34;

      // Kapak, oranı BOZULMADAN ve KALAN yere yerleştiriliyor: kitabın
      // kapağını ezip uzatmak, gösterilmek istenen şeyin ta kendisini bozar.
      const alanG = 620;
      const alanY = KART_YUKSEKLIK - USTBOSLUK - ARA - yaziBloku - KUNYE_ALANI;
      const olcek = Math.min(alanG / gorsel.width, alanY / gorsel.height);
      const g = Math.round(gorsel.width * olcek), yk = Math.round(gorsel.height * olcek);
      const x = Math.round((KART_GENISLIK - g) / 2);
      ctx.save();
      ctx.shadowColor = "rgba(24,21,16,0.22)";
      ctx.shadowBlur = 38; ctx.shadowOffsetY = 16;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, USTBOSLUK, g, yk);
      ctx.restore();
      ctx.drawImage(gorsel, x, USTBOSLUK, g, yk);

      ctx.fillStyle = "#A9762F";
      ctx.font = `30px ${yaziAilesi}`;
      const secili = PAYLASIM_CUMLELERI.find((x2) => x2.kod === cumle) || PAYLASIM_CUMLELERI[0];
      ctx.fillText(secili.metin.toLocaleUpperCase("tr"), KART_GENISLIK / 2, 92);

      const altY = USTBOSLUK + yk + ARA;
      ctx.fillStyle = "#181510";
      ctx.font = `${punto}px ${yaziAilesi}`;
      satirlar.forEach((s, i) => ctx.fillText(s, KART_GENISLIK / 2, altY + i * (punto + 12)));

      const yazarY = altY + satirlar.length * (punto + 12) + 26;
      ctx.fillStyle = "#6B6558";
      ctx.font = `34px ${yaziAilesi}`;
      ctx.fillText(yazarAdi || "", KART_GENISLIK / 2, yazarY);

      ctx.fillStyle = "#A39C8C";
      ctx.font = `26px ${yaziAilesi}`;
      ctx.fillText("MST YAYINCILIK", KART_GENISLIK / 2, KART_YUKSEKLIK - 62);

      // toDataURL, başka bir alandan gelen görsel CORS başlığı olmadan
      // yüklendiyse SecurityError atar. Yutulursa yazar "indir"e basıp
      // hiçbir şey olmadığını görür — bu yüzden yakalanıp söyleniyor.
      const veri = c.toDataURL("image/png");
      setOnizleme(veri);
      if (!fontVar) {
        setHata("Kart hazır ama yazı tipimiz yüklenemediği için yedek fontla çizildi.");
      }
    } catch (e) {
      setHata(/tainted|SecurityError|insecure/i.test(String(e && e.message))
        ? "Kart oluşturulamadı: kapak görseli tarayıcı güvenlik kuralları yüzünden okunamıyor. "
          + "Kapağı doğrudan indirip paylaşabilirsiniz."
        : (e?.message || "Kart oluşturulamadı."));
    } finally { setCalisiyor(false); }
  };

  const indir = () => {
    if (!onizleme) return;
    const a = document.createElement("a");
    a.href = onizleme;
    a.download = `${dosyaAdiSadelestir(kitapAdi, "kitabim")}-paylasim.png`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 0);
  };

  return (
    <div style={{ marginTop: 26, padding: "20px 22px", borderRadius: "var(--r-b)",
      background: "var(--yuzey)", border: "1px solid var(--kenar)" }}>
      <h3 style={{ fontFamily: "var(--f-baslik)", fontSize: 19, margin: "0 0 6px" }}>
        Paylaşmak ister misiniz?
      </h3>
      <p style={{ fontSize: 13.5, color: "var(--metin2)", lineHeight: 1.7, margin: "0 0 14px", maxWidth: 700 }}>
        Kapağınızdan paylaşıma hazır bir kart hazırlayalım. Kitabınız henüz satışa çıkmadığı için
        kartta satış iddiası yok — aşağıdaki cümlelerden birini seçin.
      </p>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {PAYLASIM_CUMLELERI.map((c) => (
          <button key={c.kod} type="button" onClick={() => { setCumle(c.kod); setOnizleme(null); }}
            style={{ padding: "7px 14px", borderRadius: "var(--r-tam)", fontSize: 12.5,
              border: `1px solid ${cumle === c.kod ? "var(--ana)" : "var(--kenar)"}`,
              background: cumle === c.kod ? "var(--ana)" : "var(--yuzey2)",
              color: cumle === c.kod ? "var(--ana-uzeri)" : "var(--metin2)", cursor: "pointer" }}>
            {c.metin}
          </button>
        ))}
      </div>

      {hata && (
        <div role="alert" style={{ fontSize: 12.5, color: "var(--uyari)", lineHeight: 1.6, marginBottom: 12 }}>
          {hata}
        </div>
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={kartCiz} disabled={calisiyor}
          style={{ padding: "10px 18px", borderRadius: "var(--r-o)", border: "1px solid var(--ana)",
            background: "var(--ana)", color: "var(--ana-uzeri)", fontWeight: 600, fontSize: 13.5,
            opacity: calisiyor ? .6 : 1 }}>
          {calisiyor ? "Hazırlanıyor…" : onizleme ? "Yeniden hazırla" : "Kartımı hazırla"}
        </button>
        {onizleme && (
          <button type="button" onClick={indir}
            style={{ padding: "10px 18px", borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
              background: "var(--yuzey2)", color: "var(--metin)", fontWeight: 600, fontSize: 13.5 }}>
            Kartı indir
          </button>
        )}
      </div>

      {onizleme && (
        <img src={onizleme} alt="Paylaşıma hazır kartınızın önizlemesi"
          style={{ marginTop: 16, width: "100%", maxWidth: 340, borderRadius: "var(--r-o)",
            border: "1px solid var(--kenar)", display: "block" }} />
      )}
    </div>
  );
}

// ── Sayfalar ve yorumlar ───────────────────────────────────────────────
// Yazar sayfaları GÖRÜR ve YORUM BIRAKIR — onaylamaz. Sayfa sayfa onay,
// 20 sayfalık bir kitabı aylara yayar. Karşılığında verilen söz şu: her
// yorum cevaplanır, uygulanmayan gerekçesiyle kapanır.
const YORUM_DURUM = {
  yeni: { ad: "Ekipte", renk: "var(--metin3)" },
  uygulandi: { ad: "Uygulandı", renk: "var(--iyi)" },
  uygulanmadi: { ad: "Uygulanmadı", renk: "var(--uyari)" },
};
// Sunucudaki YORUM_EN_COK ile AYNI olmalı (yazar-studyo.js). Sınır
// sunucuda zaten vardı; burada olmadığı için yazar sınırı ancak
// gönderdikten sonra öğreniyordu.
const YORUM_EN_COK = 600;

function YazarSayfaKarti({ sayfa, calisiyor, onYorum, onSil }) {
  const [yazi, setYazi] = React.useState("");
  const [acik, setAcik] = React.useState(false);
  return (
    <div style={{ background: "var(--yuzey)", borderRadius: "var(--r-b)",
      border: "1px solid var(--kenar)", overflow: "hidden" }}>
      <div style={{ display: "flex", background: "var(--yuzey2)" }}>
        {[sayfa.solGorselUrl, sayfa.sagGorselUrl].map((u, i) => (
          <div key={i} style={{ flex: 1, aspectRatio: "1 / 1", display: "grid", placeItems: "center" }}>
            {u ? <img src={u} alt={`${sayfa.sira + 1}. sayfa çiftinin ${i === 0 ? "sol" : "sağ"} sayfası`}
                  style={{ width: "100%", height: "100%", objectFit: "contain" }} />
               : <span style={{ fontSize: 12, color: "var(--metin3)" }}>—</span>}
          </div>
        ))}
      </div>
      <div style={{ padding: "13px 16px" }}>
        <b style={{ fontSize: 13.5 }}>{sayfa.sira + 1}. sayfa çifti</b>

        {(sayfa.yorumlar || []).map((y) => (
          <div key={y.id} style={{ marginTop: 10, padding: "9px 12px", borderRadius: "var(--r-o)",
            background: "var(--yuzey2)", border: "1px solid var(--kenar)" }}>
            <div style={{ fontSize: 12.5, color: "var(--metin2)", lineHeight: 1.55 }}>{y.yorum}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: (YORUM_DURUM[y.durum] || {}).renk }}>
                {(YORUM_DURUM[y.durum] || {}).ad || y.durum}
              </span>
              {/* Silme yalnız cevaplanmadan önce: cevaplanmış bir yorumu
                  silmek ekibin verdiği cevabı da yok eder. */}
              {y.durum === "yeni" && (
                <button type="button" onClick={() => onSil(y.id)} disabled={calisiyor}
                  style={{ fontSize: 11.5, color: "var(--metin3)", background: "none",
                    border: "none", padding: 0, cursor: "pointer", textDecoration: "underline" }}>
                  Sil
                </button>
              )}
            </div>
            {y.yanit && (
              <div style={{ fontSize: 12, color: "var(--metin2)", marginTop: 7, paddingTop: 7,
                borderTop: "1px solid var(--kenar)", lineHeight: 1.55 }}>
                <b style={{ color: "var(--metin)" }}>Tasarım ekibimiz:</b> {y.yanit}
              </div>
            )}
          </div>
        ))}

        {!acik ? (
          <button type="button" onClick={() => setAcik(true)}
            style={{ marginTop: 11, padding: "7px 14px", borderRadius: "var(--r-o)",
              border: "1px solid var(--kenar)", background: "var(--yuzey2)",
              color: "var(--metin)", fontSize: 12.5, fontWeight: 600 }}>
            Bu sayfaya yorum bırak
          </button>
        ) : (
          <div style={{ marginTop: 11 }}>
            {/* DÜZELTİLDİ (22 Ağu 2026): sunucuda 600 karakter sınırı VARDI,
                arayüzde hiçbir izi YOKTU. Yazar uzun bir yorumu yazıyor,
                "Gönder"e basıyor, 400 dönüyordu — ve kutu zaten
                temizlendiği için YAZDIĞI METİN KAYBOLUYORDU.
                Şimdi: sayaç görünür, giriş sınırda durur, gönderim
                başarılı olmadan metin silinmez. */}
            <textarea value={yazi} maxLength={YORUM_EN_COK}
              onChange={(e) => setYazi(e.target.value.slice(0, YORUM_EN_COK))} rows={3}
              placeholder="Bu sayfada dikkatinizi çeken şeyi yazın. Örnek: Nazlı'nın saç tokası bu sayfada yok."
              style={{ width: "100%", boxSizing: "border-box", padding: "9px 11px",
                borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
                background: "var(--yuzey2)", color: "var(--metin)", fontSize: 13,
                fontFamily: "inherit", resize: "vertical" }} />
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 7, flexWrap: "wrap" }}>
              <button type="button" disabled={calisiyor || yazi.trim().length < 5}
                onClick={async () => {
                  // Metin YALNIZ gönderim başarılıysa siliniyor.
                  const gonderildi = await onYorum(yazi.trim());
                  if (gonderildi !== false) { setYazi(""); setAcik(false); }
                }}
                style={{ padding: "7px 14px", borderRadius: "var(--r-o)", border: "1px solid var(--ana)",
                  background: "var(--ana)", color: "var(--ana-uzeri)", fontSize: 12.5, fontWeight: 600,
                  opacity: (calisiyor || yazi.trim().length < 5) ? .5 : 1 }}>
                Gönder
              </button>
              <button type="button" onClick={() => setAcik(false)}
                style={{ padding: "7px 14px", borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
                  background: "var(--yuzey2)", color: "var(--metin2)", fontSize: 12.5 }}>
                Vazgeç
              </button>
              <span style={{ fontSize: 11.5, marginLeft: "auto",
                color: yazi.length >= YORUM_EN_COK ? "var(--uyari)" : "var(--metin3)" }}>
                {yazi.length}/{YORUM_EN_COK}
                {yazi.length >= YORUM_EN_COK && " · sınıra ulaştınız"}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function YazarSayfalar({ veri, calisiyor, onYorum, onSil }) {
  if (!veri) return null;
  if (!veri.paylasildiMi) {
    return (
      <div style={{ marginTop: 26, padding: "18px 20px", borderRadius: "var(--r-b)",
        background: "var(--yuzey)", border: "1px solid var(--kenar)",
        fontSize: 13.5, color: "var(--metin2)", lineHeight: 1.7 }}>
        {veri.not}
      </div>
    );
  }
  return (
    <div style={{ marginTop: 26 }}>
      <h3 style={{ fontFamily: "var(--f-baslik)", fontSize: 19, margin: "0 0 6px" }}>
        Kitabınızın sayfaları
      </h3>
      {/* Verilmeyen söz de açıkça yazıyor: yorum onay değildir. */}
      <p style={{ fontSize: 13, color: "var(--metin2)", lineHeight: 1.7, margin: "0 0 16px", maxWidth: 720 }}>
        {veri.not}
      </p>
      <div style={{ display: "grid", gap: 16 }}>
        {(veri.sayfalar || []).map((s) => (
          <YazarSayfaKarti key={s.sira} sayfa={s} calisiyor={calisiyor}
            onYorum={(y) => onYorum(s.sira, y)} onSil={onSil} />
        ))}
      </div>
    </div>
  );
}

// ── Arka kapak yazısı ──────────────────────────────────────────────────
// Öneri editör raporundan geliyor; yeni bir üretim yok, yani ücretsiz.
// Yazarın kendi cümlesini kurabilmesi, kitabı sahiplenmesinin en ucuz yolu.
function YazarArkaKapak({ arkaKapak, calisiyor, onKaydet, onOnayla }) {
  const ak = arkaKapak || {};
  const [yazi, setYazi] = React.useState(ak.yazarYazisi || ak.oneri || "");
  const [dokunuldu, setDokunuldu] = React.useState(false);
  // Sunucudan yeni bir taslak gelirse ve kullanıcı henüz yazmaya
  // başlamadıysa kutuyu tazele. Yazmaya başladıysa DOKUNMA — yazdığını
  // silmek en sinir bozucu hatadır.
  React.useEffect(() => {
    if (!dokunuldu) setYazi(ak.yazarYazisi || ak.oneri || "");
  }, [ak.yazarYazisi, ak.oneri, dokunuldu]);

  const enCok = ak.enCokHarf || 900;
  const uzunluk = yazi.trim().length;
  const gecerli = uzunluk >= 40 && uzunluk <= enCok;

  if (ak.onayliMi) {
    return (
      <div style={{ marginTop: 26, padding: "20px 22px", borderRadius: "var(--r-b)",
        background: "var(--yuzey)", border: "1px solid var(--iyi-kenar)" }}>
        <h3 style={{ fontFamily: "var(--f-baslik)", fontSize: 19, margin: "0 0 8px" }}>
          Arka kapak yazınız
        </h3>
        <p style={{ fontSize: 13.5, color: "var(--metin2)", lineHeight: 1.75, whiteSpace: "pre-wrap", margin: 0 }}>
          {ak.yazarYazisi}
        </p>
        <div style={{ marginTop: 10, fontSize: 12.5, fontWeight: 700, color: "var(--iyi)" }}>
          ✓ Onaylandı — dizgiye bu metin gidecek
        </div>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 26, padding: "20px 22px", borderRadius: "var(--r-b)",
      background: "var(--yuzey)", border: "1px solid var(--kenar)" }}>
      <h3 style={{ fontFamily: "var(--f-baslik)", fontSize: 19, margin: "0 0 6px" }}>
        Arka kapak yazınız
      </h3>
      <p style={{ fontSize: 13.5, color: "var(--metin2)", lineHeight: 1.7, margin: "0 0 14px", maxWidth: 700 }}>
        {ak.not}
      </p>
      {ak.oneri && !ak.yazarYazisi && (
        <p style={{ fontSize: 12.5, color: "var(--metin3)", margin: "0 0 10px" }}>
          Aşağıdaki metin editör raporunuzdan geldi — başlangıç noktası olarak duruyor.
        </p>
      )}
      <textarea value={yazi} rows={7}
        onChange={(e) => { setDokunuldu(true); setYazi(e.target.value); }}
        placeholder="Kitabınızı arka kapakta okuyan birine anlatın. Kim, nerede, ne oluyor — ve neden merak edilsin?"
        style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px",
          borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
          background: "var(--yuzey2)", color: "var(--metin)", fontSize: 14,
          lineHeight: 1.7, fontFamily: "inherit", resize: "vertical" }} />
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
        <button type="button" disabled={calisiyor || !gecerli}
          onClick={() => onKaydet(yazi.trim())}
          style={{ padding: "9px 16px", borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
            background: "var(--yuzey2)", color: "var(--metin)", fontWeight: 600, fontSize: 13,
            opacity: (calisiyor || !gecerli) ? .5 : 1 }}>
          Taslağı kaydet
        </button>
        {ak.yazarYazisi && (
          <button type="button" disabled={calisiyor} onClick={onOnayla}
            style={{ padding: "9px 16px", borderRadius: "var(--r-o)", border: "1px solid var(--iyi)",
              background: "var(--iyi-zemin)", color: "var(--iyi)", fontWeight: 700, fontSize: 13 }}>
            ✓ Onaylıyorum
          </button>
        )}
        <span style={{ fontSize: 12, color: uzunluk > enCok ? "var(--kotu)" : "var(--metin3)" }}>
          {uzunluk}/{enCok} karakter
          {uzunluk < 40 && " · en az 40"}
          {uzunluk > enCok && " · arka kapağa sığmaz"}
        </span>
      </div>
    </div>
  );
}

// ── Örnek sayfa ────────────────────────────────────────────────────────
// Kapak seçildikten sonra tek bir iç sayfa. Amaç satış değil güven:
// yazar, kitabın tamamı üretilmeden önce iç sayfaların nasıl görüneceğini
// bir kez görüyor. Revize düğmesi YOK ve bu açıkça söyleniyor — 24 sayfa
// için 24 revize beklentisi doğurmamak gerekiyor.
function YazarOrnekSayfa({ ornek, calisiyor, onUret }) {
  if (!ornek) return null;
  if (!ornek.url && !ornek.uretilebilir) return null;
  return (
    <div style={{ marginTop: 26, padding: "20px 22px", borderRadius: "var(--r-b)",
      background: "var(--yuzey)", border: "1px solid var(--kenar)" }}>
      <h3 style={{ fontFamily: "var(--f-baslik)", fontSize: 19, margin: "0 0 6px" }}>
        {ornek.url ? "İç sayfalarınızdan bir örnek" : "İç sayfalarınızı görmek ister misiniz?"}
      </h3>
      <p style={{ fontSize: 13.5, color: "var(--metin2)", lineHeight: 1.7, margin: "0 0 12px", maxWidth: 700 }}>
        {ornek.not}
      </p>
      {ornek.sahne && (
        <p style={{ fontSize: 12.5, color: "var(--metin3)", lineHeight: 1.6, margin: "0 0 14px" }}>
          Çizilen sahne: <span style={{ color: "var(--metin2)" }}>{ornek.sahne}</span>
        </p>
      )}
      {ornek.url ? (
        <img src={ornek.url} alt="Kitabınızın iç sayfalarından bir örnek çizim"
          style={{ width: "100%", borderRadius: "var(--r-o)", border: "1px solid var(--kenar)", display: "block" }} />
      ) : (
        <button type="button" onClick={onUret} disabled={calisiyor}
          style={{ padding: "11px 20px", borderRadius: "var(--r-o)", border: "1px solid var(--ana)",
            background: "var(--ana)", color: "var(--ana-uzeri)", fontWeight: 600, fontSize: 13.5,
            opacity: calisiyor ? .6 : 1 }}>
          {calisiyor ? "Örnek sayfa çiziliyor…" : "Bir örnek sayfa çizin"}
        </button>
      )}
    </div>
  );
}

// ── Stil seçimi ────────────────────────────────────────────────────────
function YazarStilSecimi({ stiller, secilen, kilitli, onSec, calisiyor }) {
  const [odak, setOdak] = React.useState(null);
  return (
    <div>
      <h2 style={{ fontFamily: "var(--f-baslik)", fontSize: 22, margin: "0 0 6px", letterSpacing: "-.02em" }}>
        Kitabınız hangi çizgide olsun?
      </h2>
      <p style={{ fontSize: 14, color: "var(--metin2)", lineHeight: 1.7, margin: "0 0 6px", maxWidth: 680 }}>
        Aşağıdaki {stiller.length} örneğin hepsi <b>aynı sahneden</b> çizildi — böylece sahneyi değil,
        yalnız <b>çizgiyi</b> kıyaslıyorsunuz. Seçtiğiniz stil kitabın tamamında kullanılacak.
      </p>
      <p style={{ fontSize: 13, color: "var(--uyari)", lineHeight: 1.7, margin: "0 0 20px", maxWidth: 680 }}>
        Seçiminiz <b>kesindir</b>: kitabın bütün sayfaları bu stille üretileceği için sonradan
        değiştirmek kitabın yeniden çizilmesi anlamına gelir.
      </p>

      <div style={{ display: "grid", gap: 16,
        gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))" }}>
        {stiller.map((s) => {
          const bu = secilen === s.kod;
          return (
            <button key={s.kod} type="button"
              className={`mst-kart mst-giris${bu ? " mst-secili" : ""}`}
              onMouseEnter={() => setOdak(s.kod)} onMouseLeave={() => setOdak(null)}
              onClick={() => !kilitli && !calisiyor && onSec(s)}
              disabled={kilitli && !bu}
              aria-pressed={bu}
              style={{
                textAlign: "left", padding: 0, overflow: "hidden", cursor: kilitli ? "default" : "pointer",
                background: "var(--yuzey)", borderRadius: "var(--r-b)",
                border: `2px solid ${bu ? "var(--ana)" : odak === s.kod ? "var(--bag)" : "var(--kenar)"}`,
                boxShadow: bu ? "0 0 0 3px var(--ana-zemin)" : "var(--golge-1)",
                opacity: kilitli && !bu ? .35 : 1,
                transform: odak === s.kod && !kilitli ? "translateY(-3px)" : "none",
                transition: "transform .18s ease, border-color .18s ease, opacity .18s ease",
              }}>
              <div style={{ position: "relative", aspectRatio: "1 / 1", background: "var(--yuzey2)" }}>
                <img src={s.gorselUrl} alt={`${s.ad} stilinde örnek çizim`} loading="lazy"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                {bu && (
                  <span style={{ position: "absolute", top: 10, right: 10, padding: "4px 11px",
                    borderRadius: "var(--r-tam)", background: "var(--ana)", color: "var(--ana-uzeri)",
                    fontSize: 11.5, fontWeight: 700 }}>Seçildi</span>
                )}
              </div>
              <div style={{ padding: "12px 14px 14px" }}>
                <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 4 }}>{s.ad}</div>
                <div style={{ fontSize: 12.5, color: "var(--metin2)", lineHeight: 1.55 }}>{s.aciklama}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Tek karakter kartı ─────────────────────────────────────────────────
function YazarKarakterKarti({ k, revizeHakki, calisiyorMu, surecAdimlari, takipEden,
  revizeEtiketleri = [], onUret, onRevize, onOnayla, onDevret }) {
  const [istek, setIstek] = React.useState("");
  const [acik, setAcik] = React.useState(false);
  const [devirIstek, setDevirIstek] = React.useState("");
  const [devirAcik, setDevirAcik] = React.useState(false);
  const onayli = k.durum === "onaylandi";
  const hakBitti = k.kalanRevize <= 0;
  const toplamHak = k.toplamHak || revizeHakki;
  const devirBekliyor = k.devralma?.durum === "bekliyor";

  return (
    <div className={`mst-kart mst-giris${calisiyorMu ? " mst-calisiyor" : ""}${onayli ? " mst-secili" : ""}`}
      style={{ background: "var(--yuzey)", borderRadius: "var(--r-b)",
      border: `2px solid ${onayli ? "var(--iyi-kenar)" : "var(--kenar)"}`, overflow: "hidden" }}>
      <div style={{ display: "flex", gap: 0, flexWrap: "wrap" }}>
        {/* Karakteri TEK görselle onaylatmıyoruz. Yazar bir resmi değil bir
            KARAKTERİ onaylamalı: yandan görünüş ve hareket hâli, "sahnede
            farklı çıktı" itirazının büyük kısmını baştan kapatıyor. */}
        {/* DEĞİŞTİ (23 Ağu 2026, mobil): sabit 200px'lik görsel sütunu
            390px'lik telefonda yanına 130px bırakıyordu — karakterin adı
            ve onay düğmesi o şeride sıkışıyordu. Artık esnek: iki sütun
            460px'in altında alt alta geçiyor, görsel tam genişlik oluyor. */}
        <div style={{ flex: "1 1 320px", minWidth: 200, maxWidth: "100%",
          background: "var(--yuzey2)" }}>
          <div style={{ aspectRatio: "1 / 1", display: "grid", placeItems: "center" }}>
            {k.gorselUrl
              ? <img src={k.gorselUrl} alt={`${k.ad} karakterinin önden çizimi`}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              : <span style={{ fontSize: 12.5, color: "var(--metin3)", padding: 16, textAlign: "center" }}>
                  Henüz çizilmedi
                </span>}
          </div>
          {k.ekGorunumUrl && (
            <div>
              <img src={k.ekGorunumUrl} alt={`${k.ad} karakterinin yandan görünüşü ve hareket hâli`}
                style={{ width: "100%", display: "block", borderTop: "1px solid var(--kenar)" }} />
              <div style={{ fontSize: 10.5, color: "var(--metin3)", padding: "5px 8px", textAlign: "center",
                lineHeight: 1.4 }}>
                Yandan görünüş ve hareket hâli
              </div>
            </div>
          )}
          {k.gorselUrl && !k.ekGorunumUrl && k.ekGorunumHatasi && (
            <div style={{ fontSize: 10.5, color: "var(--uyari)", padding: "8px 9px", lineHeight: 1.45,
              borderTop: "1px solid var(--kenar)" }}>
              {k.ekGorunumHatasi}
            </div>
          )}
        </div>

        <div style={{ flex: "0 1 380px", minWidth: 260, padding: "16px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <b style={{ fontFamily: "var(--f-baslik)", fontSize: 17 }}>{k.ad}</b>
            <span style={{ fontSize: 11, padding: "2px 9px", borderRadius: "var(--r-tam)",
              background: "var(--yuzey2)", border: "1px solid var(--kenar)", color: "var(--metin2)" }}>
              {k.rol === "ana" ? "Ana karakter" : k.rol === "figuran" ? "Figüran" : "Yardımcı"}
            </span>
            {onayli && (
              <span style={{ fontSize: 11.5, padding: "2px 10px", borderRadius: "var(--r-tam)",
                background: "var(--iyi-zemin)", border: "1px solid var(--iyi-kenar)",
                color: "var(--iyi)", fontWeight: 700 }}>✓ Onayladınız</span>
            )}
          </div>

          {k.tanim && <p style={{ fontSize: 13.5, color: "var(--metin2)", lineHeight: 1.6, margin: "8px 0 0" }}>{k.tanim}</p>}
          {k.ayirtEdiciIsaret && (
            <p style={{ fontSize: 12.5, color: "var(--metin3)", margin: "4px 0 0" }}>
              Ayırt edici: {k.ayirtEdiciIsaret}
            </p>
          )}

          {/* Sunucu "bu karakterin çizimi uçuyor" diyorsa düğme YOK:
              yazar sayfayı yenilediğinde düğmeyi görüp basıyor ve hata
              alıyordu. */}
          {!k.gorselUrl && !calisiyorMu && k.uretiliyorMu && (
            <div style={{ marginTop: 14, padding: "10px 13px", borderRadius: "var(--r-o)",
              background: "var(--yuzey2)", border: "1px solid var(--kenar)",
              fontSize: 12.5, color: "var(--metin2)", lineHeight: 1.55 }}>
              Bu karakterin çizimi şu anda sürüyor. Sekmeyi kapatsanız bile devam eder;
              birazdan sayfayı yenileyin.
            </div>
          )}

          {!k.gorselUrl && !calisiyorMu && !k.uretiliyorMu && (
            <button type="button" onClick={onUret}
              style={{ marginTop: 14, padding: "10px 18px", borderRadius: "var(--r-o)",
                border: "1px solid var(--ana)", background: "var(--ana)", color: "var(--ana-uzeri)",
                fontWeight: 600, fontSize: 13.5 }}>
              Bu karakteri çiz
            </button>
          )}

          {/* Çalışırken düğme değil SÜREÇ gösteriliyor: yazar boş ekrana
              bakmıyor, arkada ne olduğunu adım adım okuyor. */}
          {calisiyorMu && surecAdimlari?.length > 0 && (
            <UretimAnlatimi adimlar={surecAdimlari} takipEden={takipEden} />
          )}

          {k.gorselUrl && !onayli && !calisiyorMu && (
            <div style={{ marginTop: 14 }}>
              {/* REVİZE HAKKI — açıkça, sayıyla. Yazar "ne istiyorsam tek
                  seferde yazayım" desin diye burada duruyor. */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap",
                padding: "8px 12px", borderRadius: "var(--r-o)", marginBottom: 12,
                background: hakBitti ? "var(--kotu-zemin)" : "var(--uyari-zemin)",
                border: `1px solid ${hakBitti ? "var(--kotu-kenar)" : "var(--uyari-kenar)"}`,
                color: hakBitti ? "var(--kotu)" : "var(--uyari)", fontSize: 12.5, lineHeight: 1.55 }}>
                {hakBitti
                  ? <span><b>Revize hakkınız doldu.</b> Bu karakter için {toplamHak} değişiklik hakkının tamamını kullandınız.</span>
                  : <span><b>{k.kalanRevize} revize hakkınız kaldı</b> (toplam {toplamHak}).
                      Değiştirmek istediğiniz her şeyi <b>tek seferde</b> yazın — her istek bir hak harcar.</span>}
              </div>

              {/* ── ÇIKIŞ KAPISI ────────────────────────────────────────
                  Hakkı biten yazar, beğenmediği bir çizimle baş başa
                  bırakılmıyor. Ücretsiz, çünkü buraya gelinmesi çoğu zaman
                  yazarın değil bizim çıkarımımızın başarısızlığı. */}
              {devirBekliyor && (
                <div style={{ padding: "10px 13px", borderRadius: "var(--r-o)", marginBottom: 12,
                  background: "var(--yuzey2)", border: "1px solid var(--kenar)",
                  fontSize: 12.5, color: "var(--metin2)", lineHeight: 1.55 }}>
                  <b style={{ color: "var(--metin)" }}>{takipEden || "Tasarım ekibimiz"} bu karakteri devraldı.</b>{" "}
                  Talebiniz sırada; hazır olduğunda burada görecek ve bildirim alacaksınız.
                </div>
              )}
              {k.devralma?.durum === "tamam" && k.devralma?.yanit && (
                <div style={{ padding: "10px 13px", borderRadius: "var(--r-o)", marginBottom: 12,
                  background: "var(--iyi-zemin)", border: "1px solid var(--iyi-kenar)",
                  fontSize: 12.5, color: "var(--iyi)", lineHeight: 1.55 }}>
                  {takipEden || "Tasarım ekibimiz"}: {k.devralma.yanit}
                </div>
              )}
              {hakBitti && !devirBekliyor && k.devralma?.durum !== "tamam" && (
                <div style={{ marginBottom: 12 }}>
                  {!devirAcik ? (
                    <button type="button" onClick={() => setDevirAcik(true)}
                      style={{ padding: "10px 18px", borderRadius: "var(--r-o)",
                        border: "1px solid var(--ana)", background: "var(--yuzey2)",
                        color: "var(--ana)", fontWeight: 600, fontSize: 13 }}>
                      {takipEden || "Tasarım ekibimiz"} devralsın — ücretsiz
                    </button>
                  ) : (
                    <div>
                      <div style={{ fontSize: 12.5, color: "var(--metin2)", marginBottom: 8, lineHeight: 1.55 }}>
                        Neyin olmadığını kendi cümlelerinizle yazın. Ekip karaktere <b>elden</b> bakacak.
                        Bunun için <b>ek ücret alınmaz</b> ve süre sözü vermiyoruz — hazır olduğunda haber vereceğiz.
                      </div>
                      <textarea value={devirIstek} onChange={(e) => setDevirIstek(e.target.value)} rows={3}
                        placeholder="Örnek: Üç denemede de yüz ifadesi çok yetişkin çıktı; ben sekiz yaşında, utangaç bir çocuk yüzü bekliyordum."
                        style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px",
                          borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
                          background: "var(--yuzey2)", color: "var(--metin)", fontSize: 13.5,
                          fontFamily: "inherit", resize: "vertical" }} />
                      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
                        <button type="button" disabled={devirIstek.trim().length < 10}
                          onClick={() => { onDevret?.(devirIstek.trim()); setDevirIstek(""); setDevirAcik(false); }}
                          style={{ padding: "9px 16px", borderRadius: "var(--r-o)",
                            border: "1px solid var(--ana)", background: "var(--ana)",
                            color: "var(--ana-uzeri)", fontWeight: 600, fontSize: 13,
                            opacity: devirIstek.trim().length < 10 ? .5 : 1 }}>
                          Tasarım ekibine ilet
                        </button>
                        <button type="button" onClick={() => setDevirAcik(false)}
                          style={{ padding: "9px 16px", borderRadius: "var(--r-o)",
                            border: "1px solid var(--kenar)", background: "var(--yuzey2)",
                            color: "var(--metin2)", fontSize: 13 }}>Vazgeç</button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button type="button" onClick={onOnayla} disabled={calisiyorMu}
                  style={{ padding: "10px 18px", borderRadius: "var(--r-o)",
                    border: "1px solid var(--iyi)", background: "var(--iyi-zemin)",
                    color: "var(--iyi)", fontWeight: 700, fontSize: 13.5 }}>
                  ✓ Onaylıyorum
                </button>
                {!hakBitti && (
                  <button type="button" onClick={() => setAcik(!acik)} disabled={calisiyorMu}
                    style={{ padding: "10px 18px", borderRadius: "var(--r-o)",
                      border: "1px solid var(--kenar)", background: "var(--yuzey2)",
                      color: "var(--metin)", fontWeight: 600, fontSize: 13.5 }}>
                    {acik ? "Vazgeç" : "Değişiklik istiyorum"}
                  </button>
                )}
              </div>

              {acik && !hakBitti && (
                <div style={{ marginTop: 12 }}>
                  {/* "Beğenmedim" yazan bir revize hakkı boşa gider: model neyi
                      değiştireceğini bilmez. Etiketler yazara NE SÖYLEYEBİLECEĞİNİ
                      gösteriyor — cümlenin başını verip gerisini ona bırakıyor. */}
                  {revizeEtiketleri.length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 11.5, color: "var(--metin3)", marginBottom: 7 }}>
                        Neyi değiştirmek istiyorsunuz? Tıklayın, cümleyi tamamlayın:
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {revizeEtiketleri.map((e) => (
                          <button key={e.kod} type="button"
                            onClick={() => setIstek((o) => (o.trim() ? `${o.trim()} ` : "") + e.ornek + ". ")}
                            style={{ padding: "5px 11px", borderRadius: "var(--r-tam)", fontSize: 12,
                              border: "1px solid var(--kenar)", background: "var(--yuzey)",
                              color: "var(--metin2)", cursor: "pointer" }}>
                            {e.ad}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <textarea value={istek} onChange={(e) => setIstek(e.target.value)} rows={4}
                    placeholder="Değiştirmek istediğiniz HER ŞEYİ tek seferde yazın. Örnek: Saçı daha kısa ve kıvırcık olsun, elbisesi mavi değil hardal sarısı olsun, yüzü biraz daha yuvarlak."
                    style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px",
                      borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
                      background: "var(--yuzey2)", color: "var(--metin)", fontSize: 13.5,
                      fontFamily: "inherit", resize: "vertical" }} />
                  <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
                    <button type="button" disabled={calisiyorMu || istek.trim().length < 10}
                      onClick={() => { onRevize(istek.trim()); setIstek(""); setAcik(false); }}
                      style={{ padding: "9px 16px", borderRadius: "var(--r-o)",
                        border: "1px solid var(--ana)", background: "var(--ana)",
                        color: "var(--ana-uzeri)", fontWeight: 600, fontSize: 13,
                        opacity: (calisiyorMu || istek.trim().length < 10) ? .5 : 1 }}>
                      {calisiyorMu ? "Yeniden çiziliyor…" : `Gönder (1 hak harcanır)`}
                    </button>
                    <span style={{ fontSize: 11.5, color: "var(--metin3)" }}>
                      {istek.trim().length < 10
                        ? "En az 10 karakter yazın"
                        : `${istek.trim().length} karakterlik istek · ${k.kalanRevize - 1} hak kalacak`}
                    </span>
                    {istek.trim().length >= 10 && istek.trim().length < 25 && (
                      <span style={{ fontSize: 11.5, color: "var(--uyari)" }}>
                        Kısa bir istek çoğu zaman beklediğiniz değişikliği getirmez — ne istediğinizi
                        biraz daha açın.
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {k.revizeGecmisi?.length > 0 && (
            <details style={{ marginTop: 12 }}>
              <summary style={{ fontSize: 12, color: "var(--metin3)", cursor: "pointer" }}>
                Geçmiş istekleriniz ({k.revizeGecmisi.length})
              </summary>
              <ul style={{ margin: "8px 0 0 16px", padding: 0, fontSize: 12.5, color: "var(--metin2)", lineHeight: 1.6 }}>
                {k.revizeGecmisi.map((r, i) => <li key={i}>{r.istek}</li>)}
              </ul>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Üretim süreci anlatımı ─────────────────────────────────────────────
//
// Yazar düğmeye bastıktan sonra 30-60 saniye boş ekrana bakmasın diye,
// arkada olan işi adım adım gösteriyoruz.
//
// İKİ DÜRÜSTLÜK KURALI var ve ikisi de koda gömülü:
//
//  1) Adım metinleri SUNUCUDAN geliyor, burada yazılmıyor. Motor değişince
//     anlatım da değişir; "ölçek çıpası korunuyor" yazıp aslında korumamak
//     mümkün olmasın.
//
//  2) Son adımda BEKLENİR. Zamanlayıcı adımları ilerletir ama sonuncuya
//     gelince durur ve gerçek yanıtı bekler. Yani "bitti" yazısı asla
//     gerçekten bitmeden çıkmaz. Sahte ilerleme çubuğu yok.
function UretimAnlatimi({ adimlar, takipEden }) {
  const [suan, setSuan] = React.useState(0);
  const [gecenSn, setGecenSn] = React.useState(0);

  React.useEffect(() => {
    // Son adıma gelince ilerleme DURUR — gerçek yanıt gelene kadar orada
    // bekler. Süre uzarsa yazar "takıldı mı" diye düşünmesin diye geçen
    // saniye gösteriliyor.
    if (suan >= adimlar.length - 1) return;
    const t = setTimeout(() => setSuan((x) => x + 1), 2600);
    return () => clearTimeout(t);
  }, [suan, adimlar.length]);

  React.useEffect(() => {
    const t = setInterval(() => setGecenSn((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div style={{ marginTop: 14, padding: "14px 16px", borderRadius: "var(--r-b)",
      background: "var(--yuzey2)", border: "1px solid var(--kenar)" }}>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 9 }}>
        {adimlar.map((a, i) => {
          const bitti = i < suan, aktif = i === suan;
          return (
            <li key={a.kod || i} style={{ display: "flex", gap: 10, alignItems: "flex-start",
              opacity: i > suan ? .35 : 1, transition: "opacity .3s ease" }}>
              <span aria-hidden="true" style={{ width: 18, minWidth: 18, marginTop: 1, textAlign: "center",
                fontSize: 12.5, color: bitti ? "var(--iyi)" : aktif ? "var(--ana)" : "var(--metin3)" }}>
                {bitti ? "✓" : aktif ? "●" : "○"}
              </span>
              <span style={{ fontSize: 13, lineHeight: 1.55,
                color: bitti ? "var(--metin2)" : aktif ? "var(--metin)" : "var(--metin3)",
                fontWeight: aktif ? 600 : 400 }}>
                {a.metin}
              </span>
            </li>
          );
        })}
      </ol>
      <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--kenar)",
        display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap",
        fontSize: 11.5, color: "var(--metin3)" }}>
        <span>{takipEden || "Tasarım ekibimiz"} kitabınızı takip ediyor</span>
        <span>{gecenSn} sn · sayfayı kapatsanız da işlem sürer</span>
      </div>
    </div>
  );
}

// ── Onay kutusu ────────────────────────────────────────────────────────
// Geri dönüşü olmayan iki karar (stil kilidi, karakter onayı) buradan
// geçiyor. window.confirm kullanılmıyor: tarayıcıyı kilitler ve mobilde
// kalıcı susturulabilir — susturulduğu anda geri alınamaz kararlar
// sessizce onaylanmaya başlar.
function YazarOnayKutusu({ istek, cevapla }) {
  React.useEffect(() => {
    const tus = (e) => { if (e.key === "Escape") cevapla(false); };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
  }, [cevapla]);

  return (
    <div role="dialog" aria-modal="true" aria-label={istek.baslik}
      onClick={(e) => { if (e.target === e.currentTarget) cevapla(false); }}
      style={{ position: "fixed", inset: 0, zIndex: 80, display: "grid", placeItems: "center",
        background: "rgba(0,0,0,.55)", padding: "var(--a4)" }}>
      <div style={{ width: "100%", maxWidth: 460, background: "var(--yuzey)",
        border: "1px solid var(--kenar)", borderRadius: "var(--r-b)", padding: "var(--a5)",
        boxShadow: "var(--golge-2)" }}>
        <h3 style={{ fontFamily: "var(--f-baslik)", fontSize: 18, margin: "0 0 10px", letterSpacing: "-.01em" }}>
          {istek.baslik}
        </h3>
        <p style={{ fontSize: 13.5, color: "var(--metin2)", lineHeight: 1.7, margin: 0 }}>{istek.mesaj}</p>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: "var(--a5)", flexWrap: "wrap" }}>
          <button type="button" onClick={() => cevapla(false)}
            style={{ padding: "10px 18px", borderRadius: "var(--r-o)", border: "1px solid var(--kenar)",
              background: "var(--yuzey2)", color: "var(--metin)", fontWeight: 600, fontSize: 13.5 }}>
            {istek.iptalEtiketi || "Vazgeç"}
          </button>
          <button type="button" onClick={() => cevapla(true)} autoFocus
            style={{ padding: "10px 18px", borderRadius: "var(--r-o)", border: "1px solid var(--ana)",
              background: "var(--ana)", color: "var(--ana-uzeri)", fontWeight: 700, fontSize: 13.5 }}>
            {istek.onayEtiketi || "Onaylıyorum"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Yazar stüdyosu kabuğu ──────────────────────────────────────────────
function YazarStudyo({ authFetch, kullanici }) {
  const [durum, setDurum] = React.useState(null);
  const [yukleniyor, setYukleniyor] = React.useState(true);
  const [hata, setHata] = React.useState("");
  const [calisan, setCalisan] = React.useState(null);   // hangi kart çalışıyor
  const [acilisGoster, setAcilisGoster] = React.useState(() => {
    try { return sessionStorage.getItem("mst_yazar_acilis") !== "gosterildi"; } catch { return true; }
  });

  const yukle = React.useCallback(async () => {
    try {
      const r = await authFetch("/api/yazar/studyo/durum");
      const d = await r.json();
      if (!r.ok) { setHata(d.error || "Yüklenemedi."); return; }
      setDurum(d);
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setYukleniyor(false); }
  }, [authFetch]);

  React.useEffect(() => { yukle(); }, [yukle]);

  // Üretim adımları SUNUCUDAN çekiliyor. Çekilemezse üretim yine başlar —
  // anlatım olmadığı için iş durmamalı; yalnız yazar sade bir bekleme
  // görür. Bu yüzden hata yutuluyor ama ana akış etkilenmiyor.
  const [surec, setSurec] = React.useState([]);
  const surecCek = async (sira, istek) => {
    try {
      const r = await authFetch(
        `/api/yazar/studyo/karakter/${sira}/surec${istek ? `?istek=${encodeURIComponent(istek)}` : ""}`);
      const d = await r.json();
      setSurec(r.ok && Array.isArray(d.surec) ? d.surec : []);
    } catch { setSurec([]); }
  };

  // ── Sayfalar (Faz 4.2) ──
  // Ayrı bir uçtan çekiliyor: durum yanıtı her karakter üretiminde
  // dönüyor, sayfa listesini oraya koymak her üretimde gereksiz bir
  // sorgu demekti.
  const [sayfaVerisi, setSayfaVerisi] = React.useState(null);
  const sayfalariCek = React.useCallback(async () => {
    try {
      const r = await authFetch("/api/yazar/studyo/sayfalar");
      const d = await r.json();
      setSayfaVerisi(r.ok ? d : null);
    } catch { setSayfaVerisi(null); }
  }, [authFetch]);
  React.useEffect(() => { sayfalariCek(); }, [sayfalariCek]);

  // true/false DÖNDÜRÜYOR: kart, gönderim başarısız olduğunda yazarın
  // yazdığı metni SİLMEMELİ. Eskiden metin her hâlükârda temizleniyordu.
  const sayfaYorum = async (sira, yorum) => {
    setCalisan("sayfa"); setHata("");
    try {
      const r = await authFetch(`/api/yazar/studyo/sayfalar/${sira}/yorum`,
        { method: "POST", body: JSON.stringify({ yorum }) });
      const d = await r.json();
      if (!r.ok) { setHata(d.error || "Yorum gönderilemedi."); return false; }
      await sayfalariCek();
      return true;
    } catch { setHata("Sunucuya ulaşılamadı."); return false; }
    finally { setCalisan(null); }
  };
  const sayfaYorumSil = async (id) => {
    setCalisan("sayfa"); setHata("");
    try {
      const r = await authFetch(`/api/yazar/studyo/sayfalar/yorum/${id}`, { method: "DELETE" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setHata(d.error || "Yorum silinemedi."); return; }
      await sayfalariCek();
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisan(null); }
  };

  const cagir = async (yol, govde, anahtar) => {
    setCalisan(anahtar); setHata("");
    try {
      const r = await authFetch(yol, { method: "POST", body: JSON.stringify(govde || {}) });
      const d = await r.json();
      if (!r.ok) { setHata(d.error || "İşlem yapılamadı."); return null; }
      setDurum((o) => ({ ...(o || {}), ...d }));
      return d;
    } catch { setHata("Sunucuya ulaşılamadı."); return null; }
    finally { setCalisan(null); setSurec([]); }
  };

  // Stüdyonun kendi onay kutusu kullanılıyor — window.confirm DEĞİL.
  // Sebebi kozmetik değil: window.confirm tarayıcıyı kilitler, mobilde
  // "bu site tekrar sormasın" ile kalıcı susturulabilir ve o noktadan
  // sonra geri dönülemez kararlar SESSİZCE onaylanır.
  const [onay, setOnay] = React.useState(null);
  const onaySor = React.useCallback((istek) => setOnay(istek), []);

  const acilisKapat = React.useCallback(() => {
    setAcilisGoster(false);
    try { sessionStorage.setItem("mst_yazar_acilis", "gosterildi"); } catch { /* özel sekme */ }
  }, []);

  if (yukleniyor) {
    return <div style={{ padding: "var(--a6)", color: "var(--metin2)" }}>Stüdyo açılıyor…</div>;
  }

  if (!durum?.proje) {
    return (
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "var(--a6) var(--a5)", textAlign: "center" }}>
        <h2 style={{ fontFamily: "var(--f-baslik)", fontSize: 22 }}>Stüdyo süreciniz henüz başlamadı</h2>
        <p style={{ fontSize: 14, color: "var(--metin2)", lineHeight: 1.7 }}>
          Eseriniz incelendikten sonra bu ekranda kitabınızın çizim stilini seçecek ve
          karakterlerinizi onaylayacaksınız. Hazır olduğunda size haber vereceğiz.
        </p>
      </div>
    );
  }

  const { proje, stiller = [], karakterler = [], ozet, revizeHakki } = durum;

  return (
    <>
      {acilisGoster && (
        <YazarAcilis ad={kullanici?.name} kitapAdi={proje.kitapAdi} kapat={acilisKapat} />
      )}

      {onay && (
        <YazarOnayKutusu istek={onay}
          cevapla={(kabul) => { const i = onay; setOnay(null); if (kabul) i.is(); }} />
      )}

      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "var(--a6) var(--a5)" }}>
        <YazarAdimlar asama={proje.asama} />

        {hata && (
          <div role="alert" style={{ marginBottom: 20, padding: "11px 14px", borderRadius: "var(--r-o)",
            background: "var(--kotu-zemin)", border: "1px solid var(--kotu-kenar)",
            color: "var(--kotu)", fontSize: 13 }}>{hata}</div>
        )}

        {proje.asama === "stil" && (
          <YazarStilSecimi stiller={stiller} secilen={proje.stilKod} kilitli={proje.stilKilitli}
            calisiyor={calisan === "stil"}
            onSec={(s) => onaySor({
              baslik: `"${s.ad}" stilini seçiyorsunuz`,
              mesaj: "Kitabınızın BÜTÜN sayfaları bu çizgide üretilecek ve bu seçim sonradan "
                + "değiştirilemez. Değiştirmek, kitabın baştan çizilmesi anlamına gelir.",
              onayEtiketi: "Evet, bu stili seçiyorum",
              iptalEtiketi: "Biraz daha bakayım",
              is: () => cagir("/api/yazar/studyo/stil-sec", { kod: s.kod }, "stil"),
            })} />
        )}

        {(proje.asama === "karakter" || proje.asama === "kapak" || proje.asama === "tamamlandi") && (
          <div>
            {/* Karakteri olmayan tasarım-odaklı projede (doğrudan atama)
                bu başlık/metin gösterilmez — yazar yalnız sayfalarını görür. */}
            {ozet.toplam > 0 && (
              <>
                <h2 style={{ fontFamily: "var(--f-baslik)", fontSize: 22, margin: "0 0 6px", letterSpacing: "-.02em" }}>
                  Kitabınızın karakterleri
                </h2>
                <p style={{ fontSize: 14, color: "var(--metin2)", lineHeight: 1.7, margin: "0 0 4px", maxWidth: 720 }}>
                  Eserinizden <b>{ozet.toplam} karakter</b> çıkardık. Her birini <b>iki görünümde</b> çizip
                  onayınıza sunuyoruz — önden, yandan ve hareket hâlinde. Böylece tek bir resme değil,
                  karakterin kendisine bakarak karar veriyorsunuz. Onayladığınız karakter kitabın bütün
                  sayfalarında aynen kullanılacak.
                </p>
                <p style={{ fontSize: 13, color: "var(--metin3)", margin: "0 0 16px" }}>
                  Seçtiğiniz stil: <b style={{ color: "var(--metin2)" }}>{proje.stilAdi}</b> ·
                  {" "}Onaylanan: <b style={{ color: ozet.hepsiOnayli ? "var(--iyi)" : "var(--metin2)" }}>
                    {ozet.onaylanan}/{ozet.toplam}</b>
                </p>
              </>
            )}

            {/* Yazar yalnız olmadığını bilsin. Burada uydurma bir isim YOK —
                tasarım ekibi gerçekten var ve kitabı gerçekten görüyor. */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 22,
              padding: "12px 14px", borderRadius: "var(--r-b)", background: "var(--yuzey)",
              border: "1px solid var(--kenar)" }}>
              <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: "var(--r-tam)",
                display: "grid", placeItems: "center", background: "var(--yuzey2)",
                border: "1px solid var(--kenar)" }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="var(--bag)" strokeWidth="1.7"
                  strokeLinecap="round" strokeLinejoin="round" width="17" height="17">
                  <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </span>
              <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                <b>{durum.takipEden || "Tasarım ekibimiz"} kitabınızı takip ediyor.</b>
                <span style={{ color: "var(--metin2)" }}>
                  {" "}Onayladığınız karakterler sayfa üretimine girmeden önce son kontrolden geçer.
                </span>
              </div>
            </div>

            {ozet.hepsiOnayli && (
              <div style={{ marginBottom: 22, padding: "14px 16px", borderRadius: "var(--r-b)",
                background: "var(--iyi-zemin)", border: "1px solid var(--iyi-kenar)",
                color: "var(--iyi)", fontSize: 14, lineHeight: 1.65 }}>
                <b>Bütün karakterler onaylandı.</b>{" "}
                {proje.asama === "kapak"
                  ? "Sıra kapakta — aşağıdan kapak kurgunuzu seçin."
                  : "Ekibimiz kitabınızın sayfalarını bu karakterlerle üretmeye başlıyor. "
                    + "Sayfalar hazırlandıkça size haber vereceğiz."}
              </div>
            )}

            {/* KAPAK — karakterlerin ÜSTÜNDE değil altında: yazar önce
                onayladığı karakterleri görüp sonra kapağa karar veriyor. */}
            {(proje.asama === "kapak" || durum.kapak?.onayliMi) && (
              <div style={{ margin: "6px 0 30px", padding: "20px 22px", borderRadius: "var(--r-b)",
                background: "var(--yuzey)", border: "1px solid var(--kenar)" }}>
                <YazarKapakSecimi kapak={durum.kapak} kitapAdi={proje.kitapAdi}
                  calisiyor={calisan === "kapak"}
                  onUret={() => onaySor({
                    baslik: `${(durum.kapak?.kurgular || []).length} kapak kurgusu hazırlanacak`,
                    mesaj: (durum.kapak?.secenekler || []).length
                      ? "Yeni bir set hazırlanınca şu anda gördüğünüz seçenekler KAYBOLUR ve geri "
                        + `getirilemez. Bu haktan sonra ${Math.max(0, (durum.kapak?.kalanSetHakki || 1) - 1)} `
                        + "hakkınız kalacak."
                      : "Üç ayrı çizim yapılacağı için biraz sürebilir. Çizimlerde yazı olmaz; "
                        + "kitabın adı dizgi aşamasında basılır.",
                    onayEtiketi: "Hazırla",
                    iptalEtiketi: "Vazgeç",
                    is: () => cagir("/api/yazar/studyo/kapak/uret", {}, "kapak"),
                  })}
                  onSec={(s) => onaySor({
                    baslik: `"${s.kurguAd}" kurgusunu kapak olarak seçiyorsunuz`,
                    mesaj: "Kapak seçimi sonradan değiştirilemez. Kitabın adı ve adınız dizgi "
                      + "aşamasında bu çizimin üzerine basılacak.",
                    onayEtiketi: "Evet, kapağım bu",
                    iptalEtiketi: "Biraz daha bakayım",
                    is: () => cagir("/api/yazar/studyo/kapak/sec", { sira: s.sira }, "kapak"),
                  })} />

                {/* Örnek sayfa, kapak SEÇİLDİKTEN sonra anlam kazanıyor:
                    karakterler ve kapak belliyken iç sayfa gerçekten
                    kitabın hâlini gösteriyor. */}
                <YazarOrnekSayfa ornek={durum.ornekSayfa} calisiyor={calisan === "ornek"}
                  onUret={() => cagir("/api/yazar/studyo/ornek-sayfa", {}, "ornek")} />

                {/* Arka kapak: hiçbir üretim yapmıyor, yani ücretsiz.
                    Kapak seçildikten sonra gösteriliyor — yazar önce
                    kitabın yüzünü görsün, sonra arkasını yazsın. */}
                {/* Paylaşım kartı: kapak onaylandıysa. Hiçbir üretim
                    yapmıyor, tarayıcıda çiziliyor. */}
                {durum.kapak?.onayliMi && (
                  <YazarPaylasimKarti
                    kapakUrl={(durum.kapak.secenekler || [])[durum.kapak.secim]?.gorselUrl}
                    kitapAdi={proje.kitapAdi} yazarAdi={kullanici?.name || ""} />
                )}

                {/* Sayfalar: tasarım ekibi paylaştıysa görünür. */}
                <YazarSayfalar veri={sayfaVerisi} calisiyor={calisan === "sayfa"}
                  onYorum={sayfaYorum} onSil={sayfaYorumSil} />

                <YazarArkaKapak arkaKapak={durum.arkaKapak} calisiyor={calisan === "arkaKapak"}
                  onKaydet={(yazi) => cagir("/api/yazar/studyo/arka-kapak", { yazi }, "arkaKapak")}
                  onOnayla={() => onaySor({
                    baslik: "Arka kapak yazınızı onaylıyorsunuz",
                    mesaj: "Onaydan sonra bu metin değiştirilemez; kitabın arka kapağına aynen basılır.",
                    onayEtiketi: "Onaylıyorum",
                    iptalEtiketi: "Bir daha okuyayım",
                    is: () => cagir("/api/yazar/studyo/arka-kapak/onayla", {}, "arkaKapak"),
                  })} />
              </div>
            )}

            <div style={{ display: "grid", gap: 16 }}>
              {karakterler.map((k) => (
                <YazarKarakterKarti key={k.sira} k={k} revizeHakki={revizeHakki}
                  calisiyorMu={calisan === `k${k.sira}`}
                  surecAdimlari={surec} takipEden={durum.takipEden}
                  revizeEtiketleri={durum.revizeEtiketleri || []}
                  onUret={() => { surecCek(k.sira); cagir(`/api/yazar/studyo/karakter/${k.sira}/uret`, {}, `k${k.sira}`); }}
                  onRevize={(istek) => { surecCek(k.sira, istek); cagir(`/api/yazar/studyo/karakter/${k.sira}/revize`, { istek }, `k${k.sira}`); }}
                  // Devir ÜRETİM DEĞİL: süreç anlatımı başlatılmıyor, çünkü
                  // arkada o an çizen bir motor yok — talep sıraya giriyor.
                  onDevret={(istek) => cagir(`/api/yazar/studyo/karakter/${k.sira}/devret`, { istek }, `k${k.sira}`)}
                  onOnayla={() => onaySor({
                    baslik: `${k.ad} karakterini onaylıyorsunuz`,
                    mesaj: (k.ekGorunumUrl
                        ? "Her iki görünüme de baktığınızdan emin olun — karakteriniz sayfalarda "
                          + "önden, yandan ve hareket hâlinde görünecek. "
                        : "")
                      + "Onaydan sonra bu karakter değiştirilemez; kitabın bütün sayfalarında "
                      + "bu çizim kullanılır. Kalan revize hakkınız da kapanır.",
                    onayEtiketi: "Onaylıyorum",
                    iptalEtiketi: "Vazgeç",
                    is: () => cagir(`/api/yazar/studyo/karakter/${k.sira}/onayla`, {}, `k${k.sira}`),
                  })} />
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

const EPUB_CRC_TABLO = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32Bayt(bayt) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bayt.length; i++) c = EPUB_CRC_TABLO[(c ^ bayt[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

async function deflateHam(bayt) {
  // CompressionStream yoksa (eski tarayıcı) sıkıştırmadan saklarız: dosya
  // büyür ama GEÇERLİ kalır. Sessizce bozuk dosya üretmektense büyük dosya.
  if (typeof CompressionStream === "undefined") return null;
  try {
    const akis = new Blob([bayt]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(akis).arrayBuffer());
  } catch { return null; }
}

async function zipPaketle(dosyalar) {
  const kodla = (x) => (typeof x === "string" ? new TextEncoder().encode(x) : x);
  const parcalar = [];
  const merkez = [];
  let ofset = 0;
  // Sabit tarih: aynı içerik her zaman aynı dosyayı üretsin.
  const tarih = ((2026 - 1980) << 9) | (1 << 5) | 1;
  const saat = 0;

  for (const d of dosyalar) {
    const ham = kodla(d.veri);
    const adB = new TextEncoder().encode(d.ad);
    const crc = crc32Bayt(ham);
    let govde = ham, yontem = 0;
    if (d.sikistir !== false) {
      const sikistirilmis = await deflateHam(ham);
      if (sikistirilmis && sikistirilmis.length < ham.length) { govde = sikistirilmis; yontem = 8; }
    }

    const yerel = new DataView(new ArrayBuffer(30));
    yerel.setUint32(0, 0x04034b50, true);
    yerel.setUint16(4, 20, true);
    yerel.setUint16(6, 0x0800, true);     // UTF-8 dosya adı
    yerel.setUint16(8, yontem, true);
    yerel.setUint16(10, saat, true);
    yerel.setUint16(12, tarih, true);
    yerel.setUint32(14, crc, true);
    yerel.setUint32(18, govde.length, true);
    yerel.setUint32(22, ham.length, true);
    yerel.setUint16(26, adB.length, true);
    yerel.setUint16(28, 0, true);
    parcalar.push(new Uint8Array(yerel.buffer), adB, govde);

    const md = new DataView(new ArrayBuffer(46));
    md.setUint32(0, 0x02014b50, true);
    md.setUint16(4, 20, true); md.setUint16(6, 20, true);
    md.setUint16(8, 0x0800, true);
    md.setUint16(10, yontem, true);
    md.setUint16(12, saat, true); md.setUint16(14, tarih, true);
    md.setUint32(16, crc, true);
    md.setUint32(20, govde.length, true);
    md.setUint32(24, ham.length, true);
    md.setUint16(28, adB.length, true);
    md.setUint32(42, ofset, true);
    merkez.push(new Uint8Array(md.buffer), adB);

    ofset += 30 + adB.length + govde.length;
  }

  const merkezBoy = merkez.reduce((t, x) => t + x.length, 0);
  const son = new DataView(new ArrayBuffer(22));
  son.setUint32(0, 0x06054b50, true);
  son.setUint16(8, dosyalar.length, true);
  son.setUint16(10, dosyalar.length, true);
  son.setUint32(12, merkezBoy, true);
  son.setUint32(16, ofset, true);
  return new Blob([...parcalar, ...merkez, new Uint8Array(son.buffer)], { type: "application/epub+zip" });
}

function xmlKacir(x) {
  return String(x == null ? "" : x)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

const EPUB_CSS = `@page { margin: 0; }
html, body { margin: 0; padding: 0; background: #ffffff; }
.sayfa { margin: 0; padding: 0; text-align: center; page-break-after: always; }
.sayfa img { max-width: 100%; max-height: 100vh; display: block; margin: 0 auto; }
.metin { font-family: serif; font-size: 1em; line-height: 1.5; padding: 1em 1.2em; text-align: center; }
.kunye { padding: 2em 1.5em; font-family: serif; line-height: 1.7; }
.kunye h1 { font-size: 1.5em; margin: 0 0 .3em; }
.kunye .yazar { color: #444; margin-bottom: 2em; }`;

function epubSayfaXhtml(baslik, govde) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="tr" xml:lang="tr">
<head><meta charset="UTF-8"/><title>${xmlKacir(baslik)}</title>
<link rel="stylesheet" type="text/css" href="stil.css"/></head>
<body>${govde}</body></html>`;
}

/**
 * @param {object} kitap { kitapAdi, yazarAdi, yayinevi, isbn, dil, sayfalar:[{ad, jpegBayt, genislik, yukseklik, metin, kapakMi}] }
 * @returns {Promise<Blob>}
 */
async function epubPaketle(kitap) {
  const kimlik = kitap.isbn ? `urn:isbn:${kitap.isbn}` : `urn:uuid:mst-${Date.now()}`;
  const dil = kitap.dil || "tr";
  const dosyalar = [];

  // 1) mimetype — İLK ve SIKIŞTIRILMAMIŞ olmak ZORUNDA.
  dosyalar.push({ ad: "mimetype", veri: "application/epub+zip", sikistir: false });

  dosyalar.push({ ad: "META-INF/container.xml", veri: `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>` });

  dosyalar.push({ ad: "OEBPS/stil.css", veri: EPUB_CSS });

  const manifest = [];
  const omurga = [];
  const icindekiler = [];

  kitap.sayfalar.forEach((s, i) => {
    const gorselAd = `gorseller/${s.ad}.jpg`;
    const sayfaAd = `${s.ad}.xhtml`;
    dosyalar.push({ ad: `OEBPS/${gorselAd}`, veri: s.jpegBayt, sikistir: false });   // JPEG zaten sıkışık
    const metinBlogu = s.metin && s.metin.trim()
      ? `<div class="metin">${xmlKacir(s.metin).replace(/\n/g, "<br/>")}</div>` : "";
    dosyalar.push({
      ad: `OEBPS/${sayfaAd}`,
      veri: epubSayfaXhtml(s.baslik || kitap.kitapAdi,
        `<div class="sayfa"><img src="${gorselAd}" alt="${xmlKacir(s.baslik || "")}"/>${metinBlogu}</div>`),
    });
    manifest.push(`<item id="g${i}" href="${gorselAd}" media-type="image/jpeg"${s.kapakMi ? ' properties="cover-image"' : ""}/>`);
    manifest.push(`<item id="s${i}" href="${sayfaAd}" media-type="application/xhtml+xml"/>`);
    omurga.push(`<itemref idref="s${i}"/>`);
    if (s.baslik) icindekiler.push(`<li><a href="${sayfaAd}">${xmlKacir(s.baslik)}</a></li>`);
  });

  dosyalar.push({ ad: "OEBPS/nav.xhtml", veri: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${dil}" xml:lang="${dil}">
<head><meta charset="UTF-8"/><title>İçindekiler</title></head>
<body><nav epub:type="toc" id="toc"><h1>İçindekiler</h1><ol>${icindekiler.join("")}</ol></nav></body></html>` });

  dosyalar.push({ ad: "OEBPS/content.opf", veri: `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="kimlik" xml:lang="${dil}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="kimlik">${xmlKacir(kimlik)}</dc:identifier>
<dc:title>${xmlKacir(kitap.kitapAdi || "Kitap")}</dc:title>
<dc:language>${dil}</dc:language>
${kitap.yazarAdi ? `<dc:creator>${xmlKacir(kitap.yazarAdi)}</dc:creator>` : ""}
${kitap.yayinevi ? `<dc:publisher>${xmlKacir(kitap.yayinevi)}</dc:publisher>` : ""}
<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
<meta property="rendition:layout">pre-paginated</meta>
<meta property="rendition:spread">landscape</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="stil.css" media-type="text/css"/>
${manifest.join("\n")}
</manifest>
<spine>${omurga.join("")}</spine>
</package>` });

  return zipPaketle(dosyalar);
}

// ═══════════════════════════════════════════════════════════════════════
// BÖLGE DÜZELTME (19 Ağustos 2026)
//
// Sorun: bir sayfada tek bir kusur oluyor — bir yüz bozuk çıkıyor, bir
// zebranın fazladan bacağı oluyor, bir el yanlış duruyor. Şimdiye kadar tek
// çare sayfayı BAŞTAN üretmekti: yeni ücret, ve doğru çıkmış her şey de
// (kompozisyon, ışık, öteki karakterler) değişiyordu. Beğenilen bir sayfayı
// küçük bir kusur yüzünden kaybetmek en can sıkıcı kayıptı.
//
// NASIL ÇALIŞIYOR
// Kullanıcı kusurlu alanı fırçayla boyar ve ne olması gerektiğini yazar.
// Görselin TAMAMI referans olarak modele gider, düzeltme talimatıyla yeni
// bir görsel üretilir. Sonra tarayıcıda birleştirme yapılır: ORİJİNAL her
// yerde aynen korunur, YALNIZ boyanan alan yeni görselden alınır. Kenarlar
// yumuşatılarak (bulanık maske) geçiş belli olmaz.
//
// NEDEN BÖYLE: modelin maske parametresinin bu uçtaki tam şemasını
// doğrulayamadım. Doğrulanmamış bir API şeması göndermek, bugün editör
// raporunda üç tur bedelini ödediğimiz hatanın aynısı olurdu. Buradaki yol
// yalnızca ÇALIŞTIĞI KANITLANMIŞ çağrı biçimini kullanıyor (referanslı
// üretim) ve "sadece bu bölge değişsin" güvencesini tarayıcıda, kendi
// elimizde veriyor. Model gerçek maskeyi desteklediği doğrulandığında
// aşağıdaki `maskeB64` doğrudan uca eklenebilir — birleştirme yine
// güvenlik ağı olarak kalır.
// ═══════════════════════════════════════════════════════════════════════
const FIRCA_VARSAYILAN = 48;

function BolgeDuzeltme({ acik, kapat, gorselUrl, baslik, stil, urlDenB64Al, uretFn, onayla, bildir }) {
  const tuvalRef = React.useRef(null);        // maske tuvali (ekran ölçeğinde)
  const gorselRef = React.useRef(null);       // yüklenen orijinal <img>
  const [yukleniyor, setYukleniyor] = React.useState(false);
  const [hazir, setHazir] = React.useState(false);
  const [hata, setHata] = React.useState("");
  const [firca, setFirca] = React.useState(FIRCA_VARSAYILAN);
  const [tarif, setTarif] = React.useState("");
  const [calisiyor, setCalisiyor] = React.useState(false);
  const [durum, setDurum] = React.useState("");
  const [sonuc, setSonuc] = React.useState(null);   // { oncekiUrl, yeniB64 }
  const [boyandiMi, setBoyandiMi] = React.useState(false);
  const surukluyorRef = React.useRef(false);

  // Görseli yükle ve maske tuvalini onun ölçüsüne kur.
  React.useEffect(() => {
    if (!acik || !gorselUrl) return;
    let iptal = false;
    setYukleniyor(true); setHazir(false); setHata(""); setSonuc(null); setBoyandiMi(false);
    const img = new Image();
    img.crossOrigin = "anonymous";
    const zamanAsimi = setTimeout(() => { if (!iptal) { setHata("Görsel 20 saniyede yüklenemedi."); setYukleniyor(false); } }, 20000);
    img.onload = () => {
      clearTimeout(zamanAsimi);
      if (iptal) return;
      gorselRef.current = img;
      setHazir(true); setYukleniyor(false);
    };
    img.onerror = () => {
      clearTimeout(zamanAsimi);
      if (iptal) return;
      setHata("Görsel yüklenemedi. (Depo adresi ölü olabilir.)");
      setYukleniyor(false);
    };
    img.src = gorselUrl;
    return () => { iptal = true; clearTimeout(zamanAsimi); };
  }, [acik, gorselUrl]);

  // DÜZELTİLDİ (19 Ağu 2026, tarayıcı denemesinde bulundu):
  // Tuvalin ölçüsü görsel yüklenir yüklenmez ayarlanmaya çalışılıyordu, ama
  // <canvas> yalnız `hazir` olunca RENDER EDİLİYOR — o anda tuvalRef.current
  // hâlâ null'dı ve tuval tarayıcının varsayılan 300x150 ölçüsünde kalıyordu.
  // Sonuç: fırça, görselin gerçek pikselleriyle hiç örtüşmeyen bir koordinat
  // sisteminde boyuyordu; kullanıcı bir yeri boyayıp bambaşka bir yerin
  // düzeltildiğini görecekti. Ölçü artık tuval GERÇEKTEN var olduktan sonra
  // veriliyor.
  React.useEffect(() => {
    if (!hazir) return;
    const t = tuvalRef.current, img = gorselRef.current;
    if (!t || !img) return;
    t.width = img.width;
    t.height = img.height;
    t.getContext("2d").clearRect(0, 0, t.width, t.height);
    setBoyandiMi(false);
  }, [hazir]);

  // Ekrandaki tıklama noktasını görselin GERÇEK piksel koordinatına çevirir.
  // Bu dönüşüm olmadan fırça, büyük görsellerde bambaşka bir yeri boyar.
  const nokta = (e) => {
    const t = tuvalRef.current;
    const k = t.getBoundingClientRect();
    const x = ((e.clientX - k.left) / k.width) * t.width;
    const y = ((e.clientY - k.top) / k.height) * t.height;
    return { x, y, olcek: t.width / k.width };
  };

  const boya = (e) => {
    const t = tuvalRef.current;
    if (!t || !hazir) return;
    const { x, y, olcek } = nokta(e);
    const cx = t.getContext("2d");
    cx.fillStyle = "rgba(232,93,117,0.55)";
    cx.beginPath();
    cx.arc(x, y, (firca / 2) * olcek, 0, Math.PI * 2);
    cx.fill();
    if (!boyandiMi) setBoyandiMi(true);
  };

  const temizle = () => {
    const t = tuvalRef.current;
    if (t) t.getContext("2d").clearRect(0, 0, t.width, t.height);
    setBoyandiMi(false);
  };

  // Maskeyi al: boyanan yerlerde beyaz, ötekinde saydam. Kenarları
  // yumuşatmak için bulanıklaştırılır — sert kenar birleştirmede belli olur.
  const maskeCanvas = (yumusatma) => {
    const t = tuvalRef.current;
    const m = document.createElement("canvas");
    m.width = t.width; m.height = t.height;
    const mx = m.getContext("2d");
    if (yumusatma > 0) mx.filter = `blur(${yumusatma}px)`;
    mx.drawImage(t, 0, 0);
    mx.filter = "none";
    // Yarı saydam fırçayı tam opak maskeye çevir (alfa eşiği yerine
    // yumuşak geçiş korunur; yalnız doygunluk artırılır).
    const v = mx.getImageData(0, 0, m.width, m.height);
    const d = v.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 255; d[i + 1] = 255; d[i + 2] = 255;
      d[i + 3] = Math.min(255, d[i + 3] * 2.2);
    }
    mx.putImageData(v, 0, 0);
    return m;
  };

  // Boyanan alanın sınır kutusu — prompt'ta "görselin şu bölgesi" demek için.
  const sinirKutusu = () => {
    const t = tuvalRef.current;
    const v = t.getContext("2d").getImageData(0, 0, t.width, t.height).data;
    let x1 = t.width, y1 = t.height, x2 = 0, y2 = 0, varMi = false;
    for (let y = 0; y < t.height; y += 2) {
      for (let x = 0; x < t.width; x += 2) {
        if (v[(y * t.width + x) * 4 + 3] > 8) {
          varMi = true;
          if (x < x1) x1 = x; if (x > x2) x2 = x;
          if (y < y1) y1 = y; if (y > y2) y2 = y;
        }
      }
    }
    if (!varMi) return null;
    const yatay = (x1 + x2) / 2 / t.width, dikey = (y1 + y2) / 2 / t.height;
    const yer = `${dikey < 0.34 ? "üst" : dikey > 0.66 ? "alt" : "orta"} ${yatay < 0.34 ? "sol" : yatay > 0.66 ? "sağ" : "orta"}`;
    const alanYuzde = Math.round((((x2 - x1) * (y2 - y1)) / (t.width * t.height)) * 100);
    return { yer, alanYuzde };
  };

  const duzelt = async () => {
    if (calisiyor) return;
    if (!boyandiMi) { setHata("Önce düzeltilecek alanı fırçayla boya."); return; }
    if (!tarif.trim()) { setHata("Ne olması gerektiğini yaz — örn. “yüzü düzelt, iki göz olsun”."); return; }
    const kutu = sinirKutusu();
    const onay = await onayla({
      baslik: "Bölge düzeltme — ücretli",
      tehlike: true,
      onayEtiketi: "Düzelt (ücretli)",
      mesaj: `Bir görsel üretimi kadar ücret harcanır (sayfayı baştan üretmekle aynı).\n\n` +
        `Fark şu: sonuçta YALNIZ boyadığın alan değişir, geri kalan her piksel aynen kalır.\n\n` +
        (kutu ? `Boyanan alan: görselin ${kutu.yer} bölgesi, yaklaşık %${kutu.alanYuzde}'i.` : ""),
    });
    if (!onay) return;

    setCalisiyor(true); setHata(""); setDurum("Orijinal görsel hazırlanıyor…");
    try {
      const img = gorselRef.current;
      const kutuBilgi = kutu ? `The area to correct is in the ${
        { "üst sol": "upper-left", "üst orta": "upper-centre", "üst sağ": "upper-right",
          "orta sol": "centre-left", "orta orta": "centre", "orta sağ": "centre-right",
          "alt sol": "lower-left", "alt orta": "lower-centre", "alt sağ": "lower-right" }[kutu.yer] || kutu.yer
      } region of the image.` : "";

      const talimat = [
        "Correct ONE defect in the supplied image. Keep everything else EXACTLY as it is:",
        "same composition, same characters, same colours, same lighting, same style, same framing.",
        "Do not re-imagine the scene. Do not move anything. Do not change the background.",
        kutuBilgi,
        "",
        "THE CORRECTION REQUESTED:",
        tarif.trim(),
        "",
        "MUST NOT APPEAR: no text, letters, numbers or watermarks; correct anatomy;",
        "countable and correct number of limbs; no duplicated body parts; no extra characters.",
      ].filter(Boolean).join("\n");

      setDurum("Düzeltme üretiliyor… (bir görsel üretimi kadar sürer)");
      const yeniB64 = await uretFn({ sahne: talimat, referanslar: [gorselUrl] });
      if (!yeniB64) throw new Error("Düzeltme üretilemedi.");

      setDurum("Sadece boyanan alan yerleştiriliyor…");
      const birlesik = await birlestir(img, yeniB64, maskeCanvas(Math.max(2, Math.round(img.width / 220))));
      setSonuc({ oncekiUrl: gorselUrl, yeniB64: birlesik });
      setDurum("");
    } catch (e) {
      setHata(e.message || "Düzeltme başarısız.");
      bildir?.(`Bölge düzeltme başarısız: ${e.message || ""}`, "hata");
    } finally { setCalisiyor(false); }
  };

  if (!acik) return null;
  const kutuStil = { background: "#FFFFFF", borderRadius: 14, padding: 16, maxWidth: 1100, width: "100%",
    maxHeight: "92vh", overflowY: "auto", color: "#18181a" };

  return (
    <div className="mst-perde" role="dialog" aria-modal="true" aria-label="Bölge düzeltme"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !calisiyor) kapat(); }}
      style={{ position: "fixed", inset: 0, zIndex: 4300, background: "rgba(18,18,20,.7)",
               display: "grid", placeItems: "center", padding: 16 }}>
      <div className="mst-kutu" style={kutuStil}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
          <b style={{ fontFamily: "'Fredoka', sans-serif", fontSize: 16 }}><Simge ad="firca" boy={16} />Bölge Düzeltme</b>
          <span style={{ fontSize: 12, color: "#6f6f6c" }}>{baslik}</span>
          <span style={{ marginLeft: "auto" }}>
            <span onClick={() => !calisiyor && kapat()} style={{ cursor: calisiyor ? "not-allowed" : "pointer", fontSize: 13, color: "#6f6f6c" }}>Kapat ✕</span>
          </span>
        </div>

        {!sonuc && (
          <>
            <div style={{ fontSize: 12.5, color: "#6f6f6c", marginBottom: 10, lineHeight: 1.6 }}>
              Kusurlu alanı fırçayla boya, ne olması gerektiğini yaz. Sonuçta
              <b style={{ color: "#18181a" }}> yalnız boyadığın alan </b>
              değişir; sayfanın geri kalanı piksel piksel aynı kalır.
            </div>

            {yukleniyor && <div style={{ fontSize: 13, color: "#6f6f6c" }}>Görsel yükleniyor…</div>}
            {hata && <div style={{ background: "#FDECEC", border: "1px solid #E3B4B4", color: "#8B2E2E",
              borderRadius: 8, padding: "8px 10px", fontSize: 12.5, marginBottom: 10 }}>{hata}</div>}

            {hazir && (
              <>
                <div style={{ position: "relative", display: "inline-block", maxWidth: "100%", lineHeight: 0,
                  border: "1px solid #E4DFD1", borderRadius: 8, overflow: "hidden", background: "#F3EFE6" }}>
                  <img src={gorselUrl} alt="" style={{ maxWidth: "100%", maxHeight: "56vh", display: "block" }} />
                  <canvas ref={tuvalRef}
                    onMouseDown={(e) => { surukluyorRef.current = true; boya(e); }}
                    onMouseMove={(e) => { if (surukluyorRef.current) boya(e); }}
                    onMouseUp={() => { surukluyorRef.current = false; }}
                    onMouseLeave={() => { surukluyorRef.current = false; }}
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", cursor: "crosshair" }} />
                </div>

                <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", margin: "10px 0" }}>
                  <label style={{ fontSize: 12, color: "#6f6f6c", display: "flex", alignItems: "center", gap: 6 }}>
                    Fırça
                    <input type="range" min="8" max="160" value={firca}
                      onChange={(e) => setFirca(Number(e.target.value))} style={{ width: 140 }} />
                    <span style={{ fontFamily: FONT_MONO, fontSize: 11 }}>{firca}px</span>
                  </label>
                  <button onClick={temizle} style={{ ...stil.buton, fontSize: 12 }}>Boyamayı temizle</button>
                  {boyandiMi && <span style={{ fontSize: 12, color: "#1E5E30" }}>✓ alan seçildi</span>}
                </div>

                <textarea value={tarif} onChange={(e) => setTarif(e.target.value)}
                  placeholder="Ne olmalı? Örn: “yüzü düzelt — iki göz, bir ağız, simetrik olsun” / “fazladan olan bacağı kaldır, dört bacak olsun”"
                  style={{ ...stil.input, minHeight: 62, marginBottom: 10 }} />

                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <button onClick={duzelt} disabled={calisiyor}
                    style={{ ...stil.buton, ...(calisiyor ? stil.butonPasif : {}) }}>
                    {calisiyor ? "Düzeltiliyor…" : "Bu Bölgeyi Düzelt (ücretli)"}
                  </button>
                  {durum && <span style={{ fontSize: 12, color: "#6f6f6c" }}>{durum}</span>}
                </div>
              </>
            )}
          </>
        )}

        {sonuc && (
          <>
            <div style={{ fontSize: 12.5, color: "#6f6f6c", marginBottom: 8 }}>
              Solda önceki, sağda düzeltilmiş hâl. Beğenmezsen hiçbir şey değişmez.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, minWidth: 0 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: "#6f6f6c", marginBottom: 4 }}>ÖNCEKİ</div>
                <img src={sonuc.oncekiUrl} alt="önceki" style={{ width: "100%", borderRadius: 8, border: "1px solid #E4DFD1" }} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: "#1E5E30", marginBottom: 4 }}>DÜZELTİLMİŞ</div>
                <img src={`data:image/png;base64,${sonuc.yeniB64}`} alt="düzeltilmiş"
                  style={{ width: "100%", borderRadius: 10, border: "1px solid #E4DFD1" }} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
              <button onClick={() => kapat(sonuc.yeniB64)} style={{ ...stil.butonAna }}>
                Bunu Kullan
              </button>
              <button onClick={() => { setSonuc(null); setDurum(""); }} style={{ ...stil.buton }}>
                Tekrar dene
              </button>
              <button onClick={() => kapat()} style={{ ...stil.buton }}>Vazgeç</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Orijinali koru, yalnız maskeli alanı yeni görselden al.
// Yeni görsel farklı ölçüde gelirse orijinalin ölçüsüne çekilir — aksi hâlde
// birleştirme kayar ve düzeltme bambaşka bir yere yapışır.
function birlestir(orijinalImg, yeniB64, maskeCanvas) {
  return new Promise((resolve, reject) => {
    const yeni = new Image();
    const zamanAsimi = setTimeout(() => reject(new Error("Düzeltilmiş görsel yüklenemedi (zaman aşımı)")), 20000);
    yeni.onerror = () => { clearTimeout(zamanAsimi); reject(new Error("Düzeltilmiş görsel okunamadı")); };
    yeni.onload = () => {
      clearTimeout(zamanAsimi);
      try {
        const G = orijinalImg.width, Y = orijinalImg.height;
        // 1) Yeni görselin yalnız maskeli kısmını ayıkla
        const parca = document.createElement("canvas");
        parca.width = G; parca.height = Y;
        const px = parca.getContext("2d");
        px.drawImage(yeni, 0, 0, G, Y);
        px.globalCompositeOperation = "destination-in";
        px.drawImage(maskeCanvas, 0, 0, G, Y);
        // 2) Orijinalin üstüne yapıştır
        const son = document.createElement("canvas");
        son.width = G; son.height = Y;
        const sx = son.getContext("2d");
        sx.drawImage(orijinalImg, 0, 0);
        sx.drawImage(parca, 0, 0);
        resolve(son.toDataURL("image/png").split(",")[1]);
      } catch (e) { reject(e); }
    };
    yeni.src = "data:image/png;base64," + yeniB64;
  });
}

// ============ MST Çocuk Stüdyo — Kitap Resim Atölyesi ============
// Bağımsız aracın (kitap-resim-araci.html) admin panele taşınmış hali —
// kendi Neon veritabanında kalıcı, artık her yerden erişilebilir.
// "Gökkuşağı Rafı" teması (kullanıcının 10 varyanttan seçtiği) kullanılıyor
// — beyaz zemin, üstte gökkuşağı şeridi, Fredoka font, panel geneli koyu
// temadan kasıtlı olarak farklı (bu, MST Çocuk Stüdyo'nun kendi kimliği).
// ══════════════════════════════════════════════════════════════
// ÇİZGİ İKON SETİ (23 Ağu 2026)
//
// Stüdyoda ikon yerine emoji kullanılıyordu: 📚 🗂 💾 🖌 📏 🖨 🎨 …
// Üç somut sorun vardı:
//   1) Emoji her işletim sisteminde BAŞKA bir resim. Windows'ta gördüğü
//      düğme, tasarımcının Mac'te gördüğü düğme değil — telefonda ekran
//      görüntüsü alıp "şuraya bas" demek işe yaramıyordu.
//   2) Siyah-beyaz çıktıda ve yüksek kontrast kipinde kayboluyorlar.
//   3) Ekran okuyucu "açık kitap", "kart dizini" diye okuyor; düğmenin
//      ne yaptığıyla ilgisi olmayan kelimeler.
//
// Hepsi tek yerde, aynı 1.6 çizgi kalınlığında ve currentColor ile —
// böylece bulunduğu bağlantının rengini alıyorlar, ayrıca renk
// vermek gerekmiyor.
// ══════════════════════════════════════════════════════════════
const SIMGE_YOLU = {
  indir:      ["M12 3.5v11", "M7.5 10.5 12 15l4.5-4.5", "M4.5 20h15"],
  disaAktar:  ["M12 15V3.5", "M7.5 8 12 3.5 16.5 8", "M4.5 14v5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-5"],
  kaydet:     ["M5 3.5h11L19 6.5v14H5z", "M8.5 3.5v6h7v-6", "M8.5 13.5h7v7h-7z"],
  depo:       ["M3 7.5v9a2 2 0 0 0 1.1 1.8l7 3.4a2 2 0 0 0 1.8 0l7-3.4A2 2 0 0 0 21 16.5v-9",
               "M12 12.6 3.3 8.3a1 1 0 0 1 0-1.8l7.8-3.8a2 2 0 0 1 1.8 0l7.8 3.8a1 1 0 0 1 0 1.8L12 12.6z"],
  // Üç kitap sırtı — iki dikdörtgen 16 px'te "boş kutu" gibi okunuyordu,
  // eğik üçüncü sırt onu bir raf hâline getiriyor.
  kutuphane:  ["M4 4.5h4.6v15H4z", "M10 4.5h4.6v15H10z", "M16.6 5.4l3 .8-3.1 13.5-2.2-.6"],
  firca:      ["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"],
  cetvel:     ["M2.6 15.4 15.4 2.6l6 6L8.6 21.4z", "M7 11l2 2", "M10 8l2 2", "M13 5l2 2"],
  yenile:     ["M20 12a8 8 0 1 1-2.4-5.7", "M20 4v5h-5"],
  baski:      ["M6.5 9V4h11v5", "M4 9h16v7H4z", "M7 15h10v5H7z"],
  forma:      ["M4 4.5h16v15H4z", "M12 4.5v15", "M4 12h16"],
  murekkep:   ["M12 3.2s5.8 6.2 5.8 10.1a5.8 5.8 0 0 1-11.6 0C6.2 9.4 12 3.2 12 3.2z"],
  dur:        ["M7.5 7.5h9v9h-9z"],
  test:       ["M9 3h6v5l3.6 8.2A2 2 0 0 1 16.8 19H7.2a2 2 0 0 1-1.8-2.8L9 8z", "M8 14h8"],
};

function Simge({ ad, boy = 14, kalinlik = 1.6 }) {
  const yollar = SIMGE_YOLU[ad];
  if (!yollar) return null;
  return (
    <svg viewBox="0 0 24 24" width={boy} height={boy} fill="none" stroke="currentColor"
      strokeWidth={kalinlik} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false"
      style={{ flexShrink: 0, verticalAlign: "-0.14em", marginRight: 5 }}>
      {yollar.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

// ══════════════════════════════════════════════════════════════
// AŞAMA RAYI
//
// Eskiden yalnız "Aşama: Kitap Üretimi" yazıyordu. Bu, nerede olduğunu
// söylüyor ama YOLU göstermiyordu: kaç adım var, kaçı bitti, sıradaki
// ne? Tasarımcı bunu ancak ekranı aşağı kaydırıp hangi bölümlerin
// açıldığına bakarak anlıyordu.
//
// Ray dört adımı da gösteriyor. Bitenler onay işaretli, bulunduğun adım
// altın, sıradakiler soluk. Renk TEK BAŞINA bilgi taşımıyor: etkin adım
// ayrıca kalın yazılıyor ve aria-current taşıyor.
// ══════════════════════════════════════════════════════════════
const ASAMA_SIRASI = [
  ["metin", "Metin ve Sahneler"],
  ["stil", "Stil Seçimi"],
  ["karakter", "Karakter"],
  ["uretim", "Kitap Üretimi"],
];

function AsamaRayi({ asama }) {
  const simdi = Math.max(0, ASAMA_SIRASI.findIndex(([k]) => k === asama));
  return (
    <nav aria-label="Üretim aşamaları" style={{
      display: "flex", alignItems: "stretch", gap: 0, marginBottom: 18,
      border: "1px solid #E4DFD1", borderRadius: 10, overflow: "hidden", background: "#FFFFFF" }}>
      {ASAMA_SIRASI.map(([kod, ad], i) => {
        const bitti = i < simdi;
        const etkin = i === simdi;
        return (
          <div key={kod} aria-current={etkin ? "step" : undefined}
            style={{ flex: 1, display: "flex", alignItems: "center", gap: 8,
              padding: "10px 14px", fontSize: 12.5,
              borderLeft: i ? "1px solid #E4DFD1" : "none",
              background: etkin ? "#F5F0E4" : "#FFFFFF",
              color: etkin ? "#18181A" : bitti ? "#6F6F6C" : "#9A9A96",
              fontWeight: etkin ? 700 : 500 }}>
            <span aria-hidden="true" style={{
              width: 20, height: 20, flexShrink: 0, borderRadius: 999,
              display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700,
              background: etkin ? "#A9762F" : bitti ? "#E8F3EC" : "#F3EFE6",
              color: etkin ? "var(--ana-uzeri)" : bitti ? "#1E5E30" : "#9A9A96",
              border: `1px solid ${etkin ? "#A9762F" : bitti ? "#A8D5B8" : "#E4DFD1"}` }}>
              {bitti ? "\u2713" : i + 1}
            </span>
            <span>{ad}</span>
            {/* Ekran okuyucu için: rozet görsel, durum kelimeyle de var. */}
            <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden",
              clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
              {bitti ? " (tamamlandı)" : etkin ? " (şu anki adım)" : " (sırada)"}
            </span>
          </div>
        );
      })}
    </nav>
  );
}

// ══════════════════════════════════════════════════════════════
// PROJE İÇİ BÖLÜM MENÜSÜ (23 Ağu 2026 — onaylanan maket)
//
// Üretim ekranı tek kesintisiz kaydırmaydı: künye, kapaklar, karakterler,
// sayfa çiftleri, üretim ve baskı alt alta ~6 ekran boyu sürüyordu.
// "Baskı Hazırlığı nerede?" sorusunun cevabı "aşağı in" idi — bu bir
// adres değil. Artık her işin adresi solda, kendi adıyla duruyor ve
// yanında durumu yazıyor (kaç görsel eksik, kapak üretildi mi).
// ══════════════════════════════════════════════════════════════
function BolumMenusu({ bolum, setBolum, proje }) {
  const spreadler = proje.spreadler || [];
  const gorselli = spreadler.filter((sp) => sp.solGorselUrl && sp.sagGorselUrl).length;
  const refEksik = (proje.karakterler || []).filter((k) => !k.gorselUrl).length;
  const OGELER = [
    ["sayfalar", "Sayfa Çiftleri", `${gorselli}/${spreadler.length} görselli`],
    // Referanssız karakter MENÜDEN görünür: zebra projesinde 9 karakterin
    // 8'i referanssız kalmıştı çünkü uyarı yalnız bir kez, aşama geçişinde
    // gösteriliyordu. Artık eksik olduğu sürece burada kırmızı yazıyor.
    ["karakter", "Karakterler",
      refEksik ? `${refEksik} karakterin referansı YOK` : `${(proje.karakterler || []).length} kayıt`,
      refEksik > 0],
    ["kapak", "Kapaklar",
      `${proje.onKapakGorselUrl ? "ön hazır" : "ön yok"} · ${proje.arkaKapakGorselUrl ? "arka hazır" : "arka yok"}`],
    ["kunye", "Künye ve Özellikler", proje.kunyeGorselUrl ? "künye üretildi" : "künye henüz yok"],
    ["cikti", "Üretim ve Çıktı", "toplu üretim · PDF · EPUB"],
    ["baski", "Baskı Hazırlığı", "sırt · forma · mürekkep"],
  ];
  return (
    <nav aria-label="Proje bölümleri" style={{ position: "sticky", top: 84,
      display: "flex", flexDirection: "column", gap: 4 }}>
      {OGELER.map(([kod, ad, alt, uyari]) => {
        const bu = bolum === kod;
        return (
          <button key={kod} type="button" onClick={() => setBolum(kod)}
            aria-current={bu ? "true" : undefined}
            style={{ textAlign: "left", padding: "9px 12px", borderRadius: 10, cursor: "pointer",
              background: bu ? "#F5F0E4" : "transparent",
              border: "1px solid transparent",
              borderLeft: `3px solid ${bu ? "#A9762F" : "transparent"}` }}>
            <span style={{ display: "block", fontSize: 13, fontWeight: bu ? 700 : 500, color: "#18181A" }}>{ad}</span>
            <span style={{ display: "block", fontSize: 10.5, marginTop: 1,
              color: uyari ? "#8B2E2E" : "#6F6F6C", fontWeight: uyari ? 700 : 400 }}>{alt}</span>
          </button>
        );
      })}
    </nav>
  );
}

// gorunum: kabuktaki ray hangi bölümü istiyor — "tezgah" (pano + proje),
// "surum" (Sürüm Geçmişi) ya da "sistem" (Sistem ve Ölçüm). Ayrı bileşen
// DEĞİL prop: üçü de aynı proje seçimini ve oturum durumunu paylaşıyor —
// tezgâhta bir proje açıp Sürüm Geçmişi'ne geçince O projenin sürümlerini
// görmelisin, sıfırlanmış bir ekranı değil.
function KitapStudyo({ authFetch, token, gorunum = "tezgah" }) {
  const [projeler, setProjeler] = React.useState(null);
  const [hata, setHata] = React.useState("");
  const [yeniAd, setYeniAd] = React.useState("");
  const [olusturuluyor, setOlusturuluyor] = React.useState(false);
  const [seciliId, setSeciliId] = React.useState(null);
  const [seciliProje, setSeciliProje] = React.useState(null);
  // ── Proje içinden yazar atama / sayfa paylaşımı (25 Ağu 2026) ──
  const [yazarPanelAcik, setYazarPanelAcik] = React.useState(false);
  const [yazarListe, setYazarListe] = React.useState(null);
  const [seciliAtaYazar, setSeciliAtaYazar] = React.useState("");
  const [ataCalisan, setAtaCalisan] = React.useState("");
  const [ataMesaj, setAtaMesaj] = React.useState(null);
  const yazarlariCek = async () => {
    try {
      const r = await authFetch("/api/admin/yazar-studyo/baslatilabilir");
      const d = await r.json();
      if (r.ok) setYazarListe(d.yazarlar || []);
    } catch { setYazarListe([]); }
  };
  // "Yazar ata" = projenin karakter kadrosuyla yazarın flow-B sürecini başlatır
  // (yazar stili seçer → karakterler üretilir → onaylar → çizim). Mevcut baslat ucu.
  const projedenYazarAta = async () => {
    if (!seciliAtaYazar || !seciliProje) return;
    const kadro = (seciliProje.karakterler || [])
      .filter((k) => (k.ad || "").trim())
      .map((k) => ({ ad: k.ad, tanimTr: k.aciklama || "", rol: k.rol || "yardimci", tur: k.tur || "hayvan" }));
    if (!kadro.length) { setAtaMesaj({ ok: false, text: "Önce projede en az bir karakter tanımlayın (adı olan)." }); return; }
    setAtaCalisan("ata"); setAtaMesaj(null);
    try {
      const r = await authFetch("/api/admin/yazar-studyo/baslat", {
        method: "POST",
        body: JSON.stringify({ authorId: Number(seciliAtaYazar), kitapAdi: seciliProje.kitapAdi || "", karakterler: kadro }),
      });
      const d = await r.json();
      if (!r.ok) { setAtaMesaj({ ok: false, text: [d.error, d.not].filter(Boolean).join(" ") }); return; }
      setAtaMesaj({ ok: true, text: `Süreç başlatıldı — yazar stilini seçebilir. ${d.karakterSayisi ?? kadro.length} karakter kadrosu iletildi.` });
    } catch { setAtaMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setAtaCalisan(""); }
  };
  // "Sayfaları paylaş/güncelle" = bu tasarım projesinin çizilmiş sayfalarını
  // seçilen yazarın sürecine bağlar/paylaşır. Mevcut tasarimdan-ata ucu.
  const projedenSayfaPaylas = async () => {
    if (!seciliAtaYazar || !seciliId) return;
    setAtaCalisan("paylas"); setAtaMesaj(null);
    try {
      const r = await authFetch("/api/admin/yazar-studyo/tasarimdan-ata", {
        method: "POST",
        body: JSON.stringify({ authorId: Number(seciliAtaYazar), kitapProjeId: Number(seciliId) }),
      });
      const d = await r.json();
      if (!r.ok) { setAtaMesaj({ ok: false, text: [d.error, d.not].filter(Boolean).join(" ") }); return; }
      setAtaMesaj({ ok: true, text: d.mesaj || `Sayfalar paylaşıldı (${d.paylasilanSayfa ?? "?"} çift).` });
    } catch { setAtaMesaj({ ok: false, text: "Sunucuya ulaşılamadı." }); }
    finally { setAtaCalisan(""); }
  };
  // EKLENDİ (14 Ağu 2026, Stil Seçimi aşaması): hangi stil adayının şu an
  // üretiliyor olduğunu (indeks) tutar — birden fazla eşzamanlı üretim
  // isteğini önlemek için.
  const [stilUretiliyorIdx, setStilUretiliyorIdx] = React.useState(null);
  // EKLENDİ (14 Ağu 2026, ② Karakter aşaması): yeni karakter formu ve
  // hangi karakterin görselinin üretiliyor olduğunu tutan state'ler.
  const [yeniKarakterAd, setYeniKarakterAd] = React.useState("");
  const [yeniKarakterAciklama, setYeniKarakterAciklama] = React.useState("");
  const [karakterUretiliyorIdx, setKarakterUretiliyorIdx] = React.useState(null);
  const [kaydediliyor, setKaydediliyor] = React.useState(false);
  // EKLENDİ (14 Ağu 2026, ③ Sahneler aşaması — 1. parça: kitap metni yükleme
  // + otomatik sahne bölme): metin ayrıştırma durumunu ve mammoth (.docx
  // okuyucu) kütüphanesinin yüklenip yüklenmediğini tutar.
  const [sahnelerDolduruluyorMu, setSahnelerDolduruluyorMu] = React.useState(false);
  const [sahnelerDurumMetni, setSahnelerDurumMetni] = React.useState("");
  // EKLENDİ (14 Ağu 2026, ③ Sahneler — 2. parça: künye + kapaklar): künye
  // üretimi anlık (canvas), kapak üretimi OpenAI'ye gidiyor — ayrı "üretiliyor"
  // bayrakları gerekiyor.
  const [kunyeUretiliyorMu, setKunyeUretiliyorMu] = React.useState(false);
  const [onKapakUretiliyorMu, setOnKapakUretiliyorMu] = React.useState(false);
  const [arkaKapakUretiliyorMu, setArkaKapakUretiliyorMu] = React.useState(false);
  // EKLENDİ (14 Ağu 2026, ③ Sahneler — 3-6. parçalar): sayfa çifti üretimi,
  // güvenilirlik katmanı (bekleme/yeniden deneme/maliyet), PDF+önizleme,
  // karakter ek poz için state'ler.
  const [spreadUretiliyorIdx, setSpreadUretiliyorIdx] = React.useState(null);
  // EKLENDİ (16 Ağu 2026): tam ekran görüntüleyici — baskı kalitesini
  // küçük önizlemeden değerlendirmek mümkün değildi.
  const [buyukGorsel, setBuyukGorsel] = React.useState(null); // {url, baslik}
  // EKLENDİ (16 Ağu 2026): metin stili düzenleyici (hangi sayfa çifti açık)
  const [stilDuzenleIdx, setStilDuzenleIdx] = React.useState(null);
  const [stilTaslak, setStilTaslak] = React.useState(null);
  const [stilUyguluyor, setStilUyguluyor] = React.useState(false);
  // EKLENDİ (16 Ağu 2026): Görsel Deposu — kaybolan üretimlerin kurtarılması.
  // depoAcik: null | {mod:"gozat"} | {mod:"ata", idx, taraf}
  const [depoAcik, setDepoAcik] = React.useState(null);
  const [depoVeri, setDepoVeri] = React.useState(null);
  const [depoYukleniyor, setDepoYukleniyor] = React.useState(false);
  const [depoSadeceBagsiz, setDepoSadeceBagsiz] = React.useState(false);
  // Bölümlü düzen (23 Ağu 2026): üretim ekranında hangi bölüm açık ve
  // sayfa gezgininde hangi çift seçili.
  const [bolum, setBolum] = React.useState("sayfalar");
  const [seciliSpreadIdx, setSeciliSpreadIdx] = React.useState(0);
  // PDF indirildikten sonra gerçek çözünürlüğü bildirmek için.
  const [pdfSonDurum, setPdfSonDurum] = React.useState(null);
  // Ölü Blob adreslerini işaretle — kırık resim ikonu yerine kurtarma kutusu.
  const [bozukGorseller, setBozukGorseller] = React.useState({});
  // Düzenleyicide ileri ayarlar varsayılan olarak GİZLİ — 11 kaydırıcı bir
  // arada fazla geliyordu ("eklediğimiz özellikler çok karmaşık duruyor").
  const [gelismisAcik, setGelismisAcik] = React.useState(false);
  // KALDIRILDI (18 Ağu 2026): tumunuUretiliyorMu yazılıyor ama hiç
  // okunmuyordu — her yazma gereksiz bir yeniden render tetikliyordu.
  const [beklemeSn, setBeklemeSn] = React.useState("4");
  const [toplamMaliyet, setToplamMaliyet] = React.useState(0);
  // EKLENDİ (17 Ağu 2026, "hiçbir şey tahmini olmamalı"): ölçülen harcama
  // tahmin edilenden AYRI tutuluyor. İkisi asla toplanmıyor, ekranda da ayrı
  // ayrı ve farklı etiketlerle gösteriliyor.
  const [olculenMaliyet, setOlculenMaliyet] = React.useState(0);
  const [olculenSayi, setOlculenSayi] = React.useState(0);
  const [sonOlcum, setSonOlcum] = React.useState(null);
  // EKLENDİ (18 Ağu 2026): "kaydettiğim zaman öyle kalmalı" — kaydın gerçekten
  // sunucuya yazılıp yazılmadığı artık ekranda görünüyor. Sessiz başarısızlık
  // yok.
  // EKLENDİ (18 Ağu 2026): arka planda üretilen projelerin hataları HİÇBİR
  // yere gitmiyordu — ne ekrana, ne konsola. Kullanıcı Proje Panosuna
  // dönüyor, 12 sayfanın 7'si başarısız oluyor, ilerleme %100'e ulaşıyor,
  // hiçbir hata görünmüyordu. Artık hepsi toplanıp ekranda listeleniyor.
  const [uretimHatalari, setUretimHatalari] = React.useState([]);
  // Metin taşan sayfalar — hangi sayfada kaç mm taştığı. Sessiz kalmıyor.
  const [metinTasmalari, setMetinTasmalari] = React.useState([]);
  // Toplu üretimde hangi sayfaların başarısız olduğu. Eskiden döngü sonunda
  // koşulsuz %100 yazılıyor, atlananlar hiçbir yerde görünmüyordu (madde 128).
  const [basarisizSayfalar, setBasarisizSayfalar] = React.useState([]);
  // Modele giden NİHAİ prompt görüntüleyici (madde 86).
  // NOT: bu bildirim, prompt motoru bloğunun DIŞINDA durmalı —
  // test-prompt-motoru.js o bloğu çıkarıp React olmadan çalıştırıyor.
  const [promptOnizleme, setPromptOnizleme] = React.useState(null);
  // Bölge düzeltme (19 Ağu 2026): { url, baslik, uygula(b64) }
  const [duzeltmeHedefi, setDuzeltmeHedefi] = React.useState(null);
  // Karakter kütüphanesi (19 Ağu 2026)
  const [kutuphaneAcik, setKutuphaneAcik] = React.useState(false);
  const [kutuphane, setKutuphane] = React.useState(null);
  const [kutuphaneArama, setKutuphaneArama] = React.useState("");
  const [kutuphaneCalisiyor, setKutuphaneCalisiyor] = React.useState(false);

  // ---- Bildirimler ve uygulama içi onay (19 Ağu 2026, madde 33-42) --------
  React.useEffect(() => { studyoStiliYukle(); }, []);
  const [bildirimler, setBildirimler] = React.useState([]);
  const bildirimNoRef = React.useRef(0);
  const bildirimKapat = React.useCallback((id) => {
    setBildirimler((l) => l.filter((b) => b.id !== id));
  }, []);
  // tur: bilgi | basari | uyari | hata. Hata bildirimleri kendiliğinden
  // kapanmaz — kullanıcı görmeden kaybolan hata, hiç gösterilmemiş demektir.
  const bildir = React.useCallback((mesaj, tur = "bilgi") => {
    const id = ++bildirimNoRef.current;
    setBildirimler((l) => [...l.slice(-4), { id, mesaj: String(mesaj), tur }]);
    if (tur !== "hata") {
      setTimeout(() => setBildirimler((l) => l.filter((b) => b.id !== id)), tur === "uyari" ? 8000 : 5000);
    }
    return id;
  }, []);

  const [onayIstegi, setOnayIstegi] = React.useState(null);
  const onayCozRef = React.useRef(null);
  // window.confirm yerine. Promise<boolean> döner; bekleyen bir onay varken
  // ikincisi açılırsa birincisi "hayır" sayılır (üst üste binmez).
  const onayla = React.useCallback((opts) => {
    const istek = typeof opts === "string" ? { mesaj: opts } : (opts || {});
    return new Promise((coz) => {
      if (onayCozRef.current) { const eski = onayCozRef.current; onayCozRef.current = null; eski(false); }
      onayCozRef.current = coz;
      setOnayIstegi(istek);
    });
  }, []);
  const onayCevapla = React.useCallback((karar) => {
    const coz = onayCozRef.current;
    onayCozRef.current = null;
    setOnayIstegi(null);
    if (coz) coz(!!karar);
  }, []);

  const uretimKilidiRef = React.useRef(new Set());
  // EKLENDİ (18 Ağu 2026, madde 19/125): "Tümünü Üret" başlayınca durdurmanın
  // hiçbir yolu yoktu. 40 sayfa × 44 sn ≈ 30 dakikalık, iptal edilemez ve
  // PARA HARCAYAN bir işlem. Yanlış kaliteyle başlattığını 2. sayfada fark
  // etsen bile tek çare sekmeyi kapatmaktı.
  const iptalRef = React.useRef(false);
  const [toplu, setToplu] = React.useState(null);   // { projeId, mevcut, toplam, iptalEdiliyor }
  const iptalEt = () => { iptalRef.current = true; setToplu((t) => t && { ...t, iptalEdiliyor: true }); };
  const uretimHatasiBildir = (hedefId, nerede, err) => {
    const mesaj = err?.message || String(err);
    console.error(`[KITAP-STUDYO] proje ${hedefId} · ${nerede}:`, err);
    setUretimHatalari((h) => [{ projeId: hedefId, nerede, mesaj, zaman: new Date() }, ...h].slice(0, 50));
    if (hedefId === seciliId) setHata(`${nerede}: ${mesaj}`);
    // EKLENDİ (19 Ağu 2026): arka planda üretilen BAŞKA bir projenin hatası
    // ekranda hiç görünmüyordu — "Üretim Hataları" kutusu sayfanın en
    // altında ve yalnız açık projeyi gösteriyordu. Bildirim her durumda
    // yükseliyor; hata bildirimleri kendiliğinden kapanmıyor.
    bildir(`${nerede}: ${mesaj}`, "hata");
  };
  const [kayitDurumu, setKayitDurumu] = React.useState(null);   // kaydediliyor | kaydedildi | hata | geri-alindi
  const [sonKayitZamani, setSonKayitZamani] = React.useState(null);
  // Kur artık sabit kodlu değil — elle düzeltilebiliyor (bkz. maliyet kutusu).
  const [kurTL, setKurTL] = React.useState("48");
  const [onizlemeAcikMi, setOnizlemeAcikMi] = React.useState(false);
  const [onizlemeIndex, setOnizlemeIndex] = React.useState(0);
  const [pdfHazirlaniyorMu, setPdfHazirlaniyorMu] = React.useState(false);
  // EKLENDİ (18 Ağu 2026): PDF hangi sayfada, kaçta kaç — "takıldı mı, sürüyor
  // mu" ayrımı yapılamıyordu.
  const [pdfIlerleme, setPdfIlerleme] = React.useState(null);
  const [ekPozTarifleri, setEkPozTarifleri] = React.useState({});
  const [ekPozUretiliyorIdx, setEkPozUretiliyorIdx] = React.useState(null);
  // EKLENDİ (14 Ağu 2026, "projeden çıkınca üretim devam etmeli" — Bedirhan'ın
  // talebi): arka planda üretilen projelerin GÜNCEL verisini React state'inden
  // (seciliProje) BAĞIMSIZ tutan bir ref. Kullanıcı "Tümünü Üret"e bastıktan
  // sonra Proje Panosuna dönüp başka bir projeye girse bile, bu ref'teki kopya
  // üzerinden üretim doğru projeye yazmaya devam eder — seciliProje değişmiş
  // olsa bile karışmaz. Ekranda hâlâ o proje açıksa, her adımda ayrıca
  // setSeciliProje ile ekran da güncellenir.
  const aktifUretimVerisiRef = React.useRef({});
  const [aktifUretimIlerleme, setAktifUretimIlerleme] = React.useState({}); // {[projeId]: "3/10"}

  // hedefId verilmezse (normal, ekrandaki proje üzerinde çalışma) seciliProje
  // döner — mevcut tüm çağrılarla geriye dönük uyumlu. hedefId verilmişse
  // (arka plan üretimi) ref'teki en güncel kopya döner.
  const projeOku = (hedefId) => {
    if (!hedefId || hedefId === seciliId) return aktifUretimVerisiRef.current[hedefId] || seciliProje;
    return aktifUretimVerisiRef.current[hedefId];
  };
  // Projeyi günceller: ref'e yazar, backend'e PUT eder, ekranda hâlâ o proje
  // açıksa state'i de günceller. Tüm üretim fonksiyonları artık setSeciliProje
  // + metaKaydet yerine bunu kullanıyor.
  // gorselSilmeyiOnayla: backend, kayıtlı bir görseli düşüren yazmayı 409 ile
  // durduruyor (16 Ağu 2026'daki görsel kaybının kalıcı koruması). Kullanıcının
  // BİLEREK sildiği durumlarda (uretimiSifirla, tumunuYenidenUret — ikisi de
  // zaten onay soruyor) bu bayrak açıkça gönderilir.
  // DÜZELTİLDİ (18 Ağu 2026 — "sildiğim görsel geri gelmiş, ürettiğim görsel
  // gitmiş"):
  //
  // 16 Ağustos'ta eklediğim 409 koruması, İSTEMEDEN silmeyi durduruyordu ama
  // BİLEREK silmeyi de durduruyordu — ve iki ağır yan etkisi vardı:
  //
  //  1) Ekran state'i istekten ÖNCE güncelleniyordu. Sunucu 409 dönünce
  //     ekranda silinmiş görünüyor, sunucuda duruyordu. Çıkış-giriş yapınca
  //     "sildiğim görsel geri gelmiş" oluyordu.
  //  2) Reddedilen meta bellekteki kopyaya (ref) yazılı kalıyordu. Sonraki
  //     HER kayıt o silmeyi taşıdığı için hepsi 409 alıyordu — yani sonradan
  //     üretilen görseller de hiç kaydedilemiyordu. "Ürettiğim görsel gitmiş"
  //     bundandı. Tek bir silme, projeyi kalıcı olarak kaydedilemez hâle
  //     getiriyordu.
  //
  // Artık: kayıp tespit edilirse kullanıcıya SORULUYOR. "Evet, sil" derse
  // onaylı olarak tekrar gönderiliyor. "Hayır" derse ekran ve bellek
  // SUNUCUDAKİ gerçek hâle geri çekiliyor — ikisi asla ayrışmıyor.
  // Sunucudaki `guncellendi` damgası. Kaydederken geri gönderiliyor:
  // proje bu damgadan sonra başkası tarafından kaydedilmişse sunucu
  // kaydı REDDEDİYOR. Damga olmadan iki kişi aynı projeyi düzenlediğinde
  // ikinci kaydeden birincinin bütün çalışmasını siliyordu.
  const damgaRef = React.useRef({});

  const projeyiSunucudanTazele = async (hedefId) => {
    try {
      const r = await authFetch(`/api/admin/kitap-studyo/projeler/${hedefId}`);
      const d = await r.json();
      if (d.ok) {
        aktifUretimVerisiRef.current[hedefId] = d.proje;
        if (d.guncellendi) damgaRef.current[hedefId] = d.guncellendi;
        if (hedefId === seciliId) setSeciliProje(d.proje);
        return d.proje;
      }
    } catch { /* ağ hatası — aşağıda bildiriliyor */ }
    return null;
  };

  const projeGuncelle = async (hedefId, guncelMeta, gorselSilmeyiOnayla) => {
    // Küçük önizleme eşlemesi her kayıtta meta'ya karışır (madde 44).
    // Sadece EKLENİR, hiçbir zaman silinmez — bir görsel silinse bile
    // eşlemenin artık kalması zararsız, yeniden bağlanınca işe yarıyor.
    if (Object.keys(kucuklerRef.current).length) {
      guncelMeta = { ...guncelMeta, kucukler: { ...(guncelMeta.kucukler || {}), ...kucuklerRef.current } };
    }
    aktifUretimVerisiRef.current[hedefId] = guncelMeta;
    if (hedefId === seciliId) { setSeciliProje(guncelMeta); setKayitDurumu("kaydediliyor"); }
    try {
      const r = await authFetch(`/api/admin/kitap-studyo/projeler/${hedefId}`, {
        method: "PUT",
        body: JSON.stringify({
          ...guncelMeta,
          asama: guncelMeta.asama || "uretim",
          ...(damgaRef.current[hedefId] ? { beklenenGuncellendi: damgaRef.current[hedefId] } : {}),
          ...(gorselSilmeyiOnayla ? { gorselSilmeyiOnayla: true } : {}),
        }),
      });
      const d = await r.json();

      if (d.ok) {
        if (d.guncellendi) damgaRef.current[hedefId] = d.guncellendi;
        if (hedefId === seciliId) { setKayitDurumu("kaydedildi"); setSonKayitZamani(new Date()); }
        return true;
      }

      // ---- Başkası kaydetmiş: SESSİZCE ÜZERİNE YAZMA ----
      // Burada otomatik birleştirme yapmıyoruz: iki kişinin metnini
      // makine birleştiremez. Doğrusu, durup kullanıcıya söylemek.
      if (d.kod === "bayat_kopya") {
        await projeyiSunucudanTazele(hedefId);
        if (hedefId === seciliId) {
          setKayitDurumu("hata");
          setHata("Siz bu projeyi açtıktan sonra başka biri kaydetmiş. Kaydınız YAPILMADI ve "
            + "ekran sunucudaki güncel hâle döndü — değişikliğinizi bunun üzerine tekrar yapın. "
            + "Yenilemeden kaydetseydik diğer kişinin çalışması silinirdi.");
        }
        return false;
      }

      // ---- Koruma devreye girdi: sor, sonra ya onayla ya geri al ----
      if (d.kod === "gorsel_kaybi" && !gorselSilmeyiOnayla) {
        const onay = await onayla({
          baslik: `${d.kaybolanSayisi} üretilmiş görsel silinecek`,
          tehlike: true,
          onayEtiketi: "Evet, bilerek sildim",
          iptalEtiketi: "Hayır, geri al",
          mesaj:
            `Bu kayıt, ÜRETİLMİŞ ${d.kaybolanSayisi} görseli siliyor.\n\n` +
            `Bunu bilerek yaptıysan (sayfa sildin, görseli kaldırdın) onayla — silinsin.\n\n` +
            `Böyle bir şey yapmadıysan geri al. O zaman hiçbir şey silinmez ve ekran ` +
            `sunucudaki gerçek hâle döner.`,
        });
        if (onay) return await projeGuncelle(hedefId, guncelMeta, true);

        const gercek = await projeyiSunucudanTazele(hedefId);
        if (hedefId === seciliId) {
          setKayitDurumu("geri-alindi");
          setHata(gercek
            ? "Kayıt iptal edildi — hiçbir görsel silinmedi, ekran sunucudaki hâle döndü."
            : "Kayıt iptal edildi ama sunucudan güncel hâl okunamadı. Sayfayı yenileyin.");
        }
        return false;
      }

      // ---- Başka bir hata: ekranı sunucudaki gerçekle eşitle ----
      // Reddedilen bir kopyayı bellekte bırakmak, sonraki tüm kayıtları da
      // bozuyordu. Artık asla bırakılmıyor.
      await projeyiSunucudanTazele(hedefId);
      if (hedefId === seciliId) {
        setKayitDurumu("hata");
        setHata((d.error || "Kaydedilemedi.") + " — Değişiklik KAYDEDİLMEDİ, ekran sunucudaki hâle döndü.");
      }
      // Başarısız kayıt SESSİZ kalmamalı: kullanıcı sayfanın altındaki küçük
      // "kaydedilemedi" yazısını görmeden çalışmaya devam edebiliyordu.
      bildir((d.error || "Kaydedilemedi.") + " Değişiklik KAYDEDİLMEDİ.", "hata");
      return false;
    } catch {
      await projeyiSunucudanTazele(hedefId);
      if (hedefId === seciliId) { setKayitDurumu("hata"); setHata("Sunucuya ulaşılamadı — değişiklik KAYDEDİLMEDİ."); }
      bildir("Sunucuya ulaşılamadı — değişiklik KAYDEDİLMEDİ.", "hata");
      return false;
    }
  };

  // EKLENDİ (18 Ağu 2026, "zebra projesinin tüm otomatik üretilen promptlarını
  // ve çizdirilen görsel karşılıklarını incele"): projenin TAMAMINI tek bir
  // JSON dosyası olarak indirir — her sayfa çiftinin sahne promptu, metinleri
  // ve görsel adresleri yan yana. Analiz için dışarı çıkarmanın tek yolu buydu;
  // oturum anahtarı React state'inde durduğu için tarayıcı konsolundan
  // alınamıyor.
  //
  // Salt okunur — hiçbir şey değiştirmez.
  const projeyiDisaAktar = () => {
    const p = projeOku(seciliId) || seciliProje;
    if (!p) return;
    const paket = {
      disaAktarma: { tarih: new Date().toISOString(), projeId: seciliId, surum: "1" },
      kitap: {
        kitapAdi: p.kitapAdi, yazarAdi: p.yazarAdi, asama: p.asama,
        model: p.model, kalite: p.kalite, boyut: p.boyut, yayilimBoyutu: p.yayilimBoyutu,
        ozellikler: p.ozellikler,
      },
      stil: {
        onaylananStilEtiket: p.onaylananStilEtiket,
        stilTanimi: p.stilTanimi,
        stilAdaylari: (p.stilAdaylari || []).map((a) => ({ etiket: a.etiket, stilTanimi: a.stilTanimi, gorselUrl: a.gorselUrl })),
      },
      karakterler: (p.karakterler || []).map((k) => ({
        ad: k.ad, tanim: k.tanim || k.tarif || null, gorselUrl: k.gorselUrl,
        ekPozlar: (k.ekPozlar || []).map((e) => ({ tarif: e.tarif, gorselUrl: e.gorselUrl })),
      })),
      kapaklar: {
        onKapakSahne: p.onKapakSahne, onKapakGorselUrl: p.onKapakGorselUrl, onKapakHamUrl: p.onKapakHamUrl,
        arkaKapakSahne: p.arkaKapakSahne, arkaKapakGorselUrl: p.arkaKapakGorselUrl,
        kapakArkasiYazisi: p.kapakArkasiYazisi,
      },
      sayfaCiftleri: (p.spreadler || []).map((sp, i) => {
        const { solSayfa, sagSayfa } = spreadNumaralariGetir(i);
        return {
          sira: i, sayfalar: `${solSayfa}-${sagSayfa}`,
          sahnePrompt: sp.sahne,
          solMetin: sp.solMetin, sagMetin: sp.sagMetin,
          solMetinsiz: !!sp.solMetinsiz, sagMetinsiz: !!sp.sagMetinsiz,
          yaziBasildi: !!sp.yaziBasildi,
          solHamUrl: sp.solHamUrl, sagHamUrl: sp.sagHamUrl,
          solGorselUrl: sp.solGorselUrl, sagGorselUrl: sp.sagGorselUrl,
        };
      }),
      kitapMetni: p.kitapMetni,
    };
    const kutu = new Blob([JSON.stringify(paket, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(kutu);
    a.download = `${dosyaAdiSadelestir(p.kitapAdi, "proje")}-analiz-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // Depoyu yükler. Salt okunur — hiçbir şey silinmez.
  const depoYukle = async () => {
    setDepoYukleniyor(true); setHata("");
    try {
      const r = await authFetch("/api/admin/kitap-studyo/depo?limit=500");
      const d = await r.json();
      if (d.ok) setDepoVeri(d);
      else setHata(d.error || "Depo listelenemedi.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setDepoYukleniyor(false); }
  };

  // Depodaki bir görseli bir sayfa yuvasına GERİ BAĞLAR. Yeniden üretim yok,
  // AI çağrısı yok — kaybolan yalnızca bağlantıydı, dosya zaten duruyor.
  // DÜZELTİLDİ (17 Ağu 2026 — ÜST ÜSTE İKİ YAZI hatası):
  // Depodan atanan HER görsel "ham (temiz) plaka" sayılıyordu. Oysa depoda
  // iki tür var: `ham-sayfa-*` (yazısız) ve `sayfa-*` (yazı zaten İÇİNE
  // basılmış). Yazılı bir görsel ham sanılınca, düzenleyici onun üstüne
  // İKİNCİ bir yazı çiziyordu — ekran görüntüsündeki üst üste binmiş metin
  // tam olarak buydu.
  //
  // Artık yalnız `ham-sayfa` türü temiz plaka kabul ediliyor. Yazılı bir
  // görsel atanırsa ham alanı BOŞALTILIYOR; böylece düzenleyici "bu sayfanın
  // temiz kopyası yok" deyip üstüne yazmayı reddediyor. Pişmiş yazı geri
  // alınamaz — bunu gizlemek yerine açıkça söylemek doğru olan.
  const depodanAta = async (idx, taraf, url, tur) => {
    const p = projeOku(seciliId);
    const hamAlan = taraf === "sol" ? "solHamUrl" : "sagHamUrl";
    const gorAlan = taraf === "sol" ? "solGorselUrl" : "sagGorselUrl";
    const temizPlaka = tur === "ham-sayfa";
    const yeniSpreadler = (p.spreadler || []).map((sp, i) => i === idx
      ? { ...sp, [hamAlan]: temizPlaka ? url : null, [gorAlan]: url,
          yaziBasildi: temizPlaka ? false : true }
      : sp);
    const ok = await projeGuncelle(seciliId, { ...p, spreadler: yeniSpreadler });
    if (ok) {
      setDepoAcik(null);
      if (!temizPlaka) setHata("Atandı. Bu görselde yazı ZATEN BASILI — üstüne yeni yazı eklenmez. Yazıyı değiştirmek istersen sayfayı yeniden üretmen gerekir.");
    }
  };

  // ── EKRAN STİLİ ──
  // DEĞİŞTİ (23 Ağu 2026, onaylanan tasarım): Buradaki "Gökkuşağı Rafı"
  // teması kaldırıldı — üstteki dört renkli şerit, pembe hap düğme, her
  // kartın etrafındaki 2px turuncu çerçeve ve 16px yarıçaplar.
  //
  // Sebep, beğeni değil işlev: bu ekranda saatlerce ÇOCUK KİTABI
  // GÖRSELİ inceleniyor. Arayüzün kendi doygun renkleri, hemen yanındaki
  // illüstrasyonun rengini yanlış okutuyordu (eşzamanlı karşıtlık) —
  // matbaada "bu sarı fazla turuncu çıkmış" tartışmasının ekran tarafı.
  // Arayüz artık nötr; renk kararını yalnız kitabın kendisi veriyor.
  //
  // Vurgu (altın) burada BİLEREK yok: ekrandaki tek birincil eylem
  // "+ Yeni Proje" ve o da `butonAna`. Kart çerçevesi, rozet ve başlık
  // nötr kaldı ki gözün gittiği yer her zaman aynı olsun.
  const stil = {
    sayfa: { background: "#FFFFFF", padding: "28px 24px", borderRadius: 14, color: "#18181A",
             border: "1px solid #E4DFD1" },
    baslik: { fontFamily: "var(--f-baslik)", fontWeight: 400, fontSize: 28, margin: "0 0 4px",
              letterSpacing: "-.01em" },
    alt: { fontSize: 13, color: "#6F6F6C", margin: "0 0 20px" },
    kart: { background: "#FFFFFF", borderRadius: 10, padding: "16px 18px",
            border: "1px solid #E4DFD1", marginBottom: 10, cursor: "pointer" },
    kartBaslik: { fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 15, margin: "0 0 6px" },
    // Rozet nötr: yeşil hap "her şey yolunda" diyordu, oysa yalnız aşama
    // adı yazıyordu. Durum anlatan rozetler kendi renklerini ayrıca alır.
    rozet: { display: "inline-block", fontFamily: "'Fredoka', sans-serif", fontSize: 11,
             fontWeight: 600, background: "#F3EFE6", color: "#6F6F6C",
             border: "1px solid #E4DFD1", padding: "3px 10px", borderRadius: 100 },
    input: { width: "100%", padding: "10px 14px", borderRadius: 6, border: "1px solid #E4DFD1",
             fontSize: 14, boxSizing: "border-box", fontFamily: "inherit" },
    // İkincil düğme: stüdyoda düğmelerin çoğu bu. Sessiz.
    buton: { fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13,
             background: "#FFFFFF", color: "#18181A", border: "1px solid #E4DFD1",
             padding: "10px 18px", borderRadius: 6, cursor: "pointer" },
    // Birincil düğme: ekranda EN FAZLA BİR TANE. Altın yalnız burada.
    butonAna: { fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13,
                background: "#A9762F", color: "#FFFFFF", border: "1px solid #A9762F",
                padding: "10px 18px", borderRadius: 6, cursor: "pointer" },
    // Geri alınamayan / para harcayan eylem. Kırmızı ZEMİN değil kırmızı
    // YAZI: dolu kırmızı düğme göz çekiyor ve "buraya bas" diyor; oysa
    // burada niyet "bunu isteyerek yaptığından emin ol".
    butonTehlike: { fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13,
                    background: "#FDECEC", color: "#8B2E2E", border: "1px solid #E3B4B4",
                    padding: "10px 18px", borderRadius: 6, cursor: "pointer" },
    // PARA HARCAYAN eylem. Tehlikeli değil — rutin — ama bedava da değil.
    // Kırmızıyla aynı kefeye koymak "yanlış bir şey yapıyorum" hissi
    // veriyordu; nötr bırakmak ise ücretli olduğunu gizliyordu.
    butonUcretli: { fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13,
                    background: "#FFF4E5", color: "#7A4A12", border: "1px solid #F0C48A",
                    padding: "10px 18px", borderRadius: 6, cursor: "pointer" },
    butonPasif: { opacity: 0.5, cursor: "default" },
  };

  const projeleriYukle = async () => {
    setHata("");
    try {
      const r = await authFetch("/api/admin/kitap-studyo/projeler");
      const d = await r.json();
      if (d.ok) setProjeler(d.projeler);
      else setHata(d.error || "Projeler yüklenemedi.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
  };
  React.useEffect(() => { projeleriYukle(); }, []);

  // DÜZELTİLDİ (18 Ağu 2026 — YARIŞ KOŞULU, veri kaybettirebilirdi):
  // Yanıt geldiğinde hâlâ AYNI projenin açık olduğu kontrol edilmiyordu.
  // A'ya tıkla (yavaş), B'ye tıkla (hızlı) → ekranda seciliId=B ama
  // seciliProje=A'nın verisi. Sonraki her kayıt projeGuncelle(B, A-meta)
  // yapıyor → B'nin TÜM görselleri düşüyor ve onaylanırsa B siliniyor.
  const acilanProjeRef = React.useRef(null);
  const projeAc = async (id) => {
    acilanProjeRef.current = id;
    setSeciliId(id); setSeciliProje(null); setHata("");
    try {
      const r = await authFetch(`/api/admin/kitap-studyo/projeler/${id}`);
      const d = await r.json();
      if (acilanProjeRef.current !== id) return;   // kullanıcı başka projeye geçti
      if (d.ok) {
        if (d.guncellendi) damgaRef.current[id] = d.guncellendi;
        setSeciliProje(d.proje);
        // DÜZELTİLDİ (16 Ağu 2026 — GÖRSEL KAYBININ KÖK NEDENİ):
        // Burada YALNIZCA ekran state'i tazeleniyordu; aktifUretimVerisiRef
        // dokunulmadan kalıyordu. projeOku() ise ÖNCE o ref'e bakıyor. Yani
        // panel kapatılıp açıldığında ekranda güncel veri görünse bile,
        // sonraki her üretim/kayıt ref'teki ESKİ kopyayı sunucuya geri
        // yazıyor ve arada üretilmiş tüm görseller siliniyordu.
        // Artık sunucudan ne geldiyse ref de o oluyor.
        aktifUretimVerisiRef.current[id] = d.proje;
      } else setHata(d.error || "Proje açılamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
  };

  // EKLENDİ (14 Ağu 2026): mevcut proje meta'sını (tüm alanları) backend'e
  // yazar — bağımsız araçtaki projeMetaKaydet() karşılığı. guncelMeta
  // verilmezse, o anki seciliProje state'i gönderilir.
  // DEĞİŞTİRİLDİ (18 Ağu 2026): metaKaydet kendi başına PUT atıyordu ve
  // 409 dönünce ekranı geri almıyordu — projeGuncelle ile İKİ AYRI kayıt
  // yolu vardı, davranışları farklıydı. Artık tek yol var: metaKaydet
  // doğrudan projeGuncelle'e devrediyor. Böylece onay sorma, geri alma ve
  // kayıt durumu göstergesi her kayıt yolunda aynı çalışıyor.
  const metaKaydet = async (guncelMeta, yeniAsama) => {
    const meta = guncelMeta || seciliProje;
    if (!seciliId || !meta) return false;
    setKaydediliyor(true); setHata("");
    try {
      return await projeGuncelle(seciliId, { ...meta, asama: yeniAsama || meta.asama || seciliProje?.asama });
    } finally { setKaydediliyor(false); }
  };

  // Bir stil adayı için OpenAI'den örnek bir sahne üretir, sonucu (Vercel
  // Blob URL'i) o adayın görselUrl alanına yazar ve kalıcı hale getirir.
  // DÜZELTİLDİ (15 Ağu 2026): artık diğer üretim fonksiyonlarıyla (kunyeUret
  // vb.) aynı desende — projeOku/projeGuncelle ile, ekrandan başka sekmeye
  // geçilse (view/seciliProje değişse) bile üretim doğru projeye yazmaya
  // devam ediyor. Önceden seciliProje'ye doğrudan bağımlıydı, bu yüzden
  // kullanıcı üretim sırasında başka sekmeye geçince proje "sıfırlanmış"
  // gibi görünüyordu (Bedirhan'ın bildirdiği hata).
  const stilOrnegiUret = async (idx, hedefId) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    if (stilUretiliyorIdx !== null && hedefId === seciliId) return;
    if (!p.ornekSahne?.trim()) { if (hedefId === seciliId) setHata("Önce bir örnek sahne yazın (örn. \"Küçük ayı ormanda yürüyor\")."); return; }
    if (hedefId === seciliId) { setStilUretiliyorIdx(idx); setHata(""); }
    try {
      const aday = p.stilAdaylari[idx];
      const gorselUrl = await gorselIsteYenidenDeneyerek({ karakterTanimi: aday.stilTanimi, sahne: p.ornekSahne, model: p.model, kalite: p.kalite, boyut: p.boyut });
      const guncelP = projeOku(hedefId);
      const yeniStilAdaylari = guncelP.stilAdaylari.map((s, i) => i === idx ? { ...s, gorselUrl } : s);
      const guncelMeta = { ...guncelP, stilAdaylari: yeniStilAdaylari };
      await projeGuncelle(hedefId, guncelMeta);
    } catch (err) { if (hedefId === seciliId) setHata("Hata: " + err.message); }
    finally { if (hedefId === seciliId) setStilUretiliyorIdx(null); }
  };

  // Seçilen stili projeye kilitler (STYLE LOCK) ve aşamayı karaktere taşır.
  const stiliOnayla = async (idx) => {
    const aday = seciliProje.stilAdaylari[idx];
    const guncelMeta = { ...seciliProje, onaylananStilEtiket: aday.etiket, stilTanimi: aday.stilTanimi };
    setSeciliProje({ ...guncelMeta, asama: "karakter" });
    const basarili = await metaKaydet(guncelMeta, "karakter");
    if (basarili) await projeAc(seciliId); // güncel durumu (asama dahil) taze çek
  };

  // EKLENDİ (14 Ağu 2026): ② Karakter aşaması — yeni karakter ekleme,
  // referans görsel üretme, silme, sahnelere geçme.
  const karakterEkle = async () => {
    if (!yeniKarakterAd.trim()) return;
    const yeniKarakter = { ad: yeniKarakterAd.trim(), aciklama: yeniKarakterAciklama.trim(), gorselUrl: null, ekPozlar: [] };
    const guncelMeta = { ...seciliProje, karakterler: [...(seciliProje.karakterler || []), yeniKarakter] };
    setSeciliProje(guncelMeta);
    setYeniKarakterAd(""); setYeniKarakterAciklama("");
    await metaKaydet(guncelMeta);
  };

  // Karakterin İLK (referans) görselini üretir — henüz hiçbir referansı
  // yokken /v1/images/generations yoluna gider (kitap-resim-uret.js'de
  // referansGorseller boşsa otomatik seçilen yol). Onaylı stil tanımı
  // karakterTanimi olarak, karakterin kendi açıklaması sahne olarak gidiyor
  // — STYLE LOCK'ın karakterin ilk görselinde de korunması için.
  // DÜZELTİLDİ (15 Ağu 2026): projeOku/projeGuncelle desenine geçirildi —
  // bkz. stilOrnegiUret üstündeki not.
  // EKLENDİ (18 Ağu 2026 — denetim maddesi 70):
  //
  // referansHavuzuTopla `p.olcekTablosuUrl`i HER sahneye ekliyordu ama bu
  // alana yazan TEK BİR SATIR yoktu — ne panelde ne backend'de. Yarım kalmış
  // özellikti.
  //
  // Ölçek tablosu: tüm karakterlerin DOĞRU GÖRELİ BOYUTTA yan yana durduğu
  // tek referans kare. "Aslan bazen küçük bazen büyük" sorununun doğrudan
  // karşılığı — model artık her sayfada "aslan zebradan ne kadar büyük"
  // sorusunu yeniden tahmin etmiyor.
  const [olcekUretiliyorMu, setOlcekUretiliyorMu] = React.useState(false);
  const olcekTablosuUret = async () => {
    if (olcekUretiliyorMu) return;
    const p = projeOku(seciliId);
    const kars = (p.karakterler || []).filter((k) => (k.tanimEn || k.aciklama || "").trim());
    if (kars.length < 2) { setHata("Ölçek tablosu için en az iki karakterin tanımı dolu olmalı."); return; }
    const olceksiz = kars.filter((k) => !k.olcekCipasi).map((k) => k.ad);
    if (olceksiz.length && !await onayla({
      baslik: "Ölçek çıpası eksik",
      onayEtiketi: "Yine de üret",
      mesaj: `Şu karakterlerin ölçek çıpası boş: ${olceksiz.join(", ")}.\n\n` +
        `Onlar için göreli boyut tahmin edilecek — tabloyu asıl güçlü kılan çıpalardır.`,
    })) return;

    setOlcekUretiliyorMu(true); setHata("");
    try {
      const satirlar = kars.map((k) =>
        `- ${k.ad}: ${(k.tanimEn || k.aciklama).trim()}${k.olcekCipasi ? `. Size: ${k.olcekCipasi}` : ""}`).join("\n");
      const sahne = [
        "A character line-up reference sheet, NOT a story scene.",
        "All characters stand side by side in a single row on a plain neutral light-grey background, full body, side-on to slightly three-quarter view, feet on the same ground line, even flat lighting, no shadows cast on each other.",
        "THE ONLY PURPOSE OF THIS IMAGE IS RELATIVE SIZE: each character must be drawn at its correct height compared to the others.",
        "",
        "CHARACTERS, left to right:",
        satirlar,
        "",
        "MUST NOT APPEAR: no text, letters, numbers or labels; no background scenery; no props; no character repeated; correct anatomy and countable legs for every animal.",
      ].join("\n");

      const url = await gorselIsteYenidenDeneyerek({
        karakterTanimi: p.stilTanimi, sahne, model: p.model, kalite: p.kalite,
        boyut: "3072x2048", referansGorseller: kars.map((k) => k.gorselUrl).filter(Boolean),
        projeId: seciliId, amac: "olcek-tablosu",
      });
      await projeGuncelle(seciliId, { ...projeOku(seciliId), olcekTablosuUrl: url });
    } catch (err) { uretimHatasiBildir(seciliId, "Ölçek tablosu", err); }
    finally { setOlcekUretiliyorMu(false); }
  };

  const karakterGorseliUret = async (idx, hedefId) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    if (karakterUretiliyorIdx !== null && hedefId === seciliId) return;
    if (hedefId === seciliId) { setKarakterUretiliyorIdx(idx); setHata(""); }
    try {
      const karakter = p.karakterler[idx];
      const gorselUrl = await gorselIsteYenidenDeneyerek({
        karakterTanimi: p.stilTanimi,
        sahne: `Karakter referans görseli, tam boy, nötr duruş, nötr arka plan: ${karakter.aciklama}`,
        model: p.model, kalite: p.kalite, boyut: referansBoyutu(p),
      });
      const guncelP = projeOku(hedefId);
      const yeniKarakterler = guncelP.karakterler.map((k, i) => i === idx ? { ...k, gorselUrl } : k);
      const guncelMeta = { ...guncelP, karakterler: yeniKarakterler };
      await projeGuncelle(hedefId, guncelMeta);
    } catch (err) { if (hedefId === seciliId) setHata("Hata: " + err.message); }
    finally { if (hedefId === seciliId) setKarakterUretiliyorIdx(null); }
  };

  const karakterSil = async (idx) => {
    const guncelMeta = { ...seciliProje, karakterler: seciliProje.karakterler.filter((_, i) => i !== idx) };
    setSeciliProje(guncelMeta);
    await metaKaydet(guncelMeta);
  };

  // DEĞİŞTİRİLDİ (15 Ağu 2026, yeni akış: metin → stil → karakter → uretim):
  // ismi "sahnelereGec"ten "kitapUretimineGec"e çevrildi, artık son aşama
  // olan "uretim"e geçiyor (künye/kapak/sayfa görselleri burada üretiliyor).
  // DÜZELTİLDİ (16 Ağu 2026, "karakter devamlılığı yok" sorunu): referans
  // görseli olmayan (hiç "Referans Üret" yapılmamış) karakterler varsa,
  // kitap üretimine geçmeden önce açıkça uyarıyor — çünkü sayfa üretimi
  // sırasında bu karakterler için hiçbir görsel referansı gönderilemez,
  // her sayfada farklı görünmelerinin asıl sebebi bu.
  const kitapUretimineGec = async () => {
    const referanssiz = (seciliProje.karakterler || []).filter((k) => !k.gorselUrl).map((k) => k.ad);
    if (referanssiz.length) {
      const onay = await onayla({
        baslik: "Referans görseli olmayan karakterler var",
        tehlike: true,
        onayEtiketi: "Yine de devam et",
        iptalEtiketi: "Önce referans üreteyim",
        mesaj:
          `Referansı olmayanlar: ${referanssiz.join(", ")}.\n\n` +
          `Bu karakterler kitap üretiminde HER SAYFADA FARKLI görünecek — görsel referansı olmadığı için ` +
          `modele "aynı karakter" diyebileceğimiz hiçbir dayanak gitmiyor.\n\n` +
          `② Karakter aşamasında her biri için "Referans Üret"e basmanı öneririm.`,
      });
      if (!onay) return;
    }
    setSeciliProje({ ...seciliProje, asama: "uretim" });
    const basarili = await metaKaydet(seciliProje, "uretim");
    if (basarili) await projeAc(seciliId);
  };

  // EKLENDİ (14 Ağu 2026): ③ Sahneler aşaması — kitap metni yükleme +
  // otomatik sahne bölme. mammoth (.docx okuyucu) CDN'den dinamik yüklenir
  // — vanilla araçtaki gibi <script> etiketiyle, npm bağımlılığı eklemeden.
  const mammothYukle = () => new Promise((resolve, reject) => {
    if (window.mammoth) return resolve();
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("mammoth yüklenemedi"));
    document.head.appendChild(s);
  });

  const kitapMetniDosyaSecildi = async (e) => {
    const dosya = e.target.files[0];
    if (!dosya) return;
    setHata("");
    try {
      let metin;
      if (dosya.name.toLowerCase().endsWith(".docx")) {
        await mammothYukle();
        const arrayBuffer = await dosya.arrayBuffer();
        const sonuc = await window.mammoth.extractRawText({ arrayBuffer });
        metin = sonuc.value;
      } else {
        metin = await dosya.text();
      }
      const guncelMeta = { ...seciliProje, kitapMetni: metin };
      setSeciliProje(guncelMeta);
      await metaKaydet(guncelMeta);
    } catch (err) { setHata("Dosya okunamadı: " + err.message); }
  };

  // Kitap metnini (kitap-metin-ayir.js üzerinden) sayfa çiftlerine böler —
  // metin uydurmadan, orijinali böler; arka kapak yazısını da üretir.
  const sahneleriOtomatikDoldur = async () => {
    if (!seciliProje.kitapMetni?.trim()) { setHata("Önce kitap metnini yükleyin ya da yapıştırın."); return; }
    if (sahnelerDolduruluyorMu) return;
    // EKLENDİ (15 Ağu 2026, Bedirhan'ın talebi: "1 görsel bile silinmemeli,
    // ben talep ettiğimde ancak değişsin"): mevcut sayfa çiftlerinden
    // herhangi birinde zaten üretilmiş görsel varsa, bu işlem hepsini
    // sessizce sileceği için önce açıkça onay istiyoruz.
    const uretilmisVarMi = (seciliProje.spreadler || []).some((s) => s.solGorselUrl || s.sagGorselUrl);
    if (uretilmisVarMi) {
      const onay = await onayla({
        baslik: "Üretilmiş görseller silinecek",
        tehlike: true,
        onayEtiketi: "Sil ve yeniden böl",
        mesaj:
          "Bazı sayfa çiftlerinde zaten üretilmiş görseller var. Sahneleri yeniden otomatik doldurmak bu görselleri SİLER " +
          "— kredi harcanmış görseller dahil.",
      });
      if (!onay) return;
    }
    setSahnelerDolduruluyorMu(true); setHata("");
    setSahnelerDurumMetni("Sahnelere ayrılıyor ve karakterler tespit ediliyor, bu biraz sürebilir…");
    try {
      const r = await authFetch("/api/admin/kitap-studyo/metin-ayir", {
        method: "POST",
        body: JSON.stringify({
          metin: seciliProje.kitapMetni,
          hedefSayfaSayisi: seciliProje.hedefSayfaSayisi ? parseInt(seciliProje.hedefSayfaSayisi, 10) : undefined,
          kitapAdi: seciliProje.kitapAdi, yazarAdi: seciliProje.yazarAdi,
        }),
      });
      const d = await r.json();
      if (!d.ok) { setHata(d.error || "Metin ayrıştırılamadı."); setSahnelerDurumMetni(""); return; }
      // GENİŞLETİLDİ (18 Ağu 2026): metin ayrıştırıcı artık düz cümle değil
      // ALANLI sahne şartnamesi döndürüyor. Hepsi saklanıyor — prompt bunlardan
      // kuruluyor. Eski projeler bu alanlar olmadan da çalışmaya devam ediyor.
      const yeniSpreadler = (d.sayfalar || []).map((s) => ({
        sahne: s.sahne || s.sahneTr || "", solMetin: s.solSayfaMetni || "", sagMetin: s.sagSayfaMetni || "",
        sahneEn: s.sahneEn || "", sahnedekiler: s.sahnedekiler || [],
        plan: s.plan || "", kamera: s.kamera || "", zaman: s.zaman || "",
        isik: s.isik || "", duygu: s.duygu || "", solTaraf: s.solTaraf || "", sagTaraf: s.sagTaraf || "",
        riskler: s.riskler || [], denetimUyarilari: s.denetimUyarilari || [],
        solMetinsiz: false, sagMetinsiz: false, solGorselUrl: null, sagGorselUrl: null,
      }));
      // EKLENDİ (14 Ağu 2026, Bedirhan'ın vizyonu: "önce karakterleri çıkarıp
      // çiziyor"): metin-ayir artık karakterleri de tespit ediyor. Kullanıcının
      // ② Karakter aşamasında elle eklediği karakterlerle aynı isimde olanı
      // ikiletmemek için isme göre birleştiriyoruz — geri kalanı yeni eklenir.
      const mevcutKarakterler = seciliProje.karakterler || [];
      const mevcutAdlar = new Set(mevcutKarakterler.map((k) => (k.ad || "").trim().toLowerCase()));
      // Künye alanları (18 Ağu 2026): ölçek çıpası, ayırt edici işaret ve
      // İngilizce tanım artık karakterle birlikte saklanıyor — prompt'a
      // giden ASIL bilgi bunlar. Zebra projesinde bunların hiçbiri yoktu:
      // 9 karakterin 8'i görselsizdi, 9'unun da tanımı boştu.
      const gelenKunyeler = d.karakterKunyeleri || d.karakterler || [];
      const yeniCikarilanlar = gelenKunyeler
        .filter((k) => k.ad && !mevcutAdlar.has(k.ad.trim().toLowerCase()))
        .map((k) => ({
          ad: k.ad, aciklama: k.tanimTr || k.aciklama || "", gorselUrl: null, ekPozlar: [],
          rol: k.rol || "", tur: k.tur || "", tanimEn: k.tanimEn || "",
          olcekCipasi: k.olcekCipasi || "", ayirtEdiciIsaret: k.ayirtEdiciIsaret || "",
          yasEvresi: k.yasEvresi || "", yasakListesi: k.yasakListesi || [],
        }));
      // Zaten var olan karakterlerin künyesi boşsa doldur — kullanıcının elle
      // eklediği karakter de ölçek çıpası kazansın.
      const kunyeHaritasi = new Map(gelenKunyeler.filter((k) => k.ad).map((k) => [k.ad.trim().toLowerCase(), k]));
      const zenginlestirilmis = mevcutKarakterler.map((k) => {
        const g = kunyeHaritasi.get((k.ad || "").trim().toLowerCase());
        if (!g) return k;
        return {
          ...k,
          aciklama: k.aciklama || g.tanimTr || "",
          tanimEn: k.tanimEn || g.tanimEn || "",
          olcekCipasi: k.olcekCipasi || g.olcekCipasi || "",
          ayirtEdiciIsaret: k.ayirtEdiciIsaret || g.ayirtEdiciIsaret || "",
          yasEvresi: k.yasEvresi || g.yasEvresi || "",
          yasakListesi: (k.yasakListesi && k.yasakListesi.length) ? k.yasakListesi : (g.yasakListesi || []),
        };
      });
      // EKLENDİ (18 Ağu 2026, maddeler 56/57/58): ayrıştırıcı bunları
      // üretiyor ve panel ATIYORDU. Zebra'da 12 yazım hatası bulunmuş,
      // hiçbiri gösterilmemişti; "ÖAncak", "anne zepra", "olanüstü" basılı
      // sayfalara geçmişti. Kapak sahnesi önerisi de atılıyordu — zebra'da
      // ön kapak hiç üretilmemişti.
      const guncelMeta = {
        ...seciliProje, spreadler: yeniSpreadler,
        karakterler: [...zenginlestirilmis, ...yeniCikarilanlar],
        kapakArkasiYazisi: d.kapakArkasiYazisi || seciliProje.kapakArkasiYazisi || "",
        onKapakSahne: seciliProje.onKapakSahne || d.onKapakSahnesiEn || "",
        yazimUyarilari: d.yazimUyarilari || [],
        ayristirmaDenetimi: d.denetim || null,
      };
      setSeciliProje(guncelMeta);
      await metaKaydet(guncelMeta);
      const karakterMetni = yeniCikarilanlar.length ? ` ve ${yeniCikarilanlar.length} karakter tespit edildi` : "";
      setSahnelerDurumMetni(`${yeniSpreadler.length} sayfa çifti oluşturuldu${karakterMetni} — üretime geçmeden önce gözden geçir.`);
    } catch { setHata("Sunucuya ulaşılamadı."); setSahnelerDurumMetni(""); }
    finally { setSahnelerDolduruluyorMu(false); }
  };

  // EKLENDİ (15 Ağu 2026, yeni akış: metin → stil → karakter → uretim):
  // ① Metin ve Sahneler aşamasından ② Stil aşamasına geçiş.
  const stileGec = async () => {
    if (!(seciliProje.spreadler || []).length) { setHata("Önce sahneleri otomatik doldur (ya da en az bir sayfa çifti ekle)."); return; }
    setSeciliProje({ ...seciliProje, asama: "stil" });
    const basarili = await metaKaydet(seciliProje, "stil");
    if (basarili) await projeAc(seciliId);
  };

  // EKLENDİ (14 Ağu 2026): ③ Sahneler — künye + ön/arka kapak. Ortak yardımcı:
  // canvas'ta çok satırlı metni sığdırır (vanilla araçtaki metniSar mantığı).
  const metniSar = (ctx, metin, x, y, maxGenislik, satirYuksekligi) => {
    const kelimeler = (metin || "").split(" ");
    let satir = ""; let cy = y;
    for (const kelime of kelimeler) {
      const test = satir + kelime + " ";
      if (ctx.measureText(test).width > maxGenislik && satir !== "") {
        ctx.fillText(satir.trim(), x, cy); satir = kelime + " "; cy += satirYuksekligi;
      } else { satir = test; }
    }
    ctx.fillText(satir.trim(), x, cy);
    return cy;
  };

  // DÜZELTİLDİ (18 Ağu 2026 — DENETİMDE BULUNDU, en ağır tek hata):
  //
  // Capriola fontu index.html'deki Google Fonts bağlantısında YOKTU. Canvas
  // sessizce Georgia'ya, o da yoksa genel serif'e düşüyordu. Sonuç: basılan
  // kitabın yazı karakteri OPERATÖRÜN İŞLETİM SİSTEMİNE göre değişiyor ve
  // yedek fontun harf genişlikleri farklı olduğu için aynı proje başka
  // bilgisayarda yeniden dizilince SAYFA DÜZENİ de değişiyordu.
  //
  // Font artık yükleniyor (bkz. Google Fonts bağlantısı). Ayrıca gerçekten
  // yüklendiği DOĞRULANIYOR — document.fonts.load() bulunmayan bir aile için
  // hata atmaz, sessizce boş dizi döndürür. Yüklenmediyse artık susmuyoruz.
  const [fontUyarisi, setFontUyarisi] = React.useState("");
  const fontHazirla = async (px, aile = "Capriola") => {
    try {
      if (!document.fonts) return false;
      await document.fonts.load(`${px}px "${aile}"`);
      const hazir = document.fonts.check(`${px}px "${aile}"`);
      if (!hazir) {
        setFontUyarisi(`"${aile}" fontu yüklenemedi — yazılar yedek fontla (Georgia) basılacak. Punto ve satır bölünmesi tasarımdan farklı çıkar.`);
      }
      return hazir;
    } catch {
      setFontUyarisi(`"${aile}" fontu kontrol edilemedi — yazılar yedek fontla basılabilir.`);
      return false;
    }
  };

  // ---- Küçük önizleme (madde 44) ------------------------------------------
  // Sorun: liste ve ızgara görünümlerinde BASKI dosyaları gösteriliyordu.
  // 1024×1536 PNG ≈ 3-4 MB. 20 sayfa çiftlik bir projede sayfayı bir kez
  // açmak ~150 MB indiriyordu — "görseller çok yavaş yükleniyor" bundandı.
  //
  // Çözüm: her yüklemede uzun kenarı 512 px olan bir JPEG de üretilip
  // yükleniyor (~40 KB). Baskı dosyası asla küçültülmüyor; yalnız EKRANDA
  // gösterilen kopya küçük. Eşleme proje meta'sında `kucukler` altında
  // { basılabilirUrl: küçükUrl } olarak duruyor — eski projeler etkilenmez,
  // eşleme yoksa büyük dosya gösterilmeye devam eder.
  const KUCUK_KENAR = 512;
  const kucukUret = (b64) => new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const olcek = Math.min(1, KUCUK_KENAR / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * olcek));
          c.height = Math.max(1, Math.round(img.height * olcek));
          const cx = c.getContext("2d");
          cx.fillStyle = "#FFFFFF"; cx.fillRect(0, 0, c.width, c.height);
          cx.imageSmoothingQuality = "high";
          cx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.72).split(",")[1] || null);
        } catch { resolve(null); }
      };
      img.onerror = () => resolve(null);   // küçük önizleme ÜRETİLEMEZSE iş durmaz
      img.src = `data:${b64.startsWith("/9j/") ? "image/jpeg" : "image/png"};base64,${b64}`;
    } catch { resolve(null); }
  });
  // { basılabilirUrl: küçükUrl } — projeGuncelle her kayıtta meta'ya karıştırır.
  const kucuklerRef = React.useRef({});
  // Ekranda gösterilecek adres. Küçüğü yoksa büyüğü döner (eski projeler).
  const kucukAdres = React.useCallback((url, proje) => {
    if (!url) return url;
    return kucuklerRef.current[url] || (proje || seciliProje)?.kucukler?.[url] || url;
  }, [seciliProje]);

  const gorselYukle = async (b64, onEki) => {
    const mime = b64.startsWith("/9j/") ? "image/jpeg" : "image/png"; // JPEG'ler hep bu imzayla başlar
    const uzanti = mime === "image/jpeg" ? "jpg" : "png";
    const PARCA_BOYUTU = 1_400_000; // base64 karakter sayısı — ~1MB ham veri, JSON sarmalıyla birlikte güvenle 4.5MB'ın altında
    const toplamParca = Math.max(1, Math.ceil(b64.length / PARCA_BOYUTU));
    const anahtar = `${onEki || "gorsel"}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    let sonCevap = null;
    for (let i = 0; i < toplamParca; i++) {
      const parcaVerisi = b64.slice(i * PARCA_BOYUTU, (i + 1) * PARCA_BOYUTU);
      const r = await authFetch("/api/admin/kitap-studyo/gorsel-parca-yukle", {
        method: "POST",
        body: JSON.stringify({ anahtar, parcaNo: i, toplamParca, parcaVerisi, dosyaOnEki: onEki, uzanti }),
      });
      if (!r.ok) {
        let mesaj = `Yükleme başarısız (HTTP ${r.status}).`;
        try { const d = await r.json(); if (d?.error) mesaj = d.error; } catch { /* HTML dönmüş olabilir, mesajı koru */ }
        throw new Error(mesaj);
      }
      sonCevap = await r.json();
    }
    if (!sonCevap?.tamamlandi || !sonCevap?.gorselUrl) throw new Error("Görsel yüklenemedi (son parça tamamlanmadı).");
    const tamUrl = sonCevap.gorselUrl;

    // Küçük önizleme — başarısız olursa SESSİZCE atlanır. Baskı dosyası
    // yüklendi, asıl iş bitti; önizlemenin yokluğu üretimi durdurmamalı.
    try {
      const kucukB64 = await kucukUret(b64);
      if (kucukB64 && kucukB64.length < PARCA_BOYUTU) {
        const kAnahtar = `${onEki || "gorsel"}-kucuk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const kr = await authFetch("/api/admin/kitap-studyo/gorsel-parca-yukle", {
          method: "POST",
          body: JSON.stringify({ anahtar: kAnahtar, parcaNo: 0, toplamParca: 1, parcaVerisi: kucukB64,
                                 dosyaOnEki: `${onEki || "gorsel"}-kucuk`, uzanti: "jpg" }),
        });
        if (kr.ok) {
          const kd = await kr.json();
          if (kd?.gorselUrl) kucuklerRef.current[tamUrl] = kd.gorselUrl;
        }
      }
    } catch { /* önizleme yoksa büyük dosya gösterilir */ }

    return tamUrl;
  };

  const ozellikGuncelle = (alan, deger) => {
    const guncelMeta = { ...seciliProje, ozellikler: { ...(seciliProje.ozellikler || {}), [alan]: deger } };
    setSeciliProje(guncelMeta);
    return guncelMeta;
  };

  // Künye sayfasını canvas ile çizer — AI'ye hiç gitmez, anında ve ücretsiz.
  const kunyeUret = async (hedefId) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    if (kunyeUretiliyorMu && hedefId === seciliId) return;
    if (hedefId === seciliId) { setKunyeUretiliyorMu(true); setHata(""); }
    try {
      await fontHazirla(40, "Capriola");
      const [w, h] = (p.boyut || "1024x1536").split("x").map(Number);
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#18181a"; ctx.textAlign = "center";
      const oz = p.ozellikler || {};
      let y = h * 0.22;
      ctx.font = `${Math.round(w * 0.075)}px Capriola, Georgia, serif`;
      y = metniSar(ctx, p.kitapAdi || "Kitap Adı", w / 2, y, w * 0.8, w * 0.09) + w * 0.09;
      if (p.yazarAdi) {
        ctx.font = `${Math.round(w * 0.04)}px Capriola, Georgia, serif`;
        ctx.fillText(p.yazarAdi, w / 2, y); y += w * 0.09;
      }
      ctx.strokeStyle = "#cccccc"; ctx.beginPath(); ctx.moveTo(w * 0.25, y); ctx.lineTo(w * 0.75, y); ctx.stroke(); y += w * 0.09;
      ctx.textAlign = "left"; ctx.font = `${Math.round(w * 0.028)}px Capriola, Georgia, serif`;
      [
        oz.yayinevi || "MST Yayıncılık",
        oz.illustrasyonKredi ? `İllüstrasyon: ${oz.illustrasyonKredi}` : "İllüstrasyon: MST Çocuk Stüdyo",
        oz.isbn ? `ISBN: ${oz.isbn}` : null,
        oz.basimTarihi ? `Basım Tarihi: ${oz.basimTarihi}` : null,
        oz.basimAdedi ? `Basım Adedi: ${oz.basimAdedi}` : null,
        oz.baskiYeri ? `Baskı: ${oz.baskiYeri}` : null,
        (oz.genislikCm && oz.yukseklikCm) ? `Ölçü: ${oz.genislikCm} x ${oz.yukseklikCm} cm` : null,
        oz.ekNot || null,
        "Tüm hakları saklıdır.",
      ].filter(Boolean).forEach((satir) => { ctx.fillText(satir, w * 0.14, y); y += w * 0.045; });
      // DÜZELTİLDİ (15 Ağu 2026, "413 Content Too Large" hatası): gorsel-yukle
      // ucuna giden ÇIKTI görselleri artık PNG yerine yüksek kaliteli JPEG
      // (0.92) — Vercel'in sunucu isteği boyut sınırını (4.5MB) aşmamak için.
      // İçerik illüstrasyon/metin olduğu için JPEG kalite kaybı gözle
      // görülmüyor, dosya boyutu ise 3-6 kat küçülüyor.
      const b64 = canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
      const url = await gorselYukle(b64, "kunye");
      const guncelMeta = { ...p, kunyeGorselUrl: url };
      await projeGuncelle(hedefId, guncelMeta);
    } catch (err) { if (hedefId === seciliId) setHata("Künye oluşturulamadı: " + err.message); }
    finally { if (hedefId === seciliId) setKunyeUretiliyorMu(false); }
  };

  // Bir görsel URL'sini (fetch ile) indirip base64'e çevirir — kapak
  // görseline metin bindirmek için ham görsele ihtiyaç var.
  const urlDenB64Al = async (url) => {
    const r = await fetch(url);
    // EKLENDİ (18 Ağu 2026): durum kodu kontrol EDİLMİYORDU. Ölü bir Blob
    // adresi 404 döndüğünde hata gövdesi (XML/HTML) base64'e çevrilip
    // "görsel" olarak akışa giriyordu.
    if (!r.ok) throw new Error(`Görsel indirilemedi (HTTP ${r.status})`);
    const blob = await r.blob();
    return new Promise((resolve, reject) => {
      const okuyucu = new FileReader();
      okuyucu.onload = () => resolve(okuyucu.result.split(",")[1]);
      okuyucu.onerror = reject;
      okuyucu.readAsDataURL(blob);
    });
  };

  // EKLENDİ (15 Ağu 2026, Bedirhan'ın talebi: "her görseli ayrıca
  // indirebilmeliyim — her görsele kredi harcıyoruz"): herhangi bir görsel
  // URL'sini, tarayıcının indirme diyaloğunu tetikleyerek diske indirir.
  const gorselIndir = async (url, dosyaAdi) => {
    try {
      const r = await fetch(url);
      const blob = await r.blob();
      const geciciUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      // DÜZELTİLDİ (18 Ağu 2026): içerik ne olursa olsun ".png" ekleniyordu;
      // JPEG dosyalar .png adıyla iniyordu ve ön-uçuş kontrolünde reddediliyor.
      // Uzantı artık dosyanın GERÇEK türünden geliyor.
      const uzanti = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
      a.href = geciciUrl;
      {
        const govde = String(dosyaAdi || "gorsel").replace(/\.(png|jpe?g|webp)$/i, "");
        a.download = `${dosyaAdiSadelestir(govde, "gorsel")}.${uzanti}`;
      }
      document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 0);
      // Firefox'ta hemen iptal edilirse büyük dosya boş iniyordu.
      setTimeout(() => URL.revokeObjectURL(geciciUrl), 2000);
    } catch { setHata("Görsel indirilemedi."); }
  };

  // Ham kapak görselinin (b64) üzerine, alt kısma karartma bant + kitap adı
  // + yazar adı bindirir (Capriola font, metin AI'ye çizdirilmiyor).
  const onKapakMetniBindir = async (hamB64, p) => {
    await fontHazirla(48, "Capriola");
    return new Promise((resolve, reject) => {
      const img = new Image();
      // EKLENDİ (18 Ağu 2026): onerror YOKTU — bozuk ya da ölü bir
      // adres gelirse promise HİÇ sonuçlanmıyor, "Uygulanıyor..."
      // sonsuza kadar dönüyordu. "Tüm kitaba uygula" ilk bozuk
      // sayfada tamamen donuyordu.
      const zamanAsimi = setTimeout(() => reject(new Error("Görsel 20 saniyede yüklenemedi")), 20000);
      img.onerror = () => { clearTimeout(zamanAsimi); reject(new Error("Görsel yüklenemedi (bozuk ya da ölü adres)")); };
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width; canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const bant = img.height * 0.24;
        const grad = ctx.createLinearGradient(0, img.height - bant, 0, img.height);
        grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(1, "rgba(0,0,0,0.6)");
        ctx.fillStyle = grad; ctx.fillRect(0, img.height - bant, img.width, bant);
        ctx.textAlign = "center"; ctx.fillStyle = "#ffffff";
        ctx.font = `${Math.round(img.width * 0.078)}px Capriola, Georgia, serif`;
        const sonY = metniSar(ctx, p.kitapAdi || "Kitap Adı", img.width / 2, img.height - bant * 0.62, img.width * 0.86, img.width * 0.09);
        if (p.yazarAdi) {
          ctx.font = `${Math.round(img.width * 0.036)}px Capriola, Georgia, serif`;
          // DÜZELTİLDİ (18 Ağu 2026): Math.max yazar adını AŞAĞI itiyordu.
      // İki satırlık bir başlıkta y=1035 çıkıyor, tuval 1024 — yazar adı
      // kâğıdın dışında kalıyor ve hiç görünmüyordu. Üç satırda başlık da
      // kayboluyordu. Sessizdi: hata yok, uyarı yok, önizlemede kapak
      // "bitmiş" görünüyordu. Math.min ile yazar adı her zaman içeride.
      ctx.fillText(p.yazarAdi, img.width / 2,
        Math.min(sonY + img.width * 0.07, img.height - img.height * 0.06));
        }
        resolve(canvas.toDataURL("image/jpeg", 0.94).split(",")[1]);
      };
      img.src = "data:image/png;base64," + hamB64;
    });
  };

  const arkaKapakMetniBindir = async (hamB64, p) => {
    await fontHazirla(32, "Capriola");
    const yazi = (p.kapakArkasiYazisi || "").trim();
    return new Promise((resolve, reject) => {
      const img = new Image();
      // EKLENDİ (18 Ağu 2026): onerror YOKTU — bozuk ya da ölü bir
      // adres gelirse promise HİÇ sonuçlanmıyor, "Uygulanıyor..."
      // sonsuza kadar dönüyordu. "Tüm kitaba uygula" ilk bozuk
      // sayfada tamamen donuyordu.
      const zamanAsimi = setTimeout(() => reject(new Error("Görsel 20 saniyede yüklenemedi")), 20000);
      img.onerror = () => { clearTimeout(zamanAsimi); reject(new Error("Görsel yüklenemedi (bozuk ya da ölü adres)")); };
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width; canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const kutuY = img.height * 0.32, kutuH = img.height * 0.36;
        ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillRect(img.width * 0.08, kutuY, img.width * 0.84, kutuH);
        ctx.fillStyle = "#18181a"; ctx.textAlign = "left";
        ctx.font = `${Math.round(img.width * 0.032)}px Capriola, Georgia, serif`;
        metniSar(ctx, yazi, img.width * 0.12, kutuY + img.width * 0.06, img.width * 0.76, img.width * 0.045);
        resolve(canvas.toDataURL("image/jpeg", 0.94).split(",")[1]);
      };
      img.src = "data:image/png;base64," + hamB64;
    });
  };

  const duzZeminOlustur = (w, h) => {
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d"); ctx.fillStyle = "#F5F0E4"; ctx.fillRect(0, 0, w, h);
    return canvas.toDataURL("image/png").split(",")[1];
  };

  // DÜZELTİLDİ (16 Ağu 2026, Bedirhan'ın bildirdiği kritik kalite sorunu:
  // "karakter devamlılığı yok, stil devamlılığı yok"): önceden SADECE
  // karakter referans görselleri gönderiliyordu, onaylanan stilin KENDİ
  // örnek görseli hiç referans olarak gitmiyordu — sadece metin tanımına
  // (stilTanimi) güveniliyordu, ki bu tek başına yeterli görsel tutarlılık
  // sağlamıyor. Artık onaylanan stil adayının görseli, listenin EN BAŞINA
  // (en güçlü referans) ekleniyor.
  // DEĞİŞTİRİLDİ (18 Ağu 2026 — zebra projesinin gerçek verisiyle):
  //
  // Her sayfaya TÜM karakterlerin referansı gidiyordu. Sahnede sadece anne
  // zebra varken aslanın, adamın, köpeklerin görselleri de gönderiliyordu.
  // Model gönderilen her referansı "bunu kullan" sinyali sayar — istenmeyen
  // karakter sahneye sızar, ayrıca her referans girdi-görsel ücreti ve süre
  // ekler (ölçüm: 3840x1920 referanssız 43.8 sn; Vercel sınırı 60 sn).
  //
  // Artık sahnedekiler listesi varsa yalnız o karakterler gönderiliyor.
  // Liste yoksa (eski projeler) eski davranış sürüyor — sessizce bozmamak için.
  const referansHavuzuTopla = (hedefId, sahnedekiler) => {
    const p = projeOku(hedefId);
    const liste = [];
    const onayliStil = (p.stilAdaylari || []).find((a) => a.etiket === p.onaylananStilEtiket);
    if (onayliStil?.gorselUrl) liste.push(onayliStil.gorselUrl);
    // Ölçek tablosu: tüm karakterlerin doğru göreli boyutta durduğu tek kare.
    // Varsa HER sahneye gider — "aslan bazen küçük bazen büyük" sorununun
    // doğrudan karşılığı.
    if (p.olcekTablosuUrl) liste.push(p.olcekTablosuUrl);

    const istenen = Array.isArray(sahnedekiler) && sahnedekiler.length
      ? new Set(sahnedekiler.map((a) => String(a).trim().toLowerCase()))
      : null;

    (p.karakterler || []).forEach((k) => {
      if (istenen && !istenen.has((k.ad || "").trim().toLowerCase())) return;
      if (k.gorselUrl) liste.push(k.gorselUrl);
      (k.ekPozlar || []).forEach((e) => { if (e.gorselUrl) liste.push(e.gorselUrl); });
    });
    return liste;
  };

  // ============================================================
  // PROMPT MOTORU (18 Ağu 2026)
  //
  // Zebra projesinin verisi üç yapısal kusuru kanıtladı:
  //  1. Karakter tanımları prompt'a HİÇ gitmiyordu. gorselIste'ye geçilen
  //     "karakterTanimi" alanı aslında STİL tanımını taşıyor; karakterlerin
  //     kendi tarifi hiçbir yerden prompt'a girmiyordu.
  //  2. Prompt Türkçeydi. Görsel modelleri ağırlıklı İngilizce başlıklarla
  //     eğitiliyor; Türkçe sadakati düşürüyor.
  //  3. Tek yasak "yazı olmasın"dı. Anatomi, tekrar, birleşme üzerine hiçbir
  //     kısıt yoktu — "yeni doğmak üzere olan yavru" ifadesi bu yüzden iki
  //     gövdeli zebraya dönüştü.
  // ============================================================

  // EKLENDİ (18 Ağu 2026, denetim maddesi 196/197): karakter ve stil
  // referansları 1024 SABİT kodluydu. Bu görseller basılmıyor ama BASILAN
  // sayfanın detayını belirliyorlar — 1024'lük bir referanstan zebra çizgisi
  // ya da kumaş dokusu okunmuyor, model uyduruyordu. En az 2048.
  const referansBoyutu = (p) => {
    const m = String(p?.boyut || "").match(/^(\d+)x(\d+)$/);
    if (!m) return "2048x2048";
    const g = Number(m[1]), y = Number(m[2]);
    return (g >= 2048 || y >= 2048) ? `${g}x${y}` : "2048x2048";
  };

  const YASAKLAR_TEMEL = [
    "No text, letters, numbers, signatures, watermarks, borders or frames anywhere in the image.",
    "No extra limbs. No duplicated bodies. No second head or second neck on any creature.",
    "No two creatures fused, merged or growing out of each other.",
    "Every animal has the correct, countable number of legs, clearly separated.",
    "The same character must never appear twice in the same image.",
    "No deformed faces, no misaligned eyes, no melted anatomy.",
  ];

  // Sahne risk etiketlerine göre EK kısıtlar. Her yaşanan hata buraya bir
  // satır ekler ve bir daha tekrarlanmaz.
  const RISK_KURALLARI = {
    dogum: "If a newborn animal appears, it is a SEPARATE and COMPLETE body lying beside the mother — never emerging from her, never merged with her. The mother has exactly one body, one head, one neck, four legs.",
    kalabalik: "Background animals must have correct anatomy; no fused, overlapping or half-formed bodies in the herd.",
    hareket: "Legs stay countable and separate during motion; motion blur must not multiply or smear limbs.",
    yansima: "Any reflection is single and consistent with the subject; it must not read as a second character.",
    iki_karakter_ayni_tur: "The two animals of the same species differ clearly in size and are clearly separated in space; they must not merge or overlap ambiguously.",
    insan_hayvan: "Human hands and the animal body stay anatomically correct where they touch; no fused or missing fingers or limbs.",
  };

  const karakterSatiri = (k) => {
    const parcalar = [];
    const tanim = (k.tanimEn || k.aciklama || "").trim();
    parcalar.push(k.ad + ": " + (tanim || "(no description provided — appearance will drift between pages)"));
    if (k.olcekCipasi) parcalar.push("Size: " + k.olcekCipasi + ".");
    if (k.ayirtEdiciIsaret) parcalar.push("Identifying mark that must be visible: " + k.ayirtEdiciIsaret + ".");
    if (k.yasEvresi) parcalar.push("Age stage: " + k.yasEvresi + ".");
    if (k.yasakListesi && k.yasakListesi.length) parcalar.push("Must not: " + k.yasakListesi.join("; ") + ".");
    return "- " + parcalar.join(" ");
  };

  // Sayfa çifti için tam prompt. İngilizce sahne varsa o kullanılır; yoksa
  // Türkçe sahneye düşülür — ve bu, arayüzde AÇIKÇA söylenir (sessiz kalite
  // kaybı olmasın).
  const spreadPromptKur = (p, s) => {
    const bolumler = [];
    bolumler.push("STYLE (apply to the whole illustration):\n" + (p.stilTanimi || ""));

    const sahneMetni = (s.sahneEn || "").trim() || (s.sahne || "").trim();
    const sahneSatirlari = [sahneMetni];
    if (s.solTaraf) sahneSatirlari.push("Left half of the spread: " + s.solTaraf);
    if (s.sagTaraf) sahneSatirlari.push("Right half of the spread: " + s.sagTaraf);
    const teknik = [s.plan, s.kamera, s.zaman && ("time: " + s.zaman), s.isik && ("light: " + s.isik), s.duygu && ("mood: " + s.duygu)]
      .filter(Boolean).join(", ");
    if (teknik) sahneSatirlari.push(teknik.charAt(0).toUpperCase() + teknik.slice(1) + ".");
    bolumler.push("SCENE (one single moment in time):\n" + sahneSatirlari.join("\n"));

    const istenen = Array.isArray(s.sahnedekiler) && s.sahnedekiler.length
      ? new Set(s.sahnedekiler.map((a) => String(a).trim().toLowerCase()))
      : null;
    const sahneKarakterleri = (p.karakterler || []).filter((k) =>
      istenen ? istenen.has((k.ad || "").trim().toLowerCase()) : false);
    if (sahneKarakterleri.length) {
      bolumler.push("CHARACTERS IN THIS SCENE (keep each one identical to this description on every page):\n" +
        sahneKarakterleri.map(karakterSatiri).join("\n"));
    }

    bolumler.push("COMPOSITION:\n" +
      "This is ONE single uninterrupted double-page spread. It will be cut exactly down the middle and printed as the left and right page of a book; each page is SQUARE, so the composition is a wide 2:1 field. " +
      "The horizon, ground, sky, light direction and colour transitions continue seamlessly from left to right — one wide landscape, NOT two scenes placed side by side. " +
      "Do not place the main character's face, eyes or any critical story detail at the exact centre (the gutter); the middle is a calm part of the landscape. " +
      "Each half must also work as a balanced square composition on its own.");

    if (!(s.solMetinsiz && s.sagMetinsiz)) {
      bolumler.push("TEXT AREA:\n" +
        "Leave the bottom 28% of the image, across BOTH halves, calm and low in detail — flat ground, soft grass, shallow water, shaded earth or misty foreground. Book text will be placed there afterwards. " +
        "Do not put faces, eyes, sharp contrast, dense pattern or critical story detail in that band. The band must not look like an empty strip or a crop; it should read as a natural, soft continuation of the landscape.");
    }

    const riskler = Array.isArray(s.riskler) ? s.riskler : [];
    const ekKurallar = riskler.map((r) => RISK_KURALLARI[r]).filter(Boolean);
    // DÜZELTİLDİ (test-prompt-motoru.js yakaladı): "listede olmayan karakter
    // olmasın" yasağı, karakter bölümü YOKKEN var olmayan bir bölüme atıf
    // yapıyordu. Artık yalnız o bölüm varsa ekleniyor.
    const kapsamYasagi = sahneKarakterleri.length
      ? ["No creature or person that is not listed in CHARACTERS IN THIS SCENE."]
      : [];
    bolumler.push("MUST NOT APPEAR:\n" +
      [...YASAKLAR_TEMEL, ...kapsamYasagi, ...ekKurallar].map((y) => "- " + y).join("\n"));

    return bolumler.join("\n\n");
  };

  // ---- Güvenilirlik katmanı: maliyet tahmini + yeniden deneme ----
  const FIYAT_TABLOSU = {
    "gpt-image-2": { kare: { low: .006, medium: .053, high: .211 }, diger: { low: .005, medium: .041, high: .165 } },
    "gpt-image-1.5": { kare: { low: .009, medium: .034, high: .133 }, diger: { low: .013, medium: .05, high: .20 } },
    "gpt-image-1-mini": { kare: { low: .005, medium: .02, high: .052 }, diger: { low: .005, medium: .025, high: .06 } },
  };
  // DÜZELTİLDİ (16 Ağu 2026): çarpan TEK BİR BOYUTA sabitlenmişti —
  //   if (boyut === "1536x1024") fiyat *= 1.3;
  // Baskı çözünürlüğüne (3840x1920) geçilince bu koşul hiç tutmadı ve 4.7
  // katlık piksel artışı fiyata YANSIMADI. Panel "tüm kitap ~7 ₺" gibi
  // gerçeğin çok altında bir rakam gösteriyordu.
  //
  // Görsel çıktısı token üzerinden faturalanır, token sayısı da piksel
  // sayısıyla artar. Bu yüzden fiyat artık megapiksel oranıyla ölçekleniyor.
  // Referans boyut 1536x1024 (1.57 MP) — fiyat tablosundaki değerler bu
  // ölçek civarı için yayımlanmış.
  const REFERANS_MP = (1536 * 1024) / 1e6;
  const boyutMP = (boyut) => {
    const m = String(boyut || "").match(/^(\d+)x(\d+)$/);
    return m ? (Number(m[1]) * Number(m[2])) / 1e6 : REFERANS_MP;
  };
  const maliyetTahminiEkle = (model, boyut, kalite, referansliMi) => {
    const tablo = FIYAT_TABLOSU[model] || FIYAT_TABLOSU["gpt-image-2"];
    const kareMi = boyutMP(boyut) > 0 && (() => {
      const m = String(boyut || "").match(/^(\d+)x(\d+)$/);
      return m ? m[1] === m[2] : false;
    })();
    const grup = kareMi ? tablo.kare : tablo.diger;
    let fiyat = grup[kalite] ?? grup.medium;
    fiyat *= boyutMP(boyut) / REFERANS_MP;   // piksel sayısıyla ölçekle
    if (referansliMi) fiyat *= 1.15;
    setToplamMaliyet((t) => t + fiyat);
  };
  const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

  // gorsel-uret ucunu, hata durumunda (429'da daha uzun bekleyerek) otomatik
  // yeniden deneyerek çağırır. Tüm sahne üretimleri (kapaklar, karakterler,
  // sayfa çiftleri, ek pozlar) bu ortak fonksiyonu kullanır.
  const gorselIsteYenidenDeneyerek = async (govde, durumSetter) => {
    const tekrar = 2;
    let sonHata;
    for (let deneme = 0; deneme <= tekrar; deneme++) {
      try {
        const r = await authFetch("/api/admin/kitap-studyo/gorsel-uret", {
          method: "POST",
          // EKLENDİ (17 Ağu 2026): her üretim artık projeye ve amaca bağlı
          // olarak kaydediliyor — "hangi kitap kaç kredi yaktı" ölçülebilsin.
          body: JSON.stringify({ ...govde, projeId: govde.projeId ?? seciliId, amac: govde.amac || "uretim" }),
        });
        const d = await r.json();
        if (!d.ok) { const h = new Error(d.error || "Görsel üretilemedi."); h.durumKodu = r.status; throw h; }
        // ÖLÇÜM VARSA TAHMİN KULLANILMAZ (17 Ağu 2026). Sunucu OpenAI'nin
        // döndürdüğü gerçek token sayısını ve fiyat ayarıyla hesaplanmış
        // tutarı gönderiyorsa, panelin kendi fiyat tablosuna hiç bakılmaz.
        if (d.olcum?.maliyetUsd != null) {
          setOlculenMaliyet((t) => t + d.olcum.maliyetUsd);
          setOlculenSayi((n) => n + 1);
          setSonOlcum(d.olcum);
        } else {
          maliyetTahminiEkle(govde.model, govde.boyut, govde.kalite, !!(govde.referansGorseller && govde.referansGorseller.length));
          if (d.olcum) setSonOlcum(d.olcum);
        }
        return d.gorselUrl;
      } catch (err) {
        sonHata = err;
        if (deneme < tekrar) {
          const bekleSure = err.durumKodu === 429 ? 12000 : 3000 * (deneme + 1);
          if (durumSetter) durumSetter(`Hata, ${Math.round(bekleSure / 1000)} sn sonra tekrar denenecek…`);
          await bekle(bekleSure);
        }
      }
    }
    throw sonHata;
  };

  // ── Bölge düzeltme köprüsü (19 Ağu 2026) ────────────────────────────────
  // Bileşen yalnız "şu referansla şu sahneyi üret, base64 ver" biliyor;
  // hangi alana yazılacağını burada kuruyoruz.
  const duzeltmeUret = async ({ sahne, referanslar }) => {
    const p = projeOku(seciliId);
    const url = await gorselIsteYenidenDeneyerek({
      karakterTanimi: p.stilTanimi, sahne, model: p.model, kalite: p.kalite, boyut: p.boyut,
      referansGorseller: referanslar, amac: "bolge-duzeltme",
    });
    return await urlDenB64Al(url);
  };

  // Düzeltilmiş görseli yükler ve verilen alana yazar. Ham kopyaya
  // DOKUNULMAZ: yazı yeniden dizilmek istenirse ham hâlâ elimizde olmalı.
  const duzeltmeyiUygula = async (b64, alanYaz, ad) => {
    try {
      const yeniUrl = await gorselYukle(b64, ad || "duzeltme");
      const p = projeOku(seciliId);
      await projeGuncelle(seciliId, alanYaz(p, yeniUrl));
      bildir("Bölge düzeltildi ve kaydedildi.", "basari");
    } catch (e) {
      setHata("Düzeltme kaydedilemedi: " + e.message);
      bildir("Düzeltme kaydedilemedi: " + e.message, "hata");
    }
  };

  // Bir sayfa görselini düzeltme kutusunda açar.
  const bolgeDuzeltAc = (url, baslik, alanYaz, ad) =>
    setDuzeltmeHedefi({ url, baslik, uygula: (b64) => duzeltmeyiUygula(b64, alanYaz, ad) });

  // ── Karakter kütüphanesi (19 Ağu 2026) ──────────────────────────────────
  // Aynı kahramanı her kitapta yeniden üretmek hem para hem tutarlılık
  // kaybıydı: ikinci kitaptaki "Nazlı" birincisine benzemiyordu. Kütüphaneden
  // aktarılan karakter AYNI referans görselini taşır — yeni üretim yok,
  // dolayısıyla yeni ücret de yok ve görünüm birebir aynı kalır.
  const kutuphaneyiYukle = async (arama) => {
    setKutuphaneCalisiyor(true);
    try {
      const r = await authFetch(`/api/admin/kitap-studyo/karakter-kutuphanesi${arama ? `?arama=${encodeURIComponent(arama)}` : ""}`);
      const d = await r.json();
      if (d.ok) setKutuphane(d.karakterler);
      else bildir(d.error || "Kütüphane okunamadı.", "hata");
    } catch { bildir("Sunucuya ulaşılamadı — kütüphane açılamadı.", "hata"); }
    finally { setKutuphaneCalisiyor(false); }
  };

  const kutuphaneyeKaydet = async (idx) => {
    const p = projeOku(seciliId);
    const k = (p.karakterler || [])[idx];
    if (!k) return;
    if (!k.gorselUrl && !await onayla({
      baslik: "Referanssız karakter kaydedilsin mi?",
      onayEtiketi: "Yine de kaydet",
      mesaj: `"${k.ad}" için referans görseli yok. Kütüphanenin asıl faydası referansı ` +
        `taşımak; referanssız kayıt yalnız tanımı saklar ve başka kitapta yine sıfırdan üretilir.`,
    })) return;
    setKutuphaneCalisiyor(true);
    try {
      const r = await authFetch("/api/admin/kitap-studyo/karakter-kutuphanesi", {
        method: "POST",
        body: JSON.stringify({
          ad: k.ad, aciklama: k.aciklama, tanimEn: k.tanimEn, olcekCipasi: k.olcekCipasi,
          gorselUrl: k.gorselUrl, ekPozlar: k.ekPozlar || [], kaynakProjeId: seciliId,
        }),
      });
      const d = await r.json();
      if (d.ok) bildir(d.guncellendi ? `"${k.ad}" kütüphanede güncellendi.` : `"${k.ad}" kütüphaneye eklendi.`, "basari");
      else bildir(d.error || "Kaydedilemedi.", "hata");
    } catch { bildir("Sunucuya ulaşılamadı — kütüphaneye kaydedilemedi.", "hata"); }
    finally { setKutuphaneCalisiyor(false); }
  };

  const kutuphanedenAktar = async (kayit) => {
    const p = projeOku(seciliId);
    const mevcut = (p.karakterler || []);
    if (mevcut.some((k) => (k.ad || "").toLocaleLowerCase("tr") === (kayit.ad || "").toLocaleLowerCase("tr"))) {
      bildir(`"${kayit.ad}" bu projede zaten var.`, "uyari");
      return;
    }
    // KOPYALAMA, bağlantı değil: kütüphane sonradan değişse bile bu kitabın
    // karakteri değişmemeli.
    const yeni = {
      ad: kayit.ad, aciklama: kayit.aciklama || "", tanimEn: kayit.tanim_en || "",
      olcekCipasi: kayit.olcek_cipasi || "", gorselUrl: kayit.gorsel_url || undefined,
      ekPozlar: Array.isArray(kayit.ek_pozlar) ? kayit.ek_pozlar : [],
      kutuphaneden: kayit.id,
    };
    const ok = await projeGuncelle(seciliId, { ...p, karakterler: [...mevcut, yeni] });
    if (ok) {
      bildir(`"${kayit.ad}" projeye aktarıldı${kayit.gorsel_url ? " — referans görseli birlikte geldi, yeni üretim gerekmiyor." : "."}`, "basari");
      authFetch(`/api/admin/kitap-studyo/karakter-kutuphanesi/${kayit.id}/kullanildi`, { method: "POST" }).catch(() => {});
      setKutuphaneAcik(false);
    }
  };

  const kutuphanedenSil = async (kayit) => {
    if (!await onayla({
      baslik: "Kütüphaneden çıkarılsın mı?",
      tehlike: true,
      onayEtiketi: "Kütüphaneden çıkar",
      mesaj: `"${kayit.ad}" kütüphaneden silinecek.\n\n` +
        `Bu karakteri KULLANAN KİTAPLAR ETKİLENMEZ — aktarım bir kopyalamadır. ` +
        `Görsel dosyası da depoda kalır.`,
    })) return;
    try {
      const r = await authFetch(`/api/admin/kitap-studyo/karakter-kutuphanesi/${kayit.id}`, { method: "DELETE" });
      const d = await r.json();
      if (d.ok) { bildir("Kütüphaneden çıkarıldı.", "basari"); kutuphaneyiYukle(kutuphaneArama); }
      else bildir(d.error || "Silinemedi.", "hata");
    } catch { bildir("Sunucuya ulaşılamadı.", "hata"); }
  };

  const onKapakUret = async (hedefId) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    if ((onKapakUretiliyorMu && hedefId === seciliId) || !p.onKapakSahne?.trim()) { if (!p.onKapakSahne?.trim() && hedefId === seciliId) setHata("Önce kapak görselinin ne göstermesi gerektiğini yaz."); return; }
    if (hedefId === seciliId) { setOnKapakUretiliyorMu(true); setHata(""); }
    try {
      const hamUrl = await gorselIsteYenidenDeneyerek({ karakterTanimi: p.stilTanimi, sahne: p.onKapakSahne, model: p.model, kalite: p.kalite, boyut: p.boyut, referansGorseller: referansHavuzuTopla(hedefId) });
      const hamB64 = await urlDenB64Al(hamUrl);
      const finalB64 = await onKapakMetniBindir(hamB64, p);
      const finalUrl = await gorselYukle(finalB64, "on-kapak");
      const guncelMeta = { ...p, onKapakHamUrl: hamUrl, onKapakGorselUrl: finalUrl };
      await projeGuncelle(hedefId, guncelMeta);
    } catch (err) { if (hedefId === seciliId) setHata("Hata: " + err.message); }
    finally { if (hedefId === seciliId) setOnKapakUretiliyorMu(false); }
  };

  const onKapakYaziYenidenYerlestir = async () => {
    if (!seciliProje.onKapakHamUrl) { setHata("Önce kapağı üret."); return; }
    setOnKapakUretiliyorMu(true); setHata("");
    try {
      const hamB64 = await urlDenB64Al(seciliProje.onKapakHamUrl);
      const finalB64 = await onKapakMetniBindir(hamB64, seciliProje);
      const finalUrl = await gorselYukle(finalB64, "on-kapak");
      const guncelMeta = { ...seciliProje, onKapakGorselUrl: finalUrl };
      await projeGuncelle(seciliId, guncelMeta);
    } catch (err) { setHata("Hata: " + err.message); }
    finally { setOnKapakUretiliyorMu(false); }
  };

  const arkaKapakUret = async (hedefId) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    if (arkaKapakUretiliyorMu && hedefId === seciliId) return;
    if (hedefId === seciliId) { setArkaKapakUretiliyorMu(true); setHata(""); }
    try {
      const [w, h] = (p.boyut || "1024x1536").split("x").map(Number);
      let hamB64, hamUrl;
      if (p.arkaKapakSahne?.trim()) {
        hamUrl = await gorselIsteYenidenDeneyerek({ karakterTanimi: p.stilTanimi, sahne: p.arkaKapakSahne, model: p.model, kalite: p.kalite, boyut: p.boyut, referansGorseller: referansHavuzuTopla(hedefId) });
        hamB64 = await urlDenB64Al(hamUrl);
      } else {
        hamB64 = duzZeminOlustur(w, h);
        hamUrl = await gorselYukle(hamB64, "arka-kapak-ham");
      }
      const finalB64 = await arkaKapakMetniBindir(hamB64, p);
      const finalUrl = await gorselYukle(finalB64, "arka-kapak");
      const guncelMeta = { ...p, arkaKapakHamUrl: hamUrl, arkaKapakGorselUrl: finalUrl };
      await projeGuncelle(hedefId, guncelMeta);
    } catch (err) { if (hedefId === seciliId) setHata("Hata: " + err.message); }
    finally { if (hedefId === seciliId) setArkaKapakUretiliyorMu(false); }
  };

  const arkaKapakYaziYenidenYerlestir = async () => {
    if (!seciliProje.arkaKapakHamUrl) { setHata("Önce arka kapağı üret."); return; }
    setArkaKapakUretiliyorMu(true); setHata("");
    try {
      const hamB64 = await urlDenB64Al(seciliProje.arkaKapakHamUrl);
      const finalB64 = await arkaKapakMetniBindir(hamB64, seciliProje);
      const finalUrl = await gorselYukle(finalB64, "arka-kapak");
      const guncelMeta = { ...seciliProje, arkaKapakGorselUrl: finalUrl };
      await projeGuncelle(seciliId, guncelMeta);
    } catch (err) { setHata("Hata: " + err.message); }
    finally { setArkaKapakUretiliyorMu(false); }
  };

  // ================= EKLENDİ (14 Ağu 2026): ③ Sahneler — 3. parça: sayfa
  // çiftleri + görsel üretimi (sahne metni/numarası bindirme dahil) =================
  // Bir sayfa çifti kartı ekler/günceller.
  const spreadEkle = () => {
    const guncelMeta = { ...seciliProje, spreadler: [...(seciliProje.spreadler || []), { sahne: "", solMetin: "", sagMetin: "", solMetinsiz: false, sagMetinsiz: false, solGorselUrl: null, sagGorselUrl: null }] };
    setSeciliProje(guncelMeta);
    metaKaydet(guncelMeta);
  };
  // DÜZELTİLDİ (18 Ağu 2026): sayfa çifti silme, arkasındaki görsellerle
  // birlikte 409 tetikliyordu; kullanıcı silinmiş sanıyor, sunucu reddediyordu.
  // Artık ne silineceği ÖNCE söyleniyor, onay alınınca da sunucuya onaylı
  // gidiyor — ekran ile sunucu ayrışmıyor.
  const spreadSil = async (idx) => {
    const s0 = seciliProje.spreadler[idx];
    const { solSayfa, sagSayfa } = spreadNumaralariGetir(idx);
    const gorselSayisi = ["solGorselUrl", "sagGorselUrl", "solHamUrl", "sagHamUrl"].filter((a) => s0?.[a]).length;
    if (!await onayla({
      baslik: `Sayfa ${solSayfa}–${sagSayfa} silinsin mi?`,
      tehlike: true,
      onayEtiketi: "Sayfayı sil",
      mesaj:
        (gorselSayisi ? `Üretilmiş ${gorselSayisi} görsel de silinecek (parası ödenmişti).\n\n` : "") +
        `Yanlışlıkla sildiysen soldaki "Sürüm Geçmişi" bölümünden geri alabilirsin.`,
    })) return;
    const guncelMeta = { ...seciliProje, spreadler: seciliProje.spreadler.filter((_, i) => i !== idx) };
    await projeGuncelle(seciliId, guncelMeta, true);
  };

  // EKLENDİ (18 Ağu 2026, "görsel hatalı ama sayfanın görselini sil
  // diyemiyorum"): sahneyi ve metni KORUYARAK yalnızca görselleri siler.
  // Sayfa yerinde kalır, "Bu Sayfa Çiftini Üret" ile yeniden çizdirilir.
  const spreadGorselleriniSil = async (idx) => {
    const { solSayfa, sagSayfa } = spreadNumaralariGetir(idx);
    if (!await onayla({
      baslik: `Sayfa ${solSayfa}–${sagSayfa} görselleri silinsin mi?`,
      tehlike: true,
      onayEtiketi: "Görselleri sil",
      mesaj:
        `Sahne tarifi ve metin KALIR — sadece çizimler silinir, sonra yeniden üretebilirsin.\n\n` +
        `Silinen dosyalar depoda durmaya devam eder; "Depodan seç" ile geri bağlanabilir.`,
    })) return;
    const yeniSpreadler = seciliProje.spreadler.map((sp, i) => i === idx
      ? { ...sp, solGorselUrl: undefined, sagGorselUrl: undefined, solHamUrl: undefined, sagHamUrl: undefined, yaziBasildi: false }
      : sp);
    await projeGuncelle(seciliId, { ...seciliProje, spreadler: yeniSpreadler }, true);
  };
  // DÜZELTİLDİ (18 Ağu 2026 — SESSİZ VERİ KAYBI): bu fonksiyon yalnız ekran
  // state'ini güncelliyor, bellek kopyasına (aktifUretimVerisiRef)
  // dokunmuyordu. projeOku() ise ÖNCE ref'e bakıyor. Kullanıcı metni
  // düzeltip alandan çıkmadan arka plan üretimi kaydederse, ref'teki eski
  // kopya sunucuya yazılıyor ve yazılan metin yok oluyordu.
  // EKLENDİ (18 Ağu 2026, madde 12): sayfa çiftlerini yeniden sıralamanın
  // hiçbir yolu yoktu. Bir sahneyi öne almak için silip yeniden eklemek ve
  // tüm metinleri elle taşımak gerekiyordu.
  const spreadTasi = async (idx, yon) => {
    const liste = [...(seciliProje.spreadler || [])];
    const hedef = idx + yon;
    if (hedef < 0 || hedef >= liste.length) return;
    [liste[idx], liste[hedef]] = [liste[hedef], liste[idx]];
    const meta = { ...seciliProje, spreadler: liste };
    setSeciliProje(meta);
    if (seciliId) aktifUretimVerisiRef.current[seciliId] = meta;
    // Sıra değişikliği görsel SİLMEZ, sadece yer değiştirir — onay bayrağı
    // gerekmez, 409 koruması da tetiklenmez.
    await projeGuncelle(seciliId, meta);
  };

  const spreadAlanGuncelle = (idx, alan, deger) => {
    const yeniSpreadler = seciliProje.spreadler.map((s, i) => i === idx ? { ...s, [alan]: deger } : s);
    const guncelMeta = { ...seciliProje, spreadler: yeniSpreadler };
    setSeciliProje(guncelMeta);
    if (seciliId) aktifUretimVerisiRef.current[seciliId] = guncelMeta;
    return guncelMeta;
  };
  const spreadNumaralariGetir = (idx) => { const sol = 2 + idx * 2; return { solSayfa: sol, sagSayfa: sol + 1 }; };

  // Geniş (1536x1024) sayfa çifti görselini tarayıcıda ortadan ikiye böler.
  const gorseliIkiyeBol = (b64Genis) => new Promise((resolve, reject) => {
    const img = new Image();
    // EKLENDİ (18 Ağu 2026): onerror YOKTU — bozuk ya da ölü bir
    // adres gelirse promise HİÇ sonuçlanmıyor, "Uygulanıyor..."
    // sonsuza kadar dönüyordu. "Tüm kitaba uygula" ilk bozuk
    // sayfada tamamen donuyordu.
    const zamanAsimi = setTimeout(() => reject(new Error("Görsel 20 saniyede yüklenemedi")), 20000);
    img.onerror = () => { clearTimeout(zamanAsimi); reject(new Error("Görsel yüklenemedi (bozuk ya da ölü adres)")); };
    img.onload = () => {
      const yarim = img.width / 2;
      const sol = document.createElement("canvas"); sol.width = yarim; sol.height = img.height;
      sol.getContext("2d").drawImage(img, 0, 0, yarim, img.height, 0, 0, yarim, img.height);
      const sag = document.createElement("canvas"); sag.width = yarim; sag.height = img.height;
      sag.getContext("2d").drawImage(img, yarim, 0, yarim, img.height, 0, 0, yarim, img.height);
      resolve({ sol: sol.toDataURL("image/png").split(",")[1], sag: sag.toDataURL("image/png").split(",")[1] });
    };
    img.src = "data:image/png;base64," + b64Genis;
  });

  // Metni verilen genişlikte satırlara böler — ÇİZMEDEN, sadece ölçer.
  // (metniSar hem ölçüp hem çizdiği için otomatik punto ayarında kullanılamıyor.)
  const metniSatirlaraBol = (ctx, metin, maxGenislik) => {
    const satirlar = []; let satir = "";
    for (const kelime of (metin || "").trim().split(/\s+/)) {
      const test = satir ? satir + " " + kelime : kelime;
      if (ctx.measureText(test).width > maxGenislik && satir) { satirlar.push(satir); satir = kelime; }
      else satir = test;
    }
    if (satir) satirlar.push(satir);
    return satirlar;
  };

  // Bir bölgenin ortalama parlaklığını ölçer (0 = simsiyah, 1 = bembeyaz).
  // Yazının o bölgede açık mı koyu mu olması gerektiğine buna bakarak karar
  // veriyoruz — sabit renk, gökyüzünde okunurken toprakta kayboluyordu.
  const bolgeParlakligi = (ctx, x, y, g, y2) => {
    try {
      const d = ctx.getImageData(Math.max(0, x | 0), Math.max(0, y | 0), Math.max(1, g | 0), Math.max(1, y2 | 0)).data;
      let toplam = 0, adet = 0;
      for (let i = 0; i < d.length; i += 4 * 37) { // her 37. pikseli örnekle — yeterli ve hızlı
        toplam += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; adet++;
      }
      return adet ? toplam / adet : 0.5;
    } catch { return 0.5; }
  };

  // SEÇİLEN DÜZEN — KONSEPT 1: "Tam kanama, yazı resmin üstünde"
  // (16 Ağu 2026, 10 konsept sunuldu, Bedirhan 1'i seçti.)
  //
  // Kural: illüstrasyon iki sayfayı da uçtan uca kaplar, metin AYRI BİR KUTUDA
  // DEĞİL doğrudan resmin üstünde durur, ve resmin bir parçası gibi görünür.
  //
  // Onaylanan mockup'a birebir oturtmak için üç şey:
  //
  //  1. ALT BANT YUMUŞAKÇA KOYULAŞIR — kutu değil, GEÇİŞ. Şeffaftan başlayıp
  //     alta doğru koyulaşan sıcak bir gradyan; kenarı yok, nerede başladığı
  //     görünmüyor, akşam ışığının yere düşen gölgesi gibi okunuyor. Bu,
  //     "yazı kutunun içinde" hissi vermeden okunurluğu GARANTİ altına alır —
  //     prompt modelden sakin alan istese de model her zaman uymayabilir.
  //  2. YAZI RENGİ KİTAP BOYUNCA SABİT (açık krem). Önceki turda zemine göre
  //     açık/koyu seçiliyordu; bu, sayfa sayfa değişen bir tipografi demekti —
  //     bir kitapta tutarsız durur. Gradyan zaten koyu zemini garanti ettiği
  //     için artık her sayfada aynı ton kullanılıyor.
  //  3. GÖLGE, KALIN DIŞ ÇİZGİ DEĞİL. Mockup'taki text-shadow'un canvas
  //     karşılığı (shadowBlur) kullanılıyor — strokeText kalın ve "sticker"
  //     gibi duruyordu.
  //
  // Punto otomatiği korundu: metin sığana kadar küçülür, hiçbir cümle
  // kırpılmaz (ekran görüntülerindeki "...korku ve" hatası buradan geliyordu).
  // ═══════════════════════════════════════════════════════════════
  // METİN KATMANI — düzenlenebilir tipografi
  //
  // YENİDEN YAZILDI (16 Ağu 2026, Bedirhan: "yazı yerlerini rengini vs her
  // şeyini ben yapabilmeliyim, tıpkı Canva gibi" + "bazısının boyutu büyük
  // bazısının küçük"):
  //
  // Punto neden tutarsızdı: her sayfada metin uzunluğuna göre OTOMATİK
  // küçülüyordu. Kırpılmayı önlüyordu ama kitap boyunca punto oynuyordu.
  // Artık otomatik SEÇENEK; kapatılıp sabit punto verilebiliyor ve tek
  // tıkla tüm kitaba uygulanabiliyor.
  //
  // Her değer sayfa genişliğinin YÜZDESİ olarak tutuluyor — böylece aynı
  // ayar hem 1920 px'lik baskı çıktısında hem küçük önizlemede aynı görünür.
  const VARSAYILAN_METIN_STILI = {
    otomatikPunto: true,
    punto: 3.0,        // % — sayfa genişliğine oran
    enKucukPunto: 2.3, // % — otomatik küçülmenin tabanı
    maksSatir: 6,        // üst sınır — asıl kısıt aşağıdaki güvenli alan hesabı
    guvenliAltMm: 12,    // metin bloğunun kesim çizgisine en yakın olabileceği mesafe
    renk: "#fffdf5",
    hiza: "center",    // left | center | right
    x: 50,             // % — metin kutusunun yatay merkezi
    y: 88,             // % — metin bloğunun DİKEY MERKEZİ
    genislik: 84,      // % — satır sarma genişliği
    satirAraligi: 1.42,
    golge: 62,         // 0-100 — harflerin çevresindeki yumuşaklık
    bant: 58,          // 0-100 — alt geçişin yoğunluğu (0 = geçiş yok)
    bantYuksekligi: 30,// % — geçişin başladığı yükseklik
    sayfaNoGoster: true,
  };
  const metinStiliCoz = (s) => ({ ...VARSAYILAN_METIN_STILI, ...(s || {}) });

  // DÜZELTİLDİ (18 Ağu 2026, madde 218): numara alt kenardan 3,06 mm'de
  // duruyordu. Kesim toleransı ±1-1,5 mm; taşma payı eklenince rakam bıçağın
  // altına giriyordu. Güvenli alan resimli kitapta 10-12 mm'dir.
  const SAYFA_NO_SERIDI = 0.045;
  const SAYFA_NO_ALT_MM = 10;

  // Metni verilen stile göre satırlara böler ve kullanılacak puntoyu döndürür.
  // Hem canvas çizimi hem canlı HTML önizlemesi AYNI bu fonksiyonu kullanır —
  // önizleme ile çıktı arasında fark kalmasın diye.
  // YENİDEN YAZILDI (18 Ağu 2026 — denetim maddeleri 214-217):
  //
  // Eski hâlde `maksSatir` SABİT 4'tü ve esneyen tek şey puntoydu. Zebra
  // projesinin gerçek verisinde 34 sayfa metninin 26'sı punto düşmeye
  // zorluyordu, 17'si 4 satıra HİÇ sığmıyordu, en uzunu 573 karakterdi
  // (≈8 satır). Sonuç:
  //   · punto kitap boyunca 17,1 pt ile 12,7 pt arasında geziniyordu (%35)
  //   · 2 sayfada son satırın taban çizgisi TAM kâğıt kenarındaydı
  //   · ekranda görünmüyordu, çünkü önizleme overflow:hidden ile gizliyordu
  //
  // Ayrıca döngüde mantık hatası vardı: metin tabanda da sığmazsa punto
  // taban-1'e düşüyor ama `satirlar` bir önceki puntoda ölçülmüş hâliyle
  // kullanılıyordu — ölçülen punto ile çizilen punto farklı oluyordu.
  //
  // Yeni yaklaşım: sabitlenen PUNTO, esneyen SATIR SAYISI. Kaç satırın
  // güvenli alana sığdığı geometriden hesaplanıyor; sığmıyorsa punto
  // kademe kademe düşüyor. Yine sığmazsa TAŞMA BİLDİRİLİYOR — sessizce
  // kâğıdın dışına yazılmıyor.
  const metinYerlesimiHesapla = (ctx, metin, G, st, Y) => {
    const sayfaY = Y || G;
    const maxG = G * (st.genislik / 100);
    const tavan = Math.round(G * (st.punto / 100));
    const taban = Math.round(G * (st.enKucukPunto / 100));

    // Güvenli alan: metin bloğunun merkezi st.y'de, altına en az guvenliAltMm
    // kalmalı. cm bilinmiyorsa 20 cm varsayılır (PDF de öyle yapıyor).
    const mmBasinaPiksel = sayfaY / 200;
    const guvenliAlt = sayfaY - (st.guvenliAltMm ?? 12) * mmBasinaPiksel;
    const merkezY = sayfaY * (st.y / 100);

    const olc = (px) => {
      ctx.font = `${px}px Capriola, Georgia, serif`;
      return metniSatirlaraBol(ctx, metin, maxG);
    };
    const sigarMi = (px, satirSayisi) => {
      const aralik = px * st.satirAraligi;
      const yukseklik = (satirSayisi - 1) * aralik;
      return merkezY + yukseklik / 2 + px * 0.32 <= guvenliAlt && satirSayisi <= (st.maksSatir ?? 6);
    };

    let punto = tavan;
    let satirlar = olc(punto);
    if (st.otomatikPunto) {
      while (punto > taban && !sigarMi(punto, satirlar.length)) {
        punto -= 1;
        satirlar = olc(punto);
      }
    }
    // Nihai ölçüm ve çizim AYNI punto ile yapılıyor — eski hatanın kaynağı buydu.
    ctx.font = `${punto}px Capriola, Georgia, serif`;
    satirlar = metniSatirlaraBol(ctx, metin, maxG);

    const tasti = !sigarMi(punto, satirlar.length);
    const asim = tasti
      ? Math.round(((merkezY + ((satirlar.length - 1) * punto * st.satirAraligi) / 2 + punto * 0.32) - guvenliAlt) / mmBasinaPiksel)
      : 0;

    return { punto, satirlar, satirAraligi: punto * st.satirAraligi, tasti, asimMm: asim };
  };

  const sayfaMetniBindir = async (hamB64, metin, sayfaNo, stilGirdi, taraf = "") => {
    await fontHazirla(28, "Capriola");
    const st = metinStiliCoz(stilGirdi);
    // Taşma, çizim sırasında tespit edilip DIŞARI bildiriliyor. Eskiden
    // sessizce kâğıdın dışına yazılıyordu ve önizleme overflow:hidden ile
    // gizlediği için hiç görünmüyordu (madde 214).
    let tasmaBilgisi = null;
    return new Promise((resolve, reject) => {
      const img = new Image();
      // EKLENDİ (18 Ağu 2026): onerror YOKTU — bozuk ya da ölü bir
      // adres gelirse promise HİÇ sonuçlanmıyor, "Uygulanıyor..."
      // sonsuza kadar dönüyordu. "Tüm kitaba uygula" ilk bozuk
      // sayfada tamamen donuyordu.
      const zamanAsimi = setTimeout(() => reject(new Error("Görsel 20 saniyede yüklenemedi")), 20000);
      img.onerror = () => { clearTimeout(zamanAsimi); reject(new Error("Görsel yüklenemedi (bozuk ya da ölü adres)")); };
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width; canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);

        const G = img.width, Y = img.height;
        const numaraSeridi = Y * SAYFA_NO_SERIDI;
        const metniVar = !!(metin && metin.trim());

        // ── Yumuşak alt geçiş (KUTU DEĞİL) — yoğunluğu ayarlanabilir ──
        if (st.bant > 0) {
          const ust = Y * (1 - st.bantYuksekligi / 100);
          const en = st.bant / 100;
          const gr = ctx.createLinearGradient(0, ust, 0, Y);
          gr.addColorStop(0.00, "rgba(26,18,6,0)");
          gr.addColorStop(0.35, `rgba(26,18,6,${(en * 0.24).toFixed(3)})`);
          gr.addColorStop(0.65, `rgba(26,18,6,${(en * 0.62).toFixed(3)})`);
          gr.addColorStop(1.00, `rgba(26,18,6,${en.toFixed(3)})`);
          ctx.fillStyle = gr;
          ctx.fillRect(0, ust, G, Y - ust);
        }

        if (metniVar) {
          const { punto, satirlar, satirAraligi, tasti, asimMm } = metinYerlesimiHesapla(ctx, metin, G, st, Y);
          if (tasti) tasmaBilgisi = { sayfaNo, asimMm, satir: satirlar.length, punto };
          const blok = satirlar.length * satirAraligi;
          // st.y metin bloğunun MERKEZİ — sürükleyerek konumlandırma böyle
          // daha sezgisel oluyor (kutuyu tutup taşıyorsun, üst kenarını değil).
          const merkezY = Y * (st.y / 100);
          const ilkSatirY = merkezY - blok / 2 + satirAraligi * 0.78;
          // EKLENDİ (18 Ağu 2026, madde 220 — İÇ/DIŞ BOŞLUK):
          // Sol ve sağ sayfa AYNI stil nesnesiyle basılıyordu, yani metin
          // ikisinde de tam ortadaydı. Ciltli kitapta iç (cilt) kenar dış
          // kenardan BÜYÜK olmalıdır; tutkallı ciltte ~5 mm cilde gömülür ve
          // metin dipte kıvrılır. Artık sol sayfada metin sola, sağ sayfada
          // sağa kayıyor — yani ikisi de cilt dibinden UZAKLAŞIYOR.
          const ciltKaymasi = (st.ciltPayiMm ?? 5) * (G / 200);
          const x = G * (st.x / 100) + (taraf === "sol" ? -ciltKaymasi : taraf === "sag" ? ciltKaymasi : 0);

          ctx.textAlign = st.hiza;
          ctx.fillStyle = st.renk;
          ctx.shadowColor = `rgba(0,0,0,${(st.golge / 100).toFixed(2)})`;
          ctx.shadowBlur = Math.max(3, punto * 0.42 * (st.golge / 62));
          ctx.shadowOffsetY = Math.max(1, punto * 0.05);
          satirlar.forEach((sr, i) => ctx.fillText(sr, x, ilkSatirY + i * satirAraligi));
          ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        }

        if (sayfaNo && st.sayfaNoGoster) {
          ctx.textAlign = "center";
          ctx.font = `${Math.round(G * 0.019)}px Capriola, Georgia, serif`;
          ctx.fillStyle = "rgba(255,253,245,0.78)";
          ctx.shadowColor = "rgba(0,0,0,0.5)";
          ctx.shadowBlur = Math.max(2, G * 0.005);
          // Güvenli alan: alt kenardan en az SAYFA_NO_ALT_MM (madde 218).
          const noAltPiksel = SAYFA_NO_ALT_MM * (Y / 200);
          ctx.fillText(String(sayfaNo), G / 2, Y - noAltPiksel);
          ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
        }
        // Baskı çıktısı: 0.86 → 0.92. 1920 px'lik sayfada JPEG artefaktı
        // basımda görünür hâle geliyordu.
        if (tasmaBilgisi) {
          setMetinTasmalari((t) => {
            const digerleri = t.filter((x) => x.sayfaNo !== tasmaBilgisi.sayfaNo);
            return [...digerleri, tasmaBilgisi].sort((a, b) => a.sayfaNo - b.sayfaNo);
          });
        } else if (sayfaNo) {
          setMetinTasmalari((t) => t.filter((x) => x.sayfaNo !== sayfaNo));
        }
        resolve(canvas.toDataURL("image/jpeg", 0.92).split(",")[1]);
      };
      img.src = "data:image/png;base64," + hamB64;
    });
  };

  const spreadUret = async (idx, hedefId) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    const s = p.spreadler[idx];
    if (!s.sahne?.trim()) { if (hedefId === seciliId) setHata("Önce bu sayfa çifti için bir sahne yaz."); return; }
    // EKLENDİ (18 Ağu 2026): diğer üretim fonksiyonlarında eşzamanlılık
    // koruması vardı, burada YOKTU. Arka planda "Tümünü Üret" çalışırken bu
    // düğme aktif kalıyor, aynı sayfa iki kez üretilip İKİ KEZ
    // ücretlendiriliyordu.
    const kilitAnahtari = `${hedefId}:${idx}`;
    if (uretimKilidiRef.current.has(kilitAnahtari)) {
      if (hedefId === seciliId) setHata("Bu sayfa çifti zaten üretiliyor.");
      return;
    }
    uretimKilidiRef.current.add(kilitAnahtari);
    if (hedefId === seciliId) { setSpreadUretiliyorIdx(idx); setHata(""); }
    try {
      const { solSayfa, sagSayfa } = spreadNumaralariGetir(idx);

      // DEĞİŞTİRİLDİ (18 Ağu 2026): prompt artık burada elle kurulmuyor,
      // katmanlı motordan (spreadPromptKur) geliyor — stil, sahne, SAHNEDEKİ
      // KARAKTERLERİN künyeleri, kompozisyon, metin alanı ve YASAKLAR.
      // Eski hâlde karakter tanımları prompt'a hiç girmiyordu ve tek yasak
      // "yazı olmasın"dı.
      const spreadSahne = spreadPromptKur(p, s);

      const YAYILIM_BOYUTU = p.yayilimBoyutu || "3840x1920";

      const genisUrl = await gorselIsteYenidenDeneyerek({
        // Stil zaten spreadPromptKur içinde ilk katman — burada tekrar
        // gönderilirse prompt'ta iki kez geçer, ağırlığı bozar.
        karakterTanimi: "", sahne: spreadSahne, model: p.model,
        kalite: p.kalite, boyut: YAYILIM_BOYUTU, referansGorseller: referansHavuzuTopla(hedefId, s.sahnedekiler),
      });
      const genisB64 = await urlDenB64Al(genisUrl);
      const { sol: solHamB64, sag: sagHamB64 } = await gorseliIkiyeBol(genisB64);

      // HAM GÖRSELLER ARTIK SAKLANIYOR (önceden atılıyordu).
      // Sebep: metin görselin İÇİNE basılıyor. Ham kopya olmadan puntoyu,
      // rengi ya da konumu değiştirmek için sahnenin YENİDEN ÜRETİLMESİ
      // gerekiyordu — hem para harcıyor hem de resim değişiyordu. Artık
      // ham kare bir kez üretiliyor, tipografi üstüne istendiği kadar
      // yeniden diziliyor.
      const solHamUrl = await gorselYukle(solHamB64, "ham-sayfa");
      const sagHamUrl = await gorselYukle(sagHamB64, "ham-sayfa");

      // DEĞİŞTİRİLDİ (16 Ağu 2026, Bedirhan: "şu anda görsel yazılı şekilde mi
      // üretiliyor? eğer öyleyse yazılı üretilmesin, yazıyı biz ekleyelim"):
      //
      // Burada üretimin hemen ardından metin canvas ile görselin İÇİNE
      // basılıyordu. Yani her yeni üretim, daha bakılmadan yazılı geliyordu ve
      // yazının yeri/puntosu yanlışsa düzeltmenin tek yolu yeniden üretimdi.
      //
      // Artık üretim TEMİZ GÖRSEL bırakıyor. Metin ayrı bir adım: "Yazı
      // Tasarımını Düzenle" ile konumlandırılıp "Uygula" denince basılıyor.
      // Gösterilen görsel (solGorselUrl) başlangıçta ham görselin kendisidir —
      // fazladan yükleme yapılmıyor, aynı Blob adresi kullanılıyor.
      const guncelP = projeOku(hedefId);
      const yeniSpreadler = guncelP.spreadler.map((sp, i) => i === idx
        ? { ...sp, solHamUrl, sagHamUrl, solGorselUrl: solHamUrl, sagGorselUrl: sagHamUrl, yaziBasildi: false }
        : sp);
      const guncelMeta = { ...guncelP, spreadler: yeniSpreadler };
      await projeGuncelle(hedefId, guncelMeta);
    } catch (err) { uretimHatasiBildir(hedefId, `Sayfa çifti ${idx + 1}`, err); }
    finally {
      uretimKilidiRef.current.delete(`${hedefId}:${idx}`);
      if (hedefId === seciliId) setSpreadUretiliyorIdx(null);
    }
  };

  // Metni YENİDEN DİZ — sahneyi yeniden üretmeden.
  // Ham görseller saklandığı için AI'ya hiç gidilmiyor: para harcanmıyor,
  // resim değişmiyor, saniyeler içinde bitiyor. Stil düzenleyicideki
  // "Uygula" bunu çağırır.
  // ═══════════════════════════════════════════════════════════════
  // METİN STİLİ DÜZENLEYİCİ — canlı önizleme, sürükle-bırak konumlandırma
  //
  // Neden HTML önizleme, canvas değil: her ayar değişikliğinde 1920x1920'lik
  // bir canvas'ı yeniden çizmek ağır ve takılmalı olurdu. Önizleme, ham
  // görselin üstüne konumlanmış bir <div> — anında tepki veriyor. "Uygula"ya
  // basınca AYNI değerlerle canvas'ta baskı çıktısı üretiliyor.
  //
  // Yerleşim hesabı iki tarafta da metinYerlesimiHesapla ile yapılıyor, yani
  // önizlemede gördüğün satır bölünmesi ve punto çıktıdakiyle aynı.


  const spreadMetniYenidenDiz = async (idx, hedefId, stilUstuneYaz) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    const s = p.spreadler[idx];
    if (!s.solHamUrl || !s.sagHamUrl) {
      setHata("Bu sayfa çiftinin ham görseli yok — eski bir üretim. Metni yeniden dizmek için bir kez daha üretilmeli.");
      return false;
    }
    const { solSayfa, sagSayfa } = spreadNumaralariGetir(idx);
    const stil = stilUstuneYaz || s.metinStili || p.metinStili;
    const [solHamB64, sagHamB64] = await Promise.all([urlDenB64Al(s.solHamUrl), urlDenB64Al(s.sagHamUrl)]);
    // taraf: iç/dış boşluk için — sol sayfada metin sola, sağ sayfada sağa
    // kayar, ikisi de cilt dibinden uzaklaşır (madde 220).
    const solFinal = await sayfaMetniBindir(solHamB64, s.solMetinsiz ? "" : s.solMetin, solSayfa, stil, "sol");
    const sagFinal = await sayfaMetniBindir(sagHamB64, s.sagMetinsiz ? "" : s.sagMetin, sagSayfa, stil, "sag");
    const [solUrl, sagUrl] = await Promise.all([gorselYukle(solFinal, "sayfa"), gorselYukle(sagFinal, "sayfa")]);
    const guncelP = projeOku(hedefId);
    const yeniSpreadler = guncelP.spreadler.map((sp, i) => i === idx
      ? { ...sp, solGorselUrl: solUrl, sagGorselUrl: sagUrl, metinStili: stil, yaziBasildi: true } : sp);
    await projeGuncelle(hedefId, { ...guncelP, spreadler: yeniSpreadler });
    return true;
  };

  // Basılı yazıyı KALDIR — ham görsele geri dön. Yeniden üretim yok, AI çağrısı
  // yok; sadece gösterilen görsel ham kopyaya işaret ediyor.
  const spreadYaziyiKaldir = async (idx, hedefId) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    const s = p.spreadler[idx];
    if (!s.solHamUrl) { setHata("Ham görsel yok — bu sayfa çifti bir kez daha üretilmeli."); return false; }
    const yeniSpreadler = p.spreadler.map((sp, i) => i === idx
      ? { ...sp, solGorselUrl: sp.solHamUrl, sagGorselUrl: sp.sagHamUrl, yaziBasildi: false } : sp);
    await projeGuncelle(hedefId, { ...p, spreadler: yeniSpreadler });
    return true;
  };

  const spreadMetniYenidenYerlestir = async (idx) => {
    setSpreadUretiliyorIdx(idx); setHata("");
    try {
      // Ham görseller ayrı saklanmıyor (boyut için) — metin değişince sahneyi
      // yeniden üretmek gerekiyor. Bu, vanilla araçtaki "aynı oturumda"
      // sınırlamasının basitleştirilmiş hali.
      await spreadUret(idx, seciliId);
    } finally { setSpreadUretiliyorIdx(null); }
  };

  // ================= EKLENDİ: 4. parça — "Tümünü Üret" ve "Kalite değişti,
  // yeniden üretime hazırla" =================
  // EKLENDİ (14 Ağu 2026, "projeden çıkınca üretim devam etmeli"): artık
  // seciliProje state'ine bağımlı değil — hedefId'yi (proje numarasını)
  // sabit yakalar, her adımı projeOku/projeGuncelle üzerinden (backend'e
  // doğrudan authFetch ile) yürütür. Kullanıcı Proje Panosuna dönüp başka
  // projeye girse bile bu döngü doğru projeye yazmaya devam eder; ekranda
  // hâlâ bu proje açıksa arayüz de canlı güncellenir.
  const tumunuUret = async (hedefId) => {
    hedefId = hedefId || seciliId;
    if (aktifUretimIlerleme[hedefId]) return; // zaten üretimde
    // DEĞİŞTİRİLDİ (14 Ağu 2026, Balon Uçuşu tasarımı): ilerleme artık
    // {mevcut, toplam} objesi olarak tutuluyor — yüzde ve balon animasyonu
    // hesaplayabilmek için.
    setAktifUretimIlerleme((m) => ({ ...m, [hedefId]: { mevcut: 0, toplam: 1 } }));
    if (hedefId === seciliId) setHata("");
    const beklemeMs = Math.max(0, (parseFloat(beklemeSn) || 0) * 1000);
    try {
      let p = projeOku(hedefId);
      if (!p.kunyeGorselUrl) { await kunyeUret(hedefId); if (beklemeMs) await bekle(beklemeMs); p = projeOku(hedefId); }
      if (p.onKapakSahne?.trim() && !p.onKapakGorselUrl) { await onKapakUret(hedefId); if (beklemeMs) await bekle(beklemeMs); p = projeOku(hedefId); }
      if (!p.arkaKapakGorselUrl) { await arkaKapakUret(hedefId); if (beklemeMs) await bekle(beklemeMs); p = projeOku(hedefId); }
      const toplamSpread = (p.spreadler || []).length;
      // DEĞİŞTİRİLDİ (18 Ağu 2026, maddeler 19/125/128/157):
      //  · İPTAL: döngü her turda iptal bayrağına bakıyor.
      //  · DÜRÜST İLERLEME: eskiden döngü sonunda KOŞULSUZ mevcut=toplam
      //    yazılıyordu. 18 sayfanın 7'si başarısız olsa bile %100 görünüyor,
      //    hangilerinin başarısız olduğu hiçbir yerde yazmıyordu.
      let basarili = 0;
      const basarisiz = [];
      for (let i = 0; i < toplamSpread; i++) {
        if (iptalRef.current) break;
        p = projeOku(hedefId);
        if (p.spreadler[i].solGorselUrl) { basarili++; continue; }
        setAktifUretimIlerleme((m) => ({ ...m, [hedefId]: { mevcut: i, toplam: toplamSpread } }));
        setToplu({ projeId: hedefId, mevcut: i + 1, toplam: toplamSpread, iptalEdiliyor: false });
        await spreadUret(i, hedefId);
        // spreadUret hatayı kendi yakalayıp bildiriyor; buradan sonucu
        // GÖRSELİN gerçekten oluşup oluşmadığına bakarak anlıyoruz.
        const sonra = projeOku(hedefId);
        if (sonra.spreadler[i]?.solGorselUrl) basarili++;
        else basarisiz.push(spreadNumaralariGetir(i).solSayfa + "-" + spreadNumaralariGetir(i).sagSayfa);
        if (beklemeMs && !iptalRef.current) await bekle(beklemeMs);
      }
      setBasarisizSayfalar(basarisiz);
      setAktifUretimIlerleme((m) => ({ ...m, [hedefId]: { mevcut: basarili, toplam: toplamSpread } }));
      if (hedefId === seciliId) {
        if (iptalRef.current) setHata(`Üretim durduruldu — ${basarili}/${toplamSpread} sayfa çifti tamam.`);
        else if (basarisiz.length) setHata(`${basarisiz.length} sayfa çifti üretilemedi: ${basarisiz.join(", ")}`);
      }
    } finally {
      iptalRef.current = false;
      setToplu(null);
      setAktifUretimIlerleme((m) => { const y = { ...m }; delete y[hedefId]; return y; });
    }
  };

  // DÜZELTİLDİ (16 Ağu 2026, Bedirhan'ın bildirdiği kritik bug: "ne
  // silebiliyorum ne de baştan üretme mekanizmasını devreye sokabiliyorum"):
  // bu fonksiyon 14 Ağu'daki paralel üretim refactor'una hiç dahil
  // edilmemişti — setSeciliProje+metaKaydet kullanıyordu, aktifUretimVerisiRef'i
  // (tumunuUret/spreadUret'in GERÇEKTEN okuduğu kaynak) hiç güncellemiyordu.
  // Sonuç: "sil"e basılsa bile, arka plandaki üretim fonksiyonları hâlâ eski
  // (silinmemiş) veriyi görüp "zaten tamam" sanıyor, hiçbir şey üretmiyordu.
  // Artık projeGuncelle kullanıyor (diğer üretim fonksiyonlarıyla aynı desen).
  const uretimiSifirla = async (hedefId) => {
    hedefId = hedefId || seciliId;
    if (hedefId === seciliId && !await onayla({
      baslik: "Üretim durumu sıfırlansın mı?",
      tehlike: true,
      onayEtiketi: "Sıfırla",
      mesaj: 'Tüm sayfa çiftlerinin ve kapakların "tamamlandı" durumu sıfırlanacak. Metinler ve sahne tarifleri korunur.',
    })) return;
    const p = projeOku(hedefId);
    const yeniSpreadler = (p.spreadler || []).map((s) => ({ ...s, solGorselUrl: null, sagGorselUrl: null }));
    const guncelMeta = { ...p, spreadler: yeniSpreadler, onKapakGorselUrl: null, onKapakHamUrl: null, arkaKapakGorselUrl: null, arkaKapakHamUrl: null };
    await projeGuncelle(hedefId, guncelMeta, true);  // bilinçli silme — onay yukarıda alındı
  };

  // EKLENDİ (16 Ağu 2026, Bedirhan'ın talebi: "tek tuşta tümünü yeniden
  // üret olmalı"): uretimiSifirla + tumunuUret'i tek adımda birleştiriyor —
  // önce onay alıp temizliyor, hemen ardından üretimi otomatik başlatıyor.
  const tumunuYenidenUret = async (hedefId) => {
    hedefId = hedefId || seciliId;
    if (!await onayla({
      baslik: "Her şey baştan üretilsin mi?",
      tehlike: true,
      onayEtiketi: "Sil ve baştan üret",
      mesaj: "Tüm sayfa çiftleri ve kapaklar SİLİNİP baştan üretilecek. Metinler korunur, KREDİ HARCANIR.",
    })) return;
    const p = projeOku(hedefId);
    const yeniSpreadler = (p.spreadler || []).map((s) => ({ ...s, solGorselUrl: null, sagGorselUrl: null }));
    const guncelMeta = { ...p, spreadler: yeniSpreadler, onKapakGorselUrl: null, onKapakHamUrl: null, arkaKapakGorselUrl: null, arkaKapakHamUrl: null };
    await projeGuncelle(hedefId, guncelMeta, true);  // bilinçli silme — onay yukarıda alındı
    await tumunuUret(hedefId);
  };


  // ================= EKLENDİ: 5. parça — kitap listesi, çevirerek önizleme,
  // PDF çıktısı ================= 
  const kitapSayfaListesiOlustur = () => {
    const liste = [];
    if (seciliProje.onKapakGorselUrl) liste.push({ url: seciliProje.onKapakGorselUrl, etiket: "Ön kapak", tur: "kapak" });
    if (seciliProje.kunyeGorselUrl) liste.push({ url: seciliProje.kunyeGorselUrl, etiket: "Künye (sayfa 1)", tur: "ic" });
    (seciliProje.spreadler || []).forEach((s, i) => {
      const { solSayfa, sagSayfa } = spreadNumaralariGetir(i);
      if (s.solGorselUrl) liste.push({ url: s.solGorselUrl, etiket: `Sayfa ${solSayfa}`, tur: "ic" });
      if (s.sagGorselUrl) liste.push({ url: s.sagGorselUrl, etiket: `Sayfa ${sagSayfa}`, tur: "ic" });
    });
    if (seciliProje.arkaKapakGorselUrl) liste.push({ url: seciliProje.arkaKapakGorselUrl, etiket: "Arka kapak", tur: "kapak" });
    return liste;
  };

  const kitapiOnizle = () => { setOnizlemeIndex(0); setOnizlemeAcikMi(true); };

  // ── EPUB ÇIKTISI (19 Ağu 2026) ──────────────────────────────────────────
  // Baskı dosyaları e-kitap için KULLANILAMAZ: 20 sayfa çiftlik bir kitapta
  // her sayfa 3-4 MB, toplam 150 MB'ı bulur. Hiçbir e-kitap rafı bunu kabul
  // etmez, hiçbir okuyucu da açamaz. Bu yüzden EPUB'a girerken görseller
  // e-kitap ölçüsüne indiriliyor — baskı dosyalarına DOKUNULMUYOR.
  const [epubHazirlaniyorMu, setEpubHazirlaniyorMu] = React.useState(false);
  const [epubIlerleme, setEpubIlerleme] = React.useState(null);
  const [epubSonDurum, setEpubSonDurum] = React.useState(null);
  const EPUB_UZUN_KENAR = 1600;

  const epubGorselHazirla = (url) => new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const zamanAsimi = setTimeout(() => reject(new Error("Görsel 20 saniyede yüklenemedi")), 20000);
    img.onerror = () => { clearTimeout(zamanAsimi); reject(new Error("Görsel yüklenemedi (ölü adres)")); };
    img.onload = () => {
      clearTimeout(zamanAsimi);
      try {
        const olcek = Math.min(1, EPUB_UZUN_KENAR / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * olcek));
        c.height = Math.max(1, Math.round(img.height * olcek));
        const cx = c.getContext("2d");
        cx.fillStyle = "#FFFFFF"; cx.fillRect(0, 0, c.width, c.height);
        cx.imageSmoothingQuality = "high";
        cx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(async (blob) => {
          if (!blob) return reject(new Error("Görsel dönüştürülemedi"));
          resolve({ bayt: new Uint8Array(await blob.arrayBuffer()), genislik: c.width, yukseklik: c.height });
        }, "image/jpeg", 0.86);
      } catch (e) { reject(e); }
    };
    img.src = url;
  });

  const epubIndir = async () => {
    if (epubHazirlaniyorMu) return;
    const liste = kitapSayfaListesiOlustur();
    if (!liste.length) { setHata("Önce en az bir sayfa üretilmeli."); return; }
    setEpubHazirlaniyorMu(true); setHata(""); setEpubSonDurum(null);
    try {
      const sayfalar = [];
      const basarisiz = [];
      for (let i = 0; i < liste.length; i++) {
        setEpubIlerleme({ mevcut: i + 1, toplam: liste.length, etiket: liste[i].etiket });
        try {
          const g = await epubGorselHazirla(liste[i].url);
          sayfalar.push({
            ad: `sayfa-${String(i + 1).padStart(3, "0")}`,
            baslik: liste[i].etiket,
            jpegBayt: g.bayt, genislik: g.genislik, yukseklik: g.yukseklik,
            kapakMi: i === 0,
          });
        } catch (e) {
          // TEK SAYFA KİTABI İPTAL ETMEZ — hangi sayfanın düştüğü sonunda söylenir.
          basarisiz.push(`${liste[i].etiket}: ${e.message}`);
        }
      }
      if (!sayfalar.length) throw new Error("Hiçbir sayfa hazırlanamadı.");

      setEpubIlerleme({ mevcut: liste.length, toplam: liste.length, etiket: "paketleniyor" });
      const oz = seciliProje.ozellikler || {};
      const blob = await epubPaketle({
        kitapAdi: seciliProje.kitapAdi, yazarAdi: seciliProje.yazarAdi,
        yayinevi: oz.yayinevi || "MST Yayıncılık", isbn: (oz.isbn || "").replace(/[^0-9Xx]/g, "") || null,
        dil: "tr", sayfalar,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${dosyaAdiSadelestir(seciliProje.kitapAdi, "kitap")}.epub`;
      document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 0);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      setEpubSonDurum({
        sayfa: sayfalar.length, atlanan: basarisiz,
        boyutMb: blob.size / (1024 * 1024), uzunKenar: EPUB_UZUN_KENAR,
      });
      bildir(`EPUB indirildi — ${sayfalar.length} sayfa, ${(blob.size / (1024 * 1024)).toFixed(1)} MB.`,
        basarisiz.length ? "uyari" : "basari");
    } catch (e) {
      setHata("EPUB üretilemedi: " + e.message);
      bildir("EPUB üretilemedi: " + e.message, "hata");
    } finally { setEpubHazirlaniyorMu(false); setEpubIlerleme(null); }
  };

  const jspdfYukle = () => new Promise((resolve, reject) => {
    if (window.jspdf) return resolve();
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("jsPDF yüklenemedi"));
    document.head.appendChild(s);
  });

  // DÜZELTİLDİ (16 Ağu 2026 — ÖLÇÜLEREK BULUNDU, baskı çıktısını bozan hata):
  //
  // Sayfa boyutu PİKSEL biriminde veriliyordu: new jsPDF({unit:"px",
  // format:[1920,1920]}). jsPDF'te 1 px = 1 pt = 1/72 inç sayılır. Sonuç:
  // 1920 px'lik bir sayfa PDF'e 1920 pt = 26,7 inç = **67,7 x 67,7 cm**
  // olarak yazılıyor ve gömülü görselin çözünürlüğü **72 dpi** görünüyordu.
  //
  // Yani sayfaları 244 dpi'a çıkarmamız son çıktıya hiç yansımıyordu —
  // matbaaya giden dosya hem yanlış fiziksel ölçüde hem de baskı için
  // kabul edilemez çözünürlükte beyan ediliyordu.
  //
  // Artık sayfa boyutu MİLİMETRE cinsinden, projenin kendi ölçüsünden
  // (Genişlik/Yükseklik cm alanları, tanımsızsa 20x20) kuruluyor. Görselin
  // en-boy oranı korunur: sayfa genişliği projeden gelir, yüksekliği görselin
  // oranından türetilir — böylece kapak gibi farklı oranlı sayfalar ezilmez.
  // EKLENDİ (18 Ağu 2026 — denetim maddeleri 219/228/229):
  //
  // PDF, eksik ve hatalı kitapları SESSİZCE üretiyordu. Zebra projesinde:
  //  · 4 sayfa çiftinin görseli hiç yoktu → PDF "30 sayfa" diyip son 8 sayfayı
  //    atlıyordu, uyarı çıkmıyordu
  //  · 18 çiftin 18'inde de yazı basılmamıştı → içinde tek kelime hikâye
  //    olmayan bir resim albümü matbaaya gidebiliyordu
  //  · iç blok 29 sayfaydı (künye + 2N her zaman TEK sayı) → ciltlenemez
  //  · yazısız sayfalar PNG olduğu için dosya 100-140 MB oluyordu
  //
  // Artık PDF'ten ÖNCE kontrol ediliyor ve ne eksikse tek tek söyleniyor.
  const baskiKontrolListesi = () => {
    const p = seciliProje;
    const spreadler = p.spreadler || [];
    const sorunlar = [];

    const gorselsiz = spreadler.filter((s) => !s.solGorselUrl || !s.sagGorselUrl).length;
    if (gorselsiz) sorunlar.push({ agirlik: "engel", metin: `${gorselsiz} sayfa çiftinin görseli eksik — bu sayfalar PDF'e HİÇ girmez, kitap eksik basılır.` });

    const yazisiz = spreadler.filter((s) => !s.yaziBasildi && (s.solMetin || s.sagMetin)).length;
    if (yazisiz) sorunlar.push({ agirlik: "engel", metin: `${yazisiz} sayfa çiftinde metin görsele BASILMAMIŞ — o sayfalar hem yazısız hem numarasız çıkar. "Yazı Tasarımını Düzenle → Tüm kitaba uygula" ile basılmalı.` });

    if (!p.onKapakGorselUrl) sorunlar.push({ agirlik: "engel", metin: "Ön kapak üretilmemiş." });
    if (!p.arkaKapakGorselUrl) sorunlar.push({ agirlik: "uyari", metin: "Arka kapak üretilmemiş." });
    if (!p.kunyeGorselUrl) sorunlar.push({ agirlik: "uyari", metin: "Künye sayfası üretilmemiş." });

    // Cilt matematiği: iç blok çift sayı olmalı, tel dikişte 4'ün katı.
    const icSayfa = (p.kunyeGorselUrl ? 1 : 0) + spreadler.filter((s) => s.solGorselUrl).length * 2;
    if (icSayfa % 2 !== 0) sorunlar.push({ agirlik: "engel", metin: `İç blok ${icSayfa} sayfa — TEK sayı, ciltlenemez. Bir boş sayfa eklenmeli.` });
    else if (icSayfa % 4 !== 0) sorunlar.push({ agirlik: "uyari", metin: `İç blok ${icSayfa} sayfa — 4'ün katı değil. Tel dikiş isteniyorsa ${Math.ceil(icSayfa / 4) * 4} sayfaya tamamlanmalı.` });

    const cm = Number(p.ozellikler?.genislikCm);
    if (!cm) sorunlar.push({ agirlik: "engel", metin: "Sayfa genişliği (cm) girilmemiş — PDF 20 cm varsayacak ve çözünürlük yanlış hesaplanacak." });

    if (!p.ozellikler?.isbn) sorunlar.push({ agirlik: "uyari", metin: "ISBN girilmemiş — barkod üretilemez, kitap perakendede satılamaz." });

    // Taşma payı ve renk profili hattın yapısal eksikleri — gizlenmiyor.
    sorunlar.push({ agirlik: "bilgi", metin: "Taşma payı (bleed) yok: tam kanana tasarımda kenarda beyaz şerit riski var. Matbaaya 'taşma payı olmadan geldi' denmeli." });
    sorunlar.push({ agirlik: "bilgi", metin: "PDF RGB — CMYK dönüşümü ve toplam mürekkep sınırı uygulanmadı. Matbaanın dönüştürmesi gerekiyor." });

    return sorunlar;
  };

  const pdfIndir = async () => {
    const liste = kitapSayfaListesiOlustur();
    if (liste.length === 0) { setHata("Henüz indirilecek bir görsel yok."); return; }

    // Engel seviyesindeki sorunlar varsa ÖNCE söyle.
    const kontrol = baskiKontrolListesi();
    const engeller = kontrol.filter((k) => k.agirlik === "engel");
    if (engeller.length) {
      const devam = await onayla({
        baslik: `Baskıya hazır değil — ${engeller.length} engel`,
        tehlike: true,
        onayEtiketi: "Yine de indir",
        iptalEtiketi: "Vazgeç, önce düzelteyim",
        mesaj:
          engeller.map((e, i) => `${i + 1}. ${e.metin}`).join("\n\n") +
          `\n\nKontrol amaçlı indirebilirsin — ama bu dosya matbaaya GÖNDERİLMEMELİ.`,
      });
      if (!devam) return;
    }
    setPdfHazirlaniyorMu(true); setHata("");
    try {
      await jspdfYukle();
      const { jsPDF } = window.jspdf;

      const genislikCm = Number(seciliProje.ozellikler?.genislikCm) || 20;
      const genislikMm = genislikCm * 10;
      // EKLENDİ (18 Ağu 2026, madde 223 — TAŞMA PAYI):
      // Tasarım tam kanana ama taşma payı YOKTU; görsel tam kesim ölçüsüne
      // yerleştiriliyordu. Kesim toleransı ±1-1,5 mm — bıçak dışa kaydığında
      // kenarda beyaz şerit kalıyor ve matbaa dosyayı reddediyor.
      // Pay 0 verilirse eski davranış aynen sürer (kullanıcı bilerek seçebilir).
      const tasmaMm = Math.max(0, Number(seciliProje.ozellikler?.tasmaPayiMm ?? 3));
      let doc;
      const dpiler = [];

      const atlanan = [];
      for (let i = 0; i < liste.length; i++) {
        setPdfIlerleme({ mevcut: i + 1, toplam: liste.length, etiket: liste[i].etiket });
        // Tek bir sayfanın indirilememesi tüm PDF'i düşürmemeli.
        let b64;
        try { b64 = await urlDenB64Al(liste[i].url); }
        catch { atlanan.push(liste[i].etiket); continue; }
        // JPEG mi PNG mi — veriden anlaşılır. Yanlış etiket jsPDF'i gereksiz
        // yeniden kodlamaya zorluyor, dosya şişiyordu.
        const jpegMi = b64.startsWith("/9j/");
        const mime = jpegMi ? "image/jpeg" : "image/png";
        const veriUrl = `data:${mime};base64,` + b64;
        // DÜZELTİLDİ (18 Ağu 2026, "PDF hazırlanıyorda takılıyor"):
        // Bu Promise'in onerror'u YOKTU. Tek bir görsel çözülemezse (ölü Blob
        // adresi, bozuk dosya) promise HİÇBİR ZAMAN sonuçlanmıyor ve "PDF
        // hazırlanıyor" sonsuza kadar dönüyordu. Kullanıcıya da hiçbir şey
        // söylenmiyordu. Artık hem hata hem zaman aşımı yakalanıyor.
        const boyut = await new Promise((resolve, reject) => {
          const img = new Image();
          const zamanAsimi = setTimeout(() => resolve(null), 20000);
          img.onload = () => { clearTimeout(zamanAsimi); resolve({ w: img.width, h: img.height }); };
          img.onerror = () => { clearTimeout(zamanAsimi); resolve(null); };
          img.src = veriUrl;
        });
        if (!boyut) { atlanan.push(liste[i].etiket); continue; }

        // Kesim ölçüsü (trim) ve taşmalı ölçü (bleed) ayrı hesaplanıyor.
        const kesimG = genislikMm;
        const kesimY = genislikMm * (boyut.h / boyut.w);
        const sayfaG = kesimG + tasmaMm * 2;
        const sayfaY = kesimY + tasmaMm * 2;
        if (i === 0) doc = new jsPDF({ unit: "mm", format: [sayfaG, sayfaY], compress: true });
        else doc.addPage([sayfaG, sayfaY]);
        // Görsel taşmalı alanın TAMAMINI kaplar; kesim çizgisi içeride kalır.
        doc.addImage(veriUrl, jpegMi ? "JPEG" : "PNG", 0, 0, sayfaG, sayfaY);

        // dpi KESİM ölçüsünden hesaplanıyor — taşma payı dahil edilirse
        // rakam olduğundan yüksek görünür ve kendimizi kandırırız.
        dpiler.push(boyut.w * (kesimG / sayfaG) / (kesimG / 25.4));
      }

      if (!doc) { setHata(`PDF oluşturulamadı — hiçbir sayfa yüklenemedi. Atlanan: ${atlanan.join(", ")}`); return; }
      // EKLENDİ (madde 32/123): PDF üstverisi hiç yazılmıyordu.
      try {
        doc.setProperties({
          title: seciliProje.kitapAdi || "Kitap",
          author: seciliProje.yazarAdi || "",
          subject: seciliProje.ozellikler?.isbn ? `ISBN ${seciliProje.ozellikler.isbn}` : "",
          creator: "MST Tasarım Stüdyo",
        });
      } catch { /* jsPDF sürümü desteklemiyorsa PDF yine üretilsin */ }
      doc.save(`${(seciliProje.kitapAdi || "kitap").replace(/[^a-zA-Z0-9ığüşöçİĞÜŞÖÇ_-]+/g, "-")}.pdf`);

      // Çıktının gerçek çözünürlüğünü SÖYLE — "baskıya hazır" diye sessizce
      // geçme. En düşük sayfa neyse ölçüt odur.
      const enDusuk = Math.round(Math.min(...dpiler));
      setPdfSonDurum({
        sayfa: liste.length - atlanan.length, enDusukDpi: enDusuk, genislikCm,
        yeterli: enDusuk >= 240,
        kontrol, tasmaMm,
        // Atlanan sayfa SESSİZCE geçilmiyor — eksik bir kitap dosyası
        // matbaaya gidebilir.
        atlanan,
      });
    } catch (err) { setHata("PDF oluşturulamadı: " + err.message); }
    finally { setPdfHazirlaniyorMu(false); setPdfIlerleme(null); }
  };

  // ═══════════════════════════════════════════════════════════════════
  // FORMA DİZGİLİ PDF (19 Ağu 2026 — madde 24)
  //
  // Normal PDF sayfa sırasıyla çıkar (1,2,3...). Bu çıktı ise TABAKA
  // sırasıyla çıkar: her PDF sayfası bir tabaka yüzüdür ve üzerinde iki
  // kitap sayfası yan yana durur. Katlandığında sıraya girer.
  //
  // Üstüne matbaanın beklediği işaretler basılır:
  //  · kesim işaretleri (crop marks) — köşelerde, kesim çizgisinin dışında
  //  · katlama çizgisi — tabakanın ortasında, kesik çizgi
  //  · tabaka künyesi — "Tabaka 3 / ön yüz · sayfa 6-11" (kesim dışında,
  //    yani basılan kitapta görünmez)
  // Boş sayfalar gri "BOŞ SAYFA" alanı olarak basılır; matbaa oraya bir
  // şey basmaz ama dizginin doğru olduğu gözle görülür.
  // ═══════════════════════════════════════════════════════════════════
  const [formaHazirlaniyorMu, setFormaHazirlaniyorMu] = React.useState(false);
  const [formaIlerleme, setFormaIlerleme] = React.useState(null);
  const [formaSonDurum, setFormaSonDurum] = React.useState(null);

  const formaPdfIndir = async ({ yontem, formaSayfa }) => {
    const liste = kitapSayfaListesiOlustur().filter((s) => s.tur !== "kapak");
    if (!liste.length) { setHata("Forma dizgisi için iç sayfa yok."); return; }
    const dizgi = formaDizgisi(liste.length, { yontem, formaSayfa });
    if (!dizgi.gecerli) { setHata(dizgi.sebep); return; }

    setFormaHazirlaniyorMu(true); setHata(""); setFormaSonDurum(null);
    try {
      await jspdfYukle();
      const { jsPDF } = window.jspdf;
      const genislikCm = Number(seciliProje.ozellikler?.genislikCm) || 20;
      const yukseklikCm = Number(seciliProje.ozellikler?.yukseklikCm) || genislikCm;
      const tasmaMm = Math.max(0, Number(seciliProje.ozellikler?.tasmaPayiMm ?? 3));
      const kesimG = genislikCm * 10, kesimY = yukseklikCm * 10;
      const isaretPay = 10;                       // kesim işaretleri + künye için kenar payı
      const tabakaG = kesimG * 2 + isaretPay * 2;
      const tabakaY = kesimY + isaretPay * 2;

      // ÖNBELLEK YOK — bilerek (19 Ağu 2026).
      //
      // İlk yazımda sayfa görselleri bir Map'te tutuluyordu. Ama forma
      // dizgisinde HER SAYFA TAM BİR KEZ yerleşir (deneme bunu ölçüyor),
      // yani önbellek hiçbir zaman isabet etmiyordu: tek yaptığı, 40 sayfalık
      // bir kitabın baskı çözünürlüklü tüm görsellerini (sayfa başına 3-4 MB,
      // toplam 150 MB'a yakın base64) PDF bitene kadar bellekte tutmaktı.
      // jsPDF'in kendi kopyasıyla birlikte sekme çökebilirdi.
      // Görsel artık kullanılacağı anda indiriliyor ve hemen bırakılıyor.
      const gorselAl = async (no) => {
        const s = liste[no - 1];
        if (!s) return null;
        try {
          const b64 = await urlDenB64Al(s.url);
          return { veriUrl: `data:${b64.startsWith("/9j/") ? "image/jpeg" : "image/png"};base64,` + b64,
            tip: b64.startsWith("/9j/") ? "JPEG" : "PNG" };
        } catch { return null; }
      };

      let doc = null;
      const atlanan = [];
      const yuzler = [];
      dizgi.bloklar.forEach((blok) => blok.tabakalar.forEach((t) => {
        yuzler.push({ blok: blok.no, tabaka: t.no, yuz: "ön", sayfalar: t.on });
        yuzler.push({ blok: blok.no, tabaka: t.no, yuz: "arka", sayfalar: t.arka });
      }));

      for (let i = 0; i < yuzler.length; i++) {
        const y = yuzler[i];
        setFormaIlerleme({ mevcut: i + 1, toplam: yuzler.length,
          etiket: `${dizgi.yontem === "forma" ? `Forma ${y.blok} · ` : ""}tabaka ${y.tabaka} ${y.yuz} yüz` });
        if (!doc) doc = new jsPDF({ unit: "mm", format: [tabakaG, tabakaY], orientation: "landscape", compress: true });
        else doc.addPage([tabakaG, tabakaY], "landscape");

        for (let k = 0; k < 2; k++) {
          const sf = y.sayfalar[k];
          const x = isaretPay + k * kesimG;
          if (sf.bos) {
            doc.setFillColor(238, 238, 238);
            doc.rect(x, isaretPay, kesimG, kesimY, "F");
            doc.setFontSize(9); doc.setTextColor(120);
            doc.text(`BOŞ SAYFA (${sf.no})`, x + kesimG / 2, isaretPay + kesimY / 2, { align: "center" });
            continue;
          }
          const g = await gorselAl(sf.no);
          if (!g) {
            atlanan.push(sf.no);
            doc.setFillColor(250, 230, 230);
            doc.rect(x, isaretPay, kesimG, kesimY, "F");
            doc.setFontSize(9); doc.setTextColor(150, 40, 40);
            doc.text(`SAYFA ${sf.no} YÜKLENEMEDİ`, x + kesimG / 2, isaretPay + kesimY / 2, { align: "center" });
            continue;
          }
          doc.addImage(g.veriUrl, g.tip, x, isaretPay, kesimG, kesimY);
          // Sayfa numarası kesim dışında — basılan kitapta görünmez.
          doc.setFontSize(7); doc.setTextColor(90);
          doc.text(`s.${sf.no}`, x + kesimG / 2, isaretPay - 2, { align: "center" });
        }

        // Kesim işaretleri: kesim çizgisinin DIŞINDA, çizgiye değmeden.
        doc.setDrawColor(0); doc.setLineWidth(0.2);
        const u = 5, bosluk = 2;
        [[isaretPay, isaretPay], [isaretPay + kesimG * 2, isaretPay],
         [isaretPay, isaretPay + kesimY], [isaretPay + kesimG * 2, isaretPay + kesimY]]
          .forEach(([cx, cy], idx) => {
            const yatayYon = idx % 2 === 0 ? -1 : 1;
            const dikeyYon = idx < 2 ? -1 : 1;
            doc.line(cx + yatayYon * bosluk, cy, cx + yatayYon * (bosluk + u), cy);
            doc.line(cx, cy + dikeyYon * bosluk, cx, cy + dikeyYon * (bosluk + u));
          });

        // Katlama çizgisi — ortada, kesik.
        doc.setDrawColor(150); doc.setLineWidth(0.15);
        const orta = isaretPay + kesimG;
        for (let yy = isaretPay - 6; yy < isaretPay + kesimY + 6; yy += 4) doc.line(orta, yy, orta, yy + 2);

        doc.setFontSize(7); doc.setTextColor(60);
        doc.text(
          `${seciliProje.kitapAdi || "Kitap"} · ${dizgi.yontem === "forma" ? `forma ${y.blok} · ` : ""}`
          + `tabaka ${y.tabaka}/${dizgi.tabakaSayisi} · ${y.yuz} yüz · sayfa ${y.sayfalar.map((s) => s.no).join(" + ")}`
          + ` · kesim ${kesimG}×${kesimY} mm · taşma ${tasmaMm} mm YOK (tam kanan sayfalarda matbaa payı eklemeli)`,
          isaretPay, tabakaY - 3);
      }

      if (!doc) { setHata("Forma dizgisi üretilemedi."); return; }
      try {
        doc.setProperties({ title: `${seciliProje.kitapAdi || "Kitap"} — forma dizgisi`,
          creator: "MST Tasarım Stüdyo", subject: `${dizgi.yontem} · ${dizgi.tabakaSayisi} tabaka` });
      } catch { /* eski jsPDF */ }
      doc.save(`${dosyaAdiSadelestir(seciliProje.kitapAdi, "kitap")}-forma-dizgisi.pdf`);
      setFormaSonDurum({ dizgi, atlanan, tabakaG, tabakaY, yuzSayisi: yuzler.length });
      bildir(`Forma dizgisi indirildi — ${dizgi.tabakaSayisi} tabaka, ${yuzler.length} yüz.`,
        atlanan.length ? "uyari" : "basari");
    } catch (err) { setHata("Forma dizgisi üretilemedi: " + err.message); }
    finally { setFormaHazirlaniyorMu(false); setFormaIlerleme(null); }
  };

  // ═══════════════════════════════════════════════════════════════════
  // MÜREKKEP TARAMASI (19 Ağu 2026 — madde 24)
  // Gerçek CMYK ayrımı DEĞİL; profilsiz tahmin. Ne olduğu ekranda yazıyor.
  // ═══════════════════════════════════════════════════════════════════
  const [murekkepTaraniyorMu, setMurekkepTaraniyorMu] = React.useState(false);
  const [murekkepSonuc, setMurekkepSonuc] = React.useState(null);

  const murekkepTara = async () => {
    const liste = kitapSayfaListesiOlustur();
    if (!liste.length) { setHata("Taranacak sayfa yok."); return; }
    const kagit = seciliProje.ozellikler?.kagit || "150g mat kuşe";
    const sinir = MUREKKEP_SINIRI[kagit] ?? 300;
    setMurekkepTaraniyorMu(true); setHata(""); setMurekkepSonuc(null);
    try {
      const sayfalar = [];
      for (let i = 0; i < liste.length; i++) {
        setFormaIlerleme({ mevcut: i + 1, toplam: liste.length, etiket: `mürekkep: ${liste[i].etiket}` });
        let olcum = null;
        try {
          const b64 = await urlDenB64Al(liste[i].url);
          const img = await new Promise((res) => {
            const im = new Image();
            const zs = setTimeout(() => res(null), 15000);
            im.onload = () => { clearTimeout(zs); res(im); };
            im.onerror = () => { clearTimeout(zs); res(null); };
            im.src = `data:${b64.startsWith("/9j/") ? "image/jpeg" : "image/png"};base64,` + b64;
          });
          if (img) {
            const g = MUREKKEP_ORNEK_GENISLIK;
            const y = Math.max(1, Math.round(img.height * (g / img.width)));
            const t = document.createElement("canvas");
            t.width = g; t.height = y;
            const c = t.getContext("2d", { willReadFrequently: true });
            c.drawImage(img, 0, 0, g, y);
            olcum = murekkepOlc(c.getImageData(0, 0, g, y).data, sinir);
          }
        } catch { olcum = null; }
        sayfalar.push({ etiket: liste[i].etiket, olcum });
      }
      const olculen = sayfalar.filter((s) => s.olcum);
      if (!olculen.length) { setHata("Hiçbir sayfa taranamadı."); return; }
      setMurekkepSonuc({
        kagit, sinir,
        taranan: olculen.length, atlanan: sayfalar.length - olculen.length,
        enYuksek: Math.max(...olculen.map((s) => s.olcum.enYuksekTac)),
        ortalama: Math.round(olculen.reduce((t, s) => t + s.olcum.ortalamaTac, 0) / olculen.length),
        riskli: olculen.filter((s) => s.olcum.asanOran > 0.02)
          .map((s) => ({ etiket: s.etiket, oran: s.olcum.asanOran, tac: s.olcum.enYuksekTac }))
          .sort((a, b) => b.oran - a.oran).slice(0, 8),
        gamutDisi: olculen.reduce((t, s) => t + s.olcum.gamutDisiOran, 0) / olculen.length,
        ornekGenislik: MUREKKEP_ORNEK_GENISLIK,
      });
    } catch (err) { setHata("Mürekkep taraması yapılamadı: " + err.message); }
    finally { setMurekkepTaraniyorMu(false); setFormaIlerleme(null); }
  };

  // ═══════════════════════════════════════════════════════════════════
  // BASKI KÜNYESİ — matbaaya dosyayla birlikte gönderilen metin.
  // Matbaanın sorduğu her şey burada; "dosya RGB" gibi eksikler de.
  // ═══════════════════════════════════════════════════════════════════
  const baskiKunyesiIndir = () => {
    const p = seciliProje, oz = p.ozellikler || {};
    const spreadler = p.spreadler || [];
    const icSayfa = (p.kunyeGorselUrl ? 1 : 0) + spreadler.filter((s) => s.solGorselUrl).length * 2;
    const kagit = oz.kagit || "150g mat kuşe";
    const kapakKagidi = oz.kapakKagidi || "300g";
    const sirt = sirtGenisligiMm(icSayfa, kagit, kapakKagidi);
    const cilt = ciltDurumu(icSayfa);
    const isbn = isbnDogrula(oz.isbn);
    const gcm = Number(oz.genislikCm) || 0, ycm = Number(oz.yukseklikCm) || gcm;
    const tasma = Number(oz.tasmaPayiMm ?? 3);
    const sinir = MUREKKEP_SINIRI[kagit] ?? 300;
    const s = [];
    s.push("MST YAYINCILIK — BASKI KÜNYESİ");
    s.push("=".repeat(52));
    s.push(`Kitap            : ${p.kitapAdi || "-"}`);
    s.push(`Yazar            : ${p.yazarAdi || "-"}`);
    s.push(`ISBN             : ${isbn.gecerli ? isbn.rakam : `GEÇERSİZ/EKSİK — ${isbn.sebep}`}`);
    s.push(`Künye tarihi     : ${new Date().toLocaleDateString("tr-TR")}`);
    s.push("");
    s.push("ÖLÇÜ VE CİLT");
    s.push("-".repeat(52));
    s.push(`Kesim ölçüsü     : ${gcm ? `${gcm * 10} × ${ycm * 10} mm` : "GİRİLMEMİŞ"}`);
    s.push(`Taşma payı       : ${tasma} mm (PDF sayfa ölçüsüne dahildir)`);
    s.push(`İç sayfa         : ${icSayfa} ${cilt.dortKat ? "(4'ün katı ✔)" : cilt.cift ? "(çift, 4'ün katı DEĞİL)" : "(TEK SAYI — ciltlenemez)"}`);
    s.push(`İç kâğıt         : ${kagit}`);
    s.push(`Kapak kâğıdı     : ${kapakKagidi}`);
    s.push(`Sırt genişliği   : ${sirt} mm (hesap: ${icSayfa}/2 × ${KAGIT_KALINLIK[kagit]} + 2 × ${KAPAK_KALINLIK[kapakKagidi]})`);
    if (gcm) s.push(`Kapak açılımı    : ${(gcm * 20 + sirt + tasma * 2).toFixed(1)} × ${(ycm * 10 + tasma * 2).toFixed(1)} mm`);
    s.push("");
    s.push("RENK — DİKKAT");
    s.push("-".repeat(52));
    s.push("Gönderilen PDF sRGB renk uzayındadır. CMYK ayrımı YAPILMAMIŞTIR.");
    s.push("Ayrımı matbaanın kendi hedef profiliyle yapması gerekmektedir.");
    s.push(`Önerilen hedef profil: ${/kuşe/i.test(kagit) ? "ISO Coated v2 (ECI), toplam mürekkep %300" : "PSO Uncoated v3 (FOGRA52), toplam mürekkep %300"}`);
    s.push(`Bu kâğıt için varsaydığımız mürekkep sınırı: %${sinir}`);
    if (murekkepSonuc) {
      s.push("");
      s.push(`Panelde yapılan TAHMİNÎ tarama (profilsiz, ${murekkepSonuc.ornekGenislik} px örneklem):`);
      s.push(`  en yüksek toplam mürekkep : ~%${murekkepSonuc.enYuksek}`);
      s.push(`  ortalama toplam mürekkep  : ~%${murekkepSonuc.ortalama}`);
      s.push(`  sınırı aşan sayfa         : ${murekkepSonuc.riskli.length}`);
      murekkepSonuc.riskli.forEach((r) => s.push(`    · ${r.etiket} — alanın %${(r.oran * 100).toFixed(1)}'i sınır üstü`));
      s.push(`  CMYK'te sönümlenecek canlı renk oranı: ~%${(murekkepSonuc.gamutDisi * 100).toFixed(1)}`);
      s.push("  (Bu rakamlar ICC dönüşümü değil, yön göstermek içindir.)");
    }
    s.push("");
    s.push("EKSİKLER — AÇIKÇA BEYAN");
    s.push("-".repeat(52));
    s.push("· Dosya PDF/X-1a ya da PDF/X-4 uyumlu DEĞİLDİR.");
    s.push("· ICC profili gömülü DEĞİLDİR.");
    s.push("· Overprint / trapping ayarı YAPILMAMIŞTIR.");
    s.push("· Yazılar görsele gömülüdür; canlı metin ve font gömme yoktur.");
    s.push("Bu maddeler gizlenmemekte, matbaanın yapması için beyan edilmektedir.");
    s.push("");
    s.push("İletişim: MST Yayıncılık — mstyayincilik.com");
    const kutu = new Blob([s.join("\r\n")], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(kutu);
    a.download = `${dosyaAdiSadelestir(p.kitapAdi, "kitap")}-baski-kunyesi.txt`;
    document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 0);
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    bildir("Baskı künyesi indirildi — PDF ile birlikte matbaaya gönderin.", "basari");
  };

  // ================= EKLENDİ: 6. parça — karakter ek poz/ifade =================
  // DÜZELTİLDİ (15 Ağu 2026): projeOku/projeGuncelle desenine geçirildi.
  const ekPozUret = async (karakterIdx, hedefId) => {
    hedefId = hedefId || seciliId;
    const p = projeOku(hedefId);
    const karakter = p.karakterler[karakterIdx];
    const tarif = (ekPozTarifleri[karakterIdx] || "").trim();
    if (!karakter.gorselUrl) { if (hedefId === seciliId) setHata("Önce bu karakterin ana referansını üret."); return; }
    if (!tarif) { if (hedefId === seciliId) setHata("Ek pozun ne olacağını yaz (örn. gülümseyen, yandan, koşarken)."); return; }
    if (hedefId === seciliId) { setEkPozUretiliyorIdx(karakterIdx); setHata(""); }
    try {
      const sahne = `Aynı karakterin farklı bir poz/ifadesi: ${tarif}. Karakter kimliği birebir korunmalı (yüz, saç, kıyafet aynı) — sadece poz, ifade ya da kamera açısı değişsin.`;
      const gorselUrl = await gorselIsteYenidenDeneyerek({ karakterTanimi: p.stilTanimi, sahne, model: p.model, kalite: p.kalite, boyut: referansBoyutu(p), referansGorseller: [karakter.gorselUrl] });
      const guncelP = projeOku(hedefId);
      const yeniKarakterler = guncelP.karakterler.map((k, i) => i === karakterIdx ? { ...k, ekPozlar: [...(k.ekPozlar || []), { tarif, gorselUrl }] } : k);
      const guncelMeta = { ...guncelP, karakterler: yeniKarakterler };
      await projeGuncelle(hedefId, guncelMeta);
      if (hedefId === seciliId) setEkPozTarifleri((t) => ({ ...t, [karakterIdx]: "" }));
    } catch (err) { if (hedefId === seciliId) setHata("Hata: " + err.message); }
    finally { if (hedefId === seciliId) setEkPozUretiliyorIdx(null); }
  };
  const ekPozSil = async (karakterIdx, ekPozIdx) => {
    const yeniKarakterler = seciliProje.karakterler.map((k, i) => i === karakterIdx ? { ...k, ekPozlar: k.ekPozlar.filter((_, j) => j !== ekPozIdx) } : k);
    const guncelMeta = { ...seciliProje, karakterler: yeniKarakterler };
    setSeciliProje(guncelMeta);
    await metaKaydet(guncelMeta);
  };

  const yeniProjeOlustur = async () => {
    if (!yeniAd.trim() || olusturuluyor) return;
    setOlusturuluyor(true); setHata("");
    try {
      const r = await authFetch("/api/admin/kitap-studyo/projeler", {
        method: "POST", body: JSON.stringify({ kitapAdi: yeniAd.trim() }),
      });
      const d = await r.json();
      if (d.ok) { setYeniAd(""); await projeleriYukle(); projeAc(d.id); }
      else setHata(d.error || "Proje oluşturulamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setOlusturuluyor(false); }
  };

  const projeSil = async (id, e) => {
    e.stopPropagation();
    const p = (projeler || []).find((x) => x.id === id);
    if (!await onayla({
      baslik: "Proje kalıcı olarak silinsin mi?",
      tehlike: true,
      onayEtiketi: "Projeyi sil",
      mesaj: `${p?.kitapAdi ? `"${p.kitapAdi}" ` : ""}projesi ve içindeki tüm sahneler silinecek.\n\n` +
        `Görsel dosyaları depoda kalır ("Görsel Deposu"ndan bulunabilir) ama proje kaydı geri getirilemez.`,
    })) return;
    try {
      const r = await authFetch(`/api/admin/kitap-studyo/projeler/${id}`, { method: "DELETE" });
      const d = await r.json();
      if (d.ok) { if (seciliId === id) { setSeciliId(null); setSeciliProje(null); } await projeleriYukle(); bildir("Proje silindi.", "basari"); }
      else { setHata(d.error || "Silinemedi."); bildir(d.error || "Proje silinemedi.", "hata"); }
    } catch { setHata("Sunucuya ulaşılamadı."); bildir("Sunucuya ulaşılamadı — proje silinmedi.", "hata"); }
  };

  // EKLENDİ (19 Ağu 2026, madde 47-52): klavye kısayolları.
  // Panelde tek bir kısayol vardı (ESC ile tam ekranı kapat). 40 sayfalık
  // bir kitapta her işlem fareyle, sayfayı kaydırarak yapılıyordu.
  //
  // Kural: yazı yazarken hiçbir harf kısayolu çalışmaz (input/textarea/select
  // ve contenteditable içindeyken). Yoksa sahne tarifine "p" yazan kullanıcı
  // baskı önizlemesini açardı.
  const [kisayolYardimi, setKisayolYardimi] = React.useState(false);
  React.useEffect(() => {
    const yazi = (h) => {
      if (!h) return false;
      const t = (h.tagName || "").toLowerCase();
      return t === "input" || t === "textarea" || t === "select" || h.isContentEditable;
    };
    const tus = (e) => {
      if (e.altKey || e.metaKey) return;

      // Ctrl+S — her yerde çalışır (yazarken de; asıl orada gerekiyor).
      if (e.key.toLowerCase() === "s" && e.ctrlKey) {
        if (!seciliId || !seciliProje) return;
        e.preventDefault();
        metaKaydet().then((ok) => bildir(ok ? "Kaydedildi." : "Kaydedilemedi.", ok ? "basari" : "hata"));
        return;
      }
      if (e.ctrlKey) return;

      // Esc — en üstteki açık pencereyi kapatır. Sıra önemli: onay kutusu
      // kendi dinleyicisiyle kapanıyor, burada ona dokunmuyoruz.
      if (e.key === "Escape") {
        if (onayIstegi) return;
        if (kisayolYardimi) { setKisayolYardimi(false); return; }
        if (promptOnizleme) { setPromptOnizleme(null); return; }
        if (buyukGorsel) { setBuyukGorsel(null); return; }
        if (depoAcik) { setDepoAcik(null); return; }
        if (stilDuzenleIdx !== null) { setStilDuzenleIdx(null); return; }
        if (onizlemeAcikMi) { setOnizlemeAcikMi(false); return; }
        return;
      }

      // Önizleme açıkken ok tuşları sayfa çevirir (yazı alanında değilken).
      if (onizlemeAcikMi && !yazi(e.target)) {
        if (e.key === "ArrowLeft") { e.preventDefault(); setOnizlemeIndex((i) => Math.max(0, i - 1)); return; }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          const son = Math.max(0, kitapSayfaListesiOlustur().length - 1);
          setOnizlemeIndex((i) => Math.min(son, i + 1));
          return;
        }
      }

      if (yazi(e.target)) return;
      if (e.key === "?") { e.preventDefault(); setKisayolYardimi((a) => !a); return; }
      if (e.key.toLowerCase() === "g" && seciliId) { e.preventDefault(); setDepoAcik({ mod: "gozat" }); return; }
      if (e.key.toLowerCase() === "p" && seciliId) { e.preventDefault(); setOnizlemeAcikMi((a) => !a); return; }
    };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
  }, [seciliId, seciliProje, onayIstegi, kisayolYardimi, promptOnizleme, buyukGorsel,
      depoAcik, stilDuzenleIdx, onizlemeAcikMi, bildir]);

  return (
    <div style={stil.sayfa}>
      <BildirimYigini liste={bildirimler} kapat={bildirimKapat} />
      <BolgeDuzeltme
        acik={!!duzeltmeHedefi}
        gorselUrl={duzeltmeHedefi?.url}
        baslik={duzeltmeHedefi?.baslik}
        stil={stil}
        urlDenB64Al={urlDenB64Al}
        uretFn={duzeltmeUret}
        onayla={onayla}
        bildir={bildir}
        kapat={(b64) => { const h = duzeltmeHedefi; setDuzeltmeHedefi(null); if (b64 && h) h.uygula(b64); }} />
      <OnayKutusu istek={onayIstegi} cevapla={onayCevapla} />
      <KisayolYardimi acik={kisayolYardimi} kapat={() => setKisayolYardimi(false)} />

      {/* KARAKTER KÜTÜPHANESİ (19 Ağu 2026) */}
      {kutuphaneAcik && (
        <div className="mst-perde" role="dialog" aria-modal="true" aria-label="Karakter kütüphanesi"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setKutuphaneAcik(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 4150, background: "rgba(18,18,20,.6)",
                   display: "grid", placeItems: "center", padding: 16 }}>
          <div className="mst-kutu" style={{ background: "#FFFFFF", borderRadius: 14, padding: 16,
            maxWidth: 900, width: "100%", maxHeight: "88vh", overflowY: "auto", color: "#18181a" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
              <b style={{ fontFamily: "'Fredoka', sans-serif", fontSize: 16 }}><Simge ad="kutuphane" boy={16} />Karakter Kütüphanesi</b>
              <span style={{ marginLeft: "auto", cursor: "pointer", fontSize: 13, color: "#6f6f6c" }}
                onClick={() => setKutuphaneAcik(false)}>Kapat ✕</span>
            </div>
            <div style={{ fontSize: 12.5, color: "#6f6f6c", marginBottom: 10, lineHeight: 1.6 }}>
              Buradan aktarılan karakter, referans görselini de birlikte getirir —
              <b style={{ color: "#18181a" }}> yeni üretim yapılmaz, ücret ödenmez</b> ve
              karakter önceki kitaptakiyle birebir aynı görünür.
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input style={{ ...stil.input }} placeholder="Ada, etikete ya da açıklamaya göre ara…"
                value={kutuphaneArama}
                onChange={(e) => setKutuphaneArama(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") kutuphaneyiYukle(kutuphaneArama); }} />
              <button style={{ ...stil.buton, whiteSpace: "nowrap" }} onClick={() => kutuphaneyiYukle(kutuphaneArama)}>Ara</button>
            </div>
            {kutuphaneCalisiyor && <div style={{ fontSize: 13, color: "#6f6f6c" }}>Yükleniyor…</div>}
            {kutuphane && !kutuphane.length && (
              <div style={{ fontSize: 13, color: "#6f6f6c", padding: "16px 0", lineHeight: 1.6 }}>
                Kütüphane boş. Bir karakteri kaydetmek için karakter kartındaki
                <b> “Kütüphaneye kaydet”</b> bağlantısını kullan.
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 12 }}>
              {(kutuphane || []).map((k) => (
                <div key={k.id} style={{ border: "1px solid #E4DFD1", borderRadius: 10, padding: 10, background: "#FBF9F6" }}>
                  {k.gorsel_url ? (
                    <img src={k.gorsel_url} alt={k.ad} loading="lazy" decoding="async"
                      style={{ width: "100%", height: 130, objectFit: "cover", borderRadius: 6, background: "#F3EFE6" }} />
                  ) : (
                    <div style={{ width: "100%", height: 130, borderRadius: 6, background: "#FFF4E5",
                      display: "grid", placeItems: "center", fontSize: 11, color: "#7A4A12", textAlign: "center", padding: 8 }}>
                      referans görseli yok
                    </div>
                  )}
                  <div style={{ fontWeight: 600, fontSize: 13, marginTop: 6 }}>{k.ad}</div>
                  {k.olcek_cipasi && <div style={{ fontSize: 10.5, color: "#6f6f6c" }}>{k.olcek_cipasi}</div>}
                  {k.aciklama && (
                    <div style={{ fontSize: 11, color: "#6f6f6c", marginTop: 3, display: "-webkit-box",
                      WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{k.aciklama}</div>
                  )}
                  <div style={{ fontSize: 10, color: "#9a9a96", marginTop: 4 }}>
                    {k.kullanim_sayisi > 0 ? `${k.kullanim_sayisi} kitapta kullanıldı` : "henüz kullanılmadı"}
                  </div>
                  <button style={{ ...stil.buton, width: "100%", fontSize: 11, padding: "7px 8px", marginTop: 8 }}
                    onClick={() => kutuphanedenAktar(k)}>Bu Projeye Aktar</button>
                  <span onClick={() => kutuphanedenSil(k)}
                    style={{ fontSize: 10.5, color: "#C0392B", cursor: "pointer", display: "inline-block", marginTop: 6 }}>
                    Kütüphaneden çıkar
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* Kısayol ipucu — ekranda görünmeyen kısayol, olmayan kısayoldur. */}
      <button type="button" onClick={() => setKisayolYardimi(true)} title="Klavye kısayolları"
        style={{ position: "fixed", right: 18, bottom: 18, zIndex: 3900, width: 34, height: 34,
                 borderRadius: 999, border: "1px solid #E4DFD1", background: "#FBF9F6", color: "#6f6f6c",
                 fontFamily: "'Fredoka', sans-serif", fontWeight: 700, fontSize: 14, cursor: "pointer",
                 boxShadow: "0 4px 14px rgba(0,0,0,.12)", opacity: bildirimler.length ? 0 : 1,
                 pointerEvents: bildirimler.length ? "none" : "auto", transition: "opacity 160ms" }}>?</button>
      {gorunum === "tezgah" && (<>
      {/* Emoji kaldırıldı (23 Ağu 2026): 🌈 her işletim sisteminde başka
          bir resim, siyah-beyaz baskıda hiç yok ve ekran okuyucu onu
          "gökkuşağı" diye okuyor. Başlığın anlamına hiçbir şey katmıyordu. */}
      <h2 style={stil.baslik}>Kitap Stüdyosu</h2>
      <p style={stil.alt}>Çocuk kitabı üretim atölyesi — projeler kalıcı, her cihazdan erişilebilir.</p>

      {/* ── GÖRSEL DEPOSU — KURTARMA ────────────────────────────
          Kaybolan üretimlerde silinen şey dosyalar değil, dosyaların hangi
          sayfaya ait olduğu bilgisiydi. Depodaki her görsel hâlâ duruyor;
          buradan görülüp istenen sayfaya geri bağlanabiliyor. */}
      {depoAcik && (
        <div onClick={() => setDepoAcik(null)}
          style={{ position: "fixed", inset: 0, zIndex: 9998, background: "rgba(12,18,34,.45)", display: "flex", padding: 24 }}>
          {/* DEĞİŞTİ (23 Ağu 2026): depo penceresi koyu temadan kalmıştı.
              Açık uygulamanın ortasında kara bir pencere hem yamalı
              duruyordu hem de asıl işi bozuyordu: burada görsellerin
              RENGİNE bakılıp "bu hangi sayfaydı" diye karar veriliyor,
              koyu zemin ise açık renkli çizimleri olduğundan parlak
              gösteriyor. */}
          <div onClick={(e) => e.stopPropagation()}
            style={{ background: "#FFFFFF", color: "#18181A", borderRadius: 14, width: "100%", maxWidth: 1100,
                     margin: "auto", maxHeight: "90vh", display: "flex", flexDirection: "column",
                     border: "1px solid #E4DFD1", boxShadow: "var(--golge-2)" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #E4DFD1" }}>
              <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 16 }}>
                <Simge ad="depo" boy={16} />Görsel Deposu {depoAcik.mod === "ata" && `— Sayfa ${spreadNumaralariGetir(depoAcik.idx)[depoAcik.taraf === "sol" ? "solSayfa" : "sagSayfa"]} için seç`}
              </div>
              <div style={{ fontSize: 12, color: "#6F6F6C", marginTop: 4, lineHeight: 1.5 }}>
                Şimdiye kadar üretilmiş <b style={{ color: "#18181A" }}>tüm</b> görseller burada — hiçbiri silinmedi.
                {" "}<b style={{ color: "#7A4A12" }}>Bağsız</b> olanlar hiçbir projede kullanılmıyor; kaybolan üretimler bunlardır.
                {depoAcik.mod === "ata" && " Bir görsele tıklayınca o sayfaya bağlanır."}
              </div>
              <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 10, flexWrap: "wrap", fontSize: 12 }}>
                <button style={{ ...stil.buton, fontSize: 12, ...(depoYukleniyor ? stil.butonPasif : {}) }}
                  disabled={depoYukleniyor} onClick={depoYukle}>
                  {depoYukleniyor ? "Yükleniyor..." : depoVeri ? "Yenile" : "Depoyu Listele"}
                </button>
                {depoVeri && (
                  <>
                    <label style={{ display: "flex", alignItems: "center", gap: 5, color: "#6F6F6C" }}>
                      <input type="checkbox" checked={depoSadeceBagsiz} onChange={(e) => setDepoSadeceBagsiz(e.target.checked)} />
                      Sadece bağsız olanlar
                    </label>
                    <span style={{ color: "#6F6F6C" }}>
                      {depoVeri.toplam} görsel · {depoVeri.bagliSayisi} bağlı · {depoVeri.toplam - depoVeri.bagliSayisi} bağsız
                    </span>
                  </>
                )}
                <span onClick={() => setDepoAcik(null)} style={{ marginLeft: "auto", color: "#3E8ED0", cursor: "pointer" }}>Kapat</span>
              </div>
            </div>
            <div style={{ overflow: "auto", padding: 16 }}>
              {!depoVeri && !depoYukleniyor && (
                <div style={{ color: "#6F6F6C", fontSize: 13, padding: 20, textAlign: "center" }}>
                  “Depoyu Listele”ye bas — Vercel Blob'daki tüm kitap görselleri taranacak.
                </div>
              )}
              {depoVeri && (() => {
                const liste = depoVeri.gorseller.filter((g) => !depoSadeceBagsiz || !g.projeyeBagli);
                if (!liste.length) return <div style={{ color: "#6F6F6C", fontSize: 13, padding: 20, textAlign: "center" }}>Bu filtreyle görsel yok.</div>;
                return (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 12 }}>
                    {liste.map((g) => (
                      <div key={g.goruntuUrl}
                        onClick={() => depoAcik.mod === "ata"
                          ? depodanAta(depoAcik.idx, depoAcik.taraf, g.goruntuUrl, g.tur)
                          : setBuyukGorsel({ url: g.goruntuUrl, baslik: g.yol.split("/").pop() })}
                        style={{ background: "#F3EFE6", borderRadius: 10, overflow: "hidden", cursor: "pointer",
                                 border: g.projeyeBagli ? "1px solid #E4DFD1" : "1px solid #B0663A" }}>
                        <img src={g.goruntuUrl} alt="" loading="lazy"
                          style={{ width: "100%", aspectRatio: "1/1", objectFit: "cover", display: "block" }} />
                        <div style={{ padding: "6px 8px", fontSize: 10.5, lineHeight: 1.45 }}>
                          <div style={{ color: g.projeyeBagli ? "#6F6F6C" : "#7A4A12", fontWeight: 600 }}>
                            {g.projeyeBagli ? "bağlı" : "BAĞSIZ"} · {g.etiket}
                          </div>
                          <div style={{ color: "#8E897A" }}>
                            {g.yuklendi ? new Date(g.yuklendi).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}
                            {g.boyutBayt ? ` · ${Math.round(g.boyutBayt / 1024)} KB` : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ── TAM EKRAN GÖRÜNTÜLEYİCİ ──────────────────────────────
          Baskı kalitesi küçük önizlemeden değerlendirilemiyordu.
          İki mod var: "sığdır" (tüm sayfayı gör) ve "1:1" (gerçek
          piksel — asıl kalite kontrolü bu, tarayıcı ölçekleme yapmaz). */}
      {buyukGorsel && (
        <div onClick={() => setBuyukGorsel(null)}
          style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(12,18,34,.96)",
                   display: "flex", flexDirection: "column", cursor: "zoom-out" }}>
          <div onClick={(e) => e.stopPropagation()}
            style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 18px",
                     color: "#efe9da", fontSize: 13, cursor: "default", flexShrink: 0,
                     borderBottom: "1px solid rgba(255,255,255,.1)" }}>
            <b style={{ fontFamily: "'Fredoka', sans-serif" }}>{buyukGorsel.baslik}</b>
            <span style={{ color: "#a09a89" }}>
              {/* DÜZELTİLDİ (17 Ağu 2026): ölçü 20 cm diye SABİT KODLANMIŞTI
                  ve sayfa kare varsayılıyordu. Artık projenin kendi
                  "Genişlik (cm)" değeri kullanılıyor ve yükseklik görselin
                  gerçek oranından hesaplanıyor — kare olmayan görselde
                  "20×20" yazmak yanlış bilgiydi. */}
              {buyukGorsel.olcu ? (() => {
                const gCm = Number(seciliProje?.ozellikler?.genislikCm) || 20;
                const yCm = gCm * (buyukGorsel.olcu.y / buyukGorsel.olcu.g);
                const dpi = Math.round(buyukGorsel.olcu.g / (gCm / 2.54));
                const kareMi = Math.abs(buyukGorsel.olcu.g - buyukGorsel.olcu.y) < 2;
                return `${buyukGorsel.olcu.g}×${buyukGorsel.olcu.y} px · ${gCm.toFixed(0)}×${yCm.toFixed(1)} cm · ${dpi} dpi${kareMi ? "" : "  ⚠ kare değil"}`;
              })() : "ölçülüyor…"}
            </span>
            <button onClick={() => setBuyukGorsel({ ...buyukGorsel, birebir: !buyukGorsel.birebir })}
              style={{ padding: "5px 12px", fontSize: 12, borderRadius: 7, cursor: "pointer", color: "#efe9da",
                       border: "1px solid rgba(255,255,255,.25)",
                       background: buyukGorsel.birebir ? "rgba(244,168,62,.2)" : "transparent" }}>
              {buyukGorsel.birebir ? "Sığdır" : "1:1 gerçek piksel"}
            </button>
            <a href={buyukGorsel.url} target="_blank" rel="noreferrer"
              style={{ color: "#9fb6cd", fontSize: 12 }}>Yeni sekmede aç</a>
            <span style={{ marginLeft: "auto", color: "#8e897a", fontSize: 12 }}>ESC ile kapat</span>
          </div>
          <div style={{ flex: 1, overflow: "auto", display: "flex",
                        alignItems: buyukGorsel.birebir ? "flex-start" : "center",
                        justifyContent: buyukGorsel.birebir ? "flex-start" : "center", padding: 18 }}>
            <img src={buyukGorsel.url} alt=""
              onClick={(e) => e.stopPropagation()}
              onLoad={(e) => {
                const g = e.target.naturalWidth, y = e.target.naturalHeight;
                setBuyukGorsel((b) => (b && b.url === buyukGorsel.url && !b.olcu) ? { ...b, olcu: { g, y } } : b);
              }}
              style={buyukGorsel.birebir
                ? { width: "auto", maxWidth: "none", imageRendering: "auto", cursor: "default" }
                : { maxWidth: "100%", maxHeight: "100%", objectFit: "contain", cursor: "default" }} />
          </div>
        </div>
      )}

      {hata && <div style={{ background: "#FDECEA", color: "#C0392B", padding: "10px 14px", borderRadius: 10, marginBottom: 16, fontSize: 13 }}>{hata}</div>}

      <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
        <input style={stil.input} placeholder="Yeni kitap adı (örn. Küçük Ayı'nın Büyük Günü)"
          value={yeniAd} onChange={(e) => setYeniAd(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && yeniProjeOlustur()} />
        {/* Bu ekranın TEK birincil eylemi. Altın yalnız burada. */}
        <button style={{ ...stil.butonAna, whiteSpace: "nowrap",
            ...(olusturuluyor || !yeniAd.trim() ? stil.butonPasif : {}) }}
          disabled={olusturuluyor || !yeniAd.trim()} onClick={yeniProjeOlustur}>
          {olusturuluyor ? "Oluşturuluyor…" : "Yeni proje"}
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 20 }}>
        {/* Proje AÇIKKEN liste gizli (23 Ağu 2026): maketteki gibi çalışma
            alanı tam genişlik. Panoya dönüş "← Proje Panosuna Dön" ile. */}
        {!seciliId && (
        <div>
          <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13, color: "#6f6f6c", marginBottom: 10 }}>
            PROJELER {projeler ? `(${projeler.length})` : ""}
          </div>
          {!projeler && <div style={{ fontSize: 13, color: "#6f6f6c" }}>Yükleniyor...</div>}
          {projeler && !projeler.length && <div style={{ fontSize: 13, color: "#6f6f6c" }}>Henüz proje yok — yukarıdan ilk kitabı oluşturun.</div>}
          {/* Seçili proje: altın çerçeve. "Seçili öğe", altının izinli
              olduğu dört yerden biri — burada gerçekten bir seçim var. */}
          {(projeler || []).map((p) => (
            <div key={p.id} style={{ ...stil.kart, ...(seciliId === p.id
                ? { borderColor: "#A9762F", background: "#F5F0E4" } : {}) }}
              onClick={() => { if (seciliId === p.id) { setSeciliId(null); setSeciliProje(null); } else { projeAc(p.id); } }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={stil.kartBaslik}>{p.kitap_adi}</div>
                <span onClick={(e) => projeSil(p.id, e)} style={{ color: "#C0392B", cursor: "pointer", fontSize: 12 }}>✕</span>
              </div>
              <span style={stil.rozet}>{{ metin: "Metin ve Sahneler", stil: "Stil Seçimi", karakter: "Karakter", uretim: "Kitap Üretimi" }[p.asama] || p.asama}</span>
              {/* EKLENDİ (14 Ağu 2026): projeden çıkılsa da arka planda devam
                  eden üretimi, Proje Panosunda da canlı gösterir. */}
              {aktifUretimIlerleme[p.id] && (
                <span style={{ ...stil.rozet, background: "#DCEEFB", color: "#12395C",
                    borderColor: "#3E8ED0", marginLeft: 6 }}>
                  Üretiliyor · %{Math.round((aktifUretimIlerleme[p.id].mevcut / Math.max(1, aktifUretimIlerleme[p.id].toplam)) * 100)}
                </span>
              )}
              {/* Geçersiz/boş tarihte "Invalid Date" yazmasın (19 Ağu 2026). */}
              <div style={{ fontSize: 11, color: "#9a9a96", marginTop: 6 }}>
                {(() => { const t = new Date(p.guncellendi); return isNaN(t) ? "" : t.toLocaleString("tr-TR"); })()}
              </div>
            </div>
          ))}
        </div>
        )}

        {seciliId && (
          <div>
            {!seciliProje && <div style={{ fontSize: 13, color: "#6f6f6c" }}>Proje açılıyor...</div>}
            {seciliProje && (
              <div style={{ background: "#FFFFFF", borderRadius: 14, border: "1px solid #E4DFD1", padding: 20 }}>
                {/* EKLENDİ (15 Ağu 2026, Bedirhan'ın bildirdiği hata: "projenin
                    üstüne tıkladığımda kapanmıyor, sayfa küçülmesi olmuyor yeni
                    projeye geçmek için"): açık, tıklanır "panoya dön" linki —
                    proje kartına tekrar tıklamanın (yukarıda toggle edildi)
                    yanı sıra ikinci bir yol. */}
                {/* ── SAĞ ÜST: Yazar ata / Sayfaları paylaş (25 Ağu 2026) ──
                    Yazar süreci ve sayfa paylaşımı artık projenin içinde,
                    belirgin biçimde. "Yeni yazar süreci başlat" ayrı kutusu kalktı. */}
                <div style={{ float: "right", maxWidth: 340, textAlign: "right" }}>
                  {!yazarPanelAcik ? (
                    <Btn small variant="primary" onClick={() => { setYazarPanelAcik(true); if (!yazarListe) yazarlariCek(); }}>
                      <Simge ad="kutuphane" />Yazar ata / Sayfa paylaş
                    </Btn>
                  ) : (
                    <div style={{ background: "#FFFFFF", border: "1px solid #E4DFD1", borderRadius: 12,
                      padding: 12, textAlign: "left", boxShadow: "0 8px 24px rgba(12,18,34,.10)", minWidth: 300 }}>
                      <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
                        <b style={{ fontSize: 13 }}>Yazara ata</b>
                        <span style={{ flex: 1 }} />
                        <span onClick={() => { setYazarPanelAcik(false); setAtaMesaj(null); }}
                          style={{ cursor: "pointer", color: "#6f6f6c", fontSize: 18, lineHeight: 1 }}>×</span>
                      </div>
                      <select value={seciliAtaYazar} onChange={(e) => setSeciliAtaYazar(e.target.value)}
                        style={{ width: "100%", padding: "8px 10px", borderRadius: 8, fontSize: 13,
                          border: "1px solid #E4DFD1", marginBottom: 8 }}>
                        <option value="">— yazar seçin —</option>
                        {(yazarListe || []).map((y) => (
                          <option key={y.id} value={y.id}>{y.name} ({y.username})</option>
                        ))}
                      </select>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <Btn small variant="primary" disabled={!seciliAtaYazar || ataCalisan === "ata"}
                          onClick={projedenYazarAta}>
                          {ataCalisan === "ata" ? "Başlatılıyor…" : "Yazar ata (süreci başlat)"}
                        </Btn>
                        <Btn small variant="ghost" disabled={!seciliAtaYazar || ataCalisan === "paylas"}
                          onClick={projedenSayfaPaylas}>
                          {ataCalisan === "paylas" ? "Paylaşılıyor…" : "Sayfaları paylaş/güncelle"}
                        </Btn>
                      </div>
                      <div style={{ fontSize: 11, color: "#6f6f6c", marginTop: 8, lineHeight: 1.5 }}>
                        "Yazar ata" projedeki karakter kadrosuyla yazarın sürecini başlatır
                        (yazar stili seçer → karakterler üretilir → onaylar). "Sayfaları paylaş"
                        çizilmiş sayfaları yazara açar.
                      </div>
                      {ataMesaj && (
                        <div style={{ marginTop: 8, fontSize: 12, padding: "7px 10px", borderRadius: 8,
                          color: ataMesaj.ok ? "#2E7D32" : "#C0392B",
                          background: ataMesaj.ok ? "#E8F3EC" : "#FDECEC",
                          border: `1px solid ${ataMesaj.ok ? "#A8D5B8" : "#E3B4B4"}` }}>{ataMesaj.text}</div>
                      )}
                    </div>
                  )}
                </div>
                <span onClick={() => { setSeciliId(null); setSeciliProje(null); }}
                  style={{ fontSize: 12, color: "#6f6f6c", cursor: "pointer", display: "inline-block", marginBottom: 10 }}>
                  ← Proje Panosuna Dön
                </span>
                {/* Kitap adı serif: bu bir ÜRÜN adı, arayüz etiketi değil. */}
                <div style={{ fontFamily: "var(--f-baslik)", fontWeight: 400, fontSize: 28,
                  letterSpacing: "-.01em", marginBottom: 2 }}>{seciliProje.kitapAdi}</div>
                <div style={{ fontSize: 12, color: "#6f6f6c", marginBottom: 14 }}>
                  {(seciliProje.karakterler || []).length} karakter{" · "}{(seciliProje.spreadler || []).length} sayfa çifti
                  {kaydediliyor && <span style={{ color: "#9a9a96" }}> · kaydediliyor…</span>}
                </div>
                <AsamaRayi asama={seciliProje.asama} />

                {/* EKLENDİ (18 Ağu 2026, "sayfayı kaydet olmalı, kaydettiğim
                    zaman öyle kalmalı"): kaydın sunucuya gerçekten yazılıp
                    yazılmadığı artık görünüyor. Daha önce başarısız bir kayıt
                    sessizce geçiyordu; ekranda değişiklik duruyor, sunucuda
                    durmuyordu. */}
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14,
                  padding: "8px 12px", borderRadius: 10,
                  background: kayitDurumu === "kaydedildi" ? "#E8F3EC"
                            : kayitDurumu === "hata" || kayitDurumu === "geri-alindi" ? "#FDECEC"
                            : "#F5F2EC",
                  border: `1px solid ${kayitDurumu === "kaydedildi" ? "#A8D5B8"
                            : kayitDurumu === "hata" || kayitDurumu === "geri-alindi" ? "#E3B4B4" : "#E4DFD1"}` }}>
                  <button style={{ ...stil.buton, fontSize: 12, padding: "7px 16px",
                    ...(kayitDurumu === "kaydediliyor" ? stil.butonPasif : {}) }}
                    disabled={kayitDurumu === "kaydediliyor"}
                    onClick={() => metaKaydet(seciliProje)}>
                    {kayitDurumu === "kaydediliyor" ? "Kaydediliyor…" : <><Simge ad="kaydet" />Sayfayı Kaydet</>}
                  </button>
                  <button style={{ ...stil.buton, fontSize: 12, padding: "7px 14px" }}
                    title="Tüm sahne promptlarını ve görsel adreslerini tek JSON dosyası olarak indirir"
                    onClick={projeyiDisaAktar}>
                    <Simge ad="disaAktar" />Analiz için dışa aktar
                  </button>
                  <span style={{ fontSize: 12,
                    color: kayitDurumu === "kaydedildi" ? "#1E5E30"
                         : kayitDurumu === "hata" || kayitDurumu === "geri-alindi" ? "#8B2E2E" : "#6f6f6c" }}>
                    {kayitDurumu === "kaydedildi" ? `✓ Sunucuya kaydedildi${sonKayitZamani ? " · " + sonKayitZamani.toLocaleTimeString("tr-TR") : ""} — çıkıp girsen de böyle kalır.`
                     : kayitDurumu === "hata" ? "✖ KAYDEDİLMEDİ — yukarıdaki hata mesajına bak."
                     : kayitDurumu === "geri-alindi" ? "↩ Kayıt iptal edildi, ekran sunucudaki hâle döndü."
                     : kayitDurumu === "kaydediliyor" ? "Yazılıyor…"
                     : "Değişiklikler alan dışına çıkınca ve her üretimde otomatik kaydedilir."}
                  </span>
                </div>

                {/* EKLENDİ (18 Ağu 2026): FONT UYARISI. Capriola yüklenmezse
                    kitap yedek fontla basılır ve sayfa düzeni değişir —
                    bu sessizce olamaz. */}
                {fontUyarisi && (
                  <div style={{ marginBottom: 12, padding: "10px 13px", borderRadius: 10, fontSize: 12.5, lineHeight: 1.55,
                    background: "#FDECEC", border: "1px solid #E3B4B4", color: "#8B2E2E" }}>
                    <b>Yazı tipi sorunu.</b> {fontUyarisi}
                  </div>
                )}

                {/* EKLENDİ (18 Ağu 2026): ARKA PLAN HATALARI. Önceden başka
                    projedeyken oluşan hatalar hiçbir yere gitmiyordu. */}
                {uretimHatalari.length > 0 && (
                  <div style={{ marginBottom: 12, padding: "10px 13px", borderRadius: 10, fontSize: 12,
                    background: "#FDECEC", border: "1px solid #E3B4B4", color: "#8B2E2E" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <b>{uretimHatalari.length} üretim hatası</b>
                      <span onClick={() => setUretimHatalari([])} style={{ marginLeft: "auto", cursor: "pointer", fontSize: 11.5, textDecoration: "underline" }}>temizle</span>
                    </div>
                    <div style={{ marginTop: 6, maxHeight: 130, overflowY: "auto" }}>
                      {uretimHatalari.map((h, i) => (
                        <div key={i} style={{ fontSize: 11.5, paddingTop: 3 }}>
                          <span style={{ color: "#a06060" }}>{h.zaman.toLocaleTimeString("tr-TR")} · proje {h.projeId} · </span>
                          <b>{h.nerede}</b> — {h.mesaj}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* EKLENDİ (14 Ağu 2026): ① STİL SEÇİMİ aşaması — gerçek akış.
                    Bağımsız araçtaki mantıkla aynı: bir örnek sahne yazılır,
                    3 stil adayı için o sahne üretilir, biri onaylanınca
                    "onaylananStilEtiket" + "stilTanimi" kilitlenir (STYLE
                    LOCK) ve aşama karaktere geçer. */}
                {/* EKLENDİ (15 Ağu 2026, Bedirhan'ın yeni akış talebi: "önce
                    metin yüklenmeli, sahneler otomatik hazırlanıp onaylanmalı,
                    sonra stil, sonra karakter, sonra kitap üretimi"): YENİ ①
                    aşama — Metin ve Sahneler. Kitap Bilgileri + Kitap Metni +
                    "Sahneleri Otomatik Doldur" (Sahneler'den taşındı) + sayfa
                    çiftlerinin gözden geçirme/düzenleme listesi (henüz görsel
                    üretim yok — stil henüz seçilmedi) + onayla, stile geç. */}
                {seciliProje.asama === "metin" && (
                  <div>
                    <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 18, border: "1px solid #E4DFD1", marginBottom: 16 }}>
                      <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14, marginBottom: 10 }}>Kitap Bilgileri</div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
                        <input style={stil.input} placeholder="Yazar adı" value={seciliProje.yazarAdi || ""}
                          onChange={(e) => setSeciliProje({ ...seciliProje, yazarAdi: e.target.value })} onBlur={() => metaKaydet(seciliProje)} />
                        <select style={stil.input} value={seciliProje.model || "gpt-image-2"}
                          onChange={(e) => { const gm = { ...seciliProje, model: e.target.value }; setSeciliProje(gm); metaKaydet(gm); }}>
                          <option value="gpt-image-2">gpt-image-2 (önerilen)</option>
                          <option value="gpt-image-1-mini">gpt-image-1-mini (ucuz/deneme)</option>
                        </select>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
                        <select style={stil.input} value={seciliProje.kalite || "low"}
                          onChange={(e) => { const gm = { ...seciliProje, kalite: e.target.value }; setSeciliProje(gm); metaKaydet(gm); }}>
                          <option value="low">Düşük — sadece taslak</option>
                          <option value="medium">Orta — baskı için asgari</option>
                          <option value="high">Yüksek — baskı önerilen</option>
                        </select>
                        <select style={stil.input} value={seciliProje.boyut || "1024x1536"}
                          onChange={(e) => { const gm = { ...seciliProje, boyut: e.target.value }; setSeciliProje(gm); metaKaydet(gm); }}>
                          <option value="1024x1536">1024×1536 (dikey)</option>
                          <option value="1024x1024">1024×1024 (kare) — 130 dpi, sadece test</option>
                          <option value="2048x2048">2048×2048 (kare) — 260 dpi ✔ baskı</option>
                          <option value="2048x3072">2048×3072 (dikey) — 260 dpi ✔ baskı</option>
                          <option value="3072x2048">3072×2048 (yatay) — 260 dpi ✔ baskı</option>
                        </select>
                        <input style={stil.input} placeholder="Genişlik (cm)" value={seciliProje.ozellikler?.genislikCm || ""}
                          onChange={(e) => ozellikGuncelle("genislikCm", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                        <input style={stil.input} placeholder="Yükseklik (cm)" value={seciliProje.ozellikler?.yukseklikCm || ""}
                          onChange={(e) => ozellikGuncelle("yukseklikCm", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                      </div>

                      {/* EKLENDİ (16 Ağu 2026): "en ucuzu seçtik ama görseller
                          kalitesiz geldi" — sebebi buydu. "Düşük" ayarı test
                          içindir; basılacak bir kitapta yetersiz kalır. Seçim
                          engellenmiyor, ama SONUCU ÖNCEDEN yazılıyor. */}
                      {(seciliProje.kalite || "low") === "low" && (
                        <div style={{ marginTop: 8, padding: "9px 12px", borderRadius: 8, fontSize: 12, lineHeight: 1.55,
                                      background: "#FFF4E5", border: "1px solid #F0C48A", color: "#7A4A12" }}>
                          <b>Kalite “Düşük” — baskı için yetersiz.</b> Bu ayar sahne ve metin yerleşimini ucuza denemek içindir;
                          çıkan görsellerde detay kaybı ve bulanıklık normaldir. Basılacak sayfalar için <b>Orta</b> ya da <b>Yüksek</b> seçilmeli.
                          {(() => {
                            const b = seciliProje.yayilimBoyutu || "3840x1920";
                            const t = FIYAT_TABLOSU[seciliProje.model] || FIYAT_TABLOSU["gpt-image-2"];
                            const olcek = boyutMP(b) / REFERANS_MP;
                            const adet = (seciliProje.spreadler || []).length || 1;
                            const hesap = (k) => (t.diger[k] * olcek * 1.15 * adet);
                            return (
                              <div style={{ marginTop: 6, color: "#6b4a20" }}>
                                {adet} sayfa çifti · {b} için tahmini toplam —
                                {" "}düşük <b>${hesap("low").toFixed(2)}</b> ·
                                {" "}orta <b>${hesap("medium").toFixed(2)}</b> ·
                                {" "}yüksek <b>${hesap("high").toFixed(2)}</b>
                                <div style={{ fontSize: 11, marginTop: 3, color: "#8a6a3a" }}>
                                  Liste fiyatlarından hesaplanmış tahmindir, fatura değildir.
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      )}                      <p style={{ fontSize: 11, color: "#6f6f6c", marginTop: 8, marginBottom: 0 }}>
                        Düşük kalite ile ucuza test edip beğendiğinde, Kitap Üretimi aşamasındaki "Tümünü Yeniden Üret" ile orta/yükseğe geçebilirsin.
                        ISBN, basım tarihi gibi diğer künye bilgileri Kitap Üretimi aşamasında.
                      </p>
                    </div>

                    <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 18, border: "1px solid #E4DFD1", marginBottom: 16 }}>
                      <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Kitap Metni</div>
                      <div style={{ fontSize: 12, color: "#6f6f6c", marginBottom: 12 }}>
                        Tam kitap metnini yükle (.docx/.txt) ya da yapıştır. "Sahneleri otomatik doldur" metni sayfa çiftlerine böler
                        (orijinal metni bölerek, uydurmadan), karakterleri tespit eder ve arka kapak yazısını üretir.
                      </div>
                      <label style={{ display: "inline-block", fontSize: 12, color: "#18181a", border: "1.5px solid #F4A83E", borderRadius: 100, padding: "8px 16px", cursor: "pointer", marginBottom: 10 }}>
                        Dosya seç (.docx / .txt)
                        <input type="file" accept=".docx,.txt" style={{ display: "none" }} onChange={kitapMetniDosyaSecildi} />
                      </label>
                      <textarea style={{ ...stil.input, minHeight: 110, marginTop: 8 }}
                        placeholder="Ya da kitabın tam metnini buraya yapıştır…"
                        value={seciliProje.kitapMetni || ""}
                        onChange={(e) => setSeciliProje({ ...seciliProje, kitapMetni: e.target.value })}
                        onBlur={() => metaKaydet(seciliProje)} />
                      <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
                        <input style={{ ...stil.input, width: 160 }} type="number" placeholder="Hedef iç sayfa (örn. 32)"
                          value={seciliProje.hedefSayfaSayisi || ""}
                          onChange={(e) => setSeciliProje({ ...seciliProje, hedefSayfaSayisi: e.target.value })}
                          onBlur={() => metaKaydet(seciliProje)} />
                        <button style={{ ...stil.buton, ...(sahnelerDolduruluyorMu ? stil.butonPasif : {}) }}
                          disabled={sahnelerDolduruluyorMu} onClick={sahneleriOtomatikDoldur}>
                          {sahnelerDolduruluyorMu ? "Sahnelere ayrılıyor..." : "Sahneleri Otomatik Doldur"}
                        </button>
                      </div>
                      {sahnelerDurumMetni && <div style={{ fontSize: 12, color: "#6f6f6c", marginTop: 8 }}>{sahnelerDurumMetni}</div>}
                    </div>

                    {(seciliProje.spreadler || []).length > 0 && (
                      <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 18, border: "1px solid #E4DFD1", marginBottom: 16 }}>
                        <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
                          Sahneleri Gözden Geçir ve Onayla
                        </div>
                        <div style={{ fontSize: 12, color: "#6f6f6c", marginBottom: 12 }}>
                          Görsel üretimi henüz başlamadı (stil ve karakterler sonraki aşamalarda seçilecek) — burada sadece sahne
                          tarifini ve sayfa metnini gözden geçirip düzeltebilirsin. {(seciliProje.karakterler || []).length} karakter
                          otomatik tespit edildi, ② Karakter aşamasında göreceksin.
                        </div>
                        {(seciliProje.spreadler || []).map((s, idx) => {
                          const { solSayfa, sagSayfa } = spreadNumaralariGetir(idx);
                          return (
                            <div key={idx} style={{ background: "#FFFFFF", border: "1.5px solid #E4DFD1", borderRadius: 12, padding: 14, marginBottom: 10 }}>
                              <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13, marginBottom: 8, color: "#6f6f6c" }}>Sayfa {solSayfa} — {sagSayfa}</div>
                              <textarea style={{ ...stil.input, minHeight: 50 }} placeholder="Sahne (iki sayfaya birden yayılan tek kompozisyon)"
                                value={s.sahne} onChange={(e) => spreadAlanGuncelle(idx, "sahne", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />

                              {/* EKLENDİ (18 Ağu 2026): sahne şartnamesinin
                                  görünür hâli. Neyin gönderildiğini bilmeden
                                  neden bozuk çıktığını anlamak imkânsızdı. */}
                              <SahneDenetimi s={s} karakterler={seciliProje.karakterler || []} />

                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 8 }}>
                                <textarea style={{ ...stil.input, minHeight: 40 }} placeholder="Sol sayfa metni" value={s.solMetin}
                                  onChange={(e) => spreadAlanGuncelle(idx, "solMetin", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                                <textarea style={{ ...stil.input, minHeight: 40 }} placeholder="Sağ sayfa metni" value={s.sagMetin}
                                  onChange={(e) => spreadAlanGuncelle(idx, "sagMetin", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                              </div>
                              <span onClick={() => spreadSil(idx)} style={{ color: "#C0392B", cursor: "pointer", fontSize: 12, display: "inline-block", marginTop: 8 }}>Bu sayfa çiftini sil</span>
                            </div>
                          );
                        })}
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <button style={stil.buton} onClick={spreadEkle}>+ Sayfa Çifti Ekle</button>
                        {/* Kaybolan görseller buradan bulunur — depodaki hiçbir
                            dosya silinmedi, yalnız sayfa bağlantıları gitti. */}
                        <button style={{ ...stil.buton }}
                          onClick={() => { setDepoAcik({ mod: "gozat" }); if (!depoVeri) depoYukle(); }}>
                          <Simge ad="depo" />Görsel Deposu (eski üretimler)
                        </button>
                      </div>
                      </div>
                    )}

                    <button style={{ ...stil.butonAna }} onClick={stileGec}>
                      Sahneleri Onayla, Stile Geç →
                    </button>
                  </div>
                )}

                {/* EKLENDİ (14 Ağu 2026): ② STİL SEÇİMİ aşaması — gerçek akış.
                    Bağımsız araçtaki mantıkla aynı: bir örnek sahne yazılır,
                    3 stil adayı için o sahne üretilir, biri onaylanınca
                    "onaylananStilEtiket" + "stilTanimi" kilitlenir (STYLE
                    LOCK) ve aşama karaktere geçer. DEĞİŞTİRİLDİ (15 Ağu):
                    Kitap Bilgileri artık ① Metin aşamasında — burada sadece
                    örnek sahne + stil adayları var. */}
                {seciliProje.asama === "stil" && (
                  <div>
                    <textarea
                      value={seciliProje.ornekSahne || ""}
                      onChange={(e) => setSeciliProje({ ...seciliProje, ornekSahne: e.target.value })}
                      onBlur={() => metaKaydet()}
                      placeholder="Örnek sahne (stil testleri için) — örn. &quot;Küçük bir kahverengi ayı yavrusu güneşli bir orman açıklığında duruyor&quot;"
                      style={{ ...stil.input, minHeight: 60, resize: "vertical", marginBottom: 16 }}
                    />
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
                      {(seciliProje.stilAdaylari || []).map((aday, idx) => (
                        <div key={idx} style={{ background: "#FFFFFF", border: "1.5px solid #E4DFD1", borderRadius: 12, padding: 12,
                          ...(seciliProje.onaylananStilEtiket === aday.etiket ? { borderColor: "#4FAF7A", borderWidth: 2 } : {}) }}>
                          <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13, marginBottom: 6 }}>{aday.etiket}</div>
                          <div style={{ fontSize: 11, color: "#6f6f6c", marginBottom: 8, lineHeight: 1.5, minHeight: 55 }}>{aday.stilTanimi}</div>
                          {aday.gorselUrl && <img src={kucukAdres(aday.gorselUrl)} alt={aday.etiket} loading="lazy" decoding="async" style={{ width: "100%", borderRadius: 8, marginBottom: 8 }} />}
                          {!aday.gorselUrl ? (
                            <button style={{ ...stil.buton, width: "100%", fontSize: 11, padding: "8px 10px",
                              ...(stilUretiliyorIdx !== null ? stil.butonPasif : {}) }}
                              disabled={stilUretiliyorIdx !== null} onClick={() => stilOrnegiUret(idx)}>
                              {stilUretiliyorIdx === idx ? "Üretiliyor..." : "Örnek Üret"}
                            </button>
                          ) : seciliProje.onaylananStilEtiket === aday.etiket ? (
                            <div style={{ ...stil.rozet, width: "100%", textAlign: "center", boxSizing: "border-box" }}>✓ Onaylandı</div>
                          ) : (
                            <button style={{ ...stil.buton, width: "100%", fontSize: 11, padding: "8px 10px" }}
                              onClick={() => stiliOnayla(idx)}>
                              Bu Stili Onayla
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* EKLENDİ (14 Ağu 2026): ③ KARAKTER aşaması — gerçek akış.
                    Karakter ekle (isim + açıklama), her biri için onaylı
                    stille bir referans görsel üret, en az bir karakter
                    varsa sahnelere geç. */}
                {seciliProje.asama === "karakter" && (

                  <div>
                    <div style={{ fontSize: 12, color: "#4FAF7A", marginBottom: 14 }}>
                      ✓ Stil onaylandı — <b>{seciliProje.onaylananStilEtiket}</b>
                    </div>
                    <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
                      <input style={stil.input} placeholder="Karakter adı (örn. Zeynep)"
                        value={yeniKarakterAd} onChange={(e) => setYeniKarakterAd(e.target.value)} />
                      <input style={stil.input} placeholder="Açıklama (örn. 7 yaşında, kısa siyah saçlı, kırmızı önlüklü)"
                        value={yeniKarakterAciklama} onChange={(e) => setYeniKarakterAciklama(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && karakterEkle()} />
                      <button style={{ ...stil.buton, whiteSpace: "nowrap" }} onClick={karakterEkle}>+ Ekle</button>
                    </div>

                    {!(seciliProje.karakterler || []).length && (
                      <div style={{ fontSize: 13, color: "#6f6f6c", marginBottom: 16 }}>Henüz karakter eklenmedi.</div>
                    )}
                    {/* ÖLÇEK TABLOSU — devamlılığın en etkili tek hamlesi */}
                    <div style={{ marginBottom: 16, padding: "12px 14px", borderRadius: 10,
                      background: seciliProje.olcekTablosuUrl ? "#E8F3EC" : "#FFFBF4",
                      border: `1px solid ${seciliProje.olcekTablosuUrl ? "#A8D5B8" : "#F0C48A"}` }}>
                      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                        <b style={{ fontSize: 13, color: seciliProje.olcekTablosuUrl ? "#1E5E30" : "#7A4A12" }}>
                          <Simge ad="cetvel" />Ölçek Tablosu {seciliProje.olcekTablosuUrl ? "✔ hazır" : "— henüz yok"}
                        </b>
                        <button style={{ ...stil.buton, fontSize: 12, padding: "6px 14px", ...(olcekUretiliyorMu ? stil.butonPasif : {}) }}
                          disabled={olcekUretiliyorMu} onClick={olcekTablosuUret}>
                          {olcekUretiliyorMu ? "Üretiliyor…" : seciliProje.olcekTablosuUrl ? "Yeniden üret (ücretli)" : "Üret (ücretli)"}
                        </button>
                        {seciliProje.olcekTablosuUrl && (
                          <span onClick={() => setBuyukGorsel({ url: seciliProje.olcekTablosuUrl, baslik: "Ölçek tablosu" })}
                            style={{ fontSize: 12, color: "#3E8ED0", cursor: "pointer" }}>⤢ Gör</span>
                        )}
                      </div>
                      <div style={{ fontSize: 11.5, color: seciliProje.olcekTablosuUrl ? "#3f6a4c" : "#8a6a3a", marginTop: 5, lineHeight: 1.55 }}>
                        Tüm karakterlerin <b>doğru göreli boyutta</b> yan yana durduğu tek referans kare. Varsa
                        her sayfaya gönderilir — model "aslan zebradan ne kadar büyük" sorusunu her sayfada
                        yeniden tahmin etmez. <b>"Aslan bazen küçük bazen büyük" sorununun doğrudan karşılığı.</b>
                        {seciliProje.olcekTablosuUrl && <> Şu an her üretime ekleniyor.</>}
                      </div>
                      {seciliProje.olcekTablosuUrl && (
                        <img src={kucukAdres(seciliProje.olcekTablosuUrl)} alt="Ölçek tablosu" loading="lazy" decoding="async"
                          style={{ width: "100%", maxWidth: 520, marginTop: 8, borderRadius: 8, border: "1px solid #E4DFD1", cursor: "zoom-in" }}
                          onClick={() => setBuyukGorsel({ url: seciliProje.olcekTablosuUrl, baslik: "Ölçek tablosu" })} />
                      )}
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 12, marginBottom: 20 }}>
                      {(seciliProje.karakterler || []).map((k, idx) => (
                        <div key={idx} style={{ background: "#FFFFFF", border: "1.5px solid #E4DFD1", borderRadius: 12, padding: 12 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                            <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13 }}>{k.ad}</div>
                            <span onClick={() => karakterSil(idx)} style={{ color: "#C0392B", cursor: "pointer", fontSize: 12 }}>✕</span>
                          </div>
                          {/* EKLENDİ (18 Ağu 2026 — denetim maddesi 69, en
                              önemli eksik): künye alanları YALNIZ ayrıştırıcıdan
                              yazılabiliyordu. Zebra projesinde 9 karakterin
                              9'unun da tanımı boştu; kullanıcı boşluğu görüyor
                              ama DOLDURAMIYORDU. Tek çare metni yeniden
                              ayrıştırmaktı, o da tüm görselleri siliyordu.
                              "Karakter devamlılığı yok" şikâyetinin doğrudan
                              sebebi buydu. */}
                          <KarakterKunyesi
                            k={k} idx={idx} stil={stil}
                            guncelle={(alan, deger) => {
                              const yeni = (seciliProje.karakterler || []).map((kk, i) => i === idx ? { ...kk, [alan]: deger } : kk);
                              const meta = { ...seciliProje, karakterler: yeni };
                              setSeciliProje(meta);
                              if (seciliId) aktifUretimVerisiRef.current[seciliId] = meta;
                              return meta;
                            }}
                            kaydet={() => metaKaydet(seciliProje)} />
                          {k.gorselUrl && (
                            <div style={{ marginBottom: 8 }}>
                              <img src={kucukAdres(k.gorselUrl)} alt={`${k.ad} referans görseli`} loading="lazy" decoding="async" style={{ width: "100%", borderRadius: 8, cursor: "zoom-in" }} onClick={() => setBuyukGorsel({ url: k.gorselUrl, baslik: k.ad })} />
                              <span onClick={() => gorselIndir(k.gorselUrl, `karakter-${k.ad}`)} style={{ fontSize: 10, color: "#3E8ED0", cursor: "pointer", display: "inline-block", marginTop: 2 }}>İndir</span>
                              <span onClick={() => kutuphaneyeKaydet(idx)}
                                style={{ fontSize: 10, color: "#6B4BA8", cursor: "pointer", display: "inline-block", marginTop: 2, marginLeft: 8 }}>Kütüphaneye kaydet</span>
                              <span onClick={() => bolgeDuzeltAc(k.gorselUrl, `${k.ad} referansı`,
                                (p0, yeniUrl) => ({ ...p0, karakterler: p0.karakterler.map((kk, i) =>
                                  i === idx ? { ...kk, gorselUrl: yeniUrl } : kk) }), "karakter-duzeltme")}
                                style={{ fontSize: 10, color: "#B0663A", cursor: "pointer", display: "inline-block", marginTop: 2, marginLeft: 8 }}>Düzelt</span>
                            </div>
                          )}
                          {!k.gorselUrl && (
                            <button style={{ ...stil.buton, width: "100%", fontSize: 11, padding: "8px 10px",
                              ...(karakterUretiliyorIdx !== null ? stil.butonPasif : {}) }}
                              disabled={karakterUretiliyorIdx !== null} onClick={() => karakterGorseliUret(idx)}>
                              {karakterUretiliyorIdx === idx ? "Üretiliyor..." : "Referans Üret"}
                            </button>
                          )}
                          {/* EKLENDİ (14 Ağu 2026): 6. parça — ek poz/ifade. Karakter
                              tutarlılığını güçlendirmek için aynı referansla farklı
                              poz/ifade üretme. */}
                          {k.gorselUrl && (
                            <div style={{ marginTop: 8 }}>
                              <input style={{ ...stil.input, fontSize: 11, padding: "6px 8px" }} placeholder="Ek poz (örn. gülümseyen, yandan)"
                                value={ekPozTarifleri[idx] || ""} onChange={(e) => setEkPozTarifleri((t) => ({ ...t, [idx]: e.target.value }))}
                                onKeyDown={(e) => e.key === "Enter" && ekPozUret(idx)} />
                              <button style={{ ...stil.buton, width: "100%", fontSize: 11, padding: "6px 8px", marginTop: 4,
                                ...(ekPozUretiliyorIdx !== null ? stil.butonPasif : {}) }}
                                disabled={ekPozUretiliyorIdx !== null} onClick={() => ekPozUret(idx)}>
                                {ekPozUretiliyorIdx === idx ? "Üretiliyor..." : "+ Ek Poz Ekle"}
                              </button>
                              {(k.ekPozlar || []).length > 0 && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                                  {k.ekPozlar.map((e, eIdx) => (
                                    <img key={eIdx} src={kucukAdres(e.gorselUrl)} alt={e.tarif} loading="lazy" decoding="async" title={e.tarif + " — kaldırmak için tıkla"} onClick={() => ekPozSil(idx, eIdx)}
                                      style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6, cursor: "pointer", border: "1px solid #E4DFD1" }} />
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {(seciliProje.karakterler || []).length > 0 && (
                      <button style={{ ...stil.butonAna }} onClick={kitapUretimineGec}>
                        Kitap Üretimine Geç →
                      </button>
                    )}
                  </div>
                )}

                {/* DEĞİŞTİRİLDİ (15 Ağu 2026): ④ Kitap Üretimi aşaması, 1. parça —
                    kitap metni yükleme + otomatik sahne bölme. */}
                {seciliProje.asama === "uretim" && (
                  <div style={{ display: "grid", gridTemplateColumns: "196px minmax(0, 1fr)", gap: 18, alignItems: "start" }}>
                    <BolumMenusu bolum={bolum} setBolum={setBolum} proje={seciliProje} />
                    <div style={{ minWidth: 0 }}>
                    {/* Karakter ve sayfa sayısı başlıkta, aşama rayda yazıyor.
                        Burada yalnız RAYDA GÖRÜNMEYEN bilgi kaldı: hangi stil
                        kilitlendi. Aynı sayıyı üçüncü kez yazmıyoruz. */}
                    <div style={{ fontSize: 12.5, color: "#6F6F6C", marginBottom: 14 }}>
                      Onaylanan stil: <b style={{ color: "#18181A" }}>{seciliProje.onaylananStilEtiket}</b>
                    </div>

                    {/* ── bölüm: kunye — display:none ile gizli (unmount DEĞİL):
                        yarım yazılmış metin, bölüm değiştirip dönünce yerinde durur. */}
                    <div style={{ display: bolum === "kunye" ? undefined : "none" }}>
                    {/* EKLENDİ (14 Ağu 2026): ④ Kitap Üretimi, 2. parça — künye + kapaklar */}
                    <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 18, border: "1px solid #E4DFD1", marginBottom: 16 }}>
                      <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14, marginBottom: 10 }}>Özellikler ve Künye</div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 8 }}>
                        <input style={stil.input} placeholder="Genişlik (cm) örn. 20" value={seciliProje.ozellikler?.genislikCm || ""}
                          onChange={(e) => ozellikGuncelle("genislikCm", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                        <input style={stil.input} placeholder="Yükseklik (cm) örn. 20" value={seciliProje.ozellikler?.yukseklikCm || ""}
                          onChange={(e) => ozellikGuncelle("yukseklikCm", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                        <input style={stil.input} placeholder="Basım tarihi örn. 2026" value={seciliProje.ozellikler?.basimTarihi || ""}
                          onChange={(e) => ozellikGuncelle("basimTarihi", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 8 }}>
                        <input style={stil.input} placeholder="ISBN" value={seciliProje.ozellikler?.isbn || ""}
                          onChange={(e) => ozellikGuncelle("isbn", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                        <input style={stil.input} placeholder="Yayınevi" value={seciliProje.ozellikler?.yayinevi || "MST Yayıncılık"}
                          onChange={(e) => ozellikGuncelle("yayinevi", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                        <input style={stil.input} placeholder="Basım adedi" value={seciliProje.ozellikler?.basimAdedi || ""}
                          onChange={(e) => ozellikGuncelle("basimAdedi", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
                        <input style={stil.input} placeholder="İllüstrasyon (kredi)" value={seciliProje.ozellikler?.illustrasyonKredi || "MST Çocuk Stüdyo"}
                          onChange={(e) => ozellikGuncelle("illustrasyonKredi", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                        <input style={stil.input} placeholder="Baskı yeri (matbaa)" value={seciliProje.ozellikler?.baskiYeri || ""}
                          onChange={(e) => ozellikGuncelle("baskiYeri", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                      </div>
                      <input style={{ ...stil.input, marginBottom: 10 }} placeholder="Ek not" value={seciliProje.ozellikler?.ekNot || ""}
                        onChange={(e) => ozellikGuncelle("ekNot", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                      <button style={{ ...stil.buton, ...(kunyeUretiliyorMu ? stil.butonPasif : {}) }} disabled={kunyeUretiliyorMu} onClick={kunyeUret}>
                        {kunyeUretiliyorMu ? "Oluşturuluyor..." : "Künye Sayfasını Oluştur"}
                      </button>
                      {seciliProje.kunyeGorselUrl && (
                        <div style={{ maxWidth: 220, marginTop: 12 }}>
                          <img src={kucukAdres(seciliProje.kunyeGorselUrl)} alt="Künye sayfası" loading="lazy" decoding="async" style={{ width: "100%", borderRadius: 8, display: "block", cursor: "zoom-in" }} onClick={() => setBuyukGorsel({ url: seciliProje.kunyeGorselUrl, baslik: "Künye" })} />
                          <span onClick={() => gorselIndir(seciliProje.kunyeGorselUrl, "kunye")} style={{ fontSize: 11, color: "#3E8ED0", cursor: "pointer", display: "inline-block", marginTop: 4 }}>İndir</span>
                        </div>
                      )}
                    </div>
                    </div>

                    {/* ── bölüm: kapak — display:none ile gizli (unmount DEĞİL):
                        yarım yazılmış metin, bölüm değiştirip dönünce yerinde durur. */}
                    <div style={{ display: bolum === "kapak" ? undefined : "none" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
                      <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 18, border: "1px solid #E4DFD1" }}>
                        <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14, marginBottom: 10 }}>Ön Kapak</div>
                        <textarea style={{ ...stil.input, minHeight: 70 }} placeholder="Kapak görseli ne göstermeli?"
                          value={seciliProje.onKapakSahne || ""} onChange={(e) => setSeciliProje({ ...seciliProje, onKapakSahne: e.target.value })}
                          onBlur={() => metaKaydet(seciliProje)} />
                        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                          <button style={{ ...stil.buton, fontSize: 12, ...(onKapakUretiliyorMu ? stil.butonPasif : {}) }} disabled={onKapakUretiliyorMu} onClick={onKapakUret}>
                            {onKapakUretiliyorMu ? "Üretiliyor..." : "Ön Kapağı Üret"}
                          </button>
                          {seciliProje.onKapakHamUrl && (
                            <button style={{ ...stil.buton, fontSize: 12, ...(onKapakUretiliyorMu ? stil.butonPasif : {}) }} disabled={onKapakUretiliyorMu} onClick={onKapakYaziYenidenYerlestir}>
                              Yazıyı Yenile
                            </button>
                          )}
                        </div>
                        {seciliProje.onKapakGorselUrl && (
                          <div style={{ marginTop: 10 }}>
                            <img src={kucukAdres(seciliProje.onKapakGorselUrl)} alt="Ön kapak" loading="lazy" decoding="async" style={{ width: "100%", borderRadius: 8, cursor: "zoom-in" }} onClick={() => setBuyukGorsel({ url: seciliProje.onKapakGorselUrl, baslik: "Ön kapak" })} />
                            <span onClick={() => gorselIndir(seciliProje.onKapakGorselUrl, "on-kapak")} style={{ fontSize: 11, color: "#3E8ED0", cursor: "pointer", display: "inline-block", marginTop: 4 }}>İndir</span>
                            <span onClick={() => bolgeDuzeltAc(seciliProje.onKapakGorselUrl, "Ön kapak",
                              (p0, yeniUrl) => ({ ...p0, onKapakGorselUrl: yeniUrl }), "on-kapak-duzeltme")}
                              style={{ fontSize: 11, color: "#B0663A", cursor: "pointer", display: "inline-block", marginTop: 4, marginLeft: 10 }}>Bölgeyi düzelt</span>
                          </div>
                        )}
                      </div>
                      <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 18, border: "1px solid #E4DFD1" }}>
                        <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14, marginBottom: 10 }}>Arka Kapak</div>
                        <textarea style={{ ...stil.input, minHeight: 50 }} placeholder="Arka kapak görseli (opsiyonel, boşsa düz zemin)"
                          value={seciliProje.arkaKapakSahne || ""} onChange={(e) => setSeciliProje({ ...seciliProje, arkaKapakSahne: e.target.value })}
                          onBlur={() => metaKaydet(seciliProje)} />
                        <textarea style={{ ...stil.input, minHeight: 60, marginTop: 8 }} placeholder="Arka kapak yazısı"
                          value={seciliProje.kapakArkasiYazisi || ""} onChange={(e) => setSeciliProje({ ...seciliProje, kapakArkasiYazisi: e.target.value })}
                          onBlur={() => metaKaydet(seciliProje)} />
                        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                          <button style={{ ...stil.buton, fontSize: 12, ...(arkaKapakUretiliyorMu ? stil.butonPasif : {}) }} disabled={arkaKapakUretiliyorMu} onClick={arkaKapakUret}>
                            {arkaKapakUretiliyorMu ? "Üretiliyor..." : "Arka Kapağı Üret"}
                          </button>
                          {seciliProje.arkaKapakHamUrl && (
                            <button style={{ ...stil.buton, fontSize: 12, ...(arkaKapakUretiliyorMu ? stil.butonPasif : {}) }} disabled={arkaKapakUretiliyorMu} onClick={arkaKapakYaziYenidenYerlestir}>
                              Yazıyı Yenile
                            </button>
                          )}
                        </div>
                        {seciliProje.arkaKapakGorselUrl && (
                          <div style={{ marginTop: 10 }}>
                            <img src={kucukAdres(seciliProje.arkaKapakGorselUrl)} alt="Arka kapak" loading="lazy" decoding="async" style={{ width: "100%", borderRadius: 8, cursor: "zoom-in" }} onClick={() => setBuyukGorsel({ url: seciliProje.arkaKapakGorselUrl, baslik: "Arka kapak" })} />
                            <span onClick={() => gorselIndir(seciliProje.arkaKapakGorselUrl, "arka-kapak")} style={{ fontSize: 11, color: "#3E8ED0", cursor: "pointer", display: "inline-block", marginTop: 4 }}>İndir</span>
                            <span onClick={() => bolgeDuzeltAc(seciliProje.arkaKapakGorselUrl, "Arka kapak",
                              (p0, yeniUrl) => ({ ...p0, arkaKapakGorselUrl: yeniUrl }), "arka-kapak-duzeltme")}
                              style={{ fontSize: 11, color: "#B0663A", cursor: "pointer", display: "inline-block", marginTop: 4, marginLeft: 10 }}>Bölgeyi düzelt</span>
                          </div>
                        )}
                      </div>
                    </div>
                    </div>

                    {/* EKLENDİ (19 Ağu 2026, tarayıcı denemesinde bulundu):
                        ÜRETİM EKRANINDA KARAKTERLER HİÇ GÖRÜNMÜYORDU.
                        Karakter kartları yalnız ② Karakter aşamasındaydı; sayfa
                        üretirken kullanıcı ne kimlerin çizileceğini görebiliyor
                        ne de referansı olmayan karakteri fark edebiliyordu.
                        Zebra projesinde 9 karakterin 8'inin referanssız kalması
                        tam olarak buradan geçti: uyarı yalnız aşama geçişinde
                        bir kez çıkıyor, sonra bir daha görünmüyordu.
                        Burası şerit hâlinde: kim var, referansı var mı, yoksa
                        tek tuşla üret. */}
                    {/* ── bölüm: karakter — display:none ile gizli (unmount DEĞİL):
                        yarım yazılmış metin, bölüm değiştirip dönünce yerinde durur. */}
                    <div style={{ display: bolum === "karakter" ? undefined : "none" }}>
                    {(seciliProje.karakterler || []).length > 0 && (() => {
                      const kars = seciliProje.karakterler || [];
                      const referanssiz = kars.filter((k) => !k.gorselUrl);
                      // Eksik referans VARSA kutu kırmızı — o gerçek bir uyarı.
                      // Yoksa nötr: her şey yolundayken kutuyu renklendirmek
                      // uyarıyı görünmez kılıyordu.
                      return (
                        <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 14,
                          border: `1px solid ${referanssiz.length ? "#C0392B" : "#E4DFD1"}`, marginBottom: 16 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                            <span style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14 }}>
                              Bu Kitabın Karakterleri
                            </span>
                            <span style={{ fontSize: 11.5, color: "#6f6f6c" }}>
                              Her sayfa üretiminde referansı olan karakterler modele gönderilir.
                            </span>
                            <span style={{ marginLeft: "auto" }}>
                              <span onClick={() => { setKutuphaneAcik(true); kutuphaneyiYukle(""); }}
                                style={{ fontSize: 11.5, color: "#6B4BA8", cursor: "pointer" }}>Kütüphaneden ekle</span>
                            </span>
                          </div>
                          {referanssiz.length > 0 && (
                            <div style={{ background: "#FDECEC", border: "1px solid #E3B4B4", borderRadius: 8,
                              padding: "8px 10px", fontSize: 12, color: "#8B2E2E", marginBottom: 10, lineHeight: 1.55 }}>
                              <b>{referanssiz.map((k) => k.ad).join(", ")}</b> için referans görseli yok.
                              Bu karakterler HER SAYFADA FARKLI görünür — modele "aynı karakter" diyebileceğimiz
                              hiçbir dayanak gitmiyor. Aşağıdan tek tuşla üretebilirsin.
                            </div>
                          )}
                          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                            {kars.map((k, idx) => (
                              <div key={idx} style={{ width: 132, background: "#FFFFFF", borderRadius: 10,
                                border: `1px solid ${k.gorselUrl ? "#E4DFD1" : "#E3B4B4"}`, padding: 8 }}>
                                {k.gorselUrl ? (
                                  <img src={kucukAdres(k.gorselUrl)} alt={`${k.ad} referansı`} loading="lazy" decoding="async"
                                    onClick={() => setBuyukGorsel({ url: k.gorselUrl, baslik: k.ad })}
                                    style={{ width: "100%", height: 96, objectFit: "cover", borderRadius: 6, cursor: "zoom-in", background: "#F3EFE6" }} />
                                ) : (
                                  <div style={{ width: "100%", height: 96, borderRadius: 6, background: "#FDECEC",
                                    display: "grid", placeItems: "center", fontSize: 11, color: "#8B2E2E", textAlign: "center", padding: 6 }}>
                                    referans yok
                                  </div>
                                )}
                                <div style={{ fontSize: 12, fontWeight: 600, marginTop: 6, whiteSpace: "nowrap",
                                  overflow: "hidden", textOverflow: "ellipsis" }} title={k.ad}>{k.ad}</div>
                                {k.olcekCipasi && (
                                  <div style={{ fontSize: 10, color: "#6f6f6c", whiteSpace: "nowrap",
                                    overflow: "hidden", textOverflow: "ellipsis" }} title={k.olcekCipasi}>{k.olcekCipasi}</div>
                                )}
                                {!k.gorselUrl && (
                                  <button style={{ ...stil.buton, width: "100%", fontSize: 10.5, padding: "6px 8px", marginTop: 6,
                                    ...(karakterUretiliyorIdx !== null ? stil.butonPasif : {}) }}
                                    disabled={karakterUretiliyorIdx !== null}
                                    onClick={() => karakterGorseliUret(idx)}>
                                    {karakterUretiliyorIdx === idx ? "Üretiliyor…" : "Referans Üret"}
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                    </div>

                    {/* EKLENDİ (14 Ağu 2026): ③ Sahneler, 3. parça — sayfa çiftleri */}
                    {/* ── bölüm: sayfalar — display:none ile gizli (unmount DEĞİL). */}
                    <div style={{ display: bolum === "sayfalar" ? undefined : "none" }}>
                    {/* Referanssız karakter uyarısı ÜRETİMİN YAPILDIĞI EKRANDA:
                        bölümlere ayırınca Karakterler'deki uyarı gözden
                        kaybolabilirdi — ama sayfa TAM BURADAN üretiliyor. */}
                    {(seciliProje.karakterler || []).some((k) => !k.gorselUrl) && (
                      <div style={{ marginBottom: 12, padding: "10px 12px", borderRadius: 10,
                        background: "#FDECEC", border: "1px solid #E3B4B4", color: "#8B2E2E",
                        fontSize: 12.5, lineHeight: 1.55 }}>
                        <b>{(seciliProje.karakterler || []).filter((k) => !k.gorselUrl).map((k) => k.ad).join(", ")}</b>{" "}
                        için referans görseli yok — bu karakterler her sayfada FARKLI çizilir.{" "}
                        <span onClick={() => setBolum("karakter")}
                          style={{ textDecoration: "underline", cursor: "pointer", fontWeight: 700 }}>
                          Karakterler bölümünde üret
                        </span>
                      </div>
                    )}
                    <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 18, border: "1px solid #E4DFD1", marginBottom: 16 }}>
                      <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Sayfa Çiftleri</div>
                      <div style={{ fontSize: 12, color: "#6f6f6c", marginBottom: 12 }}>
                        Her kart bir sayfa ÇİFTİ (ör. sayfa 2-3). Tek bir geniş görsel üretilip ortadan bölünüyor, kitap açıldığında kesintisiz görünsün diye.
                        Sayfa 1 künye sayfasıdır, çiftler 2. sayfadan başlar.
                      </div>
                        {/* ── SAYFA GEZGİNİ (23 Ağu 2026, onaylı maket) ──
                            Eskiden bütün sayfa çiftleri alt alta tek kaydırmadaydı; 20
                            sayfalık kitapta aranan sayfaya "aşağı inerek" ulaşılıyordu.
                            Artık solda küçük görselli gezgin, sağda YALNIZ seçili çiftin
                            tuvali: bir sayfada çalışırken diğer 19'u ekranda durmuyor. */}
                        <div style={{ display: "grid", gridTemplateColumns: "212px minmax(0, 1fr)", gap: 14, alignItems: "start" }}>
                          <div style={{ position: "sticky", top: 84, display: "flex", flexDirection: "column", gap: 6,
                            maxHeight: "calc(100vh - 130px)", overflowY: "auto", paddingRight: 2 }}>
                            {(seciliProje.spreadler || []).map((s, i) => {
                              const n = spreadNumaralariGetir(i);
                              const bu = i === Math.min(seciliSpreadIdx, (seciliProje.spreadler || []).length - 1);
                              const hazir = s.solGorselUrl && s.sagGorselUrl;
                              return (
                                <button key={i} type="button" onClick={() => setSeciliSpreadIdx(i)}
                                  aria-current={bu ? "true" : undefined}
                                  style={{ display: "flex", gap: 8, alignItems: "center", textAlign: "left", padding: 6,
                                    borderRadius: 10, cursor: "pointer",
                                    border: `1px solid ${bu ? "#A9762F" : "#E4DFD1"}`,
                                    background: bu ? "#F5F0E4" : "#FFFFFF" }}>
                                  <span style={{ width: 52, height: 30, flexShrink: 0, borderRadius: 4, overflow: "hidden",
                                    background: "#F3EFE6", border: "1px solid #E4DFD1", display: "grid", placeItems: "center" }}>
                                    {s.solGorselUrl
                                      ? <img src={kucukAdres(s.solGorselUrl)} alt="" loading="lazy" decoding="async"
                                          style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                      : <span style={{ fontSize: 9, color: "#9A9A96" }}>boş</span>}
                                  </span>
                                  <span style={{ minWidth: 0 }}>
                                    <span style={{ display: "block", fontSize: 12, fontWeight: bu ? 700 : 500 }}>
                                      Sayfa {n.solSayfa}–{n.sagSayfa}
                                    </span>
                                    {/* Durum yalnız renkle DEĞİL kelimeyle: renk körü de okusun. */}
                                    <span style={{ display: "block", fontSize: 10.5, color: hazir ? "#1E5E30" : "#7A4A12" }}>
                                      {hazir ? (s.yaziBasildi ? "görsel + yazı" : "yazı basılmadı") : "görsel eksik"}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                            {/* Yeni çift: ekle VE ona geç — eklediğin şeyi görmelisin. */}
                            <button style={{ ...stil.buton, fontSize: 12 }}
                              onClick={() => { const yeniIdx = (seciliProje.spreadler || []).length; spreadEkle(); setSeciliSpreadIdx(yeniIdx); }}>
                              + Sayfa Çifti Ekle
                            </button>
                          </div>
                          <div style={{ minWidth: 0 }}>
                      {(seciliProje.spreadler || []).map((s, idx) => {
                        {/* Gezgin varken yalnız SEÇİLİ çift çizilir — 40 kartlık liste bitti. */}
                        if (idx !== Math.min(seciliSpreadIdx, (seciliProje.spreadler || []).length - 1)) return null;
                        const { solSayfa, sagSayfa } = spreadNumaralariGetir(idx);
                        return (
                          // mst-spread-kart: content-visibility:auto. 40 sayfalık bir
                          // projede ekran dışındaki kartların düzeni ve boyaması
                          // hiç hesaplanmıyor — sanallaştırmanın kazancının çoğunu,
                          // sanallaştırmanın kırılganlığı (kaydırma sıçraması,
                          // Ctrl+F ile arayamama, yazdırmada eksik içerik) olmadan
                          // veriyor. contain-intrinsic-size kaydırma çubuğunun
                          // zıplamasını önlüyor.
                          <div key={idx} className="mst-spread-kart" style={{ background: "#FFFFFF", border: "1.5px solid #E4DFD1", borderRadius: 12, padding: 14, marginBottom: 10 }}>
                            <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 13, marginBottom: 8, color: "#6f6f6c" }}>Sayfa {solSayfa} — {sagSayfa}</div>
                            {/* ── TUVAL + DENETÇİ (23 Ağu 2026, onaylı maket) ──
                                Solda görsel (tuval), sağda 340px denetçi: sahne, metinler ve
                                eylemler. Eskiden hepsi alt altaydı; görsele bakarken metin
                                ekran dışında kalıyor, karşılaştırma yapılamıyordu. */}
                            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 340px", gap: 14, alignItems: "start" }}>
                            <div style={{ minWidth: 0, order: 2 }}>
                            <textarea style={{ ...stil.input, minHeight: 60 }} placeholder="Sahne (iki sayfaya birden yayılan tek kompozisyon)"
                              value={s.sahne} onChange={(e) => spreadAlanGuncelle(idx, "sahne", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 8 }}>
                              <div>
                                <textarea style={{ ...stil.input, minHeight: 50 }} placeholder="Sol sayfa metni" value={s.solMetin}
                                  onChange={(e) => spreadAlanGuncelle(idx, "solMetin", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                                <label style={{ fontSize: 11, color: "#6f6f6c", display: "flex", alignItems: "center", gap: 4, marginTop: 4 }}>
                                  <input type="checkbox" checked={s.solMetinsiz} onChange={(e) => metaKaydet(spreadAlanGuncelle(idx, "solMetinsiz", e.target.checked))} /> Sol sayfa metinsiz
                                </label>
                              </div>
                              <div>
                                <textarea style={{ ...stil.input, minHeight: 50 }} placeholder="Sağ sayfa metni" value={s.sagMetin}
                                  onChange={(e) => spreadAlanGuncelle(idx, "sagMetin", e.target.value)} onBlur={() => metaKaydet(seciliProje)} />
                                <label style={{ fontSize: 11, color: "#6f6f6c", display: "flex", alignItems: "center", gap: 4, marginTop: 4 }}>
                                  <input type="checkbox" checked={s.sagMetinsiz} onChange={(e) => metaKaydet(spreadAlanGuncelle(idx, "sagMetinsiz", e.target.checked))} /> Sağ sayfa metinsiz
                                </label>
                              </div>
                            </div>
                            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                              <button style={{ ...stil.buton, fontSize: 12, ...(spreadUretiliyorIdx !== null ? stil.butonPasif : {}) }}
                                disabled={spreadUretiliyorIdx !== null} onClick={() => spreadUret(idx)}>
                                {spreadUretiliyorIdx === idx ? "Üretiliyor..." : "Bu Sayfa Çiftini Üret"}
                              </button>
                              {/* Görseli olmayan sayfa için kurtarma yolu: depoda
                                  duran eski üretimi yeniden bağla — ücret yok. */}
                              {!s.solGorselUrl && (
                                <>
                                  <button style={{ ...stil.buton, fontSize: 12 }}
                                    onClick={() => { setDepoAcik({ mod: "ata", idx, taraf: "sol" }); if (!depoVeri) depoYukle(); }}>
                                    Sol sayfayı depodan seç
                                  </button>
                                  <button style={{ ...stil.buton, fontSize: 12 }}
                                    onClick={() => { setDepoAcik({ mod: "ata", idx, taraf: "sag" }); if (!depoVeri) depoYukle(); }}>
                                    Sağ sayfayı depodan seç
                                  </button>
                                </>
                              )}
                              {s.solGorselUrl && (
                                <button style={{ ...stil.buton, fontSize: 12, ...(spreadUretiliyorIdx !== null ? stil.butonPasif : {}) }}
                                  disabled={spreadUretiliyorIdx !== null} onClick={() => spreadMetniYenidenYerlestir(idx)}>
                                  Metni Yenile
                                </button>
                              )}
                              {/* EKLENDİ (18 Ağu 2026, "görsel oluşturulmuş ama
                                  hatalı, tekrar oluştur veya sayfanın görselini
                                  sil diyemiyorum"): iki ayrı yol, ikisi de açık
                                  isimli. Yeniden üret ÜCRETLİ olduğu için öyle
                                  yazıyor; silmek ücretsiz ve geri alınabilir. */}
                              {s.solGorselUrl && (
                                <button style={{ ...stil.butonUcretli, fontSize: 12, ...(spreadUretiliyorIdx !== null ? stil.butonPasif : {}) }}
                                  disabled={spreadUretiliyorIdx !== null}
                                  onClick={async () => {
                                    if (await onayla({
                                      baslik: "Sayfa çifti yeniden üretilsin mi?",
                                      tehlike: true,
                                      onayEtiketi: "Üret (ücretli)",
                                      mesaj: "Mevcut görselin üzerine yazılır — eski dosya depoda kalır.\n\nYeni bir üretim = yeni ücret.",
                                    })) spreadUret(idx);
                                  }}>
                                  <Simge ad="yenile" />Yeniden Üret (ücretli)
                                </button>
                              )}
                              {(s.solGorselUrl || s.solHamUrl) && (
                                <span onClick={() => spreadGorselleriniSil(idx)}
                                  style={{ color: "#B0663A", cursor: "pointer", fontSize: 12, alignSelf: "center", textDecoration: "underline" }}>
                                  Görselleri sil (sahne kalır)
                                </span>
                              )}
                              <button style={{ ...stil.buton, fontSize: 11.5, padding: "5px 10px" }}
                                title="Modele giden nihai prompt'u göster"
                                onClick={() => setPromptOnizleme({ sayfa: `${solSayfa}-${sagSayfa}`, metin: spreadPromptKur(seciliProje, s) })}>
                                ⌕ Prompt'u gör
                              </button>
                              <button style={{ ...stil.buton, fontSize: 11.5, padding: "5px 9px", ...(idx === 0 ? stil.butonPasif : {}) }}
                                disabled={idx === 0} title="Yukarı taşı" onClick={() => spreadTasi(idx, -1)}>↑</button>
                              <button style={{ ...stil.buton, fontSize: 11.5, padding: "5px 9px", ...(idx === (seciliProje.spreadler || []).length - 1 ? stil.butonPasif : {}) }}
                                disabled={idx === (seciliProje.spreadler || []).length - 1} title="Aşağı taşı" onClick={() => spreadTasi(idx, 1)}>↓</button>
                              <span onClick={() => spreadSil(idx)} style={{ color: "#C0392B", cursor: "pointer", fontSize: 12, alignSelf: "center" }}>Sayfa çiftini sil</span>
                            </div>
                            </div>
                            {/* ── TUVAL (sol sütun) ── görseller büyük, göz burada. */}
                            <div style={{ minWidth: 0, order: 1 }}>
                              {/* Görsel yokken tuval boş bir beyazlık olarak kalmasın —
                                  ne olacağı ve nereden üretileceği yazsın. */}
                              {!s.solGorselUrl && (
                                <div style={{ aspectRatio: "2 / 1", borderRadius: 10, border: "1px dashed #C9C2B2",
                                  background: "#FBF9F6", display: "flex", flexDirection: "column", alignItems: "center",
                                  justifyContent: "center", gap: 6, color: "#8E897A", fontSize: 12.5, textAlign: "center", padding: 16 }}>
                                  <b style={{ fontSize: 13.5, color: "#6F6F6C" }}>Bu çiftin görseli henüz yok</b>
                                  <span>Sağdaki panelden üretebilir ya da depodan bağlayabilirsin.</span>
                                </div>
                              )}
                            {s.solGorselUrl && (
                              <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                                {[["sol", s.solGorselUrl, solSayfa], ["sag", s.sagGorselUrl, sagSayfa]].map(([taraf, url, no]) => (
                                  <div key={taraf} style={{ width: "calc(50% - 3px)" }}>
                                    {/* Tıklayınca tam ekran — baskı kalitesi küçük
                                        önizlemeden değerlendirilemiyordu. */}
                                    {/* DÜZELTİLDİ (17 Ağu 2026): ölü bir Blob adresi
                                        tarayıcının kırık-resim ikonunu ve alt metnini
                                        gösteriyordu ("Tam ekran açmak için tıkla" yazısı
                                        ekranda öyle çıkıyordu). Artık hata yakalanıp
                                        anlaşılır bir kutu ve kurtarma yolu veriliyor. */}
                                    {bozukGorseller[url] ? (
                                      <div style={{ width: "100%", aspectRatio: "1/1", borderRadius: 8, display: "flex",
                                        flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8,
                                        background: "#FFF4E5", border: "1px dashed #F0C48A", color: "#7A4A12",
                                        fontSize: 12, textAlign: "center", padding: 12 }}>
                                        <b>Görsel yüklenemedi</b>
                                        <span style={{ fontSize: 11, lineHeight: 1.5 }}>Bu sayfanın dosyasına ulaşılamıyor.</span>
                                        <button style={{ ...stil.buton, fontSize: 11, padding: "6px 12px" }}
                                          onClick={() => { setDepoAcik({ mod: "ata", idx, taraf }); if (!depoVeri) depoYukle(); }}>
                                          Depodan seç
                                        </button>
                                      </div>
                                    ) : (
                                      /* EKLENDİ (18 Ağu 2026, "görseller çok
                                         yavaş yükleniyor, internetim hızlı
                                         olmasına rağmen"): sorun internet
                                         değil — burada 1920×1920, ~3–4 MB'lık
                                         BASKI dosyaları küçük önizleme olarak
                                         gösteriliyor. 20 sayfa çiftlik bir
                                         kitapta proje açılışında ~150 MB
                                         indiriliyordu. lazy + async, ekranda
                                         olmayanları indirmeyi erteliyor.
                                         Kalıcı çözüm küçük önizleme dosyası
                                         üretmek (rapordaki Ö-2 maddesi). */
                                      <img src={kucukAdres(url)} alt="" title="Tam ekran açmak için tıkla"
                                        loading="lazy" decoding="async"
                                        onError={() => setBozukGorseller((b) => ({ ...b, [url]: true }))}
                                        onClick={() => setBuyukGorsel({ url, baslik: `Sayfa ${no}` })}
                                        style={{ width: "100%", borderRadius: 8, cursor: "zoom-in", display: "block", background: "#F3EFE6", minHeight: 60 }} />
                                    )}
                                    <div style={{ display: "flex", gap: 10, marginTop: 4, flexWrap: "wrap" }}>
                                      <span onClick={() => setBuyukGorsel({ url, baslik: `Sayfa ${no}` })}
                                        style={{ fontSize: 11, color: "#3E8ED0", cursor: "pointer" }}>⤢ Tam ekran</span>
                                      {/* EKLENDİ (19 Ağu 2026): tek kusur yüzünden
                                          beğenilen bir sayfayı baştan üretmek zorunda
                                          kalmamak için. Yalnız boyanan alan değişir. */}
                                      <span onClick={() => bolgeDuzeltAc(url, `Sayfa ${no}`,
                                        (p0, yeniUrl) => ({ ...p0, spreadler: p0.spreadler.map((sp, i) =>
                                          i === idx ? { ...sp, [taraf === "sol" ? "solGorselUrl" : "sagGorselUrl"]: yeniUrl } : sp) }),
                                        "sayfa-duzeltme")}
                                        style={{ fontSize: 11, color: "#B0663A", cursor: "pointer" }}>Bölgeyi düzelt</span>
                                      <span onClick={() => gorselIndir(url, `sayfa-${no}`)}
                                        style={{ fontSize: 11, color: "#3E8ED0", cursor: "pointer" }}>İndir</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* ── TASARIM DÜZENLEYİCİ ────────────────────────── */}
                            {s.solGorselUrl && (
                              <div style={{ marginTop: 10 }}>
                                {stilDuzenleIdx !== idx ? (
                                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                                    <button style={{ ...stil.buton, fontSize: 12 }}
                                      onClick={() => { setStilDuzenleIdx(idx); setStilTaslak(metinStiliCoz(s.metinStili || seciliProje.metinStili)); }}>
                                      Yazı Tasarımını Düzenle
                                    </button>
                                    {/* Üretim artık TEMİZ görsel bırakıyor; yazının basılıp
                                        basılmadığı açıkça görünsün. */}
                                    <span style={{ fontSize: 11.5, padding: "3px 10px", borderRadius: 20,
                                      background: s.yaziBasildi ? "#E8F3EC" : "#FFF4E5",
                                      color: s.yaziBasildi ? "#2E7D32" : "#7A4A12",
                                      border: `1px solid ${s.yaziBasildi ? "#A8D5B8" : "#F0C48A"}` }}>
                                      {s.yaziBasildi ? "Yazı basılı" : "Yazısız — temiz görsel"}
                                    </span>
                                    {s.yaziBasildi && (
                                      <span onClick={async () => { setStilUyguluyor(true); try { await spreadYaziyiKaldir(idx); } finally { setStilUyguluyor(false); } }}
                                        style={{ fontSize: 12, color: "#B0663A", cursor: "pointer" }}>Yazıyı kaldır</span>
                                    )}
                                  </div>
                                ) : (
                                  <div style={{ background: "var(--kabuk2)", borderRadius: 12, padding: 14, color: "#efe9da" }}>
                                    {(!s.solHamUrl || !s.sagHamUrl) ? (
                                      <div style={{ fontSize: 12.5, lineHeight: 1.65 }}>
                                        <b style={{ color: "#e0ac79" }}>Bu sayfa çiftinin yazısız (temiz) kopyası yok.</b>
                                        <div style={{ marginTop: 6, color: "#c9c2ae" }}>
                                          Yazı doğrudan resmin içine basılmış durumda. Pişmiş yazı geri alınamaz — üstüne
                                          yeni yazı eklenirse <b>iki yazı üst üste biner</b>. Bu yüzden düzenleyici burada
                                          çalışmıyor.
                                        </div>
                                        <div style={{ marginTop: 8, color: "#c9c2ae" }}>
                                          Yazıyı değiştirmek için iki yol var:
                                          <div style={{ marginTop: 4 }}>• <b>“Bu Sayfa Çiftini Üret”</b> — yeni, temiz görsel üretir (ücretli)</div>
                                          <div>• <b>depodan</b> aynı sahnenin <b>“Sayfa — ham (yazısız)”</b> etiketli kopyasını seç (ücretsiz)</div>
                                        </div>
                                        <div style={{ marginTop: 10 }}>
                                          <span onClick={() => setStilDuzenleIdx(null)} style={{ color: "#9fb6cd", cursor: "pointer", fontSize: 12 }}>Kapat</span>
                                        </div>
                                      </div>
                                    ) : (
                                      <>
                                        <div style={{ fontSize: 12, color: "#a09a89", marginBottom: 10 }}>
                                          Yazıyı <b style={{ color: "#efe9da" }}>tutup sürükleyerek</b> taşıyabilirsin. Değişiklikler anında önizlemede görünür;
                                          “Uygula” demeden baskı çıktısı değişmez. <b style={{ color: "#efe9da" }}>Resim yeniden üretilmez</b> — AI çağrısı yok, ücret yok.
                                        </div>
                                        <div style={{ display: "flex", gap: 8 }}>
                                          {["sol", "sag"].map((taraf) => (
                                            <div key={taraf} style={{ width: "calc(50% - 4px)" }}>
                                              <MetinStiliDuzenleyici stilNesnesi={stil} metinStiliCoz={metinStiliCoz} metinYerlesimiHesapla={metinYerlesimiHesapla} spread={s} tarafAdi={taraf}
                                                sayfaNo={taraf === "sol" ? solSayfa : sagSayfa}
                                                stil={stilTaslak} setStil={setStilTaslak} />
                                            </div>
                                          ))}
                                        </div>

                                        {(() => {
                                          const st = metinStiliCoz(stilTaslak);
                                          const g = (alan, deger) => setStilTaslak({ ...st, [alan]: deger });
                                          const kaydirici = (etiket, alan, min, max, adim, birim) => (
                                            <label style={{ display: "block", fontSize: 11.5, color: "#c9c2ae", marginTop: 9 }}>
                                              <span style={{ display: "flex", justifyContent: "space-between" }}>
                                                <span>{etiket}</span>
                                                <span style={{ color: "#8e897a" }}>{st[alan]}{birim || ""}</span>
                                              </span>
                                              <input type="range" min={min} max={max} step={adim} value={st[alan]}
                                                onChange={(e) => g(alan, Number(e.target.value))}
                                                style={{ width: "100%", accentColor: "#F4A83E" }} />
                                            </label>
                                          );
                                          const renkler = [["#fffdf5", "Krem"], ["#f7e9c8", "Açık altın"], ["#20201a", "Koyu"], ["#7a2f1e", "Kiremit"]];
                                          return (
                                            <div style={{ marginTop: 12 }}>
                                              {/* SADELEŞTİRİLDİ (17 Ağu 2026): 11 kaydırıcı bir arada
                                                  fazla geliyordu. Günlük işte gereken DÖRT ayar önde,
                                                  gerisi "Gelişmiş" altında. */}
                                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 18px" }}>
                                                <div>
                                                  <label style={{ fontSize: 12, color: "#c9c2ae", display: "flex", alignItems: "center", gap: 6 }}>
                                                    <input type="checkbox" checked={st.otomatikPunto} onChange={(e) => g("otomatikPunto", e.target.checked)} />
                                                    Punto otomatik (uzun metin sığsın)
                                                  </label>
                                                  {kaydirici(st.otomatikPunto ? "Punto — üst sınır" : "Punto", "punto", 1.6, 6, 0.1, "%")}
                                                  <label style={{ display: "block", fontSize: 12, color: "#c9c2ae", marginTop: 10 }}>
                                                    Hizalama
                                                    <div style={{ display: "flex", gap: 5, marginTop: 4 }}>
                                                      {[["left", "Sola"], ["center", "Ortala"], ["right", "Sağa"]].map(([v, ad]) => (
                                                        <button key={v} onClick={() => g("hiza", v)}
                                                          style={{ flex: 1, padding: "6px 0", fontSize: 11.5, borderRadius: 6, cursor: "pointer",
                                                            border: st.hiza === v ? "1px solid #F4A83E" : "1px solid rgba(255,255,255,.16)",
                                                            background: st.hiza === v ? "rgba(244,168,62,.16)" : "transparent", color: "#efe9da" }}>{ad}</button>
                                                      ))}
                                                    </div>
                                                  </label>
                                                </div>
                                                <div>
                                                  <label style={{ display: "block", fontSize: 12, color: "#c9c2ae" }}>
                                                    Yazı rengi
                                                    <div style={{ display: "flex", gap: 6, marginTop: 5, alignItems: "center" }}>
                                                      {renkler.map(([c, ad]) => (
                                                        <span key={c} onClick={() => g("renk", c)} title={ad}
                                                          style={{ width: 26, height: 26, borderRadius: 6, background: c, cursor: "pointer",
                                                            border: st.renk === c ? "2px solid #F4A83E" : "1px solid rgba(255,255,255,.25)" }} />
                                                      ))}
                                                      <input type="color" value={st.renk} onChange={(e) => g("renk", e.target.value)}
                                                        style={{ width: 32, height: 26, background: "none", border: "none", cursor: "pointer" }} />
                                                    </div>
                                                  </label>
                                                  {kaydirici("Alt karartma (okunurluk)", "bant", 0, 100, 1, "")}
                                                </div>
                                              </div>

                                              <div onClick={() => setGelismisAcik(!gelismisAcik)}
                                                style={{ marginTop: 12, fontSize: 12, color: "#9fb6cd", cursor: "pointer", userSelect: "none" }}>
                                                {gelismisAcik ? "▾" : "▸"} Gelişmiş ayarlar
                                              </div>
                                              {gelismisAcik && (
                                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 18px", marginTop: 6,
                                                  paddingTop: 8, borderTop: "1px solid rgba(255,255,255,.1)" }}>
                                                  <div>
                                                    {st.otomatikPunto && kaydirici("Punto — alt sınır", "enKucukPunto", 1.2, 4, 0.1, "%")}
                                                    {kaydirici("Metin kutusu genişliği", "genislik", 40, 96, 1, "%")}
                                                    {kaydirici("Satır aralığı", "satirAraligi", 1, 2.2, 0.02, "×")}
                                                    {kaydirici("Yazı gölgesi", "golge", 0, 100, 1, "")}
                                                  </div>
                                                  <div>
                                                    {kaydirici("Alt karartma yüksekliği", "bantYuksekligi", 8, 60, 1, "%")}
                                                    {kaydirici("Dikey konum", "y", 6, 96, 1, "%")}
                                                    {kaydirici("Yatay konum", "x", 4, 96, 1, "%")}
                                                    <label style={{ fontSize: 12, color: "#c9c2ae", display: "flex", alignItems: "center", gap: 6, marginTop: 10 }}>
                                                      <input type="checkbox" checked={st.sayfaNoGoster} onChange={(e) => g("sayfaNoGoster", e.target.checked)} />
                                                      Sayfa numarası görünsün
                                                    </label>
                                                  </div>
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })()}

                                        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap", alignItems: "center" }}>
                                          <button style={{ ...stil.buton, fontSize: 12, ...(stilUyguluyor ? stil.butonPasif : {}) }}
                                            disabled={stilUyguluyor}
                                            onClick={async () => {
                                              setStilUyguluyor(true); setHata("");
                                              try { await spreadMetniYenidenDiz(idx, seciliId, stilTaslak); setStilDuzenleIdx(null); }
                                              catch (e) { setHata("Yazı yeniden dizilemedi: " + e.message); }
                                              finally { setStilUyguluyor(false); }
                                            }}>
                                            {stilUyguluyor ? "Uygulanıyor..." : "Uygula (bu sayfa çifti)"}
                                          </button>
                                          <button style={{ ...stil.buton, fontSize: 12, ...(stilUyguluyor ? stil.butonPasif : {}) }}
                                            disabled={stilUyguluyor}
                                            onClick={async () => {
                                              // TÜM KİTABA UYGULA — "bazısının puntosu büyük bazısının küçük"
                                              // şikâyetinin asıl çözümü bu: tek bir stil, bütün sayfalarda.
                                              const p0 = projeOku(seciliId);
                                              const hedefler = (p0.spreadler || []).map((sp, i) => ({ sp, i })).filter(({ sp }) => sp.solHamUrl);
                                              const hamsiz = (p0.spreadler || []).length - hedefler.length;
                                              if (!await onayla({
                                                baslik: `Stil ${hedefler.length} sayfa çiftine uygulansın mı?`,
                                                onayEtiketi: "Tüm kitaba uygula",
                                                mesaj:
                                                  (hamsiz ? `${hamsiz} sayfa çifti ATLANACAK — ham görselleri yok (eski üretim), önce yeniden üretilmeleri gerekiyor.\n\n` : "") +
                                                  `Resimler yeniden ÜRETİLMEZ (ücret yok), yalnız yazı yeniden dizilir.`,
                                              })) return;
                                              setStilUyguluyor(true); setHata("");
                                              try {
                                                await projeGuncelle(seciliId, { ...projeOku(seciliId), metinStili: stilTaslak });
                                                for (const { i } of hedefler) await spreadMetniYenidenDiz(i, seciliId, stilTaslak);
                                                setStilDuzenleIdx(null);
                                                if (hamsiz) setHata(`Bitti. ${hamsiz} sayfa çifti atlandı — ham görselleri yok, yeniden üretilmeleri gerekiyor.`);
                                              } catch (e) { setHata("Toplu uygulama yarıda kaldı: " + e.message); }
                                              finally { setStilUyguluyor(false); }
                                            }}>
                                            Tüm kitaba uygula
                                          </button>
                                          <span onClick={() => setStilTaslak({ ...VARSAYILAN_METIN_STILI })}
                                            style={{ color: "#9fb6cd", cursor: "pointer", fontSize: 12 }}>Varsayılana dön</span>
                                          <span onClick={() => setStilDuzenleIdx(null)}
                                            style={{ color: "#8e897a", cursor: "pointer", fontSize: 12 }}>Vazgeç</span>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                            </div>
                            </div>
                          </div>
                        );
                      })}
                          </div>
                        </div>
                    </div>
                    </div>
                    {/* ── bölüm: cikti — display:none ile gizli (unmount DEĞİL):
                        yarım yazılmış metin, bölüm değiştirip dönünce yerinde durur. */}
                    <div style={{ display: bolum === "cikti" ? undefined : "none" }}>

                    {/* EKLENDİ: 4-5. parça — Üretim (tümünü üret, maliyet, PDF, önizleme) */}
                    <div style={{ background: "#FFFFFF", borderRadius: 14, padding: 18, border: "1px solid #E4DFD1" }}>
                      <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 14, marginBottom: 10 }}>Üretim</div>

                      {/* EKLENDİ (14 Ağu 2026, Bedirhan'ın seçtiği "Balon Uçuşu" tasarımı):
                          üretim aktifken, tamamlanan her görsel için bir balon gökyüzüne
                          uçuyor, ortada büyük yüzde gösteriliyor. */}
                      {aktifUretimIlerleme[seciliProje.id] && (() => {
                        const ilerleme = aktifUretimIlerleme[seciliProje.id];
                        const yuzde = Math.round((ilerleme.mevcut / Math.max(1, ilerleme.toplam)) * 100);
                        const renkler = ["#E85D75", "#F4A83E", "#4FAF7A", "#3E8ED0", "#D4537E"];
                        return (
                          <div style={{ position: "relative", height: 120, borderRadius: 12, overflow: "hidden", marginBottom: 14, background: "linear-gradient(180deg,#DCEEFB,#FFFFFF)" }}>
                            <style>{`
                              @keyframes mstBalonUc { 0%{ bottom:-40px; opacity:0; } 10%{ opacity:1; } 90%{ opacity:1; } 100%{ bottom:130px; opacity:0; } }
                              .mst-balon { position:absolute; width:22px; height:28px; border-radius:50% 50% 50% 50%/60% 60% 40% 40%; animation:mstBalonUc 3.2s ease-in infinite; }
                            `}</style>
                            {Array.from({ length: Math.max(3, Math.min(6, ilerleme.toplam)) }).map((_, i) => (
                              <div key={i} className="mst-balon" style={{ left: `${10 + i * 16}%`, background: renkler[i % renkler.length], animationDelay: `${i * 0.6}s` }} />
                            ))}
                            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                              <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 700, fontSize: 30, color: "#18181a" }}>%{yuzde}</div>
                              <div style={{ fontSize: 12, color: "#6f6f6c", marginTop: 2 }}>{ilerleme.mevcut} / {ilerleme.toplam} sayfa çifti tamamlandı</div>
                            </div>
                          </div>
                        );
                      })()}

                      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
                        <div>
                          <label style={{ fontSize: 11, color: "#6f6f6c", display: "block" }}>İstekler arası bekleme (sn)</label>
                          <input style={{ ...stil.input, width: 80 }} value={beklemeSn} onChange={(e) => setBeklemeSn(e.target.value)} />
                        </div>
                        {/* DÜZELTİLDİ (16 Ağu 2026): kur `* 48` olarak SABİT
                            KODLANMIŞTI ve rakam kesinmiş gibi gösteriliyordu.
                            Çalışma kuralları madde 9: "Tahmin edilen sonuç
                            kesin gibi gösterilmez", "hesaplanan sayı ile
                            doğrulanmış sayı ayrılır". Fatura zaten dolar
                            üzerinden kesiliyor — dolar öne alındı, TL
                            karşılığı kullanılan kur AÇIKÇA yazılarak veriliyor
                            ve kur elle düzeltilebiliyor. */}
                        {/* DEĞİŞTİRİLDİ (17 Ağu 2026): ÖLÇÜLEN harcama öne
                            alındı. Sunucu artık her üretimde OpenAI'nin
                            döndürdüğü gerçek token sayısını kaydediyor; fiyat
                            ayarı girilmişse tutar ölçümden çıkıyor. Tahmin
                            yalnızca ölçülemeyen üretimler için kalıyor ve ayrı
                            satırda, ayrı etiketle duruyor — ikisi
                            KARIŞTIRILMIYOR. */}
                        <div style={{ fontSize: 13 }}>
                          {olculenSayi > 0 ? (
                            <>
                              <div style={{ fontSize: 11, color: "#1E5E30" }}>Ölçülen harcama ({olculenSayi} görsel)</div>
                              <div style={{ fontWeight: 700, color: "#1E5E30" }}>${olculenMaliyet.toFixed(4)}</div>
                              <div style={{ fontSize: 10.5, color: "#8e897a", display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                                ≈ ₺{(olculenMaliyet * (Number(kurTL) || 0)).toFixed(2)} · kur
                                <input value={kurTL} onChange={(e) => setKurTL(e.target.value)}
                                  style={{ width: 44, fontSize: 10.5, padding: "1px 4px", borderRadius: 4, border: "1px solid #d8d2c4" }} />
                              </div>
                              <div style={{ fontSize: 10.5, color: "#1E5E30", marginTop: 3, maxWidth: 280, lineHeight: 1.45 }}>
                                OpenAI'nin bildirdiği <b>gerçek token sayısından</b> hesaplandı — tahmin değil.
                              </div>
                            </>
                          ) : (
                            <>
                              <div style={{ fontSize: 11, color: "#6f6f6c" }}>Tahmini harcama (bu oturumda)</div>
                              <div style={{ fontWeight: 700 }}>${toplamMaliyet.toFixed(3)}</div>
                              <div style={{ fontSize: 10.5, color: "#8e897a", display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                                ≈ ₺{(toplamMaliyet * (Number(kurTL) || 0)).toFixed(0)} · kur
                                <input value={kurTL} onChange={(e) => setKurTL(e.target.value)}
                                  style={{ width: 44, fontSize: 10.5, padding: "1px 4px", borderRadius: 4, border: "1px solid #d8d2c4" }} />
                              </div>
                              <div style={{ fontSize: 10.5, color: "#b0663a", marginTop: 3, maxWidth: 280, lineHeight: 1.45 }}>
                                Yayımlanmış liste fiyatlarından <b>hesaplanmış tahmindir</b>, fatura değildir.
                                Kesin rakam için en alttaki <b>Test Alanı</b>'na fiyatı bir kez girin —
                                sonraki üretimlerin tutarı ölçümden çıkar.
                              </div>
                            </>
                          )}
                          {olculenSayi > 0 && toplamMaliyet > 0 && (
                            <div style={{ fontSize: 10.5, color: "#b0663a", marginTop: 4 }}>
                              Ayrıca ölçülemeyen üretimler için tahmin: ${toplamMaliyet.toFixed(3)}
                            </div>
                          )}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {toplu && toplu.projeId === seciliProje.id && (
                          <button style={{ ...stil.butonTehlike }} onClick={iptalEt} disabled={toplu.iptalEdiliyor}>
                            {toplu.iptalEdiliyor ? "Durduruluyor…" : `Durdur (${toplu.mevcut}/${toplu.toplam})`}
                          </button>
                        )}
                        <button style={{ ...stil.butonAna, ...(aktifUretimIlerleme[seciliProje.id] ? stil.butonPasif : {}) }}
                          disabled={!!aktifUretimIlerleme[seciliProje.id]} onClick={() => tumunuUret()}>
                          {aktifUretimIlerleme[seciliProje.id] ? `Üretiliyor... (%${Math.round((aktifUretimIlerleme[seciliProje.id].mevcut / Math.max(1, aktifUretimIlerleme[seciliProje.id].toplam)) * 100)})` : "Eksik Olanları Üret (Sırayla)"}
                        </button>
                        <button style={stil.buton} disabled={kitapSayfaListesiOlustur().length === 0} onClick={kitapiOnizle}>Kitabı Önizle</button>
                        {basarisizSayfalar.length > 0 && (
                          <div style={{ width: "100%", marginBottom: 10, padding: "11px 13px", borderRadius: 10, fontSize: 12,
                            background: "#FDECEC", border: "1px solid #E3B4B4", color: "#8B2E2E" }}>
                            <b>{basarisizSayfalar.length} sayfa çifti üretilemedi:</b> {basarisizSayfalar.join(", ")}
                            <span onClick={() => setBasarisizSayfalar([])} style={{ marginLeft: 10, cursor: "pointer", textDecoration: "underline", fontSize: 11.5 }}>temizle</span>
                          </div>
                        )}

                        {/* EKLENDİ (18 Ağu 2026, madde 214): METİN TAŞMASI.
                            Eskiden sessizce kâğıdın dışına yazılıyordu ve
                            önizleme overflow:hidden ile gizliyordu. */}
                        {metinTasmalari.length > 0 && (
                          <div style={{ width: "100%", marginBottom: 10, padding: "11px 13px", borderRadius: 10, fontSize: 12, lineHeight: 1.6,
                            background: "#FDECEC", border: "1px solid #E3B4B4", color: "#8B2E2E" }}>
                            <b>{metinTasmalari.length} sayfada metin güvenli alanın dışına taşıyor</b>
                            <div style={{ marginTop: 3 }}>
                              {metinTasmalari.map((t) => `Sayfa ${t.sayfaNo} (${t.asimMm} mm, ${t.satir} satır)`).join(" · ")}
                            </div>
                            <div style={{ fontSize: 11, marginTop: 3 }}>
                              Kesimde alt satırın uzantıları (g, y, p, ç, ş) kesilir. Metni kısalt,
                              ya da "Yazı Tasarımını Düzenle"den punto tabanını düşür.
                            </div>
                          </div>
                        )}

                        {/* EKLENDİ (18 Ağu 2026): BASKI KONTROL LİSTESİ.
                            Eksik kitap sessizce PDF'e dönüşüyordu. */}
                        {(() => {
                          const kontrol = baskiKontrolListesi();
                          const engel = kontrol.filter((k) => k.agirlik === "engel");
                          const uyari = kontrol.filter((k) => k.agirlik === "uyari");
                          const bilgi = kontrol.filter((k) => k.agirlik === "bilgi");
                          return (
                            <div style={{ width: "100%", marginBottom: 10, padding: "11px 13px", borderRadius: 10, fontSize: 12, lineHeight: 1.6,
                              background: engel.length ? "#FDECEC" : uyari.length ? "#FFF4E5" : "#E8F3EC",
                              border: `1px solid ${engel.length ? "#E3B4B4" : uyari.length ? "#F0C48A" : "#A8D5B8"}`,
                              color: engel.length ? "#8B2E2E" : uyari.length ? "#7A4A12" : "#1E5E30" }}>
                              <b>
                                {engel.length ? `Baskıya hazır değil — ${engel.length} engel`
                                 : uyari.length ? `Basılabilir — ${uyari.length} eksik var`
                                 : "Baskı kontrolleri geçti"}
                              </b>
                              {engel.map((k, i) => <div key={"e" + i}>✖ {k.metin}</div>)}
                              {uyari.map((k, i) => <div key={"u" + i}>! {k.metin}</div>)}
                              {bilgi.map((k, i) => <div key={"b" + i} style={{ opacity: .75, fontSize: 11.5 }}>· {k.metin}</div>)}
                            </div>
                          );
                        })()}
                        <button style={{ ...stil.buton, ...(pdfHazirlaniyorMu ? stil.butonPasif : {}) }}
                          disabled={pdfHazirlaniyorMu || kitapSayfaListesiOlustur().length === 0} onClick={pdfIndir}>
                          {pdfHazirlaniyorMu
                            ? (pdfIlerleme ? `Hazırlanıyor… ${pdfIlerleme.mevcut}/${pdfIlerleme.toplam} (${pdfIlerleme.etiket})` : "Hazırlanıyor…")
                            : "PDF Olarak İndir"}
                        </button>
                        {/* EPUB — e-kitap raflarına yüklenebilir çıktı (19 Ağu 2026) */}
                        <button style={{ ...stil.buton, marginLeft: 8,
                          ...(epubHazirlaniyorMu ? stil.butonPasif : {}) }}
                          disabled={epubHazirlaniyorMu || kitapSayfaListesiOlustur().length === 0} onClick={epubIndir}>
                          {epubHazirlaniyorMu
                            ? (epubIlerleme ? `EPUB… ${epubIlerleme.mevcut}/${epubIlerleme.toplam}` : "EPUB hazırlanıyor…")
                            : "EPUB Olarak İndir"}
                        </button>
                        {epubSonDurum && (
                          <div style={{ width: "100%", marginTop: 8, padding: "10px 12px", borderRadius: 8, fontSize: 12, lineHeight: 1.55,
                            background: epubSonDurum.atlanan.length ? "#FFF4E5" : "#E8F3EC",
                            border: `1px solid ${epubSonDurum.atlanan.length ? "#F0C48A" : "#A8D5B8"}`,
                            color: epubSonDurum.atlanan.length ? "#7A4A12" : "#1E5E30" }}>
                            EPUB hazır: <b>{epubSonDurum.sayfa} sayfa</b>, {epubSonDurum.boyutMb.toFixed(1)} MB.
                            Görseller e-kitap için uzun kenarı {epubSonDurum.uzunKenar} px olacak şekilde
                            küçültüldü — baskı dosyalarına dokunulmadı.
                            {epubSonDurum.atlanan.length > 0 && (
                              <div style={{ marginTop: 4 }}>
                                <b>Atlanan sayfa:</b> {epubSonDurum.atlanan.join(" · ")}
                              </div>
                            )}
                          </div>
                        )}
                        {/* Çıktının GERÇEK çözünürlüğü söylenir — "baskıya hazır"
                            diye sessizce geçilmez (CALISMA-KURALLARI madde 9). */}
                        {pdfSonDurum && (
                          <div style={{ width: "100%", marginTop: 8, padding: "10px 12px", borderRadius: 8, fontSize: 12, lineHeight: 1.55,
                            background: pdfSonDurum.yeterli ? "#E8F3EC" : "#FFF4E5",
                            border: `1px solid ${pdfSonDurum.yeterli ? "#A8D5B8" : "#F0C48A"}`,
                            color: pdfSonDurum.yeterli ? "#1E5E30" : "#7A4A12" }}>
                            <b>PDF indirildi — {pdfSonDurum.sayfa} sayfa, {pdfSonDurum.genislikCm} cm genişlik.</b>{" "}
                            {pdfSonDurum.atlanan?.length > 0 && (
                              <div style={{ marginTop: 4, color: "#8B2E2E" }}>
                                ✖ <b>{pdfSonDurum.atlanan.length} sayfa PDF'e GİREMEDİ</b> (indirilemedi): {pdfSonDurum.atlanan.join(", ")}
                              </div>
                            )}
                            En düşük sayfa çözünürlüğü <b>{pdfSonDurum.enDusukDpi} dpi</b>.
                            {pdfSonDurum.yeterli
                              ? " Baskı için yeterli."
                              : " Baskı için düşük — matbaa 240-300 dpi ister. Sayfaları daha yüksek çözünürlükte yeniden üretmek gerekebilir."}
                            <div style={{ marginTop: 4, fontSize: 11, opacity: .85 }}>
                              Not: PDF <b>RGB</b> renk uzayında. Matbaa CMYK istiyorsa dönüştürme baskı öncesi yapılmalı — bu dosya doğrudan “print ready” değildir.
                            </div>
                          </div>
                        )}
                        {/* EKLENDİ (16 Ağu 2026, Bedirhan'ın talebi: "tek tuşta
                            tümünü yeniden üret olmalı, ne silebiliyorum ne de
                            baştan üretebiliyorum"): tek tıkla sil+baştan üret. */}
                        <button style={{ ...stil.butonTehlike, ...(aktifUretimIlerleme[seciliProje.id] ? stil.butonPasif : {}) }}
                          disabled={!!aktifUretimIlerleme[seciliProje.id]} onClick={() => tumunuYenidenUret()}>
                          <Simge ad="yenile" />Tümünü Yeniden Üret
                        </button>
                        <button style={{ ...stil.buton, color: "#C0392B" }} onClick={() => uretimiSifirla()}>Sadece Sıfırla (Üretme)</button>
                      </div>
                      <p style={{ fontSize: 11, color: "#6f6f6c", marginTop: 10, lineHeight: 1.6 }}>
                        Eksik olanları üret sadece görseli olmayanları üretir — tamamlananları tekrar üretip para harcamaz. Başarısız bir görsel otomatik olarak
                        2 kez tekrar denenir (hız limitinde daha uzun beklenerek). PDF, doğru sayfa sırasında baskıya gönderilebilecek tek dosyadır — ama görseller
                        ekran çözünürlüğünde (~130 DPI), gerçek baskı öncesi üst ölçekleme (upscaling) konusu ayrı konuşulmalı.
                      </p>
                    </div>

                    {/* Yazım uyarıları — metin KELİMESİ KELİMESİNE korunuyor,
                        düzeltme kararı insana bırakılıyor (madde 56). */}
                    {(seciliProje.yazimUyarilari || []).length > 0 && (
                      <div style={{ marginTop: 16, padding: "12px 14px", borderRadius: 10, fontSize: 12, lineHeight: 1.65,
                        background: "#FFF4E5", border: "1px solid #F0C48A", color: "#7A4A12" }}>
                        <b>Metinde {seciliProje.yazimUyarilari.length} olası yazım hatası</b>
                        <div style={{ fontSize: 11, marginTop: 2, marginBottom: 6 }}>
                          Metin bilerek kelimesi kelimesine korunuyor — düzeltme kararı senin.
                          Basılı sayfaya bu hâliyle gider.
                        </div>
                        <div style={{ maxHeight: 150, overflowY: "auto" }}>
                          {seciliProje.yazimUyarilari.map((u, i) => (
                            <div key={i} style={{ fontFamily: FONT_MONO, fontSize: 11.5 }}>
                              <span style={{ opacity: .7 }}>{u.sayfa ? `s.${u.sayfa}` : ""}</span>{" "}
                              <b>{u.hatali}</b> → {u.onerilen}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    </div>
                    {/* ── bölüm: baski — display:none ile gizli (unmount DEĞİL):
                        yarım yazılmış metin, bölüm değiştirip dönünce yerinde durur. */}
                    <div style={{ display: bolum === "baski" ? undefined : "none" }}>
                    {/* Baskı hazırlığı: sırt, cilt matematiği, barkod, taşma payı */}
                    <BaskiHazirligi proje={seciliProje} stil={stil}
                      guncelle={(ad, deger) => ozellikGuncelle(ad, deger)}
                      kaydet={() => metaKaydet(seciliProje)}
                      formaPdfIndir={formaPdfIndir} formaHazirlaniyorMu={formaHazirlaniyorMu}
                      murekkepTara={murekkepTara} murekkepTaraniyorMu={murekkepTaraniyorMu}
                      murekkepSonuc={murekkepSonuc} baskiKunyesiIndir={baskiKunyesiIndir}
                      formaIlerleme={formaIlerleme} formaSonDurum={formaSonDurum} />
                    </div>

                    {onizlemeAcikMi && (() => {
                      const liste = kitapSayfaListesiOlustur();
                      const sayfa = liste[Math.min(onizlemeIndex, liste.length - 1)];
                      return (
                        /* DÜZELTİLDİ (18 Ağu 2026, "kitaplar tamamlandıktan
                           sonra önizleme çalışmıyor"): Önizleme sayfanın
                           İÇİNE, üretim listesinin altına çiziliyordu. Uzun
                           bir kitapta o nokta ekranın çok aşağısında kalıyor —
                           kullanıcı düğmeye basıyor, hiçbir şey olmamış gibi
                           görünüyordu. Aslında açılıyordu, sadece görünmüyordu.
                           Artık tam ekran katman olarak açılıyor. */
                        <div onClick={(e) => { if (e.target === e.currentTarget) setOnizlemeAcikMi(false); }}
                          style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(12,18,34,.9)",
                            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 20 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", maxWidth: 900, marginBottom: 10 }}>
                            <div style={{ fontFamily: "'Fredoka', sans-serif", fontWeight: 600, fontSize: 15, color: "#FFFFFF" }}>
                              Kitap Önizleme — {seciliProje.kitapAdi}
                            </div>
                            <span onClick={() => setOnizlemeAcikMi(false)}
                              style={{ cursor: "pointer", fontSize: 13, color: "#FFFFFF", background: "rgba(255,255,255,.15)", padding: "5px 14px", borderRadius: 100 }}>
                              Kapat ✕
                            </span>
                          </div>
                          {sayfa
                            ? <img src={sayfa.url} alt={sayfa.etiket} decoding="async"
                                style={{ maxWidth: "min(900px, 100%)", maxHeight: "72vh", borderRadius: 10, background: "#FFFFFF", objectFit: "contain" }} />
                            : <div style={{ color: "#FFFFFF", fontSize: 13, padding: 40 }}>
                                Gösterilecek görsel yok — sayfaların görselleri henüz üretilmemiş olabilir.
                              </div>}
                          <p style={{ fontWeight: 600, margin: "12px 0 10px", color: "#FFFFFF", fontSize: 13 }}>
                            {sayfa ? `${sayfa.etiket} · ${onizlemeIndex + 1} / ${liste.length}` : ""}
                          </p>
                          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                            <button style={{ ...stil.buton, ...(onizlemeIndex === 0 ? stil.butonPasif : {}) }}
                              disabled={onizlemeIndex === 0} onClick={() => setOnizlemeIndex((i) => i - 1)}>← Önceki</button>
                            <button style={{ ...stil.buton, ...(onizlemeIndex >= liste.length - 1 ? stil.butonPasif : {}) }}
                              disabled={onizlemeIndex >= liste.length - 1} onClick={() => setOnizlemeIndex((i) => i + 1)}>Sonraki →</button>
                          </div>
                        </div>
                      );
                    })()}
                      </div>
                    </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            EN ALT — KAYIP KORUMA ve TEST ALANI (17 Ağu 2026)
            ============================================================ */}
        {/* DÜZELTİLDİ (17 Ağu 2026): bu iki bölüm `stil` nesnesini
            kullanıyor ama `stil` KitapStudyo'nun İÇİNDE tanımlı — modül
            düzeyindeki bileşenler ona erişemiyordu ve bölüm açılınca sayfa
            tamamen boşalıyordu. Artık prop olarak geçiyor.

            Ayrıca ikisi de HataSinir ile sarıldı: buradaki bir hata bir
            daha ASLA tüm paneli karartmasın — üretim ekranı, alttaki bir
            test bölümü yüzünden kaybedilemez. */}
        {/* EKLENDİ (18 Ağu 2026, madde 86): NİHAİ PROMPT GÖRÜNTÜLEYİCİ.
            Bozuk çıkan bir sayfada "modele tam olarak ne gönderdik"
            sorusunun cevabı hiçbir yerde yoktu. */}
        {promptOnizleme && (
          <div role="dialog" aria-modal="true" aria-label="Prompt önizleme"
            onClick={(e) => { if (e.target === e.currentTarget) setPromptOnizleme(null); }}
            style={{ position: "fixed", inset: 0, zIndex: 9998, background: "rgba(12,18,34,.9)",
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <div style={{ background: "#FFFFFF", borderRadius: 14, maxWidth: 820, width: "100%", maxHeight: "82vh", display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "13px 16px", borderBottom: "1px solid #E4DFD1", flexWrap: "wrap" }}>
                <b style={{ fontFamily: "'Fredoka', sans-serif", fontSize: 14 }}>Sayfa {promptOnizleme.sayfa} — modele giden prompt</b>
                <span style={{ fontSize: 11.5, color: "#6f6f6c", fontFamily: FONT_MONO }}>{promptOnizleme.metin.length} karakter</span>
                <span style={{ flex: 1 }} />
                <button style={{ ...stil.buton, fontSize: 12, padding: "5px 12px" }}
                  onClick={() => { navigator.clipboard?.writeText(promptOnizleme.metin); }}>Kopyala</button>
                <button style={{ ...stil.buton, fontSize: 12, padding: "5px 12px" }} onClick={() => setPromptOnizleme(null)}>Kapat ✕</button>
              </div>
              <pre style={{ margin: 0, padding: 16, overflow: "auto", fontSize: 12, lineHeight: 1.65,
                whiteSpace: "pre-wrap", wordBreak: "break-word", fontFamily: FONT_MONO, color: "#18181a" }}>{promptOnizleme.metin}</pre>
            </div>
          </div>
        )}

      </div>
        </>)}

        {/* Ray bölümleri (23 Ağu 2026): bu ikisi eskiden pano kaydırmasının
            EN DİBİNDE, yanlış adlarla duruyordu ("Kayıp Koruma", "Test
            Alanı"). Sürüm geçmişini arayan kişi "kayıp" kelimesini,
            fiyat ayarını arayan "test" kelimesini aramıyor. Artık sol
            rayda kendi adlarıyla birer bölümler. */}
        {gorunum === "surum" && (
          <HataSinir ad="Sürüm Geçmişi">
            {/* Proje seçilmeden gelindiyse "tezgâha dön, proje aç, geri gel"
                yaptırmıyoruz — seçim burada da yapılabiliyor. */}
            {!seciliId && (projeler || []).length > 0 && (
              <div style={{ marginBottom: 14, padding: "12px 14px", borderRadius: 10,
                background: "#FFFFFF", border: "1px solid #E4DFD1" }}>
                <div style={{ fontSize: 12.5, color: "#6F6F6C", marginBottom: 8 }}>
                  Hangi projenin sürümleri?
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {(projeler || []).map((p) => (
                    <button key={p.id} style={{ ...stil.buton, fontSize: 12 }} onClick={() => projeAc(p.id)}>
                      {p.kitap_adi}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <SurumGecmisi authFetch={authFetch} stil={stil} projeId={seciliId} projeAdi={seciliProje?.kitapAdi}
              onGeriYuklendi={() => projeAc(seciliId)} onayla={onayla} bildir={bildir} acikBaslangic />
          </HataSinir>
        )}
        {gorunum === "sistem" && (
          <HataSinir ad="Sistem ve Ölçüm">
            <KitapStudyoTestAlani authFetch={authFetch} stil={stil} seciliProje={seciliProje} seciliId={seciliId}
              sonOlcum={sonOlcum} onayla={onayla} bildir={bildir} acikBaslangic />
          </HataSinir>
        )}
    </div>
  );
}

// TAŞINDI (18 Ağu 2026 — denetim maddesi 46, "yazının konumunu değiştirmekte
// zorlanıyorum" şikâyetinin GERÇEK sebebi):
//
// Bu bileşen KitapStudyo'nun İÇİNDE tanımlıydı. Her render'da yeni bir
// bileşen TİPİ oluşuyor, React eskisini söküp yenisini kuruyordu. Sürükleme
// sırasında zincir şuydu:
//   fare hareketi → setStil → üst bileşen render → yeni tip → unmount/remount
//   → `surukluyor` state'i false'a döner → SÜRÜKLEME DURUR
//
// Yani sürükleme her kare kopuyordu. Daha önce eklenen kesikli çerçeve ve
// büyütülmüş tutma alanı semptomu hafifletmiş, nedeni gizlemişti.
// Modül düzeyine taşınınca tip sabitleniyor ve sürükleme akıcı çalışıyor.
function MetinStiliDuzenleyiciGovde({ spread, sayfaNo, stil, setStil, tarafAdi, stilNesnesi, metinStiliCoz, metinYerlesimiHesapla, FONT_MONO: _fm }) {
  const stil_ = stilNesnesi;
    const kutuRef = React.useRef(null);
    const [surukluyor, setSurukluyor] = React.useState(false);
    const st = metinStiliCoz(stil);
    const metin = tarafAdi === "sol"
      ? (spread.solMetinsiz ? "" : spread.solMetin)
      : (spread.sagMetinsiz ? "" : spread.sagMetin);
    const hamUrl = tarafAdi === "sol" ? spread.solHamUrl : spread.sagHamUrl;

    // Önizlemedeki punto/satır bölünmesi, çıktıdakiyle birebir aynı hesaptan
    // gelsin diye ölçüm canvas'ı kullanılıyor.
    const yerlesim = React.useMemo(() => {
      if (!metin?.trim()) return null;
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      return metinYerlesimiHesapla(ctx, metin, 1000, st);
    }, [metin, st.punto, st.enKucukPunto, st.otomatikPunto, st.genislik, st.maksSatir, st.satirAraligi]);

    const surukle = (e) => {
      if (!surukluyor || !kutuRef.current) return;
      const r = kutuRef.current.getBoundingClientRect();
      const nokta = e.touches ? e.touches[0] : e;
      const x = Math.max(4, Math.min(96, ((nokta.clientX - r.left) / r.width) * 100));
      const y = Math.max(6, Math.min(96, ((nokta.clientY - r.top) / r.height) * 100));
      setStil({ ...st, x: Math.round(x), y: Math.round(y) });
    };

    return (
      <div
        ref={kutuRef}
        onMouseMove={surukle} onMouseUp={() => setSurukluyor(false)} onMouseLeave={() => setSurukluyor(false)}
        onTouchMove={surukle} onTouchEnd={() => setSurukluyor(false)}
        style={{ position: "relative", width: "100%", aspectRatio: "1 / 1", borderRadius: 8,
                 overflow: "hidden", background: "var(--kabuk)", userSelect: "none",
                 // containerType BURADA olmalı: cqw birimi en yakın ÜST
                 // kapsayıcıya göre ölçülür, kendi üstünde tanımlıysa çalışmaz.
                 containerType: "inline-size",
                 cursor: surukluyor ? "grabbing" : "default" }}>
        {hamUrl && <img src={hamUrl} alt="" draggable={false}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
        {st.bant > 0 && (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${st.bantYuksekligi}%`,
            background: `linear-gradient(to bottom, rgba(26,18,6,0) 0%, rgba(26,18,6,${(st.bant / 100 * 0.24).toFixed(3)}) 35%, rgba(26,18,6,${(st.bant / 100 * 0.62).toFixed(3)}) 65%, rgba(26,18,6,${(st.bant / 100).toFixed(3)}) 100%)` }} />
        )}
        {yerlesim && (
          <div
            onMouseDown={() => setSurukluyor(true)} onTouchStart={() => setSurukluyor(true)}
            title="Sürükleyerek taşı"
            style={{
              position: "absolute", left: `${st.x}%`, top: `${st.y}%`,
              transform: `translate(${st.hiza === "center" ? "-50%" : st.hiza === "right" ? "-100%" : "0"}, -50%)`,
              width: `${st.genislik}%`, textAlign: st.hiza, cursor: "grab",
              color: st.renk, fontFamily: "Capriola, Georgia, serif",
              fontSize: `${(yerlesim.punto / 1000) * 100}cqw`,
              lineHeight: st.satirAraligi,
              textShadow: `0 1px 3px rgba(0,0,0,${(st.golge / 100).toFixed(2)}), 0 0 10px rgba(0,0,0,${(st.golge / 160).toFixed(2)})`,
              // Sürüklenebilir olduğu HER ZAMAN belli olsun — kullanıcı
              // "yazının konumunu değiştirmekte zorlanıyorum" dedi.
              outline: surukluyor ? "2px dashed rgba(255,255,255,.85)" : "1px dashed rgba(255,255,255,.28)",
              outlineOffset: "6px",
              padding: "6px 0",   // tutma alanını büyüt
              touchAction: "none",
            }}>
            {yerlesim.satirlar.map((sr, i) => <div key={i}>{sr}</div>)}
          </div>
        )}
        {st.sayfaNoGoster && (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: "1.6%", textAlign: "center",
            color: "rgba(255,253,245,.78)", fontFamily: "Capriola, Georgia, serif", fontSize: "1.9cqw",
            textShadow: "0 1px 2px rgba(0,0,0,.5)" }}>{sayfaNo}</div>
        )}
      </div>
    );
}
// PERFORMANS (19 Ağu 2026, madde 43/45): Sürükleme sırasında saniyede ~60 render oluyor; memo, üst bileşenin
// ilgisiz güncellemelerinin buraya inmesini kesiyor.
const MetinStiliDuzenleyici = React.memo(MetinStiliDuzenleyiciGovde);

// ============================================================
// BASKI MATEMATİĞİ (18 Ağu 2026 — denetim maddeleri 223, 228, 233, 236)
//
// Bu dört hesabın hiçbiri kodda yoktu. Sonuçları:
//  · Taşma payı olmadan tam kanana tasarım → kenarda beyaz şerit riski,
//    matbaanın dosyayı reddetmesi için tek başına yeterli sebep.
//  · Sırt genişliği yok → "kapak açılımını gönderin" denince gönderilecek
//    dosya yok; elle birleştirilince kitap adı sırtta ortalanmıyor.
//  · İç blok her zaman tek sayı (künye + 2N) → ciltlenemez.
//  · Barkod yok → barkodsuz kitap perakendede satılamaz.
// ============================================================

// Kâğıt kalınlıkları (mm/yaprak) — matbaa standartları, gramaja göre.
const KAGIT_KALINLIK = {
  "70g kitap kâğıdı": 0.09, "80g kitap kâğıdı": 0.10, "90g kitap kâğıdı": 0.115,
  "115g mat kuşe": 0.11, "135g mat kuşe": 0.13, "150g mat kuşe": 0.15, "170g mat kuşe": 0.17,
};
const KAPAK_KALINLIK = { "250g": 0.28, "300g": 0.35, "350g": 0.40, "Sert kapak (mukavva)": 2.6 };

// Sırt genişliği = (iç sayfa / 2) × yaprak kalınlığı + 2 × kapak kalınlığı.
// Sert kapakta menteşe payı ayrıca eklenir.
function sirtGenisligiMm(icSayfaSayisi, kagit, kapak) {
  const yaprak = KAGIT_KALINLIK[kagit] ?? 0.13;
  const kap = KAPAK_KALINLIK[kapak] ?? 0.35;
  const sert = kapak === "Sert kapak (mukavva)";
  const govde = (icSayfaSayisi / 2) * yaprak;
  return Math.round((govde + 2 * kap + (sert ? 4 : 0)) * 100) / 100;
}

// Cilt matematiği: iç blok çift sayı olmalı; tel dikişte 4'ün katı.
function ciltDurumu(icSayfaSayisi) {
  const cift = icSayfaSayisi % 2 === 0;
  const dortKat = icSayfaSayisi % 4 === 0;
  return {
    icSayfa: icSayfaSayisi, cift, dortKat,
    eklenecekCift: cift ? 0 : 1,
    eklenecekDort: dortKat ? 0 : (Math.ceil(icSayfaSayisi / 4) * 4 - icSayfaSayisi),
  };
}

// ============================================================
// FORMA DİZGİSİ (imposition) — 19 Ağustos 2026
//
// Matbaa kitabı sayfa sayfa basmaz. Bir tabakanın iki yüzüne 4 (tel
// dikiş) ya da 16/32 (forma) sayfa birlikte basılır, tabaka katlanınca
// sayfalar sıraya girer. Hangi sayfanın hangi tabakada, hangi yüzde ve
// hangi tarafta duracağı SABİT bir matematiktir.
//
// Bugüne kadar bu hesap yoktu: matbaaya "sayfa sırasıyla" bir PDF
// gidiyordu ve dizgiyi matbaa kendi yapıyordu. Bu iki şeye mal oluyor —
// dizgi ücreti ve dizgi hatası (bir tabakada ters sayfa, katlandığında
// baş aşağı bölüm). Şimdi dizgi burada çıkıyor ve kontrol edilebiliyor.
//
// Tel dikişte N sayfalık kitabın i. tabakası (0'dan):
//   ön yüz  : sol = N-2i     , sağ = 2i+1
//   arka yüz: sol = 2i+2     , sağ = N-2i-1
// Formalı ciltte kitap önce 16'lık (ya da 32'lik) bloklara bölünür,
// her blok kendi içinde aynı matematikle dizilir.
// ============================================================
function formaDizgisi(sayfaSayisi, { yontem = "tel-dikis", formaSayfa = 16 } = {}) {
  const ham = Math.max(0, Math.floor(Number(sayfaSayisi) || 0));
  if (ham === 0) return { gecerli: false, sebep: "Sayfa sayısı 0" };

  const blokBoy = yontem === "forma" ? Math.max(4, Math.floor(formaSayfa / 4) * 4) : 4;
  // Tel dikişte tüm kitap tek "blok"tur, 4'ün katına tamamlanır.
  // Formalı ciltte son forma da tam dolmalı — matbaa yarım forma basmaz.
  const toplam = Math.ceil(ham / blokBoy) * blokBoy;
  const bosEklenen = toplam - ham;

  const bloklar = [];
  const blokAdedi = yontem === "forma" ? toplam / blokBoy : 1;
  for (let b = 0; b < blokAdedi; b++) {
    const bas = b * (yontem === "forma" ? blokBoy : toplam);   // bloğun ilk sayfası - 1
    const N = yontem === "forma" ? blokBoy : toplam;
    const tabakalar = [];
    for (let i = 0; i < N / 4; i++) {
      const sf = (n) => {
        const mutlak = bas + n;
        return mutlak > ham ? { no: mutlak, bos: true } : { no: mutlak, bos: false };
      };
      tabakalar.push({
        no: i + 1,
        on: [sf(N - 2 * i), sf(2 * i + 1)],
        arka: [sf(2 * i + 2), sf(N - 2 * i - 1)],
      });
    }
    bloklar.push({ no: b + 1, ilkSayfa: bas + 1, sonSayfa: bas + N, tabakalar });
  }

  return {
    gecerli: true, yontem, blokBoy,
    girilenSayfa: ham, toplamSayfa: toplam, bosEklenen,
    bloklar,
    tabakaSayisi: bloklar.reduce((t, b) => t + b.tabakalar.length, 0),
    // Kâğıt sarfiyatı: her tabaka bir yaprak, iki yüzü de basılır.
    yaprakSayisi: toplam / 4,
  };
}

// ============================================================
// MÜREKKEP TAHMİNİ (toplam mürekkep / TAC) — 19 Ağustos 2026
//
// DÜRÜSTLÜK NOTU — bu bir TAHMİNDİR, CMYK ayrımı DEĞİLDİR.
// Gerçek ayrım bir ICC motoruyla, hedef profile (örn. ISO Coated v2)
// göre yapılır; tarayıcı canvas'ı sRGB'dir ve ICC dönüşümü yapamaz.
// Burada yapılan, profil kullanmayan standart "naif" GCR dönüşümüdür:
// bir bölgede mürekkebin sınırı aşıp aşmadığını GÖSTERİR, matbaanın
// yapacağı dönüşümün YERİNE GEÇMEZ. Arayüz de böyle yazar.
//
// Neden yine de gerekli: 4 renk üst üste %100 basılırsa toplam %400
// mürekkep olur; kâğıt kurumaz, arkaya geçer, makine kirlenir. Matbaa
// çoğu kuşe kâğıtta 300, 1. hamurda 260 sınırı koyar. Sınırın çok
// aşıldığı sayfayı ÖNCEDEN bilmek, dosya reddedilmesini önler.
// ============================================================
// SİYAH ÜRETİMİ (GCR) — ölçülerek düzeltildi, 19 Ağu 2026.
//
// İlk yazımda kitaptaki en basit formül kullanılmıştı: k = min(c,m,y) ve
// kalan üç renk ona göre. Deneme bunun YANLIŞ TARAFA yanıldığını gösterdi:
// neredeyse siyah bir sayfa (RGB 7,9,11) o formülle ~%150 mürekkep
// veriyordu. Oysa matbaa siyahı tek başına K ile basmaz — "zengin siyah"
// için altına CMY de serer ve gerçek değer %300'ü aşar. Yani tam da
// yakalaması gereken riski GÖREMİYORDU.
//
// Şimdi ticari ayrımın yaptığı gibi KISMÎ siyah üretimi uygulanıyor:
// açık tonlarda siyah hiç kullanılmaz (üç renkle karışır), belli bir
// koyuluktan sonra siyah devreye girer ve en çok %90'a çıkar — %100 düz
// siyah yalnız metin için ayrılır. Bu hâlâ bir TAHMİNDİR; ICC ayrımının
// yerine geçmez, ama artık gerçeğin doğru tarafında yanılır.
const GCR_BASLA = 0.2;    // bu koyuluğa kadar siyah kullanılmaz
const GCR_EN_COK = 0.9;   // siyahın çıkabileceği en yüksek oran
function rgbdenCmyk(r, g, b) {
  const c0 = 1 - r / 255, m0 = 1 - g / 255, y0 = 1 - b / 255;
  const enAz = Math.min(c0, m0, y0);
  const k = enAz <= GCR_BASLA ? 0 : ((enAz - GCR_BASLA) / (1 - GCR_BASLA)) * GCR_EN_COK;
  if (k >= 0.9999) return { c: 1, m: 1, y: 1, k: 1 };
  return { c: (c0 - k) / (1 - k), m: (m0 - k) / (1 - k), y: (y0 - k) / (1 - k), k };
}

// Örneklem: her sayfayı 200 px genişliğe indirip tarıyoruz. Tam çözünürlük
// taraması 40 sayfada tarayıcıyı kilitliyor; mürekkep yoğunluğu ise geniş
// alanların özelliği, tek piksel gürültüsünün değil.
const MUREKKEP_ORNEK_GENISLIK = 200;
function murekkepOlc(imgVeriDizisi, sinir) {
  let enYuksek = 0, toplam = 0, adet = 0, asan = 0, doygunAsan = 0;
  for (let i = 0; i < imgVeriDizisi.length; i += 4) {
    const a = imgVeriDizisi[i + 3];
    if (a === 0) continue;
    const { c, m, y, k } = rgbdenCmyk(imgVeriDizisi[i], imgVeriDizisi[i + 1], imgVeriDizisi[i + 2]);
    const tac = (c + m + y + k) * 100;
    toplam += tac; adet++;
    if (tac > enYuksek) enYuksek = tac;
    if (tac > sinir) asan++;
    // sRGB'de canlı ama CMYK'te karşılığı olmayan renkler: yüksek doygunluk
    // + yüksek parlaklık. Baskıda MUTLAKA sönümlenir; yazara önceden söylenmeli.
    const enB = Math.max(imgVeriDizisi[i], imgVeriDizisi[i + 1], imgVeriDizisi[i + 2]);
    const enK = Math.min(imgVeriDizisi[i], imgVeriDizisi[i + 1], imgVeriDizisi[i + 2]);
    if (enB > 200 && enB - enK > 150) doygunAsan++;
  }
  if (!adet) return null;
  return {
    enYuksekTac: Math.round(enYuksek),
    ortalamaTac: Math.round(toplam / adet),
    asanOran: asan / adet,
    gamutDisiOran: doygunAsan / adet,
    piksel: adet,
  };
}

// Kâğıda göre mürekkep sınırı — matbaaların yaygın değerleri.
const MUREKKEP_SINIRI = {
  "70g kitap kâğıdı": 260, "80g kitap kâğıdı": 260, "90g kitap kâğıdı": 270,
  "115g mat kuşe": 300, "135g mat kuşe": 300, "150g mat kuşe": 300, "170g mat kuşe": 320,
};

// EAN-13 barkodu — dış kütüphane yok, standardın kendisi uygulanıyor.
// ISBN-13 zaten EAN-13'tür; 13. hane kontrol hanesidir.
const EAN_L = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
const EAN_G = ["0100111","0110011","0011011","0100001","0011101","0111001","0000101","0010001","0001001","0010111"];
const EAN_R = ["1110010","1100110","1101100","1000010","1011100","1001110","1010000","1000100","1001000","1110100"];
const EAN_PARITE = ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];

function isbnKontrolHanesi(ilk12) {
  let t = 0;
  for (let i = 0; i < 12; i++) t += Number(ilk12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (t % 10)) % 10;
}

// Doğrulama sonucu AÇIKÇA dönüyor — geçersiz ISBN sessizce barkoda
// çevrilmemeli, matbaaya bozuk barkod gitmemeli.
function isbnDogrula(ham) {
  const rakam = String(ham || "").replace(/[^0-9]/g, "");
  if (!rakam) return { gecerli: false, sebep: "ISBN girilmemiş" };
  if (rakam.length !== 13) return { gecerli: false, sebep: `13 hane olmalı, ${rakam.length} hane girilmiş` };
  const beklenen = isbnKontrolHanesi(rakam.slice(0, 12));
  if (Number(rakam[12]) !== beklenen)
    return { gecerli: false, sebep: `kontrol hanesi yanlış — son hane ${beklenen} olmalı`, duzeltilmis: rakam.slice(0, 12) + beklenen };
  return { gecerli: true, rakam };
}

// Vektör SVG üretir — raster değil, yani baskıda kenarları keskin.
function ean13Svg(isbn13, { yukseklikMm = 22, modulMm = 0.33 } = {}) {
  const d = isbnDogrula(isbn13);
  if (!d.gecerli) return null;
  const r = d.rakam;
  const parite = EAN_PARITE[Number(r[0])];
  let bitler = "101";
  for (let i = 1; i <= 6; i++) bitler += (parite[i - 1] === "L" ? EAN_L : EAN_G)[Number(r[i])];
  bitler += "01010";
  for (let i = 7; i <= 12; i++) bitler += EAN_R[Number(r[i])];
  bitler += "101";

  const sessizSol = 11, sessizSag = 7;           // quiet zone, modül cinsinden
  const toplamModul = sessizSol + bitler.length + sessizSag;
  const G = toplamModul * modulMm;
  const cubukY = yukseklikMm - 4;                 // altta rakamlar için yer
  const uzunlar = new Set();                      // kılavuz çubukları uzar
  [0,1,2, 45,46,47,48,49, 92,93,94].forEach((i) => uzunlar.add(i));

  let cubuklar = "";
  for (let i = 0; i < bitler.length; i++) {
    if (bitler[i] !== "1") continue;
    const x = (sessizSol + i) * modulMm;
    const h = uzunlar.has(i) ? cubukY + 2.5 : cubukY;
    cubuklar += `<rect x="${x.toFixed(3)}" y="0" width="${modulMm}" height="${h.toFixed(2)}" fill="#000"/>`;
  }
  const yazi = (metin, xModul, ankor = "middle") =>
    `<text x="${(xModul * modulMm).toFixed(2)}" y="${(yukseklikMm - 0.4).toFixed(2)}" font-family="monospace" font-size="3.1" text-anchor="${ankor}" fill="#000">${metin}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${G.toFixed(2)}mm" height="${yukseklikMm}mm" viewBox="0 0 ${G.toFixed(2)} ${yukseklikMm}">`
    + `<rect width="${G.toFixed(2)}" height="${yukseklikMm}" fill="#FFFFFF"/>${cubuklar}`
    + yazi(r[0], sessizSol - 4, "end")
    + yazi(r.slice(1, 7), sessizSol + 3 + 21)
    + yazi(r.slice(7), sessizSol + 50 + 21)
    + `</svg>`;
}

// ============================================================
// KARAKTER KÜNYESİ (18 Ağu 2026 — denetim maddesi 69)
//
// Zebra projesinin verisi: 9 karakterin 9'unun da tanımı boş, 8'inin
// referans görseli yok. Prompt motoru bu alanları OKUYOR ama panelde
// YAZACAK hiçbir input yoktu — yalnız metin ayrıştırıcısı doldurabiliyordu,
// o da tüm görselleri silerek.
//
// Bu bileşen o boşluğu kapatıyor. Kritik alan ÖLÇEK ÇIPASI: karakterin
// boyunu başka bir karaktere göre tarif eder ve aynı karakterin sayfadan
// sayfaya küçülüp büyümesini engelleyen tek şeydir.
// ============================================================
// ============================================================
// BASKI HAZIRLIĞI (18 Ağu 2026 — maddeler 96-104, 223, 228, 233, 236)
//
// Bugüne kadar hiçbiri kodda yoktu: taşma payı, sırt genişliği, cilt
// matematiği, barkod. Matbaa "kapak açılımını ve barkodu gönderin"
// dediğinde gönderilecek dosya yoktu.
// ============================================================
function BaskiHazirligiGovde({ proje, stil, guncelle, kaydet,
  formaPdfIndir, formaHazirlaniyorMu, murekkepTara, murekkepTaraniyorMu, murekkepSonuc, baskiKunyesiIndir,
  // İlerleme ve sonuç DIŞARIDA hesaplanıyor (forma PDF'i ve mürekkep
  // taraması KitapStudyo'nun içinde). Prop olarak geçiyorlar; kapsam
  // denetimi bunu zorunlu tutuyor — eskiden bu iki isim hiç okunmuyordu.
  formaIlerleme, formaSonDurum }) {
  // Artık "Baskı Hazırlığı" kendi bölümü — menüden buraya gelen kişiye
  // bir de "aç"a bastırmak fazladan bir kapı.
  const [acik, setAcik] = React.useState(true);
  const [dizgiYontemi, setDizgiYontemi] = React.useState("tel-dikis");
  const oz = proje.ozellikler || {};
  const spreadler = proje.spreadler || [];

  const icSayfa = (proje.kunyeGorselUrl ? 1 : 0) + spreadler.filter((x) => x.solGorselUrl).length * 2;
  const cilt = ciltDurumu(icSayfa);
  const kagit = oz.kagit || "150g mat kuşe";
  const kapakKagidi = oz.kapakKagidi || "300g";
  const sirt = sirtGenisligiMm(icSayfa, kagit, kapakKagidi);
  const isbn = isbnDogrula(oz.isbn);
  const barkod = isbn.gecerli ? ean13Svg(isbn.rakam) : null;
  const genislikCm = Number(oz.genislikCm) || 0;
  const tasma = Number(oz.tasmaPayiMm ?? 3);

  // Dizgi seçimi tek yerde çözülüyor — tablo ile PDF'in farklı dizgi
  // göstermesi, matbaada yanlış katlanmış kitap demektir.
  const dizgiSecimi = dizgiYontemi === "tel-dikis"
    ? { yontem: "tel-dikis", formaSayfa: 4 }
    : { yontem: "forma", formaSayfa: dizgiYontemi === "forma-32" ? 32 : 16 };
  const dizgi = formaDizgisi(icSayfa, dizgiSecimi);

  const barkodIndir = () => {
    const kutu = new Blob([barkod], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(kutu);
    a.download = `barkod-${isbn.rakam}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const alan = (ad, etiket, secenekler) => (
    <div>
      <label style={{ fontSize: 10.5, color: "var(--metin2)", display: "block" }}>{etiket}</label>
      {secenekler
        ? <select style={{ ...stil.input, fontSize: 11.5, padding: "6px 8px" }} value={oz[ad] || secenekler[0]}
            onChange={(e) => guncelle(ad, e.target.value)} onBlur={kaydet}>
            {secenekler.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        : <input style={{ ...stil.input, fontSize: 11.5, padding: "6px 8px" }} value={oz[ad] ?? ""}
            onChange={(e) => guncelle(ad, e.target.value)} onBlur={kaydet} />}
    </div>
  );

  return (
    <div style={{ marginTop: 16, background: "var(--yuzey)", border: "1px solid var(--kenar)", borderRadius: 14, padding: "14px 16px" }}>
      <div onClick={() => setAcik(!acik)} style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <b style={{ fontFamily: "var(--f-baslik)", fontSize: 14 }}><Simge ad="baski" boy={16} />Baskı Hazırlığı</b>
        <span style={{ fontSize: 11.5, color: "var(--metin2)" }}>
          sırt {sirt} mm · iç blok {icSayfa} sayfa {cilt.dortKat ? "✔" : cilt.cift ? "(4'ün katı değil)" : "✖ TEK SAYI"}
          {isbn.gecerli ? " · barkod hazır" : " · barkod yok"}
        </span>
        <span style={{ marginLeft: "auto", fontSize: 12, color: "#3E8ED0" }}>{acik ? "▴ gizle" : "▾ aç"}</span>
      </div>

      {acik && (
        <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
            {alan("kagit", "İç kâğıt", Object.keys(KAGIT_KALINLIK))}
            {alan("kapakKagidi", "Kapak kâğıdı", Object.keys(KAPAK_KALINLIK))}
            {alan("tasmaPayiMm", "Taşma payı (mm)")}
            {alan("isbn", "ISBN (13 hane)")}
          </div>

          {/* Sırt */}
          <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--yuzey2)", border: "1px solid var(--kenar)", fontSize: 12, lineHeight: 1.6 }}>
            <b>Sırt genişliği: {sirt} mm</b>
            <div style={{ color: "var(--metin2)" }}>
              ({icSayfa} iç sayfa ÷ 2) × {KAGIT_KALINLIK[kagit]} mm + 2 × {KAPAK_KALINLIK[kapakKagidi]} mm
              {kapakKagidi === "Sert kapak (mukavva)" && " + 4 mm menteşe payı"}
            </div>
            {genislikCm > 0 && (
              <div style={{ color: "var(--metin2)", marginTop: 3 }}>
                Kapak açılımı: <b>{(genislikCm * 20 + sirt + tasma * 2).toFixed(1)} mm</b> genişlik
                (arka {genislikCm * 10} + sırt {sirt} + ön {genislikCm * 10} + taşma {tasma * 2})
              </div>
            )}
          </div>

          {/* Cilt */}
          <div style={{ padding: "10px 12px", borderRadius: 8, fontSize: 12, lineHeight: 1.6,
            background: cilt.dortKat ? "#E8F3EC" : cilt.cift ? "#FFF4E5" : "#FDECEC",
            border: `1px solid ${cilt.dortKat ? "#A8D5B8" : cilt.cift ? "#F0C48A" : "#E3B4B4"}`,
            color: cilt.dortKat ? "#1E5E30" : cilt.cift ? "#7A4A12" : "#8B2E2E" }}>
            <b>İç blok {icSayfa} sayfa — {cilt.dortKat ? "ciltlenebilir ✔" : cilt.cift ? "çift ama 4'ün katı değil" : "TEK SAYI, ciltlenemez"}</b>
            {!cilt.cift && <div>En az <b>{cilt.eklenecekCift}</b> boş sayfa eklenmeli.</div>}
            {cilt.cift && !cilt.dortKat && <div>Tel dikiş isteniyorsa <b>{cilt.eklenecekDort}</b> boş sayfa daha eklenmeli ({icSayfa + cilt.eklenecekDort} sayfa).</div>}
          </div>

          {/* Barkod */}
          <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--yuzey2)", border: "1px solid var(--kenar)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
              <b style={{ fontSize: 12 }}>EAN-13 Barkod</b>
              {barkod
                ? <button style={{ ...stil.buton, fontSize: 11.5, padding: "5px 12px" }} onClick={barkodIndir}>SVG indir</button>
                : <span style={{ fontSize: 11.5, color: "#8B2E2E" }}>üretilemedi — {isbn.sebep}</span>}
              {isbn.duzeltilmis && (
                <button style={{ ...stil.buton, fontSize: 11.5, padding: "5px 12px" }}
                  onClick={() => { guncelle("isbn", isbn.duzeltilmis); kaydet(); }}>
                  Kontrol hanesini düzelt → {isbn.duzeltilmis}
                </button>
              )}
            </div>
            {barkod
              ? <div style={{ background: "#FFFFFF", padding: 10, borderRadius: 6, display: "inline-block" }}
                  dangerouslySetInnerHTML={{ __html: barkod }} />
              : <div style={{ fontSize: 11.5, color: "var(--metin2)" }}>
                  Barkodsuz kitap perakendede satılamaz. Geçerli bir 13 haneli ISBN girilince burada vektör olarak üretilir.
                </div>}
          </div>

          {/* ── FORMA DİZGİSİ ────────────────────────────────────────── */}
          <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--yuzey2)", border: "1px solid var(--kenar)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
              <b style={{ fontSize: 12 }}><Simge ad="forma" />Forma Dizgisi (imposition)</b>
              <select style={{ ...stil.input, fontSize: 11.5, padding: "5px 8px", width: "auto" }}
                value={dizgiYontemi} onChange={(e) => setDizgiYontemi(e.target.value)}>
                <option value="tel-dikis">Tel dikiş (tüm kitap tek blok)</option>
                <option value="forma-16">Formalı cilt — 16 sayfalık forma</option>
                <option value="forma-32">Formalı cilt — 32 sayfalık forma</option>
              </select>
              <button style={{ ...stil.buton, fontSize: 11.5, padding: "5px 12px" }}
                disabled={formaHazirlaniyorMu || !icSayfa}
                onClick={() => formaPdfIndir(dizgiSecimi)}>
                {formaHazirlaniyorMu ? "hazırlanıyor…" : <>Forma dizgili PDF</>}
              </button>
            </div>

            {/* DÜZELTİLDİ (22 Ağu 2026): ilerleme SAYILIYORDU ama hiçbir
                yerde GÖSTERİLMİYORDU. 40 sayfalık bir forma PDF'i dakikalar
                sürüyor ve ekranda yalnız "hazırlanıyor…" yazıyordu — kullanıcı
                takıldı sanıp sekmeyi kapatıyordu. Aynı gösterge mürekkep
                taramasını da anlatıyor; ikisi de aynı sayacı kullanıyor. */}
            {formaIlerleme && (
              <div style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5,
                  color: "var(--metin2)", marginBottom: 5 }}>
                  <span>{formaIlerleme.etiket || "sayfa hazırlanıyor"}</span>
                  <span>{formaIlerleme.mevcut} / {formaIlerleme.toplam}</span>
                </div>
                <div style={{ height: 4, borderRadius: 2, background: "var(--yuzey2)", overflow: "hidden" }}>
                  <div style={{ height: 4, background: "var(--ana)", borderRadius: 2,
                    width: `${Math.round((formaIlerleme.mevcut / Math.max(1, formaIlerleme.toplam)) * 100)}%`,
                    transition: "width .2s ease" }} />
                </div>
              </div>
            )}

            {/* Bitince ne üretildiği yazıyor — dosya indi mi, kaç tabaka,
                atlanan sayfa var mı. Bu özet de yazılıyor ama okunmuyordu. */}
            {!formaIlerleme && formaSonDurum && (
              <div style={{ marginBottom: 10, fontSize: 11.5, lineHeight: 1.6,
                color: (formaSonDurum.atlanan || []).length ? "var(--uyari)" : "var(--iyi)" }}>
                {formaSonDurum.dizgi?.tabakaSayisi} tabaka · {formaSonDurum.yuzSayisi} yüz baskı
                {formaSonDurum.tabakaG != null &&
                  ` · tabaka ${Math.round(formaSonDurum.tabakaG)} × ${Math.round(formaSonDurum.tabakaY)} mm`}
                {(formaSonDurum.atlanan || []).length > 0 &&
                  ` · ${formaSonDurum.atlanan.length} sayfa yüklenemedi`}
              </div>
            )}

            {dizgi.gecerli ? (
              <>
                <div style={{ fontSize: 11.5, color: "var(--metin2)", lineHeight: 1.7, marginBottom: 8 }}>
                  {icSayfa} iç sayfa → <b>{dizgi.toplamSayfa} sayfa</b>
                  {dizgi.bosEklenen > 0 && <> (<b style={{ color: "#B0663A" }}>{dizgi.bosEklenen} boş sayfa</b> eklendi — {dizgi.yontem === "forma" ? "forma tam dolmalı" : "tabaka 4 sayfayla çalışır"})</>}
                  {" · "}<b>{dizgi.tabakaSayisi} tabaka</b> · {dizgi.tabakaSayisi * 2} yüz baskı
                  {dizgi.yontem === "forma" && <> · {dizgi.bloklar.length} forma × {dizgi.blokBoy} sayfa</>}
                </div>
                <div style={{ maxHeight: 190, overflowY: "auto", border: "1px solid var(--kenar)", borderRadius: 6 }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                    <thead>
                      <tr style={{ background: "var(--yuzey)", position: "sticky", top: 0 }}>
                        {["Tabaka", "Ön yüz (sol · sağ)", "Arka yüz (sol · sağ)"].map((b) => (
                          <th key={b} style={{ textAlign: "left", padding: "5px 8px", fontWeight: 600, borderBottom: "1px solid var(--kenar)" }}>{b}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {dizgi.bloklar.map((blok) => blok.tabakalar.map((t) => {
                        const yaz = (c) => c.map((x) => x.bos ? `boş(${x.no})` : x.no).join(" · ");
                        const bosVar = [...t.on, ...t.arka].some((x) => x.bos);
                        return (
                          <tr key={`${blok.no}-${t.no}`} style={{ background: bosVar ? "rgba(176,102,58,.08)" : "transparent" }}>
                            <td style={{ padding: "4px 8px", borderBottom: "1px solid var(--kenar)" }}>
                              {dizgi.yontem === "forma" ? `F${blok.no}/T${t.no}` : `T${t.no}`}
                            </td>
                            <td style={{ padding: "4px 8px", borderBottom: "1px solid var(--kenar)", fontFamily: "var(--f-mono, monospace)" }}>{yaz(t.on)}</td>
                            <td style={{ padding: "4px 8px", borderBottom: "1px solid var(--kenar)", fontFamily: "var(--f-mono, monospace)" }}>{yaz(t.arka)}</td>
                          </tr>
                        );
                      }))}
                    </tbody>
                  </table>
                </div>
                <div style={{ fontSize: 10.5, color: "var(--metin3)", marginTop: 6, lineHeight: 1.6 }}>
                  Bu tablonun okunuşu: her satır bir <b>yaprak</b>. Tabaka basılıp katlandığında sayfalar
                  1-2-3… sırasına girer. Kapaklar dizgiye girmez — ayrı kâğıda, ayrı basılır.
                  PDF'te kesim işaretleri, katlama çizgisi ve tabaka künyesi kesim alanının dışındadır.
                </div>
              </>
            ) : (
              <div style={{ fontSize: 11.5, color: "var(--metin2)" }}>Dizgi için iç sayfa gerekiyor.</div>
            )}
          </div>

          {/* ── MÜREKKEP / RENK ──────────────────────────────────────── */}
          <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--yuzey2)", border: "1px solid var(--kenar)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
              <b style={{ fontSize: 12 }}><Simge ad="murekkep" />Mürekkep Yoğunluğu — tahmin</b>
              <button style={{ ...stil.buton, fontSize: 11.5, padding: "5px 12px" }}
                disabled={murekkepTaraniyorMu} onClick={murekkepTara}>
                {murekkepTaraniyorMu ? "taranıyor…" : "Sayfaları tara"}
              </button>
              <button style={{ ...stil.buton, fontSize: 11.5, padding: "5px 12px", background: "var(--yuzey)", color: "var(--metin)" }}
                onClick={baskiKunyesiIndir}>Baskı künyesi (.txt)</button>
            </div>

            <div style={{ padding: "8px 10px", borderRadius: 6, background: "rgba(62,142,208,.08)",
              border: "1px solid rgba(62,142,208,.35)", fontSize: 11, lineHeight: 1.65, marginBottom: 8 }}>
              <b>Bu bir CMYK ayrımı DEĞİLDİR.</b> Gerçek ayrım ICC profiliyle yapılır; tarayıcı bunu
              yapamaz. Burada yapılan, profil kullanmayan bir tahmindir — mürekkebin nerede sınırı
              zorladığını <i>gösterir</i>, matbaanın dönüşümünün yerine <i>geçmez</i>. Dosya matbaaya
              sRGB gider ve baskı künyesinde bu açıkça yazar.
            </div>

            {murekkepSonuc ? (
              <div style={{ fontSize: 11.5, lineHeight: 1.75 }}>
                <div>Kâğıt <b>{murekkepSonuc.kagit}</b> → varsayılan sınır <b>%{murekkepSonuc.sinir}</b></div>
                <div>En yüksek toplam mürekkep: <b style={{ color: murekkepSonuc.enYuksek > murekkepSonuc.sinir ? "#8B2E2E" : "#1E5E30" }}>~%{murekkepSonuc.enYuksek}</b>
                  {" · "}ortalama ~%{murekkepSonuc.ortalama} · {murekkepSonuc.taranan} sayfa tarandı
                  {murekkepSonuc.atlanan > 0 && <span style={{ color: "#B0663A" }}> · {murekkepSonuc.atlanan} sayfa taranamadı</span>}
                </div>
                <div>CMYK'te sönümlenecek canlı renk: ~%{(murekkepSonuc.gamutDisi * 100).toFixed(1)} — ekrandaki parlaklık baskıda birebir çıkmaz.</div>
                {murekkepSonuc.riskli.length > 0 ? (
                  <div style={{ marginTop: 6 }}>
                    <b style={{ color: "#8B2E2E" }}>Sınırı zorlayan sayfalar:</b>
                    <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                      {murekkepSonuc.riskli.map((r) => (
                        <li key={r.etiket}>{r.etiket} — alanın %{(r.oran * 100).toFixed(1)}'i sınır üstü (tepe ~%{r.tac})</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div style={{ marginTop: 6, color: "#1E5E30" }}>Sınırı ciddi biçimde zorlayan sayfa görünmüyor.</div>
                )}
              </div>
            ) : (
              <div style={{ fontSize: 11.5, color: "var(--metin2)" }}>
                Henüz taranmadı. Tarama, koyu/doygun sayfalarda mürekkebin kâğıdın kaldıramayacağı
                yoğunluğa çıkıp çıkmadığını gösterir — matbaanın dosyayı geri çevirmesinin en sık sebebi budur.
              </div>
            )}
          </div>

          <div style={{ fontSize: 11, color: "var(--metin3)", lineHeight: 1.6 }}>
            Hâlâ eksik olanlar: gerçek ICC/CMYK ayrımı, PDF/X-1a uyumu, overprint/trapping ve tek
            parça kapak açılım dosyası. Bunlar matbaanın yapması gereken ya da ayrı bir iş —
            gizlenmiyor, hem burada hem baskı künyesinde yazıyor.
          </div>
        </div>
      )}
    </div>
  );
}
// PERFORMANS (19 Ağu 2026, madde 43/45): Baskı hesapları (sırt, cilt, barkod SVG) her render'da yeniden yapılıyordu.
const BaskiHazirligi = React.memo(BaskiHazirligiGovde);

function KarakterKunyesiGovde({ k, stil, guncelle, kaydet }) {
  const [acik, setAcik] = React.useState(false);

  const eksikler = [
    !(k.tanimEn || k.aciklama) && "tanım",
    !k.olcekCipasi && "ölçek çıpası",
    !k.ayirtEdiciIsaret && "ayırt edici işaret",
  ].filter(Boolean);

  const alan = (ad, etiket, ipucu, cokSatir) => (
    <div style={{ marginTop: 6 }}>
      <label style={{ fontSize: 10.5, color: "#6f6f6c", display: "block" }}>{etiket}</label>
      {cokSatir
        ? <textarea style={{ ...stil.input, fontSize: 11.5, padding: "6px 8px", minHeight: 44 }} placeholder={ipucu}
            value={k[ad] || ""} onChange={(e) => guncelle(ad, e.target.value)} onBlur={kaydet} />
        : <input style={{ ...stil.input, fontSize: 11.5, padding: "6px 8px" }} placeholder={ipucu}
            value={k[ad] || ""} onChange={(e) => guncelle(ad, e.target.value)} onBlur={kaydet} />}
    </div>
  );

  return (
    <div style={{ margin: "4px 0 8px" }}>
      <div onClick={() => setAcik(!acik)} style={{ cursor: "pointer", fontSize: 11, lineHeight: 1.5,
        color: eksikler.length ? "#7A4A12" : "#1E5E30" }}>
        {eksikler.length
          ? <><b>Künye eksik:</b> {eksikler.join(", ")} <span style={{ color: "#3E8ED0" }}>— {acik ? "gizle" : "doldur"}</span></>
          : <><b>Künye tam ✔</b> <span style={{ color: "#3E8ED0" }}>— {acik ? "gizle" : "düzenle"}</span></>}
      </div>

      {!acik && (k.olcekCipasi || k.aciklama) && (
        <div style={{ fontSize: 10.5, color: "#8e897a", marginTop: 3 }}>
          {k.olcekCipasi ? `${k.olcekCipasi}` : k.aciklama}
        </div>
      )}

      {acik && (
        <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px dashed #E4DFD1" }}>
          {alan("aciklama", "Tanım (Türkçe)", "örn. üç haftalık zebra yavrusu", true)}
          {alan("tanimEn", "Tanım (İngilizce — prompt'a bu gider)", "a newborn zebra foal with damp fur", true)}
          {alan("olcekCipasi", "Ölçek çıpası (İngilizce) — EN ÖNEMLİ", "shoulder height reaches an adult zebra's knee")}
          <div style={{ fontSize: 10, color: "#8a6a3a", marginTop: 2, lineHeight: 1.45 }}>
            Boyu BAŞKA bir karaktere göre yaz. Bu alan boşken karakter her sayfada
            farklı büyüklükte çizilir.
          </div>
          {alan("ayirtEdiciIsaret", "Ayırt edici işaret (İngilizce)", "white sock on left hind leg")}
          <div style={{ marginTop: 6 }}>
            <label style={{ fontSize: 10.5, color: "#6f6f6c", display: "block" }}>Yaş evresi</label>
            <select style={{ ...stil.input, fontSize: 11.5, padding: "6px 8px" }}
              value={k.yasEvresi || ""} onChange={(e) => { guncelle("yasEvresi", e.target.value); }} onBlur={kaydet}>
              <option value="">—</option>
              {["yenidogan", "yavru", "genc", "yetiskin", "yasli"].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div style={{ marginTop: 6 }}>
            <label style={{ fontSize: 10.5, color: "#6f6f6c", display: "block" }}>Bu karaktere özel yasaklar (virgülle)</label>
            <input style={{ ...stil.input, fontSize: 11.5, padding: "6px 8px" }} placeholder="no horns, not a donkey"
              value={(k.yasakListesi || []).join(", ")}
              onChange={(e) => guncelle("yasakListesi", e.target.value.split(",").map((x) => x.trim()).filter(Boolean))}
              onBlur={kaydet} />
          </div>
        </div>
      )}
    </div>
  );
}
// PERFORMANS (19 Ağu 2026, madde 43/45): Karakter kartı yalnız kendi karakteri değişince yeniden çizilmeli.
const KarakterKunyesi = React.memo(KarakterKunyesiGovde);

// ============================================================
// SAHNE DENETİMİ (18 Ağu 2026)
//
// Zebra projesinin verisi şunu gösterdi: sahnede geçen 9 karakterin 8'inin
// referans görseli, 9'unun da tanımı YOKTU. Kullanıcı bunu hiçbir yerde
// göremiyordu — sadece sonucun bozuk olduğunu görüyordu.
//
// Bu blok, üretimden ÖNCE söylüyor: bu sahnede kim var, kiminin referansı
// eksik, kiminin ölçek çıpası yok, ve ayrıştırıcı hangi riski işaretledi.
// ============================================================
function SahneDenetimiGovde({ s, karakterler }) {
  const sahnedekiler = Array.isArray(s.sahnedekiler) ? s.sahnedekiler : [];
  const uyarilar = Array.isArray(s.denetimUyarilari) ? s.denetimUyarilari : [];
  const riskler = Array.isArray(s.riskler) ? s.riskler : [];
  const ingilizceVar = !!(s.sahneEn || "").trim();

  // Eski projelerde bu alanların hiçbiri yok — o zaman blok tek satırlık
  // bir bilgi notuna iniyor, ekranı doldurmuyor.
  const yeniAlanVar = sahnedekiler.length || uyarilar.length || riskler.length || ingilizceVar;

  const bul = (ad) => karakterler.find((k) => (k.ad || "").trim().toLowerCase() === String(ad).trim().toLowerCase());
  const eksikler = sahnedekiler.map((ad) => {
    const k = bul(ad);
    if (!k) return { ad, sorun: "bu isimde karakter yok" };
    const s2 = [];
    if (!k.gorselUrl) s2.push("referans görseli yok");
    if (!k.olcekCipasi) s2.push("ölçek çıpası yok");
    if (!(k.tanimEn || k.aciklama)) s2.push("tanımı yok");
    return s2.length ? { ad, sorun: s2.join(", ") } : null;
  }).filter(Boolean);

  if (!yeniAlanVar) {
    return (
      <div style={{ marginTop: 6, fontSize: 11, color: "#8e897a", lineHeight: 1.5 }}>
        Bu sayfa çifti eski biçimde — sahnede kimin olduğu, plan ve ışık bilgisi yok.
        Prompt yalnız yukarıdaki cümleden kurulur. “Sahneleri otomatik doldur” yeniden
        çalıştırılırsa alanlı şartname üretilir.
      </div>
    );
  }

  return (
    <div style={{ marginTop: 7, fontSize: 11.5, lineHeight: 1.55 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {sahnedekiler.map((ad) => {
          const k = bul(ad);
          const tam = k && k.gorselUrl && k.olcekCipasi;
          return (
            <span key={ad} title={k ? (k.olcekCipasi || "ölçek çıpası yok") : "karakter bulunamadı"}
              style={{ background: tam ? "#E8F3EC" : "#FFF4E5", border: `1px solid ${tam ? "#A8D5B8" : "#F0C48A"}`,
                color: tam ? "#1E5E30" : "#7A4A12", borderRadius: 20, padding: "2px 9px" }}>
              {tam ? "✔" : "!"} {ad}
            </span>
          );
        })}
        {s.plan && <span style={{ color: "#8e897a" }}>{s.plan}{s.zaman ? " · " + s.zaman : ""}</span>}
        <span style={{ marginLeft: "auto", color: ingilizceVar ? "#1E5E30" : "#7A4A12" }}>
          {ingilizceVar ? "EN prompt ✔" : "EN prompt yok — Türkçe gönderilecek, sadakat düşer"}
        </span>
      </div>

      {eksikler.length > 0 && (
        <div style={{ marginTop: 5, padding: "6px 9px", borderRadius: 6, background: "#FFF4E5", border: "1px solid #F0C48A", color: "#7A4A12" }}>
          <b>Devamlılık riski:</b> {eksikler.map((e) => `${e.ad} (${e.sorun})`).join(" · ")}
          <div style={{ fontSize: 10.5, marginTop: 2 }}>
            Referansı ve ölçek çıpası olmayan karakter her sayfada yeniden hayal edilir — boyu ve görünüşü değişir.
          </div>
        </div>
      )}

      {uyarilar.length > 0 && (
        <div style={{ marginTop: 5, padding: "6px 9px", borderRadius: 6, background: "#FDECEC", border: "1px solid #E3B4B4", color: "#8B2E2E" }}>
          {uyarilar.map((u, i) => <div key={i}>⚠ {u}</div>)}
        </div>
      )}

      {riskler.length > 0 && (
        <div style={{ marginTop: 4, color: "#8e897a", fontSize: 10.5 }}>
          Otomatik anatomi kısıtı eklendi: {riskler.join(", ")}
        </div>
      )}
    </div>
  );
}
// PERFORMANS (19 Ağu 2026, madde 43/45): Saf gösterim: aynı sahne + aynı karakter listesi = aynı çıktı. Memo
// olmadan, sayfa metnine yazılan HER harfte 40 sahne yeniden denetleniyordu.
const SahneDenetimi = React.memo(SahneDenetimiGovde);

// ============================================================
// HATA SINIRI (17 Ağu 2026)
//
// Test Alanı ilk denemede tüm sayfayı karartmıştı: bileşen, KitapStudyo'nun
// içinde tanımlı `stil` nesnesine erişemiyordu ve React tek bir hatada tüm
// ağacı söküyor. Asıl hata düzeltildi, ama tek bir bölümün üretim ekranını
// götürebilmesi kabul edilemez — bu sınır onu engelliyor.
//
// Hata gizlenmiyor: kullanıcıya ne olduğu ve nerede olduğu yazılıyor.
// ============================================================
class HataSinir extends React.Component {
  constructor(p) { super(p); this.state = { hata: null }; }
  static getDerivedStateFromError(hata) { return { hata }; }
  componentDidCatch(hata, bilgi) {
    console.error(`[MST-PANEL] "${this.props.ad}" bölümü hata verdi:`, hata, bilgi?.componentStack);
  }
  render() {
    if (this.state.hata) {
      return (
        <div style={{ marginTop: 16, padding: "12px 15px", borderRadius: 12, fontSize: 12.5, lineHeight: 1.6,
          background: "#FFF4E5", border: "1px solid #F0C48A", color: "#7A4A12" }}>
          <b>“{this.props.ad}” bölümü açılamadı.</b> Sayfanın geri kalanı çalışmaya devam ediyor.
          <div style={{ marginTop: 5, fontFamily: FONT_MONO, fontSize: 11.5 }}>{String(this.state.hata?.message || this.state.hata)}</div>
          <div style={{ marginTop: 5, fontSize: 11 }}>Bu metni bana ilet — düzeltilebilir. (Ayrıntı tarayıcı konsolunda.)</div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ============================================================
// SÜRÜM GEÇMİŞİ — "bir daha kitap kaybolmasın" (17 Ağu 2026)
//
// Bedirhan: "Kaybolan 5 kitap projesi geri getirilemez… bunun önüne
// geçebilmeliyiz yeni yaptığımız projelerde."
//
// Backend artık HER kayıttan önce projenin o anki hâlini saklıyor. Bu bölüm
// o kayıtları gösterir ve tek tıkla geri döndürür. Ayrıca silinmiş projeler
// de burada — silinen bir kitap tamamen yok olmuyor.
// ============================================================
function SurumGecmisi({ authFetch, stil, projeId, projeAdi, onGeriYuklendi, onayla, bildir, acikBaslangic }) {
  // Ray bölümü olarak açılıyorsa kapalı gelmesi anlamsız — kişi zaten
  // menüden "Sürüm Geçmişi"ne tıkladı.
  const [acik, setAcik] = React.useState(!!acikBaslangic);
  const [surumler, setSurumler] = React.useState(null);
  const [silinenler, setSilinenler] = React.useState([]);
  const [durum, setDurum] = React.useState("");
  const [calisiyor, setCalisiyor] = React.useState(false);

  const yukle = async () => {
    setDurum("");
    try {
      const istekler = [authFetch("/api/admin/kitap-studyo/silinen-projeler")];
      if (projeId) istekler.unshift(authFetch(`/api/admin/kitap-studyo/projeler/${projeId}/surumler`));
      const yanitlar = await Promise.all(istekler);
      const veriler = await Promise.all(yanitlar.map((r) => r.json()));
      if (projeId) {
        setSurumler(veriler[0].ok ? veriler[0] : { surumler: [] });
        setSilinenler(veriler[1].ok ? veriler[1].projeler : []);
      } else {
        setSurumler({ surumler: [] });
        setSilinenler(veriler[0].ok ? veriler[0].projeler : []);
      }
    } catch { setDurum("Sürüm geçmişi okunamadı."); }
  };

  React.useEffect(() => { if (acik) yukle(); }, [acik, projeId]);

  const geriYukle = async (s) => {
    if (calisiyor) return;
    if (!await onayla({
      baslik: "Proje bu sürüme döndürülsün mü?",
      onayEtiketi: "Bu sürüme dön",
      mesaj: `${new Date(s.tarih).toLocaleString("tr-TR")} — ${s.gorselSayisi} görsel, ${s.sayfaCifti} sayfa çifti.\n\nŞu anki hâl de sürüm olarak saklanacak; bu işlem de geri alınabilir.`,
    })) return;
    setCalisiyor(true); setDurum("");
    try {
      const r = await authFetch(`/api/admin/kitap-studyo/projeler/${projeId}/surum-geri-yukle`, {
        method: "POST", body: JSON.stringify({ surumId: s.id }),
      });
      const d = await r.json();
      if (d.ok) { setDurum(`Geri yüklendi — ${d.gorselSayisi} görsel.`); await yukle(); if (onGeriYuklendi) onGeriYuklendi(); }
      else setDurum(d.error || "Geri yüklenemedi.");
    } catch { setDurum("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const projeyiGeriGetir = async (sp) => {
    if (calisiyor) return;
    if (!await onayla({
      baslik: "Silinen proje geri getirilsin mi?",
      onayEtiketi: "Geri getir",
      mesaj: `"${sp.kitapAdi}" YENİ bir proje olarak açılacak (${sp.gorselSayisi} görsel). Mevcut projelerin hiçbiri değişmez.`,
    })) return;
    setCalisiyor(true);
    try {
      const r = await authFetch("/api/admin/kitap-studyo/surumden-proje-olustur", {
        method: "POST", body: JSON.stringify({ surumId: sp.sonSurumId }),
      });
      const d = await r.json();
      setDurum(d.ok ? `Geri getirildi — yeni proje no: ${d.id}. Proje listesini yenileyin.` : (d.error || "Geri getirilemedi."));
      if (d.ok) await yukle();
    } catch { setDurum("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  return (
    <div style={{ marginTop: 20, background: "#FFFFFF", border: "1px solid #E4DFD1", borderRadius: 14, padding: "14px 16px" }}>
      <div onClick={() => setAcik(!acik)} style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {/* Emoji yerine çizgi ikon (23 Ağu 2026): 🛟 Windows'ta, Mac'te ve
            Android'de üç ayrı resim; siyah-beyaz çıktıda hiç yok. */}
        <svg viewBox="0 0 24 24" fill="none" stroke="#6F6F6C" strokeWidth="1.6"
          strokeLinecap="round" strokeLinejoin="round" width="16" height="16" aria-hidden="true">
          <path d="M3 7.5v9a2 2 0 0 0 1.1 1.8l7 3.4a2 2 0 0 0 1.8 0l7-3.4A2 2 0 0 0 21 16.5v-9"/>
          <path d="M12 12.6 3.3 8.3a1 1 0 0 1 0-1.8l7.8-3.8a2 2 0 0 1 1.8 0l7.8 3.8a1 1 0 0 1 0 1.8L12 12.6z"/>
        </svg>
        <b style={{ fontFamily: "'Fredoka', sans-serif", fontSize: 14 }}>Sürüm Geçmişi</b>
        <span style={{ fontSize: 11.5, color: "#6f6f6c" }}>her kayıttan önceki hâl saklanır — silinen, geri alınabilir</span>
        <span style={{ marginLeft: "auto", fontSize: 12, color: "#3E8ED0" }}>{acik ? "▴ gizle" : "▾ aç"}</span>
      </div>

      {acik && (
        <div style={{ marginTop: 12 }}>
          <div style={{ padding: "9px 12px", borderRadius: 8, fontSize: 11.5, lineHeight: 1.6,
            background: "#E8F3EC", border: "1px solid #A8D5B8", color: "#1E5E30" }}>
            <b>Nasıl korunuyor:</b> Proje her kaydedildiğinde, kaydın <b>öncesindeki</b> hâli ayrı bir tabloya yazılır
            (son 50 sürüm). Görseller Vercel Blob'da zaten duruyordu — kaybolan şey "hangi görsel hangi sayfada"
            bilgisiydi; sürüm tam olarak onu saklar. Silinen projeler de burada kalır.
            <div style={{ marginTop: 5, color: "#3f6a4c" }}>
              Ağustos 2026'dan önceki kayıplar bu korumadan önceydi — onlar için hâlâ Görsel Deposu'ndan tek tek eşleştirme gerekiyor.
            </div>
          </div>

          {durum && <div style={{ marginTop: 10, fontSize: 12, color: "#1E5E30" }}>{durum}</div>}

          {projeId ? (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                {projeAdi || "Seçili proje"} — sürümler
              </div>
              {!surumler ? <div style={{ fontSize: 12, color: "#6f6f6c" }}>Yükleniyor…</div>
                : surumler.surumler.length === 0 ? (
                  <div style={{ fontSize: 12, color: "#6f6f6c" }}>
                    Bu projede henüz sürüm yok — koruma kurulu, ilk kayıttan sonra dolacak.
                  </div>
                ) : (
                  <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid #EFEAE0", borderRadius: 8 }}>
                    {surumler.surumler.map((s) => (
                      <div key={s.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 10px", borderBottom: "1px solid #F3EFE6", fontSize: 12 }}>
                        <div style={{ minWidth: 128, color: "#6f6f6c" }}>{new Date(s.tarih).toLocaleString("tr-TR")}</div>
                        <div style={{ flex: 1 }}>
                          <b>{s.gorselSayisi}</b> görsel · {s.sayfaCifti} sayfa çifti · {s.karakter} karakter
                          {s.sebep && <div style={{ fontSize: 11, color: "#8e897a" }}>{s.sebep}</div>}
                        </div>
                        <button style={{ ...stil.buton, padding: "4px 10px", fontSize: 11.5 }} disabled={calisiyor} onClick={() => geriYukle(s)}>
                          Bu hâle dön
                        </button>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          ) : (
            <div style={{ marginTop: 12, fontSize: 12, color: "#6f6f6c" }}>Sürümleri görmek için bir proje seçin.</div>
          )}

          {silinenler.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Silinmiş projeler ({silinenler.length})</div>
              {silinenler.map((sp) => (
                <div key={sp.projeId} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 10px", border: "1px solid #EFEAE0", borderRadius: 8, marginBottom: 6, fontSize: 12 }}>
                  <div style={{ flex: 1 }}>
                    <b>{sp.kitapAdi}</b> <span style={{ color: "#8e897a" }}>· {sp.gorselSayisi} görsel · {sp.surumSayisi} sürüm</span>
                    <div style={{ fontSize: 11, color: "#8e897a" }}>son kayıt {new Date(sp.tarih).toLocaleString("tr-TR")}</div>
                  </div>
                  <button style={{ ...stil.buton, padding: "4px 10px", fontSize: 11.5 }} disabled={calisiyor} onClick={() => projeyiGeriGetir(sp)}>
                    Geri getir
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================
// TEST ALANI (17 Ağu 2026)
//
// Bedirhan: "en altta bir test alanı yapalım kredi harcamalarını tam olarak
// belirlemek için… hiçbir şey tahmini olmamalı."
//
// İLKE: Bu bölümdeki her sayı ya ÖLÇÜLMÜŞTÜR ya da "ölçülmedi" yazar.
// Tahmin gösterilmez. Kredi harcayan tek düğme açıkça işaretlidir; geri
// kalan her kontrol ücretsizdir ve OpenAI'yi hiç çağırmaz.
// ============================================================
function KitapStudyoTestAlani({ authFetch, stil, seciliProje, seciliId, sonOlcum, onayla, bildir, acikBaslangic }) {
  const [acik, setAcik] = React.useState(!!acikBaslangic);
  const [fiyat, setFiyat] = React.useState(null);
  const [form, setForm] = React.useState({ girdiMetin1M: "", girdiGorsel1M: "", cikti1M: "", usdTry: "", kaynak: "" });
  const [fiyatDurum, setFiyatDurum] = React.useState("");
  const [kontrol, setKontrol] = React.useState(null);
  const [kontrolCalisiyor, setKontrolCalisiyor] = React.useState(false);
  const [ozet, setOzet] = React.useState(null);
  const [log, setLog] = React.useState(null);
  const [testBoyut, setTestBoyut] = React.useState("1024x1024");
  const [testKalite, setTestKalite] = React.useState("low");
  const [testCalisiyor, setTestCalisiyor] = React.useState(false);
  const [testSonuc, setTestSonuc] = React.useState(null);
  const [testHata, setTestHata] = React.useState("");
  const [sadeceBuProje, setSadeceBuProje] = React.useState(true);
  // Depo temizliği (22 Ağu 2026). Varsayılan 7 gün: sunucunun varsayılanı
  // da bu. Depo tıkanmışsa düşürülebilir, ama 1'in altına inilemez —
  // sunucu da Math.max(1, ...) ile aynı sınırı koyuyor.
  const [temizlikGun, setTemizlikGun] = React.useState("7");
  const [temizlikSonuc, setTemizlikSonuc] = React.useState(null);
  const [temizlikCalisiyor, setTemizlikCalisiyor] = React.useState(false);
  const [temizlikHata, setTemizlikHata] = React.useState("");

  const depoTemizle = async (onaylandi) => {
    setTemizlikCalisiyor(true); setTemizlikHata("");
    if (!onaylandi) setTemizlikSonuc(null);
    try {
      const r = await authFetch("/api/admin/kitap-studyo/depo-temizle", {
        method: "POST",
        body: JSON.stringify({
          gunSayisi: Math.max(1, parseInt(temizlikGun, 10) || 7),
          onayla: onaylandi === true,
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        // 403 = tasarımcı hesabı. Sebebi açıkça yazılıyor, yoksa
        // "bir şey olmadı" gibi görünür.
        setTemizlikHata(r.status === 403
          ? "Bu işlem yönetici yetkisi ister — tasarımcı hesabı depo silemez."
          : [d.error, d.not].filter(Boolean).join(" ") || "Temizlik yapılamadı.");
        return;
      }
      setTemizlikSonuc(d);
    } catch { setTemizlikHata("Sunucuya ulaşılamadı."); }
    finally { setTemizlikCalisiyor(false); }
  };

  const oku = async () => {
    try {
      const [rf, ro, rl] = await Promise.all([
        authFetch("/api/admin/kitap-studyo/fiyat-ayari"),
        authFetch("/api/admin/kitap-studyo/maliyet-ozeti"),
        // DÜZELTİLDİ (18 Ağu 2026, madde 134): backend'de ?projeId= filtresi
        // ZATEN vardı, panel her zaman filtresiz çağırıyordu. "Zebra kaç dolar
        // yaktı" sorusunun cevabı veritabanında hazırdı, panelden sorulamıyordu.
        authFetch(`/api/admin/kitap-studyo/uretim-log?limit=50${sadeceBuProje && seciliId ? `&projeId=${seciliId}` : ""}`),
      ]);
      const [df, doz, dl] = await Promise.all([rf.json(), ro.json(), rl.json()]);
      if (df.ok && df.fiyat) {
        setFiyat(df.fiyat);
        setForm({
          girdiMetin1M: String(df.fiyat.girdiMetin1M ?? ""), girdiGorsel1M: String(df.fiyat.girdiGorsel1M ?? ""),
          cikti1M: String(df.fiyat.cikti1M ?? ""), usdTry: String(df.fiyat.usdTry ?? ""), kaynak: df.fiyat.kaynak || "",
        });
      }
      if (doz.ok) setOzet(doz);
      if (dl.ok) setLog(dl);
    } catch { /* sessiz — bölüm açılmamış olabilir */ }
  };

  React.useEffect(() => { if (acik) oku(); }, [acik, sadeceBuProje]);

  const fiyatKaydet = async () => {
    setFiyatDurum("");
    try {
      const r = await authFetch("/api/admin/kitap-studyo/fiyat-ayari", { method: "PUT", body: JSON.stringify(form) });
      const d = await r.json();
      if (d.ok) { setFiyat(d.fiyat); setFiyatDurum("Kaydedildi. Bundan sonraki tutarlar ölçümden hesaplanacak."); await oku(); }
      else setFiyatDurum(d.error || "Kaydedilemedi.");
    } catch { setFiyatDurum("Sunucuya ulaşılamadı."); }
  };

  const sistemKontrol = async () => {
    setKontrolCalisiyor(true); setKontrol(null);
    try {
      const r = await authFetch("/api/admin/kitap-studyo/sistem-kontrol");
      const d = await r.json();
      setKontrol(d.ok ? d : { kontroller: [{ ad: "Kontrol çalıştırılamadı", durum: "kaldi", detay: d.error || "" }], ozet: {} });
    } catch { setKontrol({ kontroller: [{ ad: "Sunucuya ulaşılamadı", durum: "kaldi", detay: "" }], ozet: {} }); }
    finally { setKontrolCalisiyor(false); }
  };

  // TEK GERÇEK ÜRETİM — kredi harcar. Ölçtükleri:
  //  · sunucudan: token sayısı, OpenAI süresi, dosya boyutu, tutar
  //  · tarayıcıdan: dosyanın GERÇEK piksel boyutu (istenen boyut geldi mi?)
  //    ve projenin cm ölçüsünde kaç dpi ettiği
  const testUret = async () => {
    if (testCalisiyor) return;
    if (!await onayla({
      baslik: "Gerçek üretim — kredi harcanacak",
      tehlike: true,
      onayEtiketi: "Üret ve ölç",
      mesaj: `Bu test GERÇEK bir görsel üretir ve OpenAI kredisi harcar.\n\nBoyut: ${testBoyut}\nKalite: ${testKalite}`,
    })) return;
    setTestCalisiyor(true); setTestHata(""); setTestSonuc(null);
    const t0 = Date.now();
    try {
      const r = await authFetch("/api/admin/kitap-studyo/gorsel-uret", {
        method: "POST",
        body: JSON.stringify({
          sahne: "Bir ölçüm testi görseli: düz gri arka plan üzerinde tek bir kırmızı daire.",
          model: "gpt-image-2", boyut: testBoyut, kalite: testKalite,
          projeId: seciliId || null, amac: "test-olcum", testMi: true,
        }),
      });
      const d = await r.json();
      if (!d.ok) { setTestHata(d.error || "Üretilemedi."); return; }

      // Gerçek piksel ölçümü — istenen boyut gerçekten geldi mi?
      const olculenPiksel = await new Promise((coz) => {
        const im = new Image();
        im.onload = () => coz({ g: im.naturalWidth, y: im.naturalHeight });
        im.onerror = () => coz(null);
        im.src = d.gorselUrl;
      });

      const cm = Number(seciliProje?.ozellikler?.genislikCm) || null;
      const dpi = cm && olculenPiksel ? Math.round(olculenPiksel.g / (cm / 2.54)) : null;

      setTestSonuc({
        url: d.gorselUrl, olcum: d.olcum || null, olculenPiksel, dpi, cm,
        istenenBoyut: testBoyut,
        boyutTuttuMu: olculenPiksel ? `${olculenPiksel.g}x${olculenPiksel.y}` === testBoyut : null,
        tarayiciToplamMs: Date.now() - t0,
      });
      await oku();
    } catch (e) { setTestHata(e.message || "Hata"); }
    finally { setTestCalisiyor(false); }
  };

  const renk = { gecti: "#1E5E30", kaldi: "#8B2E2E", uyari: "#7A4A12", bilinmiyor: "#6f6f6c" };
  const simge = { gecti: "✔", kaldi: "✖", uyari: "!", bilinmiyor: "?" };

  // Ölçülmüş bir grup varsa, seçili projenin sayfa sayısıyla GERÇEK toplam
  // maliyet hesaplanır. Ölçüm yoksa hiçbir rakam gösterilmez.
  const sayfaCifti = (seciliProje?.spreadler || []).length;
  const uygunGrup = ozet?.gruplar?.find((g) => g.gorselBasinaUsd != null && g.boyut === (seciliProje?.yayilimBoyutu || "3840x1920") && g.kalite === (seciliProje?.kalite || "low"));

  return (
    <div style={{ marginTop: 16, marginBottom: 30, background: "#FFFFFF", border: "2px dashed #C9C2B2", borderRadius: 14, padding: "14px 16px" }}>
      <div onClick={() => setAcik(!acik)} style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="#6F6F6C" strokeWidth="1.6"
          strokeLinecap="round" strokeLinejoin="round" width="16" height="16" aria-hidden="true">
          <path d="M9 3h6v5l3.6 8.2A2 2 0 0 1 16.8 19H7.2a2 2 0 0 1-1.8-2.8L9 8z"/><path d="M8 14h8"/>
        </svg>
        <b style={{ fontFamily: "'Fredoka', sans-serif", fontSize: 14 }}>Sistem ve Ölçüm</b>
        <span style={{ fontSize: 11.5, color: "#6f6f6c" }}>fiyat ayarı · maliyet ölçümü · sistem kontrolü · depo temizliği</span>
        <span style={{ marginLeft: "auto", fontSize: 12, color: "#3E8ED0" }}>{acik ? "▴ gizle" : "▾ aç"}</span>
      </div>

      {acik && (
        <div style={{ marginTop: 14 }}>

          {/* ---------- 1 · FİYAT AYARI ---------- */}
          <div style={{ border: "1px solid #EFEAE0", borderRadius: 10, padding: "12px 14px" }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>1 · Fiyat ayarı <span style={{ fontWeight: 400, color: "#6f6f6c", fontSize: 11.5 }}>(bir kez girilir)</span></div>
            <div style={{ fontSize: 11.5, color: "#6f6f6c", marginTop: 5, lineHeight: 1.6 }}>
              Token sayısını OpenAI ölçüp gönderiyor. Token <b>başına fiyatı</b> ise ilan ettikleri sayfadan
              buraya bir kez giriyoruz. Böylece gösterilen tutar “tahmin” değil, <b>ölçüm × ilan edilmiş fiyat</b> oluyor.
              Fiyat girilmezse tutar boş kalır — uydurulmaz.
              <div style={{ marginTop: 4 }}>Değerler: <span style={{ fontFamily: FONT_MONO }}>platform.openai.com/docs/pricing</span> → görsel modelleri, 1M token başına dolar.</div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {[
                ["girdiMetin1M", "Girdi — metin ($/1M)"],
                ["girdiGorsel1M", "Girdi — görsel ($/1M)"],
                ["cikti1M", "Çıktı — görsel ($/1M)"],
                ["usdTry", "Kur (₺/$)"],
              ].map(([k, etiket]) => (
                <div key={k}>
                  <label style={{ fontSize: 10.5, color: "#6f6f6c", display: "block" }}>{etiket}</label>
                  <input style={{ ...stil.input, width: 128 }} value={form[k]}
                    onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
                </div>
              ))}
              <div style={{ flex: 1, minWidth: 180 }}>
                <label style={{ fontSize: 10.5, color: "#6f6f6c", display: "block" }}>Kaynak / not</label>
                <input style={{ ...stil.input, width: "100%" }} placeholder="örn. OpenAI fiyat sayfası, 17 Ağu 2026"
                  value={form.kaynak} onChange={(e) => setForm((f) => ({ ...f, kaynak: e.target.value }))} />
              </div>
            </div>
            <div style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <button style={stil.buton} onClick={fiyatKaydet}>Fiyatı kaydet</button>
              {fiyatDurum && <span style={{ fontSize: 12, color: "#1E5E30" }}>{fiyatDurum}</span>}
              {!fiyat && <span style={{ fontSize: 12, color: "#7A4A12" }}>Henüz girilmedi — tutarlar boş görünecek.</span>}
            </div>
          </div>

          {/* ---------- 2 · TEK GÖRSEL ÜRET VE ÖLÇ ---------- */}
          <div style={{ border: "1px solid #F0C48A", background: "#FFF4E5", borderRadius: 10, padding: "12px 14px", marginTop: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#7A4A12" }}>2 · Tek görsel üret ve ölç <span style={{ fontWeight: 400, fontSize: 11.5 }}>— bu düğme KREDİ HARCAR</span></div>
            <div style={{ fontSize: 11.5, color: "#7A4A12", marginTop: 5, lineHeight: 1.6 }}>
              Tek bir görsel üretilir ve şunlar ölçülür: harcanan gerçek token, OpenAI'nin yanıt süresi,
              dosya boyutu, dönen görselin <b>gerçek piksel ölçüsü</b> (istenen boyut gerçekten geldi mi)
              ve projenin cm ölçüsünde kaç <b>dpi</b> ettiği. Bir sayfanın gerçekte kaça mal olduğu buradan çıkar.
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "flex-end" }}>
              <div>
                <label style={{ fontSize: 10.5, color: "#6f6f6c", display: "block" }}>Boyut</label>
                <select style={{ ...stil.input, width: 150 }} value={testBoyut} onChange={(e) => setTestBoyut(e.target.value)}>
                  <option value="1024x1024">1024×1024 (en ucuz)</option>
                  <option value="1536x1024">1536×1024</option>
                  <option value="1920x1920">1920×1920 (tek sayfa)</option>
                  <option value="3840x1920">3840×1920 (sayfa çifti)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 10.5, color: "#6f6f6c", display: "block" }}>Kalite</label>
                <select style={{ ...stil.input, width: 110 }} value={testKalite} onChange={(e) => setTestKalite(e.target.value)}>
                  <option value="low">Düşük</option>
                  <option value="medium">Orta</option>
                  <option value="high">Yüksek</option>
                </select>
              </div>
              <button style={{ ...stil.butonTehlike, ...(testCalisiyor ? stil.butonPasif : {}) }}
                disabled={testCalisiyor} onClick={testUret}>
                {testCalisiyor ? "Üretiliyor ve ölçülüyor…" : "Üret ve ölç (kredi harcar)"}
              </button>
            </div>

            {testHata && <div style={{ marginTop: 10, fontSize: 12, color: "#8B2E2E" }}>Hata: {testHata}</div>}

            {testSonuc && (
              <div style={{ marginTop: 12, display: "flex", gap: 14, flexWrap: "wrap" }}>
                <img src={testSonuc.url} style={{ width: 140, borderRadius: 8, border: "1px solid #E4DFD1" }} />
                <div style={{ flex: 1, minWidth: 260, fontSize: 12, lineHeight: 1.7 }}>
                  <table style={{ borderCollapse: "collapse" }}>
                    <tbody>
                      {[
                        ["İstenen boyut", testSonuc.istenenBoyut],
                        ["Gelen gerçek boyut", testSonuc.olculenPiksel ? `${testSonuc.olculenPiksel.g}×${testSonuc.olculenPiksel.y} px ${testSonuc.boyutTuttuMu ? "✔ tuttu" : "✖ FARKLI"}` : "ölçülemedi"],
                        ["Sayfa ölçüsünde çözünürlük", testSonuc.dpi ? `${testSonuc.dpi} dpi (${testSonuc.cm} cm genişlikte)${testSonuc.dpi >= 300 ? " ✔ baskıya uygun" : testSonuc.dpi >= 200 ? " · sınırda" : " ✖ baskı için düşük"}` : "projeye genişlik (cm) girilmemiş"],
                        ["OpenAI süresi", testSonuc.olcum?.sureMs != null ? `${(testSonuc.olcum.sureMs / 1000).toFixed(1)} sn` : "ölçülemedi"],
                        ["Baştan sona (yükleme dahil)", `${(testSonuc.tarayiciToplamMs / 1000).toFixed(1)} sn`],
                        ["Dosya boyutu", testSonuc.olcum?.baytSayisi != null ? `${(testSonuc.olcum.baytSayisi / 1048576).toFixed(2)} MB` : "ölçülemedi"],
                        ["Girdi token", testSonuc.olcum?.girdiToken ?? "gelmedi"],
                        ["Çıktı token", testSonuc.olcum?.ciktiToken ?? "gelmedi"],
                        ["Tutar", testSonuc.olcum?.maliyetUsd != null
                          ? `$${testSonuc.olcum.maliyetUsd.toFixed(4)}${testSonuc.olcum.maliyetTry != null ? ` (₺${testSonuc.olcum.maliyetTry.toFixed(2)})` : ""}`
                          : (testSonuc.olcum?.maliyetNeden || "hesaplanamadı")],
                      ].map(([a, b]) => (
                        <tr key={a}>
                          <td style={{ padding: "2px 12px 2px 0", color: "#6f6f6c", whiteSpace: "nowrap", verticalAlign: "top" }}>{a}</td>
                          <td style={{ padding: "2px 0", fontFamily: FONT_MONO }}>{String(b)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {testSonuc.olcum?.maliyetUsd != null && sayfaCifti > 0 && (
                    <div style={{ marginTop: 8, padding: "8px 11px", borderRadius: 7, background: "#E8F3EC", border: "1px solid #A8D5B8", color: "#1E5E30" }}>
                      Bu ölçüme göre <b>{sayfaCifti} sayfa çifti</b> ={" "}
                      <b>${(testSonuc.olcum.maliyetUsd * sayfaCifti).toFixed(2)}</b>
                      {testSonuc.olcum.maliyetTry != null && ` (₺${(testSonuc.olcum.maliyetTry * sayfaCifti).toFixed(0)})`}
                      <div style={{ fontSize: 11, marginTop: 3 }}>
                        Aynı boyut ve kalitede üretilirse geçerli. Kapak, karakter ve yeniden denemeler bunun dışında.
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!testSonuc && sonOlcum && (
              <div style={{ marginTop: 10, fontSize: 11.5, color: "#6f6f6c" }}>
                Son normal üretim: {sonOlcum.boyut} · {sonOlcum.sureMs != null ? `${(sonOlcum.sureMs / 1000).toFixed(1)} sn` : "?"}
                {sonOlcum.ciktiToken != null && ` · ${sonOlcum.ciktiToken} çıktı token`}
                {sonOlcum.maliyetUsd != null && ` · $${sonOlcum.maliyetUsd.toFixed(4)}`}
              </div>
            )}
          </div>

          {/* ---------- 3 · ÖLÇÜLEN MALİYET TABLOSU ---------- */}
          <div style={{ border: "1px solid #EFEAE0", borderRadius: 10, padding: "12px 14px", marginTop: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>3 · Ölçülen maliyet — boyut ve kaliteye göre</div>
            {!ozet ? <div style={{ fontSize: 12, color: "#6f6f6c", marginTop: 6 }}>Yükleniyor…</div>
              : ozet.gruplar.length === 0 ? (
                <div style={{ fontSize: 12, color: "#7A4A12", marginTop: 6, lineHeight: 1.6 }}>
                  Henüz hiç ölçüm yok — bu yüzden burada rakam göstermiyoruz.
                  Yukarıdaki “Üret ve ölç” ile her boyut/kalite için birer görsel üretildiğinde tablo dolar.
                </div>
              ) : (
                <div style={{ marginTop: 8, overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ color: "#6f6f6c", textAlign: "left" }}>
                        <th style={{ padding: "5px 8px" }}>Boyut</th>
                        <th style={{ padding: "5px 8px" }}>Kalite</th>
                        <th style={{ padding: "5px 8px", textAlign: "right" }}>Ölçüm</th>
                        <th style={{ padding: "5px 8px", textAlign: "right" }}>Ort. çıktı token</th>
                        <th style={{ padding: "5px 8px", textAlign: "right" }}>Ort. süre</th>
                        <th style={{ padding: "5px 8px", textAlign: "right" }}>Görsel başına</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ozet.gruplar.map((g, i) => (
                        <tr key={i} style={{ borderTop: "1px solid #F3EFE6" }}>
                          <td style={{ padding: "6px 8px", fontFamily: FONT_MONO }}>{g.boyut}</td>
                          <td style={{ padding: "6px 8px" }}>{g.kalite}{g.uc === "edits" ? " · referanslı" : ""}</td>
                          <td style={{ padding: "6px 8px", textAlign: "right", fontFamily: FONT_MONO }}>{g.olculenAdet}/{g.adet}</td>
                          <td style={{ padding: "6px 8px", textAlign: "right", fontFamily: FONT_MONO }}>{g.ortCiktiToken ?? "—"}</td>
                          <td style={{ padding: "6px 8px", textAlign: "right", fontFamily: FONT_MONO }}>{g.ortSureMs != null ? `${(g.ortSureMs / 1000).toFixed(1)} sn` : "—"}</td>
                          <td style={{ padding: "6px 8px", textAlign: "right", fontFamily: FONT_MONO, fontWeight: 700 }}>
                            {g.gorselBasinaUsd != null
                              ? `$${g.gorselBasinaUsd.toFixed(4)}`
                              : <span title={g.neden || ""} style={{ color: "#7A4A12", fontWeight: 400 }}>ölçülmedi</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {uygunGrup && sayfaCifti > 0 && (
                    <div style={{ marginTop: 10, padding: "9px 12px", borderRadius: 8, background: "#E8F3EC", border: "1px solid #A8D5B8", color: "#1E5E30", fontSize: 12 }}>
                      <b>Bu kitabın ölçülmüş maliyeti:</b> {sayfaCifti} sayfa çifti × ${uygunGrup.gorselBasinaUsd.toFixed(4)} ={" "}
                      <b>${(uygunGrup.gorselBasinaUsd * sayfaCifti).toFixed(2)}</b>
                      {uygunGrup.gorselBasinaTry != null && ` ≈ ₺${(uygunGrup.gorselBasinaTry * sayfaCifti).toFixed(0)}`}
                      <div style={{ fontSize: 11, marginTop: 3 }}>{uygunGrup.olculenAdet} gerçek üretimin ortalamasından. Kapak, karakter ve başarısız denemeler hariç.</div>
                    </div>
                  )}
                </div>
              )}
          </div>

          {/* ---------- 4 · SİSTEM KONTROLÜ ---------- */}
          <div style={{ border: "1px solid #EFEAE0", borderRadius: 10, padding: "12px 14px", marginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>4 · Sistem kontrolü <span style={{ fontWeight: 400, color: "#1E5E30", fontSize: 11.5 }}>— ücretsiz, kredi harcamaz</span></div>
              <button style={{ ...stil.buton, padding: "4px 12px", fontSize: 12, ...(kontrolCalisiyor ? stil.butonPasif : {}) }}
                disabled={kontrolCalisiyor} onClick={sistemKontrol}>
                {kontrolCalisiyor ? "Kontrol ediliyor…" : "Kontrolleri çalıştır"}
              </button>
              {kontrol?.ozet && (
                <span style={{ fontSize: 12, color: "#6f6f6c" }}>
                  {kontrol.ozet.gecti} geçti · {kontrol.ozet.kaldi} kaldı · {kontrol.ozet.uyari} uyarı
                </span>
              )}
            </div>
            {kontrol && (
              <div style={{ marginTop: 10 }}>
                {kontrol.kontroller.map((k, i) => (
                  <div key={i} style={{ display: "flex", gap: 10, padding: "6px 0", borderTop: i ? "1px solid #F3EFE6" : "none", fontSize: 12 }}>
                    <div style={{ width: 16, color: renk[k.durum] || "#6f6f6c", fontWeight: 700 }}>{simge[k.durum] || "?"}</div>
                    <div style={{ flex: 1 }}>
                      <b style={{ color: renk[k.durum] || "#333" }}>{k.ad}</b>
                      <div style={{ color: "#6f6f6c", fontSize: 11.5, marginTop: 1 }}>{k.detay}</div>
                      {k.nasil && <div style={{ color: "#a8a294", fontSize: 10.5, marginTop: 1 }}>nasıl ölçüldü: {k.nasil}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ---------- 4b · DEPO TEMİZLİĞİ (22 Ağu 2026) ----------
              Sistem kontrolü "Blob quota exceeded" dediğinde yapılacak iş
              buydu ama düğmesi yoktu. Depo dolduğunda görsel ÜRETİLİR,
              parası ödenir ve depoya yazılamadığı için KAYBOLUR — yani
              bu düğmenin yokluğu doğrudan para kaybı demekti.

              İki aşamalı: önce silmeyen bir sayım, sonra onay. Sunucu
              proje meta'sını, sürüm geçmişini ve karakter kütüphanesini
              koruyor; yalnız hiçbirinde geçmeyen ve eski dosyalar aday. */}
          <div style={{ border: "1px solid #EFEAE0", borderRadius: 10, padding: "12px 14px", marginTop: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              4b · Depo temizliği{" "}
              <span style={{ fontWeight: 400, color: "#6f6f6c", fontSize: 11.5 }}>
                — yönetici yetkisi ister
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: "#6f6f6c", marginTop: 5, lineHeight: 1.6 }}>
              Hiçbir projede, hiçbir sürümde ve karakter kütüphanesinde geçmeyen eski görselleri siler.
              Depo dolduğunda üretilen görsel kaydedilemez ve harcanan para boşa gider.
              <b> Önce sayım yapılır; hiçbir şey onaysız silinmez.</b>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap", marginTop: 10 }}>
              <div>
                <label style={{ fontSize: 10.5, color: "#6f6f6c", display: "block" }}>Kaç günden eski</label>
                <input style={{ ...stil.input, width: 90 }} value={temizlikGun}
                  onChange={(e) => setTemizlikGun(e.target.value)} />
              </div>
              <button style={{ ...stil.buton, ...(temizlikCalisiyor ? stil.butonPasif : {}) }}
                disabled={temizlikCalisiyor} onClick={() => depoTemizle(false)}>
                {temizlikCalisiyor ? "Sayılıyor…" : "Say (silmez)"}
              </button>
              {temizlikSonuc?.onaylanmadi && temizlikSonuc.silinecek > 0 && (
                <button style={{ ...stil.butonTehlike, ...(temizlikCalisiyor ? stil.butonPasif : {}) }}
                  disabled={temizlikCalisiyor}
                  onClick={async () => {
                    const onay = await onayla({
                      baslik: `${temizlikSonuc.silinecek} dosya kalıcı olarak silinecek`,
                      tehlike: true,
                      onayEtiketi: "Evet, sil",
                      mesaj: `${temizlikSonuc.kazanilacakMb} MB yer açılacak.\n\n`
                        + `Silinen dosyalar GERİ GETİRİLEMEZ.\n\n`
                        + `Bağlı olan ${temizlikSonuc.bagliDosya} dosyaya dokunulmaz — projelerde, `
                        + `sürüm geçmişinde ve karakter kütüphanesinde geçen her görsel korunur.`,
                    });
                    if (onay) depoTemizle(true);
                  }}>
                  Sil ({temizlikSonuc.silinecek} dosya · {temizlikSonuc.kazanilacakMb} MB)
                </button>
              )}
            </div>
            {temizlikHata && <div style={{ marginTop: 9, fontSize: 12, color: "#8B2E2E" }}>{temizlikHata}</div>}
            {temizlikSonuc && (
              <div style={{ marginTop: 9, fontSize: 12, color: "#3A3A38", lineHeight: 1.6 }}>
                {temizlikSonuc.onaylanmadi ? (
                  temizlikSonuc.silinecek === 0
                    ? <>Silinecek dosya yok — {temizlikSonuc.toplamDosya} dosyanın hepsi ya bağlı ya da
                        {" "}{temizlikGun} günden yeni. <b>Depo doluysa gün sayısını düşürüp tekrar sayın.</b></>
                    : <><b>{temizlikSonuc.silinecek}</b> dosya silinebilir (<b>{temizlikSonuc.kazanilacakMb} MB</b>).
                        {" "}{temizlikSonuc.bagliDosya} dosya bağlı olduğu için korunuyor.
                        {" "}Toplam {temizlikSonuc.toplamDosya} dosya tarandı. Henüz hiçbir şey silinmedi.</>
                ) : (
                  <><b>{temizlikSonuc.silinen}</b> dosya silindi, <b>{temizlikSonuc.kazanilanMb} MB</b> yer açıldı.
                    {temizlikSonuc.silinen < temizlikSonuc.denenen &&
                      ` (${temizlikSonuc.denenen - temizlikSonuc.silinen} dosya silinemedi — sunucu kayıtlarına bakın.)`}
                    {" "}Sistem kontrolünü tekrar çalıştırın.</>
                )}
              </div>
            )}
          </div>

          {/* ---------- 5 · ÜRETİM KAYITLARI ---------- */}
          <div style={{ border: "1px solid #EFEAE0", borderRadius: 10, padding: "12px 14px", marginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>5 · Üretim kayıtları</div>
              <label style={{ fontSize: 11.5, color: "#6f6f6c", display: "flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input type="checkbox" checked={sadeceBuProje} onChange={(e) => setSadeceBuProje(e.target.checked)} />
                sadece bu proje
              </label>
              <button style={{ ...stil.buton, padding: "3px 10px", fontSize: 11.5, marginLeft: "auto" }} onClick={oku}>⟳ Yenile</button>
            </div>
            {log?.ozet && (
              <div style={{ marginTop: 8, fontSize: 12, color: "#6f6f6c" }}>
                Son {log.ozet.kayitSayisi} kayıt · {log.ozet.basariliSayisi} başarılı ·{" "}
                {log.ozet.maliyetiOlculen > 0
                  ? <>toplam ölçülen tutar <b style={{ color: "#1E5E30" }}>${log.ozet.toplamUsd.toFixed(4)}</b>
                      {log.ozet.toplamTry != null && ` (₺${log.ozet.toplamTry.toFixed(2)})`}</>
                  : "tutar hesaplanamadı (fiyat girilmedi ya da token bilgisi gelmedi)"}
                {log.ozet.ortalamaSureMs != null && ` · ortalama ${(log.ozet.ortalamaSureMs / 1000).toFixed(1)} sn`}
              </div>
            )}
            {log?.kayitlar?.length ? (
              <div style={{ marginTop: 8, maxHeight: 240, overflowY: "auto" }}>
                {log.kayitlar.map((k) => (
                  <div key={k.id} style={{ display: "flex", gap: 10, padding: "5px 0", borderTop: "1px solid #F3EFE6", fontSize: 11.5 }}>
                    <div style={{ minWidth: 112, color: "#8e897a" }}>{new Date(k.tarih).toLocaleString("tr-TR")}</div>
                    <div style={{ minWidth: 84, fontFamily: FONT_MONO }}>{k.boyut}</div>
                    <div style={{ minWidth: 56 }}>{k.kalite}</div>
                    <div style={{ minWidth: 58, fontFamily: FONT_MONO, color: "#6f6f6c" }}>{k.sureMs != null ? `${(k.sureMs / 1000).toFixed(1)}s` : "—"}</div>
                    <div style={{ flex: 1, color: k.basarili ? "#6f6f6c" : "#8B2E2E" }}>
                      {k.basarili ? (k.amac || "üretim") : `HATA: ${(k.hata || "").slice(0, 70)}`}
                      {k.testMi && <span style={{ marginLeft: 6, fontSize: 10, background: "#F4E7D0", borderRadius: 4, padding: "1px 5px" }}>test</span>}
                    </div>
                    <div style={{ fontFamily: FONT_MONO, minWidth: 66, textAlign: "right" }}>
                      {k.maliyetUsd != null ? `$${k.maliyetUsd.toFixed(4)}` : "—"}
                    </div>
                  </div>
                ))}
              </div>
            ) : <div style={{ marginTop: 8, fontSize: 12, color: "#6f6f6c" }}>Kayıt yok.</div>}
          </div>

          {/* ---------- 6 · ELLE TEST EDİLECEKLER ---------- */}
          <div style={{ border: "1px solid #EFEAE0", borderRadius: 10, padding: "12px 14px", marginTop: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>6 · Yazılımın ölçemediği, gözle bakılması gerekenler</div>
            <div style={{ fontSize: 11.5, color: "#6f6f6c", marginTop: 5, lineHeight: 1.6 }}>
              Aşağıdakiler otomatik kontrol edilemez — çünkü “iyi görünüyor mu” sorusunun ölçüsü yok.
              Kredi yüklendiğinde sırayla bakılmalı. Yanlarında hangi ayarla test edileceği yazıyor.
            </div>
            <ol style={{ fontSize: 12, lineHeight: 1.75, marginTop: 8, paddingLeft: 20, color: "#3a3a38" }}>
              <li><b>Baskı çözünürlüğü gerçekten geliyor mu</b> — 3840×1920, orta kalite ile bir sayfa çifti üret; yukarıdaki ölçüm “tuttu” demeli ve dpi ≥ 300 çıkmalı.</li>
              <li><b>Vercel süre sınırı</b> — aynı üretimde süre 60 sn'yi geçerse Hobby planında istek kesilir. Ölçüm bunu gösterir; kesilirse plan ya da boyut değişmeli.</li>
              <li><b>Sayfa çifti sürekliliği</b> — tek geniş görsel ikiye bölünüyor; ortadaki birleşme yerinde kopukluk var mı, gözle bakılmalı.</li>
              <li><b>Karakter tutarlılığı</b> — art arda 3 sayfa üret; aynı karakter aynı görünüyor mu.</li>
              <li><b>Yazı yerleşimi</b> — üretilen görsel <u>yazısız</u> gelmeli. Yazı panelde ekleniyor; konumu sürüklenebiliyor mu, uzun metin taşıyor mu.</li>
              <li><b>PDF ölçüsü</b> — PDF indir, Acrobat'ta “Belge özellikleri”nde sayfa boyutu projede yazan cm ile birebir aynı mı.</li>
              <li><b>Kalite farkı gerçekten görünüyor mu</b> — aynı sahneyi düşük ve orta kalitede üretip yan yana koy; fark maliyeti hak ediyor mu.</li>
              <li><b>Kayıp koruması</b> — bir projeyi kaydet, sonra “Sürüm Geçmişi” bölümünden önceki sürüme dön; görseller geri gelmeli.</li>
            </ol>
          </div>

        </div>
      )}
    </div>
  );
}


function DemoHesaplar({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [yeni, setYeni] = useState({ hedefPaket: "profesyonel" });
  const [acik, setAcik] = useState(false);
  const [calisiyor, setCalisiyor] = useState(false);
  const [sonuc, setSonuc] = useState("");

  const yukle = async () => {
    try {
      const r = await authFetch("/api/admin/demo/liste");
      const d = await r.json();
      if (d.ok) setVeri(d); else setSonuc(d.error || "Okunamadı.");
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
  };
  useEffect(() => { yukle(); }, []);

  const olustur = async () => {
    if (calisiyor || !yeni.adayAd) return;
    setCalisiyor(true); setSonuc("");
    try {
      const r = await authFetch("/api/admin/demo/olustur", { method: "POST", body: JSON.stringify(yeni) });
      const d = await r.json();
      if (d.ok) {
        setSonuc(`Demo hazır: ${d.link}`);
        setYeni({ hedefPaket: "profesyonel" }); setAcik(false); yukle();
        try { navigator.clipboard.writeText(d.link); } catch {}
      } else setSonuc(d.error || "Oluşturulamadı.");
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const durumDegistir = async (id, durum) => {
    await authFetch(`/api/admin/demo/${id}/durum`, { method: "POST", body: JSON.stringify({ durum }) });
    yukle();
  };

  const inputStyle = { background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "8px 11px", fontSize: 13, fontFamily: "inherit", width: "100%", boxSizing: "border-box" };

  if (!veri) return <div style={{ color: THEME.textMuted, fontSize: 13 }}>{sonuc || "Yükleniyor..."}</div>;
  const o = veri.ozet;

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 6 }}>Demo Hesaplar</h2>
      <div style={{ color: THEME.textMuted, fontSize: 13, marginBottom: 16, lineHeight: 1.55, maxWidth: 720 }}>
        Yazar adayı için kişisel bir yolculuk provası oluşturun. Aday bağlantıya tıklayınca
        kendi adı ve kitabının adıyla dolu sekiz adımlık bir deneyim görür — pano, yayın süreci,
        telif, tanıtım, danışman, paket karşılaştırması ve başvuru formu. Giriş gerekmez.
      </div>

      <div style={{ display: "flex", gap: 22, marginBottom: 16, flexWrap: "wrap" }}>
        {[["Gönderildi", o.gonderildi, THEME.textFaint], ["Açıldı", o.acildi, THEME.warn],
          ["Form doldurdu", o.formDolduruldu, THEME.danger], ["Sözleşme", o.sozlesme, THEME.success]].map(([e, v, c]) => (
          <div key={e}>
            <div style={{ fontSize: 22, fontFamily: FONT_MONO, fontWeight: 700, color: c }}>{v}</div>
            <div style={{ fontSize: 10.5, color: THEME.textMuted }}>{e}</div>
          </div>
        ))}
      </div>

      {sonuc && <div style={{ fontSize: 12.5, color: THEME.textLight, marginBottom: 14, background: THEME.panelBgAlt, padding: "10px 12px", borderRadius: 6, wordBreak: "break-all" }}>{sonuc}</div>}

      {!acik ? (
        <Btn onClick={() => setAcik(true)}>+ Yeni demo oluştur</Btn>
      ) : (
        <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: "16px 18px", marginBottom: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10 }}>
            <input style={inputStyle} placeholder="Aday adı soyadı *" value={yeni.adayAd || ""} onChange={(e) => setYeni({ ...yeni, adayAd: e.target.value })} />
            <input style={inputStyle} placeholder="Eserinin adı" value={yeni.kitapAdi || ""} onChange={(e) => setYeni({ ...yeni, kitapAdi: e.target.value })} />
            <input style={inputStyle} placeholder="Türü (roman, şiir...)" value={yeni.kitapTuru || ""} onChange={(e) => setYeni({ ...yeni, kitapTuru: e.target.value })} />
            <input style={inputStyle} placeholder="Telefon" value={yeni.telefon || ""} onChange={(e) => setYeni({ ...yeni, telefon: e.target.value })} />
            <select style={inputStyle} value={yeni.hedefPaket} onChange={(e) => setYeni({ ...yeni, hedefPaket: e.target.value })}>
              {PAKET_SECENEKLERI.map((p) => <option key={p.kod} value={p.kod}>{p.ad} paketine yönlendir</option>)}
            </select>
            <input style={inputStyle} placeholder="İç not (adaya görünmez)" value={yeni.notlar || ""} onChange={(e) => setYeni({ ...yeni, notlar: e.target.value })} />
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <Btn small disabled={calisiyor || !yeni.adayAd} onClick={olustur}>{calisiyor ? "Oluşturuluyor..." : "Oluştur ve linki kopyala"}</Btn>
            <Btn small variant="ghost" onClick={() => setAcik(false)}>Vazgeç</Btn>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gap: 9, marginTop: 16 }}>
        {veri.demolar.map((x) => {
          const dd = DEMO_DURUM[x.durum] || DEMO_DURUM.gonderildi;
          const fv = x.form_verisi || {};
          return (
            <div key={x.id} style={{ background: THEME.panelBg, border: `1px solid ${x.durum === "form_dolduruldu" ? dd.renk : THEME.border}`, borderRadius: 8, padding: "13px 15px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, color: THEME.textLight, fontWeight: 600 }}>{x.aday_ad}</div>
                  {x.kitap_adi && <div style={{ fontSize: 12.5, color: THEME.cyan, marginTop: 2 }}>{x.kitap_adi}</div>}
                  <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 5 }}>
                    {x.goruntulenme > 0
                      ? `${x.goruntulenme} kez açıldı · ${DEMO_ADIMLAR[x.ulasilan_adim] || "başlangıç"} adımına kadar geldi`
                      : "Henüz açılmadı"}
                    {x.telefon ? ` · ${x.telefon}` : ""}
                  </div>
                  {x.notlar && <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 4, fontStyle: "italic" }}>{x.notlar}</div>}
                  {x.form_tarihi && (
                    <div style={{ fontSize: 12, color: THEME.success, marginTop: 6, lineHeight: 1.5 }}>
                      Form: {fv.adSoyad} · {fv.telefon}{fv.eposta ? ` · ${fv.eposta}` : ""}
                      {x.secilen_paket ? ` · ${x.secilen_paket} paketi` : ""}
                      {fv.mesaj ? <div style={{ color: THEME.textMuted, marginTop: 3 }}>"{fv.mesaj}"</div> : null}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <span style={{ fontSize: 10.5, color: dd.renk, border: `1px solid ${dd.renk}`, borderRadius: 12, padding: "3px 9px", whiteSpace: "nowrap" }}>{dd.ad}</span>
                  <div style={{ marginTop: 8, display: "flex", gap: 5, justifyContent: "flex-end", flexWrap: "wrap" }}>
                    <Btn small variant="ghost" onClick={() => { try { navigator.clipboard.writeText(x.link); setSonuc("Link kopyalandı: " + x.link); } catch {} }}>Link</Btn>
                    {x.durum === "form_dolduruldu" && <Btn small onClick={() => durumDegistir(x.id, "sozlesmeye_gecti")}>Sözleşmeye geçti</Btn>}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {veri.demolar.length === 0 && <div style={{ color: THEME.textFaint, fontSize: 13 }}>Henüz demo oluşturulmadı.</div>}
      </div>
    </div>
  );
}

// ============ Kreatif Üretim Motoru ============
// Sistem video üretemez ama üretim ihtiyacını azaltır: organik içeriği
// reklama çevirir, varyasyon önerir, ne üretileceğini kesin söyler.
function KreatifUretim({ authFetch }) {
  const [sekme, setSekme] = useState("organik");
  const [organik, setOrganik] = useState(null);
  const [brief, setBrief] = useState(null);
  const [kuyruk, setKuyruk] = useState(null);
  const [metinler, setMetinler] = useState(null);
  const [secilenMetinler, setSecilenMetinler] = useState([]);
  const [senaryo, setSenaryo] = useState(null);
  const [senaryoAci, setSenaryoAci] = useState("duygusal");
  const [performans, setPerformans] = useState(null);
  const [calisiyor, setCalisiyor] = useState("");
  const [hata, setHata] = useState("");
  const [mesaj, setMesaj] = useState("");
  // EKLENDİ (8 Ağu 2026, kullanıcı talebi — "ben sistemden görseli kendim
  // yükleyebileyim o çok önemli"): önceden Meta'ya hiç görsel gönderilmiyordu,
  // hedef sayfanın önizleme görseli olmadığı için Meta alakasız bir görsel
  // kullanmıştı. Artık görsel yükleme zorunlu ve admin kendi seçiyor.
  // GENİŞLETİLDİ (9 Ağu 2026, "story formatına ayrı, gönderi formatı ayrı
  // oluyor... öyle basit yükle geçle olmaz" geri bildirimi): artık Feed
  // (1:1/4:5) ve Story/Reels (9:16) için AYRI görsel yükleniyor, oran
  // kontrolü ve gerçek Meta önizlemesiyle birlikte — bkz. admin.js
  // formatOranKontrol / kreatifGovdesiOlustur / /admin/reklam/onizleme.
  const [gorselFeed, setGorselFeed] = useState(null); // { dataUrl, dosyaAdi, genislik, yukseklik }
  const [gorselFeedHash, setGorselFeedHash] = useState(null);
  const [gorselFeedUyari, setGorselFeedUyari] = useState(null);
  const [gorselFeedYukleniyor, setGorselFeedYukleniyor] = useState(false);
  const [gorselStory, setGorselStory] = useState(null);
  const [gorselStoryHash, setGorselStoryHash] = useState(null);
  const [gorselStoryUyari, setGorselStoryUyari] = useState(null);
  const [gorselStoryYukleniyor, setGorselStoryYukleniyor] = useState(false);
  const [onizlemeler, setOnizlemeler] = useState(null); // { feed, story }
  const [onizlemeYukleniyor, setOnizlemeYukleniyor] = useState(false);

  const cagir = async (yol, ayar, etiket) => {
    setCalisiyor(etiket); setHata(""); setMesaj("");
    try {
      const r = await authFetch(yol, ayar);
      const d = await r.json();
      if (!d.ok) { setHata(d.error || "İşlem başarısız."); return null; }
      if (d.mesaj) setMesaj(d.mesaj);
      return d;
    } catch { setHata("Sunucuya ulaşılamadı."); return null; }
    finally { setCalisiyor(""); }
  };

  const organikTara = async () => { const d = await cagir("/api/admin/reklam/organik-tara", {}, "organik"); if (d) setOrganik(d); };
  const briefAl = async () => { const d = await cagir("/api/admin/reklam/kreatif-brief", {}, "brief"); if (d) setBrief(d); };
  const kuyrukAl = async () => { const d = await cagir("/api/admin/reklam/kuyruk", {}, "kuyruk"); if (d) setKuyruk(d); };
  const metinUret = async () => { const d = await cagir("/api/admin/reklam/metin-uret?adet=8", {}, "metin"); if (d) { setMetinler(d); setSecilenMetinler([]); } };
  const senaryoAl = async (aci) => { setSenaryoAci(aci); const d = await cagir(`/api/admin/reklam/senaryo?aci=${aci}&sure=20`, {}, "senaryo"); if (d) setSenaryo(d); };
  const performansAl = async () => { const d = await cagir("/api/admin/reklam/metin-performans", {}, "performans"); if (d) setPerformans(d); };

  // Görsel seçildiğinde hem dosya okunur hem GERÇEK piksel boyutu (naturalWidth/
  // Height) öğrenilir — tarayıcı zaten decode ediyor, sunucuya ekstra bir
  // görsel kütüphanesi eklemeye gerek kalmadan oran kontrolü yapılabiliyor.
  const gorselSecOlustur = (format) => (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const setHashFn = format === "feed" ? setGorselFeedHash : setGorselStoryHash;
    const setUyariFn = format === "feed" ? setGorselFeedUyari : setGorselStoryUyari;
    const setOnizlemeFn = format === "feed" ? setGorselFeed : setGorselStory;
    setHashFn(null); setUyariFn(null); setOnizlemeler(null); setHata("");
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      // Burası Promise değil, FileReader geri çağrısı — reject yok.
      // Bozuk dosyada sessiz kalmak yerine kullanıcıya söylüyoruz.
      img.onerror = () => setUyariFn("Görsel okunamadı — dosya bozuk olabilir.");
      img.onload = () => setOnizlemeFn({ dataUrl: reader.result, dosyaAdi: f.name, genislik: img.naturalWidth, yukseklik: img.naturalHeight });
      img.src = reader.result;
    };
    reader.readAsDataURL(f);
  };
  const gorselSecFeed = gorselSecOlustur("feed");
  const gorselSecStory = gorselSecOlustur("story");

  const gorseliYukleOlustur = (format) => async () => {
    const gorsel = format === "feed" ? gorselFeed : gorselStory;
    if (!gorsel) return;
    const setYukleniyorFn = format === "feed" ? setGorselFeedYukleniyor : setGorselStoryYukleniyor;
    const setHashFn = format === "feed" ? setGorselFeedHash : setGorselStoryHash;
    const setUyariFn = format === "feed" ? setGorselFeedUyari : setGorselStoryUyari;
    setYukleniyorFn(true); setHata(""); setMesaj(""); setOnizlemeler(null);
    try {
      const r = await authFetch("/api/admin/reklam/gorsel-yukle", {
        method: "POST", body: JSON.stringify({
          dataUrl: gorsel.dataUrl, format, genislik: gorsel.genislik, yukseklik: gorsel.yukseklik,
        }) });
      const d = await r.json();
      if (!d.ok) { setHata(d.error || "Görsel yüklenemedi."); return; }
      setHashFn(d.imageHash);
      setUyariFn(d.oranUyarisi || null);
      setMesaj(d.mesaj);
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setYukleniyorFn(false); }
  };
  const gorseliYukleFeed = gorseliYukleOlustur("feed");
  const gorseliYukleStory = gorseliYukleOlustur("story");

  // Reklamı yayınlamadan önce Meta'nın KENDİ render motorundan gerçek
  // önizleme ister — tahmin değil, Meta'nın /generatepreviews API'si.
  const onizlemeGetir = async () => {
    if (!gorselFeedHash || !secilenMetinler.length) return;
    setOnizlemeYukleniyor(true); setHata(""); setOnizlemeler(null);
    try {
      const secilen = metinler.metinler[secilenMetinler[0]];
      const r = await authFetch("/api/admin/reklam/onizleme", {
        method: "POST", body: JSON.stringify({
          imageHashFeed: gorselFeedHash, imageHashStory: gorselStoryHash || undefined,
          mesaj: secilen.metin, baslik: secilen.baslik, aciklama: secilen.aciklama,
        }) });
      const d = await r.json();
      if (!d.ok) { setHata(d.error || "Önizleme alınamadı."); return; }
      setOnizlemeler(d.onizlemeler);
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setOnizlemeYukleniyor(false); }
  };

  const metinleriYayinla = async () => {
    if (!secilenMetinler.length) { setHata("En az bir metin seçin."); return; }
    if (!gorselFeedHash) { setHata("Önce Feed görselini yükleyin — görselsiz reklam yayınlanamıyor."); return; }
    const storyNotu = gorselStoryHash ? "" : "\n\nNot: Story/Reels görseli yüklemediniz — Meta, Feed görselinizi otomatik kırparak kullanacak.";
    if (!window.confirm(`${secilenMetinler.length} kreatif tek reklam setinde yayına alınacak.\n\nGünlük 300 ₺, 14 gün. Meta hangisinin kazandığını kendisi bulacak.${storyNotu}\n\nOnaylıyor musun?`)) return;
    const secilen = metinler.metinler.filter((_, i) => secilenMetinler.includes(i));
    const d = await cagir("/api/admin/reklam/metinden-reklam", {
      method: "POST", body: JSON.stringify({
        metinler: secilen, gunlukButce: 300, gun: 14,
        imageHashFeed: gorselFeedHash, imageHashStory: gorselStoryHash || undefined,
      }) }, "yayinla");
    if (d) setSecilenMetinler([]);
  };

  const reklamlastir = async (g) => {
    if (!window.confirm(`Bu Instagram gönderisi reklama çevrilecek.\n\nMevcut ${g.begeni} beğeni ve ${g.yorum} yorum reklamla birlikte taşınacak.\n\nGünlük 200 ₺, 14 gün. Onaylıyor musun?`)) return;
    const d = await cagir("/api/admin/reklam/organik-reklamlastir", {
      method: "POST", body: JSON.stringify({ gonderiId: g.id, gunlukButce: 200, gun: 14 }) }, "reklamlastir");
    if (d) organikTara();
  };

  const kuyrugaAl = async (b) => {
    const d = await cagir("/api/admin/reklam/kuyruga-al", { method: "POST", body: JSON.stringify({ brief: b }) }, "kuyruga");
    if (d) kuyrukAl();
  };

  const durumDegistir = async (id, durum) => {
    await cagir(`/api/admin/reklam/kuyruk/${id}/durum`, { method: "POST", body: JSON.stringify({ durum }) }, "durum");
    kuyrukAl();
  };

  useEffect(() => { if (sekme === "kuyruk" && !kuyruk) kuyrukAl(); }, [sekme]);

  const oncelikRenk = { 1: THEME.danger, 2: THEME.warn, 3: THEME.warn, 4: THEME.cyan, 5: THEME.textFaint };
  const durumAd = { bekliyor: "Bekliyor", uretiliyor: "Üretiliyor", hazir: "Hazır", yayinda: "Yayında" };
  const durumRenk = { bekliyor: THEME.warn, uretiliyor: THEME.cyan, hazir: THEME.success, yayinda: THEME.textFaint };

  return (
    <div style={{ background: "linear-gradient(135deg, rgba(46,125,50,.08), rgba(0,0,0,0))", border: `2px solid ${THEME.success}`, borderRadius: 8, padding: "18px 20px", marginBottom: 18 }}>
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: THEME.textLight }}>Kreatif Üretim Motoru</div>
        <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.65, maxWidth: 700 }}>
          Performansın büyük kısmı kreatiften geliyor ve sistem video üretemez. Ama üretim
          <b style={{ color: THEME.success }}> ihtiyacını azaltabilir</b>: Instagram'da zaten yayınlanmış
          içeriğinizi reklama çevirir, kazanan kreatiften varyasyon önerir ve ne üretileceğini
          tahminle değil veriyle söyler.
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {[["organik", "Instagram → Reklam"], ["metin", "Metin üret"], ["senaryo", "Video senaryosu"],
          ["brief", "Ne üretmeli?"], ["performans", "Hangi açı kazanıyor?"], ["kuyruk", "Üretim kuyruğu"]].map(([k, ad]) => (
          <Btn key={k} small variant={sekme === k ? undefined : "ghost"} onClick={() => {
            setSekme(k);
            if (k === "organik" && !organik) organikTara();
            if (k === "brief" && !brief) briefAl();
            if (k === "kuyruk") kuyrukAl();
            if (k === "metin" && !metinler) metinUret();
            if (k === "senaryo" && !senaryo) senaryoAl("duygusal");
            if (k === "performans") performansAl();
          }}>{ad}</Btn>
        ))}
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginBottom: 10 }}>{hata}</div>}
      {mesaj && <div style={{ fontSize: 12.5, color: THEME.success, marginBottom: 10, lineHeight: 1.6 }}>{mesaj}</div>}
      {calisiyor && <div style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 10 }}>Yükleniyor...</div>}

      {/* ── ORGANİK → REKLAM ── */}
      {sekme === "organik" && organik && (
        <div>
          {!organik.bagli ? (
            <div style={{ fontSize: 12.5, color: THEME.textMuted }}>{organik.mesaj}</div>
          ) : (
            <>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12, lineHeight: 1.6, background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 12px" }}>
                {organik.aciklama}
                <div style={{ marginTop: 6, color: THEME.textFaint }}>{organik.olcut}</div>
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                {organik.gonderiler.slice(0, 10).map((g) => (
                  <div key={g.id} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px", display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
                    {g.kapak && <img src={g.kapak} alt="" style={{ width: 54, height: 54, objectFit: "cover", borderRadius: 4, flexShrink: 0 }} />}
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{ fontSize: 10, color: g.reklamaUygunluk >= 60 ? THEME.success : g.reklamaUygunluk >= 45 ? THEME.warn : THEME.textFaint,
                          border: `1px solid ${g.reklamaUygunluk >= 60 ? THEME.success : g.reklamaUygunluk >= 45 ? THEME.warn : THEME.border}`,
                          borderRadius: 9, padding: "2px 7px" }}>
                          uygunluk {Math.round(g.reklamaUygunluk)}
                        </span>
                        <span style={{ fontSize: 11, color: THEME.textFaint }}>{g.tur === "VIDEO" ? "video" : g.tur === "CAROUSEL_ALBUM" ? "karusel" : "görsel"}</span>
                        {g.yasGun != null && <span style={{ fontSize: 11, color: THEME.textFaint }}>{g.yasGun} gün önce</span>}
                      </div>
                      <div style={{ fontSize: 12.5, color: THEME.textLight, marginTop: 5, lineHeight: 1.5 }}>{g.metin.slice(0, 120)}...</div>
                      <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 4, fontFamily: FONT_MONO }}>
                        {g.begeni} beğeni · {g.yorum} yorum
                        {g.kaydetme ? ` · ${g.kaydetme} kaydetme` : ""}
                        {g.etkilesimOrani != null ? ` · etkileşim %${g.etkilesimOrani}` : ""}
                      </div>
                    </div>
                    <Btn small disabled={!!calisiyor} onClick={() => reklamlastir(g)}>Reklama çevir</Btn>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── BRIEF ── */}
      {sekme === "brief" && brief && (
        <div>
          <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12, lineHeight: 1.6, background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 12px" }}>
            {brief.aciklama}
            <div style={{ marginTop: 6, color: THEME.textLight }}>
              {brief.durum.aktifKreatif} aktif kreatif · önerilen {brief.durum.gerekliKreatif} ·
              {" "}{brief.durum.zayifKanca} zayıf kanca · {brief.durum.gucluKanca} güçlü kanca
            </div>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {brief.briefler.map((b, i) => (
              <div key={i} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "13px 15px", borderLeft: `3px solid ${oncelikRenk[b.oncelik] || THEME.border}` }}>
                <div style={{ fontSize: 13.5, color: THEME.textLight, fontWeight: 600 }}>{b.baslik}</div>
                <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 5, lineHeight: 1.6 }}>{b.gerekce}</div>
                <div style={{ marginTop: 9, background: THEME.bg, borderRadius: 5, padding: "10px 12px" }}>
                  {Object.entries(b.brief || {}).map(([k, v]) => (
                    <div key={k} style={{ fontSize: 12, marginBottom: 5, lineHeight: 1.55 }}>
                      <span style={{ color: THEME.cyan }}>{k}:</span>{" "}
                      <span style={{ color: THEME.textLight }}>{Array.isArray(v) ? v.join(" · ") : String(v)}</span>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 10 }}>
                  <Btn small disabled={!!calisiyor} onClick={() => kuyrugaAl(b)}>Üretim kuyruğuna al</Btn>
                </div>
              </div>
            ))}
            {brief.briefler.length === 0 && <div style={{ fontSize: 13, color: THEME.success }}>Kreatif tarafında acil bir eksik görünmüyor.</div>}
          </div>
        </div>
      )}

      {/* ── METİN ÜRET ── */}
      {sekme === "metin" && metinler && (
        <div>
          <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12, lineHeight: 1.6, background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 12px" }}>
            {metinler.aciklama}
            <div style={{ marginTop: 5, color: THEME.textFaint }}>{metinler.not}</div>
          </div>

          {/* ── GÖRSEL YÜKLEME: FEED + STORY AYRI (9 Ağu 2026 genişletildi) ── */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
            {[
              { format: "feed", baslikMetin: "Feed görseli (kare, 1:1)", zorunlu: true,
                gorsel: gorselFeed, hash: gorselFeedHash, uyari: gorselFeedUyari, yukleniyor: gorselFeedYukleniyor,
                secFn: gorselSecFeed, yukleFn: gorseliYukleFeed },
              { format: "story", baslikMetin: "Story / Reels görseli (dikey, 9:16)", zorunlu: false,
                gorsel: gorselStory, hash: gorselStoryHash, uyari: gorselStoryUyari, yukleniyor: gorselStoryYukleniyor,
                secFn: gorselSecStory, yukleFn: gorseliYukleStory },
            ].map((g) => (
              <div key={g.format} style={{ background: g.hash ? "rgba(46,125,50,.08)" : THEME.panelBgAlt, border: `1px solid ${g.hash ? THEME.success : THEME.border}`, borderRadius: 6, padding: "12px 14px" }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: THEME.textLight, marginBottom: 4 }}>
                  {g.baslikMetin} {g.hash ? "✓" : g.zorunlu ? <span style={{ color: THEME.warn }}>— zorunlu</span> : <span style={{ color: THEME.textFaint }}>— opsiyonel</span>}
                </div>
                <div style={{ fontSize: 10.5, color: THEME.textFaint, marginBottom: 8, lineHeight: 1.5 }}>
                  {g.format === "feed"
                    ? "Facebook/Instagram akışında (Feed) gösterilir."
                    : "Yüklenmezse Meta, Feed görselinizi kırparak kullanır — logo/başlık kesilebilir."}
                </div>
                <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={g.secFn}
                  style={{ display: "block", width: "100%", fontSize: 12, color: THEME.textLight, marginBottom: g.gorsel ? 8 : 0 }} />
                {g.gorsel && (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ position: "relative", width: g.format === "story" ? 62 : 84, height: 84, borderRadius: 6, overflow: "hidden", border: `1px solid ${THEME.border}` }}>
                      <img src={g.gorsel.dataUrl} alt="Önizleme" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                      {g.format === "story" && (
                        <>
                          <div title="Meta arayüzü (profil/altyazı) bu bölgeyi kaplar" style={{ position: "absolute", top: 0, left: 0, right: 0, height: "14%", background: "rgba(224,144,128,.55)" }} />
                          <div title="Meta arayüzü (CTA/altyazı) bu bölgeyi kaplar" style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "35%", background: "rgba(224,144,128,.55)" }} />
                        </>
                      )}
                    </div>
                    <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 4 }}>{g.gorsel.genislik}×{g.gorsel.yukseklik}px</div>
                    {g.format === "story" && <div style={{ fontSize: 9.5, color: "rgba(224,144,128,.9)", marginTop: 2 }}>Kırmızı alanlar Meta arayüzünün kapladığı bölge</div>}
                    {g.uyari && <div style={{ fontSize: 10.5, color: THEME.warn, marginTop: 5, lineHeight: 1.5, background: "rgba(255,180,60,.08)", padding: "5px 7px", borderRadius: 4 }}>⚠ {g.uyari}</div>}
                    {!g.hash && (
                      <Btn small disabled={g.yukleniyor} onClick={g.yukleFn} style={{ marginTop: 6 }}>
                        {g.yukleniyor ? "Yükleniyor…" : "Meta'ya Yükle"}
                      </Btn>
                    )}
                    {g.hash && <div style={{ fontSize: 11, color: THEME.success, marginTop: 4 }}>Meta'ya yüklendi</div>}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* ── GERÇEK META ÖNİZLEMESİ (9 Ağu 2026 eklendi) — mockup değil,
               Meta'nın kendi /generatepreviews API'sinden gelen render ── */}
          {gorselFeedHash && secilenMetinler.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <Btn small variant="ghost" disabled={onizlemeYukleniyor} onClick={onizlemeGetir}>
                {onizlemeYukleniyor ? "Meta'dan önizleme isteniyor…" : "Yayınlamadan önce gerçek önizlemeyi gör"}
              </Btn>
              {onizlemeler && (
                <div style={{ display: "grid", gridTemplateColumns: onizlemeler.story ? "1fr 1fr" : "1fr", gap: 10, marginTop: 10 }}>
                  {onizlemeler.feed && (
                    <div>
                      <div style={{ fontSize: 10.5, color: THEME.textFaint, marginBottom: 4 }}>FEED'DE BÖYLE GÖRÜNECEK</div>
                      <div style={{ border: `1px solid ${THEME.border}`, borderRadius: 6, overflow: "hidden", maxHeight: 420, overflowY: "auto" }}
                        dangerouslySetInnerHTML={{ __html: onizlemeler.feed }} />
                    </div>
                  )}
                  {onizlemeler.story && (
                    <div>
                      <div style={{ fontSize: 10.5, color: THEME.textFaint, marginBottom: 4 }}>STORY/REELS'TE BÖYLE GÖRÜNECEK</div>
                      <div style={{ border: `1px solid ${THEME.border}`, borderRadius: 6, overflow: "hidden", maxHeight: 420, overflowY: "auto" }}
                        dangerouslySetInnerHTML={{ __html: onizlemeler.story }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {secilenMetinler.length > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, background: "rgba(46,125,50,.10)", border: `1px solid ${THEME.success}`, borderRadius: 6, padding: "10px 13px", marginBottom: 12, flexWrap: "wrap" }}>
              <div style={{ fontSize: 12.5, color: THEME.success }}>{secilenMetinler.length} metin seçildi</div>
              <div style={{ display: "flex", gap: 6 }}>
                <Btn small disabled={!!calisiyor || !gorselFeedHash} onClick={metinleriYayinla}>Seçilenleri yayına al</Btn>
                <Btn small variant="ghost" onClick={() => setSecilenMetinler([])}>Temizle</Btn>
              </div>
            </div>
          )}

          <div style={{ display: "grid", gap: 9 }}>
            {metinler.metinler.map((m, i) => {
              const secili = secilenMetinler.includes(i);
              return (
                <div key={i} onClick={() => setSecilenMetinler(secili ? secilenMetinler.filter((x) => x !== i) : [...secilenMetinler, i])}
                  style={{ background: secili ? "rgba(46,125,50,.10)" : THEME.panelBgAlt, borderRadius: 6, padding: "12px 14px",
                    border: `1px solid ${secili ? THEME.success : "transparent"}`, cursor: "pointer" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ fontSize: 9.5, color: THEME.cyan, border: `1px solid ${THEME.cyan}`, borderRadius: 9, padding: "2px 7px" }}>{m.aciAdi}</span>
                    <span style={{ fontSize: 9.5, color: THEME.textMuted, border: `1px solid ${THEME.border}`, borderRadius: 9, padding: "2px 7px" }}>{m.yapiAdi}</span>
                    {m.denenmeSayisi === 0 && <span style={{ fontSize: 10, color: THEME.warn }}>hiç denenmemiş</span>}
                    {secili && <span style={{ fontSize: 11, color: THEME.success, marginLeft: "auto" }}>✓ seçildi</span>}
                  </div>
                  <div style={{ fontSize: 13, color: THEME.textLight, marginTop: 8, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{m.metin}</div>
                  <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 7 }}>
                    {m.uzunluk} karakter · {m.yapiAciklamasi}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 12 }}>
            <Btn small variant="ghost" disabled={!!calisiyor} onClick={metinUret}>Yeni metinler üret</Btn>
          </div>
        </div>
      )}

      {/* ── VİDEO SENARYOSU ── */}
      {sekme === "senaryo" && senaryo && (
        <div>
          <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12, lineHeight: 1.6, background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 12px" }}>
            {senaryo.aciklama}
          </div>
          <div style={{ display: "flex", gap: 5, marginBottom: 12, flexWrap: "wrap" }}>
            {[["duygusal", "Duygusal"], ["merak", "Merak"], ["sosyal_kanit", "Sosyal kanıt"],
              ["mantik", "Mantık"], ["korku_giderme", "Korku giderme"], ["otorite", "Otorite"]].map(([k, ad]) => (
              <Btn key={k} small variant={senaryoAci === k ? undefined : "ghost"} onClick={() => senaryoAl(k)}>{ad}</Btn>
            ))}
          </div>

          <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600, marginBottom: 10 }}>
            {senaryo.senaryo.aci} · {senaryo.senaryo.toplamSure} · {senaryo.senaryo.format}
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            {senaryo.senaryo.sahneler.map((sh, i) => (
              <div key={i} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "12px 14px", borderLeft: `3px solid ${i === 0 ? THEME.danger : THEME.border}` }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 11.5, color: THEME.cyan, fontFamily: FONT_MONO }}>{sh.zaman}</span>
                  <span style={{ fontSize: 12.5, color: THEME.textLight, fontWeight: 700 }}>{sh.ad}</span>
                </div>
                <div style={{ marginTop: 8, display: "grid", gap: 5 }}>
                  <div style={{ fontSize: 12.5, color: THEME.textLight }}>
                    <span style={{ color: THEME.textMuted }}>Ekranda:</span> {sh.ekranMetni}
                  </div>
                  <div style={{ fontSize: 12.5, color: THEME.textLight }}>
                    <span style={{ color: THEME.textMuted }}>Görüntü:</span> {sh.goruntu}
                  </div>
                  <div style={{ fontSize: 12.5, color: THEME.textLight, lineHeight: 1.55 }}>
                    <span style={{ color: THEME.textMuted }}>Ses:</span> {sh.ses}
                  </div>
                  <div style={{ fontSize: 11.5, color: THEME.warn, lineHeight: 1.5, marginTop: 2 }}>{sh.not}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
            <div style={{ background: "rgba(46,125,50,.08)", borderRadius: 6, padding: "11px 13px" }}>
              <div style={{ fontSize: 11.5, color: THEME.success, marginBottom: 6 }}>Zorunlular</div>
              {senaryo.senaryo.zorunlular.map((z, i) => (
                <div key={i} style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 3 }}>· {z}</div>
              ))}
            </div>
            <div style={{ background: "rgba(192,57,43,.08)", borderRadius: 6, padding: "11px 13px" }}>
              <div style={{ fontSize: 11.5, color: THEME.danger, marginBottom: 6 }}>Kaçınılacaklar</div>
              {senaryo.senaryo.kacinilacaklar.map((z, i) => (
                <div key={i} style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 3 }}>· {z}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── HANGİ AÇI KAZANIYOR ── */}
      {sekme === "performans" && performans && (
        <div>
          <div style={{ background: performans.yeterliVeri ? "rgba(46,125,50,.10)" : THEME.panelBgAlt,
            border: `1px solid ${performans.yeterliVeri ? THEME.success : THEME.border}`,
            borderRadius: 6, padding: "12px 14px", marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: performans.yeterliVeri ? THEME.success : THEME.textMuted, fontWeight: 600, lineHeight: 1.6 }}>
              {performans.mesaj}
            </div>
          </div>

          {performans.olcutAciklamasi && (
            <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 10, lineHeight: 1.6, background: THEME.panelBgAlt, borderRadius: 6, padding: "9px 12px" }}>
              {performans.olcutAciklamasi}
            </div>
          )}

          {performans.aciSirasi.length > 0 && (
            <div style={{ display: "grid", gap: 7 }}>
              {performans.aciSirasi.map((a, i) => (
                <div key={a.aci} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px",
                  borderLeft: `3px solid ${i === 0 ? THEME.success : THEME.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>
                      {i === 0 && performans.yeterliVeri ? "🏆 " : ""}{a.aciAdi}
                    </div>
                    <div style={{ fontSize: 12, color: THEME.textMuted, fontFamily: FONT_MONO }}>
                      {a.ctr != null ? `CTR %${a.ctr}` : ""}
                      {a.ortSkor != null ? ` · ${a.ortSkor} ₺/tıklama` : ""}
                      {a.harcamaPayi != null ? ` · bütçe payı %${a.harcamaPayi}` : ""}
                    </div>
                  </div>
                  <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 4 }}>
                    {a.adet} metin · {Number(a.gosterim).toLocaleString("tr-TR")} gösterim · {a.tiklama} tıklama
                  </div>
                </div>
              ))}
            </div>
          )}
          {performans.aciSirasi.length === 0 && (
            <div style={{ fontSize: 12.5, color: THEME.textMuted }}>
              Henüz ölçülebilir metin yok. "Metin üret" sekmesinden metin üretip yayına alın.
            </div>
          )}
        </div>
      )}

      {/* ── KUYRUK ── */}
      {sekme === "kuyruk" && kuyruk && (
        <div>
          <div style={{ display: "flex", gap: 18, marginBottom: 12, flexWrap: "wrap" }}>
            {[["Bekliyor", kuyruk.ozet.bekliyor, THEME.warn], ["Üretiliyor", kuyruk.ozet.uretiliyor, THEME.cyan],
              ["Hazır", kuyruk.ozet.hazir, THEME.success]].map(([e, v, c]) => (
              <div key={e}>
                <div style={{ fontSize: 18, fontFamily: FONT_MONO, fontWeight: 700, color: c }}>{v}</div>
                <div style={{ fontSize: 10.5, color: THEME.textMuted }}>{e}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {kuyruk.kuyruk.map((k) => (
              <div key={k.id} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{k.baslik}</div>
                    {k.gerekce && <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 3, lineHeight: 1.5 }}>{k.gerekce}</div>}
                  </div>
                  <div style={{ display: "flex", gap: 5, alignItems: "flex-start", flexWrap: "wrap" }}>
                    <span style={{ fontSize: 10, color: durumRenk[k.durum], border: `1px solid ${durumRenk[k.durum]}`, borderRadius: 9, padding: "2px 8px", whiteSpace: "nowrap" }}>{durumAd[k.durum]}</span>
                    {k.durum === "bekliyor" && <Btn small variant="ghost" onClick={() => durumDegistir(k.id, "uretiliyor")}>Başla</Btn>}
                    {k.durum === "uretiliyor" && <Btn small onClick={() => durumDegistir(k.id, "hazir")}>Hazır</Btn>}
                  </div>
                </div>
              </div>
            ))}
            {kuyruk.kuyruk.length === 0 && <div style={{ fontSize: 12.5, color: THEME.textMuted }}>Kuyruk boş. "Ne üretmeli?" sekmesinden brief ekleyin.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

// ============ Kreatif Teşhisi ============
// Uzmanların yukarıdan aşağı okuma sırası: kanca → tutma → tıklama → dönüşüm.
// Zayıf kanca ilk basamakta görünür; gerisini iyileştirmenin anlamı yoktur.
function KreatifTeshisi({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [hata, setHata] = useState("");

  const yukle = async () => {
    if (calisiyor) return;
    setCalisiyor(true); setHata("");
    try {
      const r = await authFetch("/api/admin/reklam/kreatif-teshis?gun=30");
      const d = await r.json();
      if (d.ok) setVeri(d); else setHata(d.error || "Teşhis yapılamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const seviyeRenk = { ustun: THEME.success, iyi: THEME.success, orta: THEME.warn, zayif: THEME.danger };
  const seviyeAd = { ustun: "ÜSTÜN", iyi: "İYİ", orta: "ORTA", zayif: "ZAYIF" };

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.warn}`, borderRadius: 8, padding: "16px 18px", marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 250 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: THEME.textLight }}>Kreatif Teşhisi — Kanca Merdiveni</div>
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 5, lineHeight: 1.6, maxWidth: 660 }}>
            Uzmanlar veriyi yukarıdan aşağı okur: <b>kanca</b> (3 saniyeyi geçen izleyici) →
            <b> tutma</b> → <b>tıklama</b> → <b>dönüşüm</b>. Zayıf kanca ilk basamakta görünür;
            gerisini iyileştirmenin anlamı yoktur. Bu ayrım nereye müdahale edeceğinizi söyler.
          </div>
        </div>
        <Btn small disabled={calisiyor} onClick={yukle}>{calisiyor ? "İnceleniyor..." : "Kreatifleri incele"}</Btn>
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginTop: 12 }}>{hata}</div>}

      {veri && (
        <div style={{ marginTop: 14 }}>
          <div style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px", marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{veri.ozet.degerlendirme}</div>
            <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 4 }}>
              {veri.ozet.videoluReklam} video reklam
              {veri.ozet.ortalamaKanca != null ? ` · ortalama kanca %${veri.ozet.ortalamaKanca}` : ""}
              {" · ölçüt: "}{veri.olcutler.kanca}
            </div>
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            {veri.reklamlar.map((r, i) => (
              <div key={i} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px",
                borderLeft: `3px solid ${seviyeRenk[r.seviye] || THEME.border}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{r.ad}</div>
                  {r.seviye && (
                    <span style={{ fontSize: 9.5, color: seviyeRenk[r.seviye], border: `1px solid ${seviyeRenk[r.seviye]}`, borderRadius: 9, padding: "2px 7px" }}>
                      {seviyeAd[r.seviye]}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 5, fontFamily: FONT_MONO }}>
                  {r.kancaOrani != null ? `kanca %${r.kancaOrani}` : "video değil"}
                  {r.tutmaOrani != null ? ` · tutma %${r.tutmaOrani}` : ""}
                  {" · CTR %"}{r.ctr.toFixed(2)}
                  {r.cpc ? ` · ${r.cpc.toFixed(2)} ₺/tıklama` : ""}
                </div>
                {r.teshis && (
                  <div style={{ fontSize: 12.5, color: THEME.cyan, marginTop: 6, fontWeight: 500 }}>{r.teshis}</div>
                )}
                {r.oneri && (
                  <div style={{ fontSize: 12.5, color: THEME.textLight, marginTop: 4, lineHeight: 1.55 }}>
                    <b style={{ color: THEME.success }}>→</b> {r.oneri}
                  </div>
                )}
              </div>
            ))}
            {veri.reklamlar.length === 0 && (
              <div style={{ fontSize: 12.5, color: THEME.textMuted }}>Yeterli gösterim alan reklam bulunamadı.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============ Birleşik Karar ============
// İki motorun ortak çıktısı. Kurallar yerleşik uzmanlık, deneyler kendi verinden
// keşif. "kural+deney" etiketli maddeler ikisiyle birden doğrulanmış — en güvenilir.
function BirlesikKarar({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [hata, setHata] = useState("");
  const [uygulanan, setUygulanan] = useState(null);
  const [sonuc, setSonuc] = useState(null);

  const yukle = async () => {
    if (calisiyor) return;
    setCalisiyor(true); setHata(""); setSonuc(null);
    try {
      const r = await authFetch("/api/admin/reklam/karar");
      const d = await r.json();
      if (d.ok) setVeri(d); else setHata(d.error || "Karar üretilemedi.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const uygula = async (k, i) => {
    if (uygulanan !== null) return;
    if (!window.confirm(`Meta'da değişiklik yapılacak:\n\n${k.aksiyon}\n\nOnaylıyor musun?`)) return;
    setUygulanan(i); setHata("");
    try {
      const r = await authFetch("/api/admin/reklam/aksiyon-uygula", {
        method: "POST", body: JSON.stringify({ aksiyon: k }) });
      const d = await r.json();
      if (d.ok) { setSonuc(d); yukle(); } else setHata(d.error || "Uygulanamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setUygulanan(null); }
  };

  const kaynakRozet = {
    "kural+deney": { ad: "KURAL + DENEY", renk: THEME.success, not: "Hem genel uzmanlık hem kendi verinizle doğrulandı" },
    kural: { ad: "KURAL", renk: THEME.cyan, not: "Yerleşik uzmanlık — sıfır veriyle bile geçerli" },
    deney: { ad: "DENEY", renk: THEME.warn, not: "Kendi verinizden çıkan bulgu" },
  };
  const guvenAd = { yuksek: "yüksek güven", orta: "orta güven", dusuk: "düşük güven", yerlesik_bilgi: "yerleşik bilgi" };
  const t = (x) => Number(x || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

  return (
    <div style={{ background: "linear-gradient(135deg, rgba(201,162,75,.10), rgba(0,0,0,0))", border: `2px solid ${THEME.warn}`, borderRadius: 8, padding: "18px 20px", marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: THEME.textLight }}>Birleşik Karar</div>
          <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.65, maxWidth: 700 }}>
            İki motor birlikte çalışır. <b style={{ color: THEME.cyan }}>100 kural</b> yerleşik uzmanlıktır —
            hesap sıfır veriyken bile geçerli. <b style={{ color: THEME.warn }}>Deney motoru</b> kendi verinizden
            keşfeder — veri biriktikçe güçlenir. Kurallar sınır koyar, deney o sınırın içinde arar.
            Çelişirlerse yeterli veri varsa <b>kendi veriniz</b> kazanır.
          </div>
        </div>
        <Btn disabled={calisiyor} onClick={yukle}>{calisiyor ? "Karar veriliyor..." : "Kararları getir"}</Btn>
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginTop: 12 }}>{hata}</div>}
      {sonuc && (
        <div style={{ marginTop: 12, background: "rgba(46,125,50,.12)", border: `1px solid ${THEME.success}`, borderRadius: 6, padding: "11px 13px" }}>
          {(sonuc.sonuclar || []).map((x, i) => <div key={i} style={{ fontSize: 12.5, color: THEME.success, lineHeight: 1.6 }}>✓ {x}</div>)}
        </div>
      )}

      {veri && (
        <div style={{ marginTop: 16 }}>
          {/* Motor durumu */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <div style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 13px", flex: 1, minWidth: 160 }}>
              <div style={{ fontSize: 11, color: THEME.cyan, letterSpacing: "0.08em" }}>KURAL MOTORU</div>
              <div style={{ fontSize: 13, color: THEME.textLight, marginTop: 4 }}>
                {veri.motorDurumu.kural.ihlal} ihlal · {veri.motorDurumu.kural.temiz} temiz
              </div>
              <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>{veri.motorDurumu.kural.toplam} kural kayıtlı</div>
            </div>
            <div style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 13px", flex: 1, minWidth: 160 }}>
              <div style={{ fontSize: 11, color: THEME.warn, letterSpacing: "0.08em" }}>DENEY MOTORU</div>
              <div style={{ fontSize: 13, color: THEME.textLight, marginTop: 4 }}>
                {veri.motorDurumu.deney.yeterliVeri
                  ? `${veri.motorDurumu.deney.bulguSayisi} bulgu`
                  : "veri birikiyor"}
              </div>
              <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>{veri.motorDurumu.deney.deneySayisi} deney</div>
            </div>
          </div>

          <div style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 12, lineHeight: 1.6 }}>{veri.aciklama}</div>

          {/* Çelişkiler — en dikkat çekici kısım */}
          {veri.celiskiler.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11.5, color: THEME.danger, marginBottom: 7 }}>
                Genel kural ile kendi veriniz çelişiyor
              </div>
              {veri.celiskiler.map((c, i) => (
                <div key={i} style={{ background: "rgba(192,57,43,.10)", border: `1px solid ${THEME.danger}`, borderRadius: 6, padding: "12px 14px", marginBottom: 8 }}>
                  <div style={{ fontSize: 12.5, color: THEME.textMuted, lineHeight: 1.6 }}>{c.kural}</div>
                  <div style={{ fontSize: 12.5, color: THEME.warn, marginTop: 5, lineHeight: 1.6 }}>{c.deney}</div>
                  <div style={{ fontSize: 13, color: THEME.success, marginTop: 7, fontWeight: 600 }}>{c.karar}</div>
                  <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 3, lineHeight: 1.5 }}>{c.gerekce}</div>
                </div>
              ))}
            </div>
          )}

          {/* Kararlar */}
          <div style={{ display: "grid", gap: 10 }}>
            {veri.kararlar.map((k, i) => {
              const kr = kaynakRozet[k.kaynak] || kaynakRozet.kural;
              return (
                <div key={i} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "13px 15px", borderLeft: `3px solid ${kr.renk}` }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ fontSize: 9.5, letterSpacing: "0.08em", color: kr.renk, border: `1px solid ${kr.renk}`, borderRadius: 10, padding: "2px 8px", fontWeight: 600 }}>{kr.ad}</span>
                    {(k.kuralNo || []).length > 0 && (
                      <span style={{ fontSize: 10.5, color: THEME.textFaint, fontFamily: FONT_MONO }}>
                        {k.kuralNo.map((n) => "#" + n).join(" ")}
                      </span>
                    )}
                    <span style={{ fontSize: 10, color: THEME.textFaint }}>{guvenAd[k.guvenSeviyesi]}</span>
                  </div>
                  <div style={{ fontSize: 13.5, color: THEME.textLight, fontWeight: 600, marginTop: 7 }}>{k.baslik}</div>
                  <div style={{ fontSize: 12.5, color: THEME.cyan, marginTop: 5, fontFamily: FONT_MONO, lineHeight: 1.5 }}>{k.olcum}</div>
                  <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.6 }}>{k.neden}</div>

                  {k.deneyDestegi && (
                    <div style={{ fontSize: 12, color: THEME.success, marginTop: 7, background: "rgba(46,125,50,.10)", borderRadius: 4, padding: "6px 9px", lineHeight: 1.5 }}>
                      {k.deneyDestegi.not}
                    </div>
                  )}

                  <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <div style={{ fontSize: 13, color: THEME.textLight, lineHeight: 1.5, flex: 1, minWidth: 200 }}>
                      <b style={{ color: THEME.success }}>Yapılacak:</b> {k.aksiyon}
                      {k.etki && <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 3, fontStyle: "italic" }}>{k.etki}</div>}
                    </div>
                    {k.uygulanabilir
                      ? <Btn small disabled={uygulanan !== null} onClick={() => uygula(k, i)}>{uygulanan === i ? "Uygulanıyor..." : "Uygula"}</Btn>
                      : <span style={{ fontSize: 11, color: THEME.textFaint, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "3px 9px", whiteSpace: "nowrap" }}>elle</span>}
                  </div>
                </div>
              );
            })}
            {veri.kararlar.length === 0 && (
              <div style={{ fontSize: 13, color: THEME.success }}>İki motor da müdahale gerektiren bir durum bulmadı.</div>
            )}
          </div>

          {veri.sonrakiDeneyOnerisi && (
            <div style={{ marginTop: 14, background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 14px" }}>
              <div style={{ fontSize: 11, letterSpacing: "0.1em", color: THEME.warn, marginBottom: 4 }}>SIRADAKİ DENEY</div>
              <div style={{ fontSize: 13, color: THEME.textLight, lineHeight: 1.6 }}>
                Test edilecek değişken: <b style={{ color: THEME.warn }}>{veri.sonrakiDeneyOnerisi}</b> —
                kural motorunun bulguları ve deney geçmişi birlikte bunu işaret ediyor.
              </div>
            </div>
          )}

          {veri.ozet && (
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 14, paddingTop: 12, borderTop: `1px solid ${THEME.border}` }}>
              {[["Harcama", t(veri.ozet.harcama) + " ₺"], ["CPM", t(veri.ozet.cpm) + " ₺"],
                ["CTR", "%" + t(veri.ozet.ctr)], ["Frekans", t(veri.ozet.frekans)]].map(([e, x]) => (
                <div key={e}>
                  <div style={{ fontSize: 14, fontFamily: FONT_MONO, fontWeight: 700, color: THEME.textLight }}>{x}</div>
                  <div style={{ fontSize: 10, color: THEME.textMuted }}>{e}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============ Deney Motoru ============
// Kural uygulamaz, ÖĞRENİR. Her kampanya bir deney; sonuçlardan hangi
// kurgunun kazandığı çıkar; yeni kampanya kazanandan + bir meydan okuyandan kurulur.
function DeneyMotoru({ authFetch }) {
  const [ogrenme, setOgrenme] = useState(null);
  const [calisiyor, setCalisiyor] = useState("");
  const [hata, setHata] = useState("");
  const [mesaj, setMesaj] = useState("");
  const [kurAcik, setKurAcik] = useState(false);
  const [yeniDeney, setYeniDeney] = useState({ gunlukButce: 200, gun: 14 });
  const [gozlemAcik, setGozlemAcik] = useState(false);
  const [gozlem, setGozlem] = useState({});

  const cagir = async (yol, ayar, etiket) => {
    setCalisiyor(etiket); setHata(""); setMesaj("");
    try {
      const r = await authFetch(yol, ayar);
      const d = await r.json();
      if (!d.ok) { setHata(d.error + (d.detay ? " — " + d.detay : "") + (d.oneri ? " " + d.oneri : "")); return null; }
      if (d.mesaj) setMesaj(d.mesaj);
      return d;
    } catch { setHata("Sunucuya ulaşılamadı."); return null; }
    finally { setCalisiyor(""); }
  };

  const ogren = async () => {
    await cagir("/api/admin/reklam/deney-esitle", { method: "POST", body: "{}" }, "esitle");
    const d = await cagir("/api/admin/reklam/ogrenilenler", {}, "ogren");
    if (d) setOgrenme(d);
  };

  const deneyKur = async () => {
    if (!yeniDeney.metin) { setHata("Reklam metni gerekli."); return; }
    if (!window.confirm("Meta'da yeni bir deney kampanyası açılacak: bir ŞAMPİYON, bir MEYDAN OKUYAN set.\n\nBütçe ikiye bölünecek. Onaylıyor musun?")) return;
    const d = await cagir("/api/admin/reklam/deney-kur", { method: "POST", body: JSON.stringify(yeniDeney) }, "kur");
    if (d) { setKurAcik(false); ogren(); }
  };

  const sonucla = async () => {
    const d = await cagir("/api/admin/reklam/deney-sonucla", { method: "POST", body: "{}" }, "sonuc");
    if (d && d.sonuclar) {
      setMesaj(d.mesaj + " " + d.sonuclar.map((x) => x.not || "").join(" "));
      ogren();
    }
  };

  const gozlemKaydet = async () => {
    if (!gozlem.yayinevi) { setHata("Yayınevi adı gerekli."); return; }
    const d = await cagir("/api/admin/reklam/rakip-gozlem", { method: "POST", body: JSON.stringify(gozlem) }, "gozlem");
    if (d) { setGozlem({}); setGozlemAcik(false); ogren(); }
  };

  const inp = { background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "8px 11px", fontSize: 13, fontFamily: "inherit", width: "100%", boxSizing: "border-box" };
  const guvenRenk = { guvenilir: THEME.success, erken: THEME.warn, yetersiz: THEME.textFaint };

  return (
    <div style={{ background: "linear-gradient(135deg, rgba(91,33,182,.10), rgba(0,0,0,0))", border: `2px solid ${THEME.cyan}`, borderRadius: 8, padding: "18px 20px", marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: THEME.textLight }}>Deney Motoru — Öğrenen Sistem</div>
          <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.65, maxWidth: 680 }}>
            Kural uygulamaz, <b style={{ color: THEME.cyan }}>öğrenir</b>. Her kampanya bir deneydir:
            değişkenleri ve sonucu kaydedilir. Biriken sonuçlardan hangi kurgunun kazandığı çıkar.
            Yeni kampanya <b>şampiyon</b> (kazanan kurgu) ve <b>meydan okuyan</b> (tek değişkeni
            değiştirilmiş hali) olarak kurulur — sistem yanılabilir, o yüzden her zaman test eder.
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Btn small disabled={!!calisiyor} onClick={ogren}>{calisiyor === "ogren" || calisiyor === "esitle" ? "Öğreniyor..." : "Öğren"}</Btn>
          <Btn small variant="ghost" disabled={!!calisiyor} onClick={sonucla}>Deneyleri sonuçlandır</Btn>
        </div>
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginTop: 12, lineHeight: 1.6 }}>{hata}</div>}
      {mesaj && <div style={{ fontSize: 12.5, color: THEME.success, marginTop: 12, lineHeight: 1.6 }}>{mesaj}</div>}

      {ogrenme && (
        <div style={{ marginTop: 16 }}>
          {!ogrenme.yeterliVeri ? (
            <div style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "13px 15px" }}>
              <div style={{ fontSize: 13, color: THEME.warn, fontWeight: 600 }}>Henüz öğrenecek kadar veri yok</div>
              <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 5, lineHeight: 1.6 }}>{ogrenme.mesaj}</div>
            </div>
          ) : (
            <>
              <div style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 10 }}>
                {ogrenme.deneySayisi} ölçülebilir deney incelendi
              </div>

              {ogrenme.sampiyon && (
                <div style={{ background: "rgba(46,125,50,.10)", border: `1px solid ${THEME.success}`, borderRadius: 6, padding: "12px 14px", marginBottom: 12 }}>
                  <div style={{ fontSize: 11, letterSpacing: "0.1em", color: THEME.success, marginBottom: 5 }}>ŞU ANKİ ŞAMPİYON</div>
                  <div style={{ fontSize: 13.5, color: THEME.textLight, fontWeight: 600 }}>{ogrenme.sampiyon.ad}</div>
                  <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 4, fontFamily: FONT_MONO }}>
                    tıklama başına {ogrenme.sampiyon.skor} ₺ ·
                    {" "}{Object.entries(ogrenme.sampiyon.degiskenler || {}).filter(([, v]) => v != null).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                  </div>
                </div>
              )}

              {ogrenme.bulgular.length > 0 && (
                <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
                  <div style={{ fontSize: 11.5, color: THEME.textMuted }}>Sistemin öğrendikleri</div>
                  {ogrenme.bulgular.map((b, i) => (
                    <div key={i} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px" }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{b.degisken}</span>
                        <span style={{ fontSize: 9.5, color: guvenRenk[b.guven], border: `1px solid ${guvenRenk[b.guven]}`, borderRadius: 9, padding: "1px 7px" }}>{b.guven}</span>
                      </div>
                      <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 5, lineHeight: 1.6 }}>
                        <b style={{ color: THEME.success }}>{b.kazananDeger}</b> ({b.kazananSkor} ₺) ·
                        <b style={{ color: THEME.danger }}> {b.kaybedenDeger}</b> ({b.kaybedenSkor} ₺) —
                        <b> %{b.farkYuzde} fark</b>, {b.deneySayisi} deneyde
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {ogrenme.rakipDersleri && (
                <div style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "12px 14px", marginBottom: 12 }}>
                  <div style={{ fontSize: 11.5, color: THEME.cyan, marginBottom: 7 }}>
                    Rakiplerden öğrenilenler — {ogrenme.rakipDersleri.gozlemSayisi} gözlem
                  </div>
                  {ogrenme.rakipDersleri.desenler.map((r, i) => (
                    <div key={i} style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 4, lineHeight: 1.55 }}>
                      · <b style={{ color: THEME.textLight }}>{r.aci || "?"} + {r.format || "?"}</b> —
                      ortalama {r.ortalamaGun} gün yayında, {r.ortalamaVaryant} varyant. {r.yorum}
                    </div>
                  ))}
                </div>
              )}

              <div style={{ fontSize: 12.5, color: THEME.textLight, background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 13px", marginBottom: 12 }}>
                Sıradaki test: <b style={{ color: THEME.cyan }}>{ogrenme.sonrakiTest}</b> —
                sistem bu değişken hakkında en az bilgiye sahip.
              </div>
            </>
          )}

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Btn small onClick={() => setKurAcik(!kurAcik)}>Yeni deney kur</Btn>
            <Btn small variant="ghost" onClick={() => setGozlemAcik(!gozlemAcik)}>Rakip gözlemi ekle</Btn>
            <Btn small variant="ghost" disabled={!!calisiyor} onClick={async () => {
              const metin = window.prompt("Advantage+ kampanya için reklam metni:");
              if (!metin) return;
              if (!window.confirm("Meta'nın Advantage+ kampanyası kurulacak — hedefleme, yerleşim ve bütçe dağıtımını Meta yönetecek.\n\nOnaylıyor musun?")) return;
              const d = await cagir("/api/admin/reklam/advantage-kur", {
                method: "POST", body: JSON.stringify({ metin, gunlukButce: 300, gun: 30, amac: "lead" }) }, "asc");
              if (d) ogren();
            }}>Advantage+ kampanya kur</Btn>
          </div>
        </div>
      )}

      {kurAcik && (
        <div style={{ marginTop: 14, background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 6, padding: "14px 16px" }}>
          <div style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 10, lineHeight: 1.6 }}>
            İki set açılır: <b style={{ color: THEME.success }}>ŞAMPİYON</b> (öğrenilen en iyi kurgu) ve
            <b style={{ color: THEME.warn }}> MEYDAN OKUYAN</b> (tek değişkeni farklı). Bütçe ikiye bölünür.
            Aralarındaki TEK fark test edilen değişkendir — böylece sonucu neyin değiştirdiği kesin bilinir.
          </div>
          <div style={{ display: "grid", gap: 9 }}>
            <textarea style={{ ...inp, resize: "vertical" }} rows={3} placeholder="Reklam metni *"
              value={yeniDeney.metin || ""} onChange={(e) => setYeniDeney({ ...yeniDeney, metin: e.target.value })} />
            <input style={inp} placeholder="Başlık" value={yeniDeney.baslik || ""} onChange={(e) => setYeniDeney({ ...yeniDeney, baslik: e.target.value })} />
            <input style={inp} placeholder="Yönlendirme adresi" value={yeniDeney.hedefAdres || ""} onChange={(e) => setYeniDeney({ ...yeniDeney, hedefAdres: e.target.value })} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9 }}>
              <input style={inp} placeholder="Günlük bütçe (₺)" value={yeniDeney.gunlukButce} onChange={(e) => setYeniDeney({ ...yeniDeney, gunlukButce: e.target.value.replace(/[^0-9]/g, "") })} />
              <input style={inp} placeholder="Süre (gün)" value={yeniDeney.gun} onChange={(e) => setYeniDeney({ ...yeniDeney, gun: e.target.value.replace(/[^0-9]/g, "") })} />
            </div>
          </div>
          <div style={{ marginTop: 11, display: "flex", gap: 7 }}>
            <Btn small disabled={!!calisiyor} onClick={deneyKur}>{calisiyor === "kur" ? "Kuruluyor..." : "Deneyi başlat"}</Btn>
            <Btn small variant="ghost" onClick={() => setKurAcik(false)}>Vazgeç</Btn>
          </div>
        </div>
      )}

      {gozlemAcik && (
        <div style={{ marginTop: 14, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "14px 16px" }}>
          <div style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 10, lineHeight: 1.6 }}>
            Reklam Kütüphanesi'nde gördüğünüz rakip reklamı buraya kaydedin. Sistem bu desenlerden de öğrenir —
            özellikle <b>kaç gündür yayında</b> olduğu değerli: uzun süre = çalışan reklam.
          </div>
          <div style={{ display: "grid", gap: 9 }}>
            <input style={inp} placeholder="Yayınevi adı *" value={gozlem.yayinevi || ""} onChange={(e) => setGozlem({ ...gozlem, yayinevi: e.target.value })} />
            <textarea style={{ ...inp, resize: "vertical" }} rows={2} placeholder="Reklam metni" value={gozlem.reklamMetni || ""} onChange={(e) => setGozlem({ ...gozlem, reklamMetni: e.target.value })} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9 }}>
              <select style={inp} value={gozlem.format || ""} onChange={(e) => setGozlem({ ...gozlem, format: e.target.value })}>
                <option value="">Format</option><option value="video">Video</option>
                <option value="gorsel">Görsel</option><option value="karusel">Karusel</option>
              </select>
              <select style={inp} value={gozlem.aci || ""} onChange={(e) => setGozlem({ ...gozlem, aci: e.target.value })}>
                <option value="">Açı</option><option value="duygusal">Duygusal</option>
                <option value="merak">Merak</option><option value="sosyal_kanit">Sosyal kanıt</option>
                <option value="mantik">Mantık</option><option value="otorite">Otorite</option>
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9 }}>
              <input style={inp} placeholder="Kaç gündür yayında" value={gozlem.gunSayisi || ""} onChange={(e) => setGozlem({ ...gozlem, gunSayisi: e.target.value.replace(/[^0-9]/g, "") })} />
              <input style={inp} placeholder="Varyant sayısı" value={gozlem.varyantSayisi || ""} onChange={(e) => setGozlem({ ...gozlem, varyantSayisi: e.target.value.replace(/[^0-9]/g, "") })} />
            </div>
            <input style={inp} placeholder="Öne çıkan vaat" value={gozlem.vaat || ""} onChange={(e) => setGozlem({ ...gozlem, vaat: e.target.value })} />
          </div>
          <div style={{ marginTop: 11, display: "flex", gap: 7 }}>
            <Btn small disabled={!!calisiyor} onClick={gozlemKaydet}>Kaydet</Btn>
            <Btn small variant="ghost" onClick={() => setGozlemAcik(false)}>Vazgeç</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ Otomatik Optimizasyon ============
// Kullanıcı reklamcılıktan anlamak zorunda değil. Tek düğme: sistem denetler,
// güvenli düzeltmeleri doğru sırayla uygular, ne yaptığını sade dille anlatır.
function OtomatikOptimizasyon({ authFetch }) {
  const [calisiyor, setCalisiyor] = useState(false);
  const [sonuc, setSonuc] = useState(null);
  const [hata, setHata] = useState("");

  const optimize = async () => {
    if (calisiyor) return;
    if (!window.confirm(
      "Sistem reklamlarınızı inceleyip GEREKLİ DÜZELTMELERİ Meta'da uygulayacak.\n\n" +
      "Sadece güvenli değişiklikler yapılır: kötü reklamları durdurma, kitleyi genişletme.\n" +
      "Bütçe artırma bu turda yapılmaz.\n\nBaşlatalım mı?")) return;
    setCalisiyor(true); setHata(""); setSonuc(null);
    try {
      const r = await authFetch("/api/admin/reklam/otomatik-optimize", { method: "POST", body: "{}" });
      const d = await r.json();
      if (d.ok) setSonuc(d); else setHata(d.error || "Çalıştırılamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const t = (x) => Number(x || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

  return (
    <div style={{
      background: "linear-gradient(135deg, rgba(46,125,50,.10), rgba(0,0,0,0))",
      border: `2px solid ${THEME.success}`, borderRadius: 8, padding: "18px 20px", marginBottom: 18,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: THEME.textLight }}>Reklamlarımı Otomatik Optimize Et</div>
          <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.65, maxWidth: 640 }}>
            Reklamcılıktan anlamanıza gerek yok. Düğmeye basın — sistem hesabınızı inceler,
            sorunları bulur ve <b style={{ color: THEME.success }}>düzeltir</b>. Sonra ne yaptığını
            sade dille anlatır. Yapay zekâ gerektirmez, her zaman çalışır.
          </div>
        </div>
        <Btn disabled={calisiyor} onClick={optimize}>
          {calisiyor ? "Optimize ediliyor..." : "Optimize et"}
        </Btn>
      </div>

      {calisiyor && (
        <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 14 }}>
          Meta'dan veri çekiliyor, kurallar kontrol ediliyor, düzeltmeler uygulanıyor... (20-40 sn)
        </div>
      )}

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginTop: 14 }}>{hata}</div>}

      {sonuc && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 14, color: THEME.textLight, fontWeight: 600, marginBottom: 12 }}>{sonuc.mesaj}</div>

          {sonuc.yapilanlar.map((y, i) => (
            <div key={i} style={{ background: "rgba(46,125,50,.10)", border: `1px solid ${THEME.success}`, borderRadius: 6, padding: "13px 15px", marginBottom: 9 }}>
              <div style={{ fontSize: 14, color: THEME.success, fontWeight: 600 }}>✓ {y.ne}</div>
              <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 5, lineHeight: 1.6 }}>{y.detay}</div>
              {y.kazanc && <div style={{ fontSize: 12.5, color: THEME.textLight, marginTop: 5 }}>{y.kazanc}</div>}
              {y.uyari && <div style={{ fontSize: 11.5, color: THEME.warn, marginTop: 6, lineHeight: 1.5 }}>{y.uyari}</div>}
            </div>
          ))}

          {sonuc.sonrakiAdim && (
            <div style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "12px 14px", marginTop: 10 }}>
              <div style={{ fontSize: 11, letterSpacing: "0.1em", color: THEME.cyan, marginBottom: 5 }}>SIRADAKİ ADIM</div>
              <div style={{ fontSize: 13, color: THEME.textLight, lineHeight: 1.6 }}>{sonuc.sonrakiAdim}</div>
            </div>
          )}

          {sonuc.olceklemeNotu && (
            <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 10, lineHeight: 1.6, paddingLeft: 11, borderLeft: `2px solid ${THEME.border}` }}>
              {sonuc.olceklemeNotu}
            </div>
          )}

          {sonuc.atlananlar.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 6 }}>Bu turda yapılmayanlar ve sebepleri</div>
              {sonuc.atlananlar.map((a, i) => (
                <div key={i} style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 4, lineHeight: 1.55 }}>· {a}</div>
              ))}
            </div>
          )}

          {sonuc.insanIsleri.length > 0 && (
            <div style={{ marginTop: 14, background: THEME.panelBgAlt, borderRadius: 6, padding: "13px 15px" }}>
              <div style={{ fontSize: 12.5, color: THEME.cyan, fontWeight: 600, marginBottom: 8 }}>
                Sistemin yapamadığı, sizin yapmanız gerekenler
              </div>
              {sonuc.insanIsleri.map((x, i) => (
                <div key={i} style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 500 }}>{x.ne}</div>
                  <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 3, lineHeight: 1.55 }}>{x.neden}</div>
                  <div style={{ fontSize: 12.5, color: THEME.success, marginTop: 4 }}>→ {x.yapilacak}</div>
                </div>
              ))}
            </div>
          )}

          {sonuc.hatalar.length > 0 && (
            <div style={{ marginTop: 12 }}>
              {sonuc.hatalar.map((h, i) => (
                <div key={i} style={{ fontSize: 12, color: THEME.danger, marginBottom: 3 }}>{h}</div>
              ))}
            </div>
          )}

          {sonuc.ozet && (
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 14, paddingTop: 12, borderTop: `1px solid ${THEME.border}` }}>
              {[["Harcama", t(sonuc.ozet.harcama) + " ₺"], ["CPM", t(sonuc.ozet.cpm) + " ₺"],
                ["CTR", "%" + t(sonuc.ozet.ctr)], ["Frekans", t(sonuc.ozet.frekans)]].map(([e, x]) => (
                <div key={e}>
                  <div style={{ fontSize: 14, fontFamily: FONT_MONO, fontWeight: 700, color: THEME.textLight }}>{x}</div>
                  <div style={{ fontSize: 10, color: THEME.textMuted }}>{e}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============ 100 Altın Kural Denetimi ============
// Her kural kayıtlı, kontrol edilebilenler ölçülüyor, ihlaller aksiyona bağlı.
function YuzKuralDenetimi({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [uygulanan, setUygulanan] = useState(null);
  const [hata, setHata] = useState("");
  const [sonuc, setSonuc] = useState(null);
  const [gorunum, setGorunum] = useState("ihlal");

  const yukle = async () => {
    if (calisiyor) return;
    setCalisiyor(true); setHata(""); setSonuc(null);
    try {
      const r = await authFetch("/api/admin/reklam/kural-denetimi?gun=30");
      const d = await r.json();
      if (d.ok) setVeri(d); else setHata(d.error || "Denetim yapılamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const uygula = async (i, idx) => {
    if (uygulanan !== null) return;
    if (i.tur === "kitle_kur") { setHata("Bu kural için aşağıdaki Yeniden Hedefleme bölümünü kullanın."); return; }
    if (!window.confirm(`Kural ${i.no} gereği Meta'da değişiklik yapılacak:\n\n${i.aksiyon}\n\nOnaylıyor musun?`)) return;
    setUygulanan(idx); setHata(""); setSonuc(null);
    try {
      const r = await authFetch("/api/admin/reklam/aksiyon-uygula", {
        method: "POST", body: JSON.stringify({ aksiyon: i }) });
      const d = await r.json();
      if (d.ok) { setSonuc(d); yukle(); } else setHata(d.error || "Uygulanamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setUygulanan(null); }
  };

  const katRenk = { otomatik: THEME.success, izlenen: THEME.warn, insan: THEME.cyan, ilke: THEME.textFaint };
  const katAd = { otomatik: "otomatik", izlenen: "izlenen", insan: "insan işi", ilke: "ilke" };
  const t = (x) => Number(x || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

  return (
    <div style={{ background: THEME.panelBg, border: `2px solid ${THEME.danger}`, borderRadius: 8, padding: "16px 18px", marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: THEME.textLight }}>100 Altın Kural Denetimi</div>
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 4, maxWidth: 660, lineHeight: 1.6 }}>
            2026 Meta reklamcılığının 100 kuralı sisteme işlendi. Ölçülebilenler canlı veriyle
            kontrol edilir, ihlaller aksiyona bağlanır. <b style={{ color: THEME.success }}>Otomatik</b> etiketli
            kurallar tek tıkla düzeltilir; <b style={{ color: THEME.cyan }}>insan işi</b> olanlar sizin yapmanız gerekenler.
          </div>
        </div>
        <Btn small disabled={calisiyor} onClick={yukle}>{calisiyor ? "Denetleniyor..." : "100 kuralı denetle"}</Btn>
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginTop: 12 }}>{hata}</div>}
      {sonuc && (
        <div style={{ marginTop: 12, background: "rgba(46,125,50,.12)", border: `1px solid ${THEME.success}`, borderRadius: 6, padding: "11px 13px" }}>
          {(sonuc.sonuclar || []).map((x, i) => <div key={i} style={{ fontSize: 12.5, color: THEME.success, lineHeight: 1.6 }}>✓ {x}</div>)}
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 6 }}>{sonuc.mesaj}</div>
        </div>
      )}

      {veri && (
        <div style={{ marginTop: 14 }}>
          {veri.ozet && (
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px", marginBottom: 12 }}>
              {[["Harcama", t(veri.ozet.harcama)+" ₺"], ["Erişim", t(veri.ozet.erisim)], ["Tıklama", t(veri.ozet.tiklama)],
                ["CPM", t(veri.ozet.cpm)+" ₺"], ["CTR", "%"+t(veri.ozet.ctr)], ["Frekans", t(veri.ozet.frekans)]].map(([e,x]) => (
                <div key={e}><div style={{ fontSize: 15, fontFamily: FONT_MONO, fontWeight: 700, color: THEME.textLight }}>{x}</div>
                <div style={{ fontSize: 10, color: THEME.textMuted }}>{e}</div></div>
              ))}
            </div>
          )}

          {/* Skor tablosu */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            {Object.entries(veri.gruplar).map(([g, k]) => (
              <div key={g} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "8px 11px", minWidth: 96 }}>
                <div style={{ fontSize: 12, color: THEME.textLight, fontWeight: 600 }}>{g}</div>
                <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>
                  {k.toplam} kural{k.kontrollu ? ` · ${k.kontrollu} ölçülür` : ""}
                </div>
                {k.ihlal > 0 && <div style={{ fontSize: 11.5, color: THEME.danger, marginTop: 2 }}>{k.ihlal} ihlal</div>}
                {k.ihlal === 0 && k.kontrollu > 0 && <div style={{ fontSize: 11.5, color: THEME.success, marginTop: 2 }}>temiz</div>}
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            {[["ihlal", `İhlaller (${veri.ihlalSayisi})`], ["temiz", `Temiz (${veri.temizSayisi})`],
              ["ilke", `İlkeler (${veri.olculemez.length})`]].map(([k, ad]) => (
              <Btn key={k} small variant={gorunum === k ? undefined : "ghost"} onClick={() => setGorunum(k)}>{ad}</Btn>
            ))}
          </div>

          {gorunum === "ihlal" && (
            <div style={{ display: "grid", gap: 10 }}>
              {veri.ihlaller.map((i, idx) => (
                <div key={i.no} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "13px 15px", borderLeft: `3px solid ${katRenk[i.kat]}` }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ fontSize: 10.5, color: THEME.textFaint, fontFamily: FONT_MONO }}>#{i.no}</span>
                    <span style={{ fontSize: 9.5, letterSpacing: "0.08em", color: katRenk[i.kat], border: `1px solid ${katRenk[i.kat]}`, borderRadius: 10, padding: "2px 7px" }}>{katAd[i.kat]}</span>
                    <span style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{i.metin}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: THEME.cyan, marginTop: 7, fontFamily: FONT_MONO }}>{i.olcum}</div>
                  <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.6 }}>{i.neden}</div>
                  {i.gecmisSonuc && (
                    <div style={{ fontSize: 11.5, marginTop: 7, padding: "6px 9px", borderRadius: 4,
                      background: i.gecmisSonuc.basariOrani >= 60 ? "rgba(46,125,50,.12)" : "rgba(192,57,43,.12)",
                      color: i.gecmisSonuc.basariOrani >= 60 ? THEME.success : THEME.danger }}>{i.gecmisSonuc.not}</div>
                  )}
                  <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <div style={{ fontSize: 13, color: THEME.textLight, lineHeight: 1.5, flex: 1, minWidth: 200 }}>
                      <b style={{ color: THEME.success }}>Yapılacak:</b> {i.aksiyon}
                      {i.etki && <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 3, fontStyle: "italic" }}>{i.etki}</div>}
                    </div>
                    {i.uygulanabilir
                      ? <Btn small disabled={uygulanan !== null} onClick={() => uygula(i, idx)}>{uygulanan === idx ? "Uygulanıyor..." : "Uygula"}</Btn>
                      : <span style={{ fontSize: 11, color: THEME.textFaint, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "3px 9px", whiteSpace: "nowrap" }}>elle</span>}
                  </div>
                </div>
              ))}
              {veri.ihlaller.length === 0 && <div style={{ fontSize: 13, color: THEME.success }}>Ölçülebilen kuralların hepsi temiz.</div>}
            </div>
          )}

          {gorunum === "temiz" && (
            <div style={{ display: "grid", gap: 5 }}>
              {veri.temizler.map((k) => (
                <div key={k.no} style={{ fontSize: 12.5, color: THEME.textMuted, display: "flex", gap: 8 }}>
                  <span style={{ color: THEME.success }}>✓</span>
                  <span style={{ color: THEME.textFaint, fontFamily: FONT_MONO, minWidth: 26 }}>#{k.no}</span>
                  <span>{k.metin}</span>
                </div>
              ))}
            </div>
          )}

          {gorunum === "ilke" && (
            <div style={{ display: "grid", gap: 5 }}>
              <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 5 }}>
                Bu kurallar doğrudan ölçülmez — motorun kararlarını ve önerilerini şekillendirirler.
              </div>
              {veri.olculemez.map((k) => (
                <div key={k.no} style={{ fontSize: 12.5, color: THEME.textMuted, display: "flex", gap: 8 }}>
                  <span style={{ color: THEME.textFaint, fontFamily: FONT_MONO, minWidth: 26 }}>#{k.no}</span>
                  <span style={{ fontSize: 9.5, color: katRenk[k.kat], border: `1px solid ${katRenk[k.kat]}`, borderRadius: 8, padding: "1px 6px", height: "fit-content", whiteSpace: "nowrap" }}>{katAd[k.kat]}</span>
                  <span>{k.metin}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============ Yeniden Hedefleme Kitleleri ============
// Siteye gelip almayan kişiye tekrar ulaşmak, soğuk kitleye ulaşmaktan
// kat kat ucuz. "Aynı bütçeyle daha çok müşteri"nin en doğrudan yolu.
function YenidenHedefleme({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [kuruluyor, setKuruluyor] = useState(null);
  const [hata, setHata] = useState("");
  const [mesaj, setMesaj] = useState("");

  const yukle = async () => {
    if (calisiyor) return;
    setCalisiyor(true); setHata("");
    try {
      const r = await authFetch("/api/admin/reklam/kitleler");
      const d = await r.json();
      if (d.ok) setVeri(d); else setHata(d.error || "Kitleler okunamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const olustur = async (kod, ad) => {
    if (kuruluyor) return;
    if (!window.confirm(`"${ad}" kitlesi Meta'da oluşturulacak. Onaylıyor musun?`)) return;
    setKuruluyor(kod); setHata(""); setMesaj("");
    try {
      const r = await authFetch("/api/admin/reklam/kitle-olustur", {
        method: "POST", body: JSON.stringify({ kod }),
      });
      const d = await r.json();
      if (d.ok) { setMesaj(d.mesaj); yukle(); } else setHata(d.error || "Oluşturulamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setKuruluyor(null); }
  };

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.success}`, borderRadius: 8, padding: "16px 18px", marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight }}>Yeniden Hedefleme Kitleleri</div>
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 4, maxWidth: 640, lineHeight: 1.6 }}>
            Siteye gelip satın almayan kişiye tekrar ulaşmak, hiç tanımayan birine ulaşmaktan
            belirgin şekilde ucuzdur. <b style={{ color: THEME.success }}>Aynı bütçeyle daha çok müşteri</b>
            {" "}hedefinin en doğrudan yolu bu havuzlardır.
          </div>
        </div>
        <Btn small disabled={calisiyor} onClick={yukle}>{calisiyor ? "Okunuyor..." : "Kitleleri getir"}</Btn>
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginTop: 12 }}>{hata}</div>}
      {mesaj && <div style={{ fontSize: 12.5, color: THEME.success, marginTop: 12, lineHeight: 1.5 }}>{mesaj}</div>}

      {veri && (
        <div style={{ marginTop: 14 }}>
          {veri.mevcut.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 7 }}>Kurulu kitleler</div>
              {veri.mevcut.map((k) => (
                <div key={k.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, background: THEME.panelBgAlt, borderRadius: 5, padding: "8px 11px", marginBottom: 4 }}>
                  <span style={{ fontSize: 12.5, color: THEME.textLight }}>{k.ad}</span>
                  <span style={{ fontSize: 11.5, color: THEME.textMuted, fontFamily: FONT_MONO }}>
                    {k.boyut ? Number(k.boyut).toLocaleString("tr-TR") + " kişi" : (k.durum || "hazırlanıyor")}
                  </span>
                </div>
              ))}
            </div>
          )}

          {veri.eksikler.length > 0 && (
            <div>
              <div style={{ fontSize: 11.5, color: THEME.warn, marginBottom: 7 }}>
                Kurulmamış havuzlar — {veri.eksikler.length} tane
              </div>
              <div style={{ display: "grid", gap: 7 }}>
                {veri.eksikler.map((o) => {
                  const otomatik = ["site_180", "urun_bakan", "sepet"].includes(o.kod);
                  return (
                    <div key={o.kod} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ minWidth: 200, flex: 1 }}>
                        <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{o.ad}</div>
                        <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 2, lineHeight: 1.5 }}>{o.aciklama}</div>
                      </div>
                      {otomatik ? (
                        <Btn small disabled={kuruluyor !== null} onClick={() => olustur(o.kod, o.ad)}>
                          {kuruluyor === o.kod ? "Oluşturuluyor..." : "Oluştur"}
                        </Btn>
                      ) : (
                        <span style={{ fontSize: 11, color: THEME.textFaint, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "3px 9px", whiteSpace: "nowrap" }}>Meta arayüzünden</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============ Reklam Aksiyon Motoru ============
// Teşhis "sorun var" der; bu motor sorunu ÇÖZER. Meta'da gerçek değişiklik
// yapar: kitle genişletir, bütçe kaydırır, zayıf reklamı duraklatır.
// Her müdahale onay ister ve öğrenme defterine yazılır.
function ReklamAksiyonMotoru({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [uygulanan, setUygulanan] = useState(null);
  const [hata, setHata] = useState("");
  const [sonuc, setSonuc] = useState(null);

  const yukle = async () => {
    if (calisiyor) return;
    setCalisiyor(true); setHata(""); setSonuc(null);
    try {
      const r = await authFetch("/api/admin/reklam/aksiyonlar?gun=30");
      const d = await r.json();
      if (d.ok) setVeri(d); else setHata(d.error || "Aksiyonlar alınamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const uygula = async (a, i) => {
    if (uygulanan !== null) return;
    if (!window.confirm(
      `Bu değişiklik Meta'da GERÇEKTEN uygulanacak:\n\n${a.aksiyon}\n\nOnaylıyor musun?`)) return;
    setUygulanan(i); setHata(""); setSonuc(null);
    try {
      const r = await authFetch("/api/admin/reklam/aksiyon-uygula", {
        method: "POST", body: JSON.stringify({ aksiyon: a }),
      });
      const d = await r.json();
      if (d.ok) { setSonuc(d); yukle(); } else setHata(d.error || "Uygulanamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setUygulanan(null); }
  };

  // Geçmiş müdahalelerin 7 günlük etkisini ölç — öğrenme döngüsünün kapanması
  const etkiOlc = async () => {
    if (calisiyor) return;
    setCalisiyor(true); setHata(""); setSonuc(null);
    try {
      const r = await authFetch("/api/admin/reklam/etki-olc", { method: "POST", body: "{}" });
      const d = await r.json();
      if (d.ok) {
        setSonuc({ sonuclar: (d.olculen || []).map((x) => `${x.baslik}: ${x.sonuc}`), mesaj: d.mesaj });
        yukle();
      } else setHata(d.error || "Ölçülemedi.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const onemRenk = { kritik: THEME.danger, uyari: THEME.warn };
  const onemAd = { kritik: "KRİTİK", uyari: "UYARI" };

  return (
    <div style={{ background: THEME.panelBg, border: `2px solid ${THEME.cyan}`, borderRadius: 8, padding: "16px 18px", marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: THEME.textLight }}>Reklam Aksiyon Motoru</div>
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 4, maxWidth: 660, lineHeight: 1.6 }}>
            Sorunu bulmakla kalmaz, <b style={{ color: THEME.cyan }}>çözer</b> — Meta'da kitleyi genişletir,
            bütçeyi kazanan sete kaydırır, bütçe yakan reklamı duraklatır.
            Bütçe artışları %18 ile sınırlı: %20'yi geçmek öğrenme evresini sıfırlar ve bir hafta kaybettirir.
            Her müdahale öğrenme defterine yazılır, etkisi 7 gün sonra ölçülür.
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Btn small disabled={calisiyor} onClick={yukle}>{calisiyor ? "İnceleniyor..." : "Aksiyonları getir"}</Btn>
          <Btn small variant="ghost" disabled={calisiyor} onClick={etkiOlc}>Etkileri ölç</Btn>
        </div>
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginTop: 12 }}>{hata}</div>}

      {sonuc && (
        <div style={{ marginTop: 12, background: "rgba(46,125,50,.12)", border: `1px solid ${THEME.success}`, borderRadius: 6, padding: "11px 13px" }}>
          {(sonuc.sonuclar || []).map((x, i) => (
            <div key={i} style={{ fontSize: 12.5, color: THEME.success, lineHeight: 1.6 }}>✓ {x}</div>
          ))}
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.5 }}>{sonuc.mesaj}</div>
        </div>
      )}

      {veri && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 10 }}>
            {veri.aksiyonlar.length} bulgu · {veri.uygulanabilirSayi} tanesi tek tıkla uygulanabilir
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            {veri.aksiyonlar.map((a, i) => (
              <div key={i} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "13px 15px", borderLeft: `3px solid ${onemRenk[a.onem]}` }}>
                <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 9.5, letterSpacing: "0.1em", color: onemRenk[a.onem], border: `1px solid ${onemRenk[a.onem]}`, borderRadius: 10, padding: "2px 7px" }}>{onemAd[a.onem]}</span>
                  <span style={{ fontSize: 13.5, color: THEME.textLight, fontWeight: 600 }}>{a.baslik}</span>
                </div>
                <div style={{ fontSize: 12.5, color: THEME.cyan, marginTop: 7, fontFamily: FONT_MONO }}>{a.olcum}</div>
                <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.6 }}>{a.neden}</div>
                {a.gecmisSonuc && (
                  <div style={{ fontSize: 11.5, marginTop: 7, padding: "6px 9px", borderRadius: 4,
                    background: a.gecmisSonuc.basariOrani >= 60 ? "rgba(46,125,50,.12)" : "rgba(192,57,43,.12)",
                    color: a.gecmisSonuc.basariOrani >= 60 ? THEME.success : THEME.danger }}>
                    {a.gecmisSonuc.not}{a.gecmisSonuc.guven === "erken" ? " (az veri)" : ""}
                  </div>
                )}

                <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <div style={{ fontSize: 13, color: THEME.textLight, lineHeight: 1.5, flex: 1, minWidth: 200 }}>
                    <b style={{ color: THEME.success }}>Yapılacak:</b> {a.aksiyon}
                    {a.etki && <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 3, fontStyle: "italic" }}>{a.etki}</div>}
                  </div>
                  {a.uygulanabilir ? (
                    <Btn small disabled={uygulanan !== null} onClick={() => uygula(a, i)}>
                      {uygulanan === i ? "Uygulanıyor..." : "Uygula"}
                    </Btn>
                  ) : (
                    <span style={{ fontSize: 11, color: THEME.textFaint, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "3px 9px", whiteSpace: "nowrap" }}>elle yapılır</span>
                  )}
                </div>
              </div>
            ))}
            {veri.aksiyonlar.length === 0 && (
              <div style={{ fontSize: 13, color: THEME.textMuted }}>İncelenen kurallarda müdahale gerektiren bir durum yok.</div>
            )}
          </div>

          {veri.gecmis && veri.gecmis.length > 0 && (
            <div style={{ marginTop: 16, borderTop: `1px solid ${THEME.border}`, paddingTop: 12 }}>
              <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 8 }}>Öğrenme defteri — yapılan müdahaleler</div>
              {veri.gecmis.map((g, i) => (
                <div key={i} style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 4 }}>
                  <span style={{ color: THEME.textFaint }}>{new Date(g.uygulanma_tarihi).toLocaleDateString("tr-TR")}</span>
                  {" · "}{g.baslik}
                  {g.sonuc_notu && <span style={{ color: THEME.success }}> → {g.sonuc_notu}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============ Reklam Teşhisi — kural tabanlı ============
// AI'a bağlı DEĞİL. Meta'dan canlı veri çeker, uzman eşiklerine göre
// somut bulgular üretir: ne oluyor · neden · ne yap.
function ReklamTeshisi({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [hata, setHata] = useState("");
  const [gun, setGun] = useState(30);

  const calistir = async (g) => {
    if (calisiyor) return;
    setCalisiyor(true); setHata(""); setVeri(null);
    try {
      const r = await authFetch(`/api/admin/reklam/teshis?gun=${g || gun}`);
      const d = await r.json();
      if (d.ok) setVeri(d); else setHata(d.error || "Teşhis alınamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const onemRenk = { kritik: THEME.danger, uyari: THEME.warn, bilgi: THEME.cyan };
  const onemAd = { kritik: "KRİTİK", uyari: "UYARI", bilgi: "BİLGİ" };
  const t = (x) => Number(x || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.danger}`, borderRadius: 8, padding: "16px 18px", marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight }}>Reklam Teşhisi</div>
          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 3, maxWidth: 620, lineHeight: 1.55 }}>
            Meta'dan canlı veri çekilir, uzman eşiklerine göre incelenir. Yapay zekâ gerektirmez —
            aynı veri her zaman aynı teşhisi verir. Her bulgu: ne oluyor, neden, ne yapmalı.
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <select value={gun} onChange={(e) => { setGun(Number(e.target.value)); calistir(Number(e.target.value)); }}
            style={{ background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "7px 9px", fontSize: 12.5, fontFamily: "inherit" }}>
            <option value={7}>Son 7 gün</option>
            <option value={14}>Son 14 gün</option>
            <option value={30}>Son 30 gün</option>
          </select>
          <Btn small disabled={calisiyor} onClick={() => calistir()}>{calisiyor ? "İnceleniyor..." : "Teşhis çalıştır"}</Btn>
        </div>
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginTop: 12 }}>{hata}</div>}

      {veri && (
        <div style={{ marginTop: 14 }}>
          {veri.ozet && (
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", background: THEME.panelBgAlt, borderRadius: 6, padding: "11px 13px", marginBottom: 14 }}>
              {[["Harcama", t(veri.ozet.harcama) + " ₺"], ["Erişim", t(veri.ozet.erisim)],
                ["Tıklama", t(veri.ozet.tiklama)], ["CPM", t(veri.ozet.cpm) + " ₺"],
                ["CTR", "%" + t(veri.ozet.ctr)], ["Frekans", t(veri.ozet.frekans)]].map(([e, v]) => (
                <div key={e}>
                  <div style={{ fontSize: 15, fontFamily: FONT_MONO, fontWeight: 700, color: THEME.textLight }}>{v}</div>
                  <div style={{ fontSize: 10, color: THEME.textMuted }}>{e}</div>
                </div>
              ))}
            </div>
          )}

          <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 10 }}>
            {veri.donem} · {veri.reklamSetiSayisi} reklam seti · {veri.reklamSayisi} reklam incelendi
          </div>

          {veri.mesaj && <div style={{ fontSize: 13, color: THEME.textMuted }}>{veri.mesaj}</div>}

          <div style={{ display: "grid", gap: 9 }}>
            {(veri.bulgular || []).map((b, i) => (
              <div key={i} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "13px 15px", borderLeft: `3px solid ${onemRenk[b.onem]}` }}>
                <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 9.5, letterSpacing: "0.1em", color: onemRenk[b.onem], border: `1px solid ${onemRenk[b.onem]}`, borderRadius: 10, padding: "2px 7px" }}>{onemAd[b.onem]}</span>
                  <span style={{ fontSize: 13.5, color: THEME.textLight, fontWeight: 600 }}>{b.baslik}</span>
                </div>
                <div style={{ fontSize: 12.5, color: THEME.cyan, marginTop: 7, fontFamily: FONT_MONO }}>{b.olcum}</div>
                <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 6, lineHeight: 1.6 }}>{b.neden}</div>
                <div style={{ fontSize: 13, color: THEME.textLight, marginTop: 8, lineHeight: 1.6, paddingLeft: 11, borderLeft: `2px solid ${THEME.border}` }}>
                  <b style={{ color: THEME.success }}>Ne yapmalı:</b> {b.eylem}
                </div>
                {b.kazanc && <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 5, fontStyle: "italic" }}>{b.kazanc}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============ Reklam Merkezi — danışman + rakip istihbaratı ============
function ReklamMerkezi({ authFetch }) {
  const [soru, setSoru] = useState("");
  const [cevap, setCevap] = useState(null);
  const [dusunuyor, setDusunuyor] = useState(false);
  const [rakipler, setRakipler] = useState(null);
  const [rakipYukleniyor, setRakipYukleniyor] = useState(false);
  const [hata, setHata] = useState("");

  const sor = async (metin) => {
    if (dusunuyor) return;
    setDusunuyor(true); setCevap(null); setHata("");
    try {
      const r = await authFetch("/api/admin/reklam/danisman", {
        method: "POST", body: JSON.stringify({ soru: metin || soru }),
      });
      const d = await r.json();
      if (d.ok) setCevap(d); else setHata(d.error || "Cevap alınamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setDusunuyor(false); }
  };

  const rakipCek = async () => {
    if (rakipYukleniyor) return;
    setRakipYukleniyor(true); setHata("");
    try {
      const r = await authFetch("/api/admin/reklam/rakipler");
      const d = await r.json();
      if (d.ok) setRakipler(d); else setHata(d.error || "Rakip verisi alınamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setRakipYukleniyor(false); }
  };

  const hazirSorular = [
    "Reklam tarafında bugün neye odaklanmalıyım?",
    "Yeni yazar bulma reklamlarımı nasıl iyileştiririm?",
    "Hangi kampanya para yakıyor, hangisi ölçeklenmeli?",
    "Kreatiflerimde ne eksik?",
    "Rakipler ne yapıyor, biz ne yapmalıyız?",
  ];

  const renk = { yuksek: THEME.danger, orta: THEME.warn, dusuk: THEME.textFaint };

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 6 }}>Reklam Merkezi</h2>
      <div style={{ color: THEME.textMuted, fontSize: 13, marginBottom: 18, lineHeight: 1.55, maxWidth: 720 }}>
        Reklam danışmanı hem yazar kampanyalarını hem MST'nin kendi yazar bulma reklamlarını görüyor.
        Veri azken kesin yargı vermez, "henüz yeterli veri yok" der.
      </div>

      {hata && <div style={{ fontSize: 12.5, color: THEME.danger, marginBottom: 12 }}>{hata}</div>}

      {/* BİRLEŞİK KARAR — iki motorun ortak çıktısı, en üstte */}
      <BirlesikKarar authFetch={authFetch} />

      {/* KREATİF ÜRETİM MOTORU — en büyük boşluğun kapatılması */}
      <KreatifUretim authFetch={authFetch} />

      {/* KREATİF TEŞHİSİ — kanca merdiveni */}
      <KreatifTeshisi authFetch={authFetch} />

      {/* DENEY MOTORU — öğrenen sistem */}
      <DeneyMotoru authFetch={authFetch} />

      {/* OTOMATİK OPTİMİZASYON — tek düğme */}
      <OtomatikOptimizasyon authFetch={authFetch} />

      {/* 100 kural denetimi — tam tablo */}
      <YuzKuralDenetimi authFetch={authFetch} />

      {/* Aksiyon motoru — sadece teşhis değil, müdahale */}
      <ReklamAksiyonMotoru authFetch={authFetch} />

      {/* Yeniden hedefleme — aynı bütçeyle daha çok müşteri */}
      <YenidenHedefleme authFetch={authFetch} />

      {/* Teşhis — kural tabanlı, AI gerektirmez */}
      <ReklamTeshisi authFetch={authFetch} />

      {/* Danışman */}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: "16px 18px", marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight, marginBottom: 10 }}>Reklam Danışmanı</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
          {hazirSorular.map((q) => (
            <Btn key={q} small variant="ghost" disabled={dusunuyor} onClick={() => { setSoru(q); sor(q); }}>{q}</Btn>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={soru} onChange={(e) => setSoru(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sor()}
            placeholder="Kendi sorunu yaz..."
            style={{ flex: 1, background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "9px 12px", fontSize: 13, fontFamily: "inherit" }} />
          <Btn small disabled={dusunuyor} onClick={() => sor()}>{dusunuyor ? "Düşünüyor..." : "Sor"}</Btn>
        </div>

        {dusunuyor && <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 12 }}>Reklam verisi ve rakip hareketleri okunuyor... (10-20 sn)</div>}

        {cevap && (
          <div style={{ marginTop: 14, borderTop: `1px solid ${THEME.border}`, paddingTop: 12 }}>
            {cevap.cevap ? (
              <div style={{ fontSize: 13.5, color: THEME.textLight, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{cevap.cevap}</div>
            ) : (
              <div style={{ fontSize: 13, color: THEME.warn, lineHeight: 1.6 }}>
                Danışman cevap üretemedi.
                {cevap.hataDetay && <div style={{ color: THEME.textMuted, marginTop: 6, fontFamily: FONT_MONO, fontSize: 11.5 }}>{cevap.hataDetay}</div>}
              </div>
            )}
            <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 10 }}>
              {cevap.veriDurumu.toplamKampanya} kampanya incelendi, {cevap.veriDurumu.harcamaGorulenKampanya} tanesinde harcama verisi var
              {cevap.rakipVerisiVar ? " · rakip verisi dahil" : ""}
            </div>
          </div>
        )}
      </div>

      {/* Rakip istihbaratı */}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "16px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight }}>Rakip Reklam İstihbaratı</div>
            <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 3, maxWidth: 560, lineHeight: 1.5 }}>
              Meta Reklam Kütüphanesi'nden yayınevi reklamları taranır. Uzun süredir yayında olan reklam,
              çalışan reklamdır — amaç kopyalamak değil desen okumak.
            </div>
          </div>
          <Btn small disabled={rakipYukleniyor} onClick={rakipCek}>{rakipYukleniyor ? "Taranıyor..." : "Rakipleri tara"}</Btn>
        </div>

        {rakipler && (
          <div style={{ marginTop: 14 }}>
            <div style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "12px 14px", marginBottom: 12 }}>
              <div style={{ fontSize: 12.5, color: THEME.textLight, lineHeight: 1.6 }}>{rakipler.aciklama}</div>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 8, lineHeight: 1.6 }}>
                <b style={{ color: THEME.cyan }}>Neye bakmalı:</b> {rakipler.neyeBakmali}
              </div>
            </div>

            <div style={{ display: "grid", gap: 6 }}>
              {(rakipler.aramalar || []).map((a) => (
                <a key={a.terim} href={a.link} target="_blank" rel="noopener noreferrer"
                   style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
                            background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 12px",
                            textDecoration: "none", border: `1px solid ${THEME.border}` }}>
                  <span style={{ fontSize: 13, color: THEME.textLight }}>"{a.terim}"</span>
                  <span style={{ fontSize: 11.5, color: THEME.cyan }}>Reklam Kütüphanesi'nde aç →</span>
                </a>
              ))}
            </div>

            {rakipler.apiSonuc && rakipler.apiSonuc.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 8 }}>
                  API'den dönen kayıtlar (siyasi/toplumsal kategoride olanlar):
                </div>
                {rakipler.apiSonuc.map((x, i) => (
                  <div key={i} style={{ background: THEME.panelBgAlt, borderRadius: 6, padding: "9px 11px", marginBottom: 5 }}>
                    <div style={{ fontSize: 12.5, color: THEME.textLight, fontWeight: 600 }}>{x.sayfa}</div>
                    {x.metin && <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 3, fontStyle: "italic" }}>"{x.metin}"</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============ Yazar Kampanyaları — onay ekranı ============
// Yazar kampanya açtığında bütçesi BLOKE edilir, harcanmaz. Burada onaylarsan
// sistem Meta'da gerçek kampanya kurar. Reddedersen bütçe otomatik iade edilir.
const KAMP_DURUM = {
  onay_bekliyor: { ad: "Onay bekliyor", renk: "#C0392B" },
  onaylandi:     { ad: "Onaylandı",     renk: "#C9A227" },
  yayinda:       { ad: "Yayında",       renk: "#2E7D32" },
  bitti:         { ad: "Tamamlandı",    renk: "#7A7A7A" },
  reddedildi:    { ad: "Reddedildi",    renk: "#7A7A7A" },
  iptal:         { ad: "İptal",         renk: "#7A7A7A" },
};

function YazarKampanyalari({ authFetch }) {
  const [liste, setListe] = useState(null);
  const [sonuc, setSonuc] = useState("");
  const [calisan, setCalisan] = useState(null);

  const yukle = async () => {
    try {
      const r = await authFetch("/api/admin/reklam/kampanyalar");
      const d = await r.json();
      if (d.ok) setListe(d.kampanyalar); else setSonuc(d.error || "Okunamadı.");
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
  };
  useEffect(() => { yukle(); }, []);

  const islem = async (id, tur) => {
    let sebep = "";
    if (tur === "reddet") {
      sebep = window.prompt("Red sebebi (yazara iletilecek):", "Kitap görseli veya bilgileri eksik");
      if (sebep === null) return;
    } else {
      if (!window.confirm("Kampanya Meta'da gerçekten oluşturulacak ve yayına alınacak. Onaylıyor musun?")) return;
    }
    setCalisan(id); setSonuc("");
    try {
      const r = await authFetch(`/api/admin/reklam/kampanya/${id}/${tur === "reddet" ? "reddet" : "onayla"}`, {
        method: "POST", body: JSON.stringify(tur === "reddet" ? { sebep } : {}),
      });
      const d = await r.json();
      setSonuc(d.ok ? d.mesaj : (d.error || "İşlem yapılamadı."));
      yukle();
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
    finally { setCalisan(null); }
  };

  if (!liste) return <div style={{ color: THEME.textMuted, fontSize: 13 }}>{sonuc || "Yükleniyor..."}</div>;

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 6 }}>Yazar Kampanyaları</h2>
      <div style={{ color: THEME.textMuted, fontSize: 13, marginBottom: 16, lineHeight: 1.55, maxWidth: 700 }}>
        Yazarın açtığı kampanyalar. Bütçe ayrılmış durumda — <b>henüz harcanmadı</b>.
        Onayladığında sistem Meta'da gerçek kampanya kurar ve yayına alır.
        Reddedersen bütçe yazara otomatik iade edilir ve sebep kendisine bildirilir.
      </div>
      {sonuc && <div style={{ fontSize: 12.5, color: THEME.textLight, marginBottom: 14, background: THEME.panelBgAlt, padding: "10px 12px", borderRadius: 6 }}>{sonuc}</div>}
      {liste.length === 0 && <div style={{ color: THEME.textFaint, fontSize: 13 }}>Henüz kampanya yok.</div>}

      <div style={{ display: "grid", gap: 10 }}>
        {liste.map((k) => {
          const d = KAMP_DURUM[k.durum] || KAMP_DURUM.onay_bekliyor;
          const bekliyor = k.durum === "onay_bekliyor";
          return (
            <div key={k.id} style={{ background: THEME.panelBg, border: `1px solid ${bekliyor ? d.renk : THEME.border}`, borderRadius: 8, padding: "14px 16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 14, color: THEME.textLight, fontWeight: 600 }}>
                    {k.yazar} <span style={{ color: THEME.textFaint, fontSize: 11.5 }}>{PLAN_LABELS[k.plan] || k.plan}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: THEME.cyan, marginTop: 2 }}>{k.kitap}</div>
                  <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 6 }}>
                    {Number(k.butce).toLocaleString("tr-TR")} ₺ · {k.gun_sayisi} gün ·
                    {" "}{k.amac === "bilinirlik" ? "bilinirlik" : "satış"} · {k.hedef_kitle}
                    {" "}({k.yas_min}-{k.yas_max}, {k.cinsiyet})
                  </div>
                  {k.isbn ? null : <div style={{ fontSize: 11.5, color: THEME.warn, marginTop: 5 }}>⚠ Kitapta ISBN yok</div>}
                  {k.red_sebebi && <div style={{ fontSize: 11.5, color: THEME.danger, marginTop: 5 }}>{k.red_sebebi}</div>}
                  {k.meta_campaign_id && <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 5, fontFamily: FONT_MONO }}>Meta: {k.meta_campaign_id}</div>}
                </div>
                <div style={{ textAlign: "right" }}>
                  <span style={{ fontSize: 10.5, color: d.renk, border: `1px solid ${d.renk}`, borderRadius: 12, padding: "3px 9px", whiteSpace: "nowrap" }}>{d.ad}</span>
                  {bekliyor && (
                    <div style={{ marginTop: 10, display: "flex", gap: 6, justifyContent: "flex-end" }}>
                      <Btn small disabled={calisan === k.id} onClick={() => islem(k.id, "onayla")}>Onayla ve Yayınla</Btn>
                      <Btn small variant="ghost" disabled={calisan === k.id} onClick={() => islem(k.id, "reddet")}>Reddet</Btn>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============ Meta dönüşüm beslemesi ============
// Satış telefonda kapandığı için Meta müşteriye dönüşen konuşmaları göremiyor.
// Bu kart, sözleşme imzalayan yazarları Meta'ya bildirir; algoritma böylece
// "ucuz konuşma" yerine "gerçek müşteri" arayan hale gelir.
function DonusumBeslemesi({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [sonuc, setSonuc] = useState("");

  const yukle = async () => {
    try {
      const r = await authFetch("/api/admin/meta/donusum-bekleyenler");
      const d = await r.json();
      if (d.ok) setVeri(d); else setSonuc(d.error || "Okunamadı.");
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
  };
  useEffect(() => { yukle(); }, []);

  const gonder = async () => {
    if (calisiyor) return;
    setCalisiyor(true); setSonuc("");
    try {
      const r = await authFetch("/api/admin/meta/donusum-gonder", { method: "POST", body: "{}" });
      const d = await r.json();
      setSonuc(d.ok ? d.mesaj + (d.hataliSayi ? ` (${d.hataliSayi} hata)` : "") : (d.error || "Gönderilemedi."));
      yukle();
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: "14px 16px", marginBottom: 18 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight, marginBottom: 3 }}>Meta Dönüşüm Beslemesi</div>
      <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 12, lineHeight: 1.55, maxWidth: 660 }}>
        Satışlar telefonda kapandığı için Meta hangi konuşmanın müşteriye dönüştüğünü göremiyor —
        her gün sıfırdan tahmin ediyor. Sözleşme imzalayan yazarları bildirdiğimizde
        "bunlara benzeyenleri bul" diyebilir hale geliyor. Kişisel bilgi gönderilmez,
        yalnızca geri döndürülemez şifreli özet.
      </div>

      {veri && (
        <div style={{ display: "flex", gap: 22, marginBottom: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 22, fontFamily: FONT_MONO, fontWeight: 700, color: veri.bekleyen ? THEME.cyan : THEME.textFaint }}>{veri.bekleyen}</div>
            <div style={{ fontSize: 10.5, color: THEME.textMuted }}>bildirilmeyi bekleyen</div>
          </div>
          {veri.epostasiz > 0 && (
            <div>
              <div style={{ fontSize: 22, fontFamily: FONT_MONO, fontWeight: 700, color: THEME.warn }}>{veri.epostasiz}</div>
              <div style={{ fontSize: 10.5, color: THEME.textMuted }}>e-postası yok — bildirilemez</div>
            </div>
          )}
        </div>
      )}

      <Btn small disabled={calisiyor || !veri || !veri.bekleyen} onClick={gonder}>
        {calisiyor ? "Gönderiliyor..." : "Sözleşmeleri Meta'ya bildir"}
      </Btn>
      {sonuc && <div style={{ fontSize: 12, color: THEME.textLight, marginTop: 10, lineHeight: 1.5 }}>{sonuc}</div>}
    </div>
  );
}

function ReklamBasvurulari({ authFetch }) {
  const [liste, setListe] = useState(null);
  const [hata, setHata] = useState("");
  const [acik, setAcik] = useState(null);

  const yukle = async () => {
    try {
      const r = await authFetch("/api/admin/reklam-teklifleri");
      const d = await r.json();
      if (d.ok) setListe(d.teklifler); else setHata(d.error || "Okunamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
  };
  useEffect(() => { yukle(); }, []);

  if (hata) return <div style={{ color: THEME.warn, fontSize: 13 }}>{hata}</div>;
  if (!liste) return <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>;

  return (
    <div>
      <DonusumBeslemesi authFetch={authFetch} />

      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 6 }}>Reklam Başvuruları <span style={{ fontSize: 13, color: THEME.textFaint, fontWeight: 400 }}>(eski sistem — arşiv)</span></h2>
      <div style={{ background: "rgba(201,162,75,.10)", border: `1px solid ${THEME.warn}`, borderRadius: 6, padding: "10px 14px", marginBottom: 16, fontSize: 12.5, color: THEME.textLight, lineHeight: 1.6 }}>
        Bu sistem artık yeni başvuru almıyor — yazarlar artık "Kitabımı Reklama Aç" ile <b>Yazar Kampanyaları</b>'ndan
        doğrudan kampanya açıyor. Aşağıdakiler daha önce gelmiş, henüz kapanmamış başvurular — istersen elle işleyebilirsin.
      </div>
      {liste.length === 0 && <div style={{ color: THEME.textFaint, fontSize: 13 }}>Bekleyen eski başvuru yok.</div>}
      <div style={{ display: "grid", gap: 10 }}>
        {liste.map((t) => {
          const d = TEKLIF_DURUM[t.durum] || TEKLIF_DURUM.basvuru;
          return (
            <div key={t.id} style={{ background: THEME.panelBg, border: `1px solid ${t.durum === "basvuru" ? d.renk : THEME.border}`, borderRadius: 8, padding: "14px 16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, color: THEME.textLight, fontWeight: 600 }}>
                    {t.yazar} <span style={{ color: THEME.textFaint, fontSize: 11.5 }}>{PLAN_LABELS[t.plan] || t.plan}</span>
                  </div>
                  {t.kitap && <div style={{ fontSize: 12.5, color: THEME.cyan, marginTop: 2 }}>{t.kitap}</div>}
                  <div style={{ fontSize: 13, color: THEME.textMuted, marginTop: 6, lineHeight: 1.6 }}>{t.hedef}</div>
                  <div style={{ fontSize: 11.5, color: THEME.textFaint, marginTop: 5 }}>
                    {t.butce_araligi && `Bütçe: ${t.butce_araligi}`}
                    {t.sure_tercihi && ` · Süre: ${t.sure_tercihi}`}
                    {t.toplam && ` · Teklif: ${Number(t.toplam).toLocaleString("tr-TR")} ₺`}
                  </div>
                  {t.yazar_notu && <div style={{ fontSize: 12, color: THEME.textFaint, marginTop: 5, fontStyle: "italic" }}>"{t.yazar_notu}"</div>}
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <span style={{ fontSize: 10.5, color: d.renk, border: `1px solid ${d.renk}`, borderRadius: 12, padding: "3px 9px", whiteSpace: "nowrap" }}>{d.ad}</span>
                  <div style={{ marginTop: 8 }}>
                    <Btn small variant="ghost" onClick={() => setAcik(acik === t.id ? null : t.id)}>
                      {acik === t.id ? "Kapat" : "İşlem"}
                    </Btn>
                  </div>
                </div>
              </div>
              {acik === t.id && <TeklifEditor teklif={t} authFetch={authFetch} onDone={() => { setAcik(null); yukle(); }} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TeklifEditor({ teklif, authFetch, onDone }) {
  const mevcut = Array.isArray(teklif.kalemler) ? teklif.kalemler : [];
  const [kalemler, setKalemler] = useState(mevcut.length ? mevcut : [
    { ad: "Reklam bütçesi", aciklama: "Doğrudan platforma harcanır", tutar: "" },
    { ad: "Tanıtım videosu", aciklama: "Fragman tarzı, dikey format", tutar: "" },
    { ad: "Kampanya yönetimi", aciklama: "Kurulum, takip, optimizasyon", tutar: "" },
  ]);
  const [not, setNot] = useState(teklif.teklif_notu || "");
  const [rapor, setRapor] = useState(teklif.rapor_metni || "");
  const [calisiyor, setCalisiyor] = useState(false);
  const [sonuc, setSonuc] = useState("");

  const toplam = kalemler.reduce((t, k) => t + (Number(k.tutar) || 0), 0);
  const inputStyle = { background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "7px 10px", fontSize: 12.5, fontFamily: "inherit", boxSizing: "border-box" };

  const kalemGuncelle = (i, alan, deger) => {
    const y = [...kalemler]; y[i] = { ...y[i], [alan]: deger }; setKalemler(y);
  };

  const gonder = async () => {
    setCalisiyor(true); setSonuc("");
    try {
      const r = await authFetch(`/api/admin/reklam-teklif/${teklif.id}/hazirla`, {
        method: "POST",
        body: JSON.stringify({ kalemler: kalemler.filter((k) => Number(k.tutar) > 0), hizmetBedeli: 0, not, gecerlilikGun: 14 }),
      });
      const d = await r.json();
      setSonuc(d.ok ? d.mesaj : (d.error || "Gönderilemedi."));
      if (d.ok) setTimeout(onDone, 900);
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const durumDegistir = async (durum) => {
    setCalisiyor(true); setSonuc("");
    try {
      const r = await authFetch(`/api/admin/reklam-teklif/${teklif.id}/durum`, {
        method: "POST", body: JSON.stringify({ durum, rapor: durum === "tamamlandi" ? rapor : "" }),
      });
      const d = await r.json();
      setSonuc(d.ok ? d.mesaj : (d.error || "Güncellenemedi."));
      if (d.ok) setTimeout(onDone, 900);
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  return (
    <div style={{ marginTop: 14, borderTop: `1px solid ${THEME.border}`, paddingTop: 12 }}>
      <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 8 }}>TEKLİF KALEMLERİ — yazar bunları olduğu gibi görecek</div>
      <div style={{ display: "grid", gap: 6 }}>
        {kalemler.map((k, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "1.1fr 1.6fr 110px", gap: 6 }}>
            <input value={k.ad} onChange={(e) => kalemGuncelle(i, "ad", e.target.value)} placeholder="Kalem" style={inputStyle} />
            <input value={k.aciklama} onChange={(e) => kalemGuncelle(i, "aciklama", e.target.value)} placeholder="Açıklama" style={inputStyle} />
            <input value={k.tutar} onChange={(e) => kalemGuncelle(i, "tutar", e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="₺" style={{ ...inputStyle, fontFamily: FONT_MONO, textAlign: "right" }} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
        <Btn small variant="ghost" onClick={() => setKalemler([...kalemler, { ad: "", aciklama: "", tutar: "" }])}>+ Kalem ekle</Btn>
        <div style={{ fontSize: 14, color: THEME.textLight, fontFamily: FONT_MONO }}>
          Toplam: <b style={{ color: THEME.cyan }}>{toplam.toLocaleString("tr-TR")} ₺</b>
        </div>
      </div>
      <textarea value={not} onChange={(e) => setNot(e.target.value)} rows={2} placeholder="Yazara not (opsiyonel) — ne bekleyebileceğini dürüstçe yaz"
        style={{ ...inputStyle, width: "100%", marginTop: 8, resize: "vertical" }} />

      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <Btn small disabled={calisiyor || toplam <= 0} onClick={gonder}>Teklifi Yazara Gönder</Btn>
        {teklif.durum === "onaylandi" && <Btn small variant="ghost" onClick={() => durumDegistir("yurutuluyor")}>Yürütmeye Başla</Btn>}
        {teklif.durum === "yurutuluyor" && <Btn small variant="ghost" onClick={() => durumDegistir("tamamlandi")}>Tamamlandı + Rapor</Btn>}
        <Btn small variant="ghost" onClick={() => durumDegistir("iptal")}>İptal</Btn>
      </div>

      {teklif.durum === "yurutuluyor" && (
        <textarea value={rapor} onChange={(e) => setRapor(e.target.value)} rows={3}
          placeholder="Sonuç raporu — kaç kişiye ulaştı, kaç tıklama, satışa etkisi. Dürüst yaz."
          style={{ ...inputStyle, width: "100%", marginTop: 8, resize: "vertical" }} />
      )}
      {sonuc && <div style={{ fontSize: 12, color: sonuc.indexOf("iletildi") > -1 || sonuc.indexOf("güncellendi") > -1 ? THEME.success : THEME.danger, marginTop: 8 }}>{sonuc}</div>}
    </div>
  );
}

// ============ Eşleşme Teşhisi — hangi kitap hangi siteden çekilemiyor ============
const ESLESME_PLATFORMLARI = [
  { key: "mst", label: "MST" }, { key: "trendyol", label: "Trendyol" }, { key: "n11", label: "N11" },
  { key: "hepsiburada", label: "Hepsiburada" }, { key: "pazarama", label: "Pazarama" }, { key: "idefix", label: "İdefix" },
];
const DURUM_GORUNUM = {
  eslesti:         { simge: "✓", renk: THEME.success, aciklama: "Platformda bulundu, stok çekiliyor" },
  eslesmedi:       { simge: "✕", renk: THEME.danger,  aciklama: "Platform veri verdi ama kitap orada yok — ürün listelenmemiş ya da satıcı stok kodu farklı" },
  isbn_yok:        { simge: "?", renk: THEME.warn,    aciklama: "Kitapta ISBN girilmemiş — hiçbir platformda aranamıyor" },
  platform_sessiz: { simge: "–", renk: THEME.textFaint, aciklama: "Platform hiç ürün döndürmedi (API arızası/yetki) — kitapla ilgisi yok" },
};

function EslesmeTeshisi({ authFetch, onSelectAuthor }) {
  const [veri, setVeri] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState("");
  const [sadeceSorunlu, setSadeceSorunlu] = useState(true);

  const calistir = async () => {
    setYukleniyor(true); setHata(""); setVeri(null);
    try {
      const r = await authFetch("/api/admin/eslesme-detay");
      const d = await r.json();
      if (d.ok) setVeri(d); else setHata(d.error || "Teşhis çalıştırılamadı.");
    } catch { setHata("Sunucuya bağlanılamadı."); }
    finally { setYukleniyor(false); }
  };

  const kitaplar = !veri ? [] : (sadeceSorunlu ? veri.kitaplar.filter((k) => k.eksikSayisi > 0) : veri.kitaplar);

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 6 }}>Eşleşme Teşhisi</h2>
      <div style={{ color: THEME.textMuted, fontSize: 13, marginBottom: 14, lineHeight: 1.55 }}>
        Hangi kitabın stok bilgisi hangi siteden alınamıyor ve <b>neden</b>. Bu ekran hiçbir kaydı değiştirmez —
        canlı veriyi çekip karşılaştırır. Çalışması 20-40 saniye sürebilir.
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 16 }}>
        <Btn onClick={calistir} disabled={yukleniyor}>{yukleniyor ? "Kontrol ediliyor..." : "Teşhisi Çalıştır"}</Btn>
        {veri && (
          <label style={{ fontSize: 12.5, color: THEME.textMuted, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
            <input type="checkbox" checked={sadeceSorunlu} onChange={(e) => setSadeceSorunlu(e.target.checked)} />
            Sadece eksiği olanlar
          </label>
        )}
      </div>
      {hata && <div style={{ color: THEME.danger, fontSize: 13, marginBottom: 14 }}>{hata}</div>}

      {veri && (
        <>
          {veri.sessizPlatformlar.length > 0 && (
            <div style={{ background: THEME.dangerBg, border: `1px solid rgba(255,107,107,.3)`, borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 12.5, color: THEME.danger, lineHeight: 1.55 }}>
              ⚠️ Şu platformlar hiç ürün döndürmedi: <b>{veri.sessizPlatformlar.join(", ")}</b>.
              Bu bir eşleşme sorunu değil, platform/API sorunudur — o sütunlardaki "–" işaretleri kitapla ilgili değil.
              {Object.entries(veri.platformHatalari).filter(([, h]) => h).map(([p, h]) => (
                <div key={p} style={{ marginTop: 4, fontSize: 11.5 }}>{p}: {h}</div>
              ))}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 8, marginBottom: 16 }}>
            {ESLESME_PLATFORMLARI.map((p) => {
              const o = veri.ozet[p.key] || {};
              return (
                <div key={p.key} style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 12px" }}>
                  <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 4 }}>{p.label}</div>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 16, fontWeight: 700, color: o.eslesti ? THEME.success : THEME.danger }}>
                    {o.eslesti || 0}<span style={{ fontSize: 11, color: THEME.textFaint }}>/{veri.toplamKitap}</span>
                  </div>
                  <div style={{ fontSize: 10, color: THEME.textFaint, marginTop: 2 }}>{o.cekilenUrun || 0} ürün çekildi</div>
                </div>
              );
            })}
          </div>

          <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 8 }}>
            {kitaplar.length} kitap gösteriliyor · {veri.isbnsizKitap} kitapta ISBN yok
          </div>

          <div style={{ overflowX: "auto", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: THEME.panelBgAlt }}>
                  <th style={{ textAlign: "left", padding: "9px 12px", color: THEME.textMuted, fontWeight: 600 }}>Kitap</th>
                  <th style={{ textAlign: "left", padding: "9px 12px", color: THEME.textMuted, fontWeight: 600 }}>Yazar</th>
                  <th style={{ textAlign: "left", padding: "9px 12px", color: THEME.textMuted, fontWeight: 600 }}>ISBN</th>
                  {ESLESME_PLATFORMLARI.map((p) => (
                    <th key={p.key} style={{ textAlign: "center", padding: "9px 6px", color: THEME.textMuted, fontWeight: 600, fontSize: 11 }}>{p.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {kitaplar.map((k) => (
                  <tr key={k.bookId} style={{ borderTop: `1px solid ${THEME.border}` }}>
                    <td style={{ padding: "8px 12px", color: THEME.textLight }}>{k.title}</td>
                    <td style={{ padding: "8px 12px", color: THEME.cyan, cursor: "pointer" }} onClick={() => onSelectAuthor(k.authorId)}>{k.yazar}</td>
                    <td style={{ padding: "8px 12px", fontFamily: FONT_MONO, color: k.isbn ? THEME.textMuted : THEME.warn }}>{k.isbn || "yok"}</td>
                    {ESLESME_PLATFORMLARI.map((p) => {
                      const d = DURUM_GORUNUM[k.durum[p.key]] || DURUM_GORUNUM.platform_sessiz;
                      return (
                        <td key={p.key} title={d.aciklama} style={{ textAlign: "center", padding: "8px 6px", color: d.renk, fontWeight: 700, cursor: "help" }}>{d.simge}</td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 12, fontSize: 11.5, color: THEME.textMuted, lineHeight: 1.7 }}>
            {Object.entries(DURUM_GORUNUM).map(([k, d]) => (
              <div key={k}><span style={{ color: d.renk, fontWeight: 700 }}>{d.simge}</span> {d.aciklama}</div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ============ Toplu ISBN yükleme ============
// ============ Mağaza Siparişleri ============
function ServiceOrdersView({ orders, loading, onUpdateStatus }) {
  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 18 }}>Mağaza Siparişleri</h2>
      {loading && orders.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}
      {!loading && orders.length === 0 && (
        <div style={{ color: THEME.textMuted, fontSize: 13, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 20 }}>
          Henüz sipariş yok.
        </div>
      )}
      {orders.map((o) => (
        <div key={o.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 18px", marginBottom: 10 }}>
          <div>
            <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{o.author_name} <span style={{ color: THEME.textMuted, fontWeight: 400 }}>— {o.title}</span></div>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 2 }}>
              {o.bookTitle && <>{o.bookTitle} · </>}{o.detail && <>{o.detail} · </>}{o.price != null ? <span style={{ color: THEME.cyan, fontFamily: FONT_MONO }}>{Number(o.price).toLocaleString("tr-TR")}₺</span> : "Ücretsiz başvuru"}
            </div>
            <div style={{ color: THEME.textFaint, fontSize: 10.5, marginTop: 4 }}>{new Date(o.createdAt).toLocaleDateString("tr-TR")}</div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <Badge fg={o.status === "Tamamlandı" ? THEME.success : o.status === "İptal edildi" ? THEME.danger : THEME.warn} bg={o.status === "Tamamlandı" ? "rgba(93,214,163,.1)" : o.status === "İptal edildi" ? "rgba(255,107,107,.1)" : THEME.warnBg}>{o.status}</Badge>
            {o.status !== "Tamamlandı" && <Btn small variant="success" onClick={() => onUpdateStatus(o.id, "Tamamlandı")}>Tamamla</Btn>}
            {o.status !== "İptal edildi" && <Btn small variant="danger" onClick={() => onUpdateStatus(o.id, "İptal edildi")}>İptal Et</Btn>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ============ Reklam Talepleri / Kampanyalar ============
function AdRequestsView({ requests, loading, onUpdateStatus }) {
  const talepler = requests.filter((r) => r.kind === "request");
  const kampanyalar = requests.filter((r) => r.kind === "campaign");
  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 8 }}>Reklam Talepleri</h2>
      {loading && requests.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}

      <div style={{ fontSize: 11, letterSpacing: "0.05em", color: THEME.textMuted, margin: "16px 0 10px" }}>YÖNETİLEN TALEPLER (STANDART/PROFESYONEL)</div>
      {talepler.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Bekleyen talep yok.</div>}
      {talepler.map((r) => (
        <div key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 18px", marginBottom: 10 }}>
          <div>
            <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{r.author_name}</div>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 2 }}>{r.bookTitle} · Bütçe <span style={{ color: THEME.cyan, fontFamily: FONT_MONO }}>{Number(r.budget).toLocaleString("tr-TR")}₺</span></div>
            {r.note && <div style={{ color: THEME.textFaint, fontSize: 12, marginTop: 4, fontStyle: "italic" }}>"{r.note}"</div>}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <Badge fg={r.status === "açık" ? THEME.warn : THEME.success} bg={r.status === "açık" ? THEME.warnBg : "rgba(93,214,163,.1)"}>{r.status === "açık" ? "Bekliyor" : r.status}</Badge>
            {r.status === "açık" && <>
              <Btn small variant="success" onClick={() => onUpdateStatus(r.id, "Onaylandı")}>Onayla</Btn>
              <Btn small variant="danger" onClick={() => onUpdateStatus(r.id, "Reddedildi")}>Reddet</Btn>
            </>}
          </div>
        </div>
      ))}

      <div style={{ fontSize: 11, letterSpacing: "0.05em", color: THEME.textMuted, margin: "22px 0 10px" }}>SELF-SERVE KAMPANYALAR (VIP)</div>
      {kampanyalar.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Aktif kampanya yok.</div>}
      {kampanyalar.map((c) => (
        <div key={c.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 18px", marginBottom: 10 }}>
          <div>
            <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{c.author_name}</div>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 2 }}>{c.bookTitle} · {c.platform} · <span style={{ color: THEME.cyan, fontFamily: FONT_MONO }}>{Number(c.budget).toLocaleString("tr-TR")}₺</span> · {c.duration} gün</div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <Badge fg={c.status === "Aktif" ? THEME.success : THEME.textMuted} bg={c.status === "Aktif" ? "rgba(93,214,163,.1)" : THEME.panelBgAlt}>{c.status}</Badge>
            {c.status === "Aktif" && <Btn small variant="ghost" onClick={() => onUpdateStatus(c.id, "Bitti")}>Bitir</Btn>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ============ Çeviri Talepleri ============
function TranslationRequestsView({ requests, loading, onUpdateStatus }) {
  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 18 }}>Çeviri Talepleri</h2>
      {loading && requests.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}
      {!loading && requests.length === 0 && (
        <div style={{ color: THEME.textMuted, fontSize: 13, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 20 }}>
          Henüz çeviri talebi yok.
        </div>
      )}
      {requests.map((r) => (
        <div key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 18px", marginBottom: 10 }}>
          <div>
            <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{r.author_name}</div>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 2 }}>{r.bookTitle} → {r.language}</div>
            <div style={{ color: THEME.textFaint, fontSize: 10.5, marginTop: 4 }}>{new Date(r.createdAt).toLocaleDateString("tr-TR")}</div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <Badge fg={r.status === "devam" ? THEME.warn : THEME.success} bg={r.status === "devam" ? THEME.warnBg : "rgba(93,214,163,.1)"}>{r.status === "devam" ? "Devam ediyor" : "Tamamlandı"}</Badge>
            {r.status === "devam" && <Btn small variant="success" onClick={() => onUpdateStatus(r.id, "tamamlandi")}>Tamamlandı İşaretle</Btn>}
          </div>
        </div>
      ))}
    </div>
  );
}


// ============ Destek / Şikayet Talepleri (AI'dan gelen) ============
// DÜZELTİLDİ (19 Ağu 2026): backend talebe YANIT yazmayı destekliyordu
// (PATCH .../status → { status, yanit }) ve yazar paneli o yanıtı gösteriyordu,
// ama yöneticinin yanıtı YAZACAĞI yer yoktu. Tek yapılabilen "Çözüldü
// İşaretle"ydi: yazar hiçbir açıklama görmeden talebinin kapandığını
// görüyordu. Artık yanıt yazılıyor, yazılmış yanıt da kartta duruyor.
// Yanıt kutusu AYRI bir modül düzeyi bileşen: her talebin metni kendi
// içinde durur. Tek bir ortak sözlükte tutulunca bir talebe yazarken liste
// yenilenirse (10 sn'de bir) yazılan metin başka karta kayabiliyordu.
function DestekYanitKutusu({ talep, onGonder }) {
  const [metin, setMetin] = useState("");
  const dolu = metin.trim().length > 0;
  return (
    <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
      <textarea
        value={metin}
        onChange={(e) => setMetin(e.target.value)}
        placeholder="Yazara gönderilecek yanıt — talebi yanıtsız kapatmak yazarın tek geri dönüşünü kesiyor."
        rows={3}
        style={{ width: "100%", background: THEME.panelBgAlt, color: THEME.textLight, fontSize: 12.5,
          border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "8px 10px",
          fontFamily: "inherit", resize: "vertical" }} />
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <Btn small variant="success" onClick={() => { onGonder(talep.id, "cozuldu", metin.trim()); setMetin(""); }}>
          {dolu ? "Yanıtla ve Çözüldü İşaretle" : "Yanıtsız Çözüldü İşaretle"}
        </Btn>
        {!dolu && (
          <span style={{ fontSize: 11, color: THEME.textFaint }}>
            Yanıt yazmadan kapatırsan yazar yalnız "çözüldü" görür, sebebini göremez.
          </span>
        )}
      </div>
    </div>
  );
}

function DestekTalepleriView({ requests, loading, onUpdateStatus }) {
  const KAT = { sikayet: "Şikayet", destek: "Destek" };
  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 18 }}>Destek & Şikayet Talepleri</h2>
      {loading && requests.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}
      {!loading && requests.length === 0 && (
        <div style={{ color: THEME.textMuted, fontSize: 13, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 20 }}>
          Henüz destek talebi yok.
        </div>
      )}
      {requests.map((r) => (
        <div key={r.id} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "14px 18px", marginBottom: 10, gap: 14 }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{r.author_name}</div>
              <Badge fg={r.kategori === "sikayet" ? THEME.warn : THEME.cyan} bg={r.kategori === "sikayet" ? THEME.warnBg : "rgba(27,95,168,0.08)"}>{KAT[r.kategori] || r.kategori}</Badge>
            </div>
            {r.konu && <div style={{ color: THEME.textLight, fontSize: 13, marginTop: 4, fontWeight: 600 }}>{r.konu}</div>}
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 4, lineHeight: 1.5 }}>{r.mesaj}</div>
            <div style={{ color: THEME.textFaint, fontSize: 10.5, marginTop: 6 }}>{r.created_at ? new Date(r.created_at).toLocaleDateString("tr-TR") : ""}</div>

            {r.yanit && (
              <div style={{ marginTop: 10, padding: "8px 10px", borderRadius: 6, background: "rgba(93,214,163,.07)",
                border: `1px solid ${THEME.success}`, fontSize: 12.5, color: THEME.textLight, lineHeight: 1.55 }}>
                <b style={{ fontSize: 11, color: THEME.success }}>Yazara gönderilen yanıt</b>
                <div style={{ marginTop: 3 }}>{r.yanit}</div>
              </div>
            )}

            {r.status === "bekliyor" && <DestekYanitKutusu talep={r} onGonder={onUpdateStatus} />}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            <Badge fg={r.status === "bekliyor" ? THEME.warn : THEME.success} bg={r.status === "bekliyor" ? THEME.warnBg : "rgba(93,214,163,.1)"}>{r.status === "bekliyor" ? "Bekliyor" : "Çözüldü"}</Badge>

          </div>
        </div>
      ))}
    </div>
  );
}


// ============ Duyurular ============
// ============ OYUN YÖNETİMİ: kanıt onayı + görev/ödül + teslim ============
function OyunView({ authFetch, authors }) {
  const [altTab, setAltTab] = useState("kanit"); // kanit | gorevler | oduller | teslim
  return (
    <div>
      <div style={{ fontSize: 18, fontWeight: 700, color: THEME.textLight, marginBottom: 4 }}>Görev & Ödül Yönetimi</div>
      <div style={{ fontSize: 12.5, color: THEME.textMuted, marginBottom: 16 }}>Kazan-kazandır sistemi: kanıt onayları, görev/ödül tanımları ve ödül teslimleri.</div>
      <div style={{ display: "flex", gap: 8, marginBottom: 18, flexWrap: "wrap" }}>
        {[["kanit", "Kanıt Onayları"], ["hizmet", "Kariyer Hizmetleri"], ["gorevler", "Görevler"], ["oduller", "Ödül Kataloğu"], ["teslim", "Ödül Teslim"], ["topluluk", "Topluluk Hedefi"], ["manuel", "Manuel Müdahale"]].map(([k, l]) => (
          <button key={k} onClick={() => setAltTab(k)} style={{ padding: "8px 14px", fontSize: 12.5, fontWeight: 600, borderRadius: 8, cursor: "pointer",
            border: `1px solid ${altTab === k ? THEME.cyan : THEME.border}`, background: altTab === k ? THEME.cyan : "transparent", color: altTab === k ? "#03040A" : THEME.textMuted }}>{l}</button>
        ))}
      </div>
      {altTab === "kanit" && <KanitOnaylari authFetch={authFetch} />}
      {altTab === "hizmet" && <KariyerHizmetleri authFetch={authFetch} />}
      {altTab === "gorevler" && <GorevYonetimi authFetch={authFetch} />}
      {altTab === "oduller" && <OdulYonetimi authFetch={authFetch} />}
      {altTab === "teslim" && <OdulTeslim authFetch={authFetch} />}
      {altTab === "topluluk" && <ToplulukHedefYonetimi authFetch={authFetch} />}
      {altTab === "manuel" && <ManuelMudahale authFetch={authFetch} authors={authors} />}
    </div>
  );
}

function KanitOnaylari({ authFetch }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);
  const load = () => { setLoading(true); authFetch("/api/admin/oyun/kanit-bekleyenler").then((r) => r.json()).then((d) => setList(d.bekleyenler || [])).catch(() => {}).finally(() => setLoading(false)); };
  useEffect(() => { load(); }, []);
  const karar = async (yazarGorevId, onay) => {
    const res = await authFetch("/api/admin/oyun/kanit-onayla", { method: "POST", body: JSON.stringify({ yazarGorevId, onay }) });
    const d = await res.json();
    setMsg({ ok: res.ok, text: d.mesaj || d.error });
    load();
  };
  if (loading) return <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor…</div>;
  return (
    <div>
      {msg && <div style={{ fontSize: 12.5, color: msg.ok ? THEME.success : THEME.danger, marginBottom: 12 }}>{msg.text}</div>}
      {!list.length ? <div style={{ color: THEME.textMuted, fontSize: 13 }}>Onay bekleyen kanıt yok.</div> :
        list.map((k) => (
          <div key={k.id} style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 16, marginBottom: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: THEME.textLight }}>{k.gorev}</div>
                <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>Yazar: {k.yazar}</div>
                <div style={{ display: "flex", gap: 10, fontSize: 11.5, marginTop: 6 }}>
                  {k.xp_odul > 0 && <span style={{ color: THEME.cyan }}>+{k.xp_odul} XP</span>}
                  {k.kredi_odul > 0 && <span style={{ color: THEME.warn }}>+{Number(k.kredi_odul)}₺</span>}
                  {k.odul_aciklama && <span style={{ color: THEME.success }}>🎁 {k.odul_aciklama}</span>}
                </div>
                {k.kanit_url && <a href={k.kanit_url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: THEME.cyan, display: "inline-block", marginTop: 8, wordBreak: "break-all" }}>🔗 Kanıtı Gör: {k.kanit_url}</a>}
                {k.kanit_not && <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 4 }}>Not: {k.kanit_not}</div>}
              </div>
              <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                <Btn small variant="success" onClick={() => karar(k.id, true)}>Onayla</Btn>
                <Btn small variant="danger" onClick={() => karar(k.id, false)}>Reddet</Btn>
              </div>
            </div>
          </div>
        ))}
    </div>
  );
}

function KariyerHizmetleri({ authFetch }) {
  const [gorevler, setGorevler] = useState([]);
  const [yazarlar, setYazarlar] = useState([]);
  const [verilenler, setVerilenler] = useState([]);
  const [secYazar, setSecYazar] = useState("");
  const [secGorev, setSecGorev] = useState("");
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(true);
  const inp = { padding: "8px 10px", fontSize: 12.5, borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight };

  const load = () => {
    setLoading(true);
    authFetch("/api/admin/oyun/hizmet-gorevleri").then((r) => r.json()).then((d) => {
      setGorevler(d.gorevler || []); setYazarlar(d.yazarlar || []); setVerilenler(d.verilenler || []);
    }).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const ver = async () => {
    if (!secYazar || !secGorev) return;
    const res = await authFetch("/api/admin/oyun/hizmet-ver", { method: "POST", body: JSON.stringify({ authorId: secYazar, gorevId: secGorev }) });
    const d = await res.json();
    setMsg({ ok: res.ok, text: d.mesaj || d.error });
    if (res.ok) { setSecGorev(""); load(); }
  };

  if (loading) return <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor…</div>;

  return (
    <div>
      <div style={{ background: "rgba(45,106,79,.06)", border: `1px solid ${THEME.cyan}`, borderRadius: 10, padding: 14, marginBottom: 16, fontSize: 12.5, color: THEME.textLight, lineHeight: 1.6 }}>
        <b style={{ color: THEME.cyan }}>🎓 Kariyer & gelişim hizmetleri</b> — Yazarlık atölyesi, editör raporu, mentorluk, çeviri gibi hizmetleri bir yazara verdiğinde burada "verildi" işaretle. Görev otomatik tamamlanır, ödül tanımlanır. Doğrulama yazar beyanına değil, senin bu kaydına dayanır (suistimal edilemez).
      </div>

      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 16, marginBottom: 18 }}>
        <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12 }}>HİZMET VER</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 10, alignItems: "end" }}>
          <div>
            <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 4 }}>Yazar</div>
            <select style={{ ...inp, width: "100%" }} value={secYazar} onChange={(e) => setSecYazar(e.target.value)}>
              <option value="">— seç —</option>
              {yazarlar.map((y) => <option key={y.id} value={y.id}>{y.name} ({y.plan})</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 4 }}>Hizmet</div>
            <select style={{ ...inp, width: "100%" }} value={secGorev} onChange={(e) => setSecGorev(e.target.value)}>
              <option value="">— seç —</option>
              {gorevler.map((g) => <option key={g.id} value={g.id}>{g.baslik}</option>)}
            </select>
          </div>
          <Btn onClick={ver} disabled={!secYazar || !secGorev}>Verildi İşaretle</Btn>
        </div>
        {msg && <div style={{ fontSize: 12, color: msg.ok ? THEME.success : THEME.danger, marginTop: 10 }}>{msg.text}</div>}
      </div>

      <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 10 }}>SON VERİLEN HİZMETLER ({verilenler.length})</div>
      {!verilenler.length ? <div style={{ fontSize: 12.5, color: THEME.textFaint }}>Henüz hizmet verilmedi.</div> :
        verilenler.slice(0, 30).map((v, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 14px", marginBottom: 6 }}>
            <div style={{ fontSize: 13, color: THEME.textLight }}>{v.gorev} <span style={{ color: THEME.textMuted }}>→ {v.yazar}</span></div>
            <div style={{ fontSize: 11, color: THEME.textFaint }}>{v.tamamlanma_tarihi ? new Date(v.tamamlanma_tarihi).toLocaleDateString("tr-TR") : ""}</div>
          </div>
        ))}
    </div>
  );
}

function GorevYonetimi({ authFetch }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ baslik: "", aciklama: "", tip: "otomatik", periyot: "tek_sefer", hedefTur: "satis", hedefDeger: 1, xpOdul: 0, krediOdul: 0, odulAciklama: "", minSeviye: 1, kademe: "kucuk" });
  const [msg, setMsg] = useState(null);
  const load = () => authFetch("/api/admin/oyun/gorevler").then((r) => r.json()).then((d) => setList(d.gorevler || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  const ekle = async () => {
    if (!form.baslik.trim()) return;
    const res = await authFetch("/api/admin/oyun/gorevler", { method: "POST", body: JSON.stringify(form) });
    const d = await res.json();
    setMsg({ ok: res.ok, text: res.ok ? "Görev eklendi." : (d.error || "Hata") });
    if (res.ok) { setForm({ ...form, baslik: "", aciklama: "", odulAciklama: "" }); load(); }
  };
  const sil = async (id) => { await authFetch(`/api/admin/oyun/gorevler/${id}`, { method: "DELETE" }); load(); };
  const inp = { width: "100%", padding: "8px 10px", fontSize: 12.5, borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, boxSizing: "border-box" };
  return (
    <div>
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 10, padding: 16, marginBottom: 18 }}>
        <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12 }}>YENİ GÖREV</div>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
          <input style={inp} placeholder="Görev başlığı" value={form.baslik} onChange={(e) => setForm({ ...form, baslik: e.target.value })} />
          <select style={inp} value={form.tip} onChange={(e) => setForm({ ...form, tip: e.target.value })}>
            <option value="otomatik">Otomatik (sistem sayar)</option>
            <option value="sistem">Sistem (uygulama içi)</option>
            <option value="hizmet">Hizmet (MST verir — kariyer desteği)</option>
            <option value="kanit">Kanıt (admin onaylar)</option>
          </select>
          <select style={inp} value={form.periyot} onChange={(e) => setForm({ ...form, periyot: e.target.value })}>
            <option value="tek_sefer">Tek Sefer</option><option value="gunluk">Günlük</option><option value="haftalik">Haftalık</option><option value="aylik">Aylık</option><option value="sezonluk">Sezonluk</option>
          </select>
        </div>
        <input style={{ ...inp, marginBottom: 10 }} placeholder="Açıklama" value={form.aciklama} onChange={(e) => setForm({ ...form, aciklama: e.target.value })} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
          <select style={inp} value={form.hedefTur} onChange={(e) => setForm({ ...form, hedefTur: e.target.value })}>
            <optgroup label="Satış">
              <option value="satis">Toplam Satış</option><option value="kitap_satis">Tek Kitap Satışı</option>
            </optgroup>
            <optgroup label="Katalog & Kanal">
              <option value="kitap_ekle">Kitap Sayısı</option><option value="kanal_sayisi">Kanal Sayısı</option><option value="kitap_tamlik">Eksiksiz Kitap</option>
            </optgroup>
            <optgroup label="Kazanç & Sadakat">
              <option value="toplam_telif">Toplam Telif</option><option value="referans">Referans</option><option value="giris_serisi">Giriş Serisi</option><option value="uyelik_gun">Üyelik Günü</option>
            </optgroup>
            <optgroup label="MST Hizmet (kariyer)">
              <option value="hizmet_atolye">Atölye</option><option value="hizmet_editor_rapor">Editör Raporu</option><option value="hizmet_ceviri">Çeviri</option><option value="hizmet_websitesi">Web Sitesi</option><option value="hizmet_odul">Ödül/Liste</option>
            </optgroup>
            <option value="ozel">Özel</option>
          </select>
          <input style={inp} type="number" placeholder="Hedef" value={form.hedefDeger} onChange={(e) => setForm({ ...form, hedefDeger: Number(e.target.value) })} />
          <input style={inp} type="number" placeholder="XP" value={form.xpOdul} onChange={(e) => setForm({ ...form, xpOdul: Number(e.target.value) })} />
          <input style={inp} type="number" placeholder="Kredi ₺" value={form.krediOdul} onChange={(e) => setForm({ ...form, krediOdul: Number(e.target.value) })} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 10, marginBottom: 12 }}>
          <input style={inp} placeholder="Somut ödül (örn: kendi kitabından 1 adet)" value={form.odulAciklama} onChange={(e) => setForm({ ...form, odulAciklama: e.target.value })} />
          <select style={inp} value={form.kademe} onChange={(e) => setForm({ ...form, kademe: e.target.value })}>
            <option value="kucuk">Küçük</option><option value="orta">Orta</option><option value="buyuk">Büyük</option><option value="efsane">Efsane</option>
          </select>
          <input style={inp} type="number" placeholder="Min seviye" value={form.minSeviye} onChange={(e) => setForm({ ...form, minSeviye: Number(e.target.value) })} />
        </div>
        {msg && <div style={{ fontSize: 12, color: msg.ok ? THEME.success : THEME.danger, marginBottom: 8 }}>{msg.text}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn onClick={ekle}>Görev Ekle</Btn></div>
      </div>
      <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 10 }}>MEVCUT GÖREVLER ({list.length})</div>
      {list.map((g) => (
        <div key={g.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 14px", marginBottom: 6 }}>
          <div>
            <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{g.baslik} <span style={{ fontSize: 10, color: THEME.textFaint }}>({g.tip} · {g.periyot})</span></div>
            <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>Hedef: {g.hedef_deger} {g.hedef_tur} · +{g.xp_odul}XP +{Number(g.kredi_odul)}₺{g.odul_aciklama ? ` · 🎁 ${g.odul_aciklama}` : ""}</div>
          </div>
          <Btn small variant="danger" onClick={() => sil(g.id)}>Sil</Btn>
        </div>
      ))}
    </div>
  );
}

function OdulYonetimi({ authFetch }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ baslik: "", aciklama: "", kategori: "reklam", edinme: "dukkan", krediFiyat: 0, minSeviye: 1, kademe: "kucuk", gorsel: "🎁" });
  const load = () => authFetch("/api/admin/oyun/oduller").then((r) => r.json()).then((d) => setList(d.oduller || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  const ekle = async () => { if (!form.baslik.trim()) return; const res = await authFetch("/api/admin/oyun/oduller", { method: "POST", body: JSON.stringify(form) }); if (res.ok) { setForm({ ...form, baslik: "", aciklama: "" }); load(); } };
  const sil = async (id) => { await authFetch(`/api/admin/oyun/oduller/${id}`, { method: "DELETE" }); load(); };
  const inp = { width: "100%", padding: "8px 10px", fontSize: 12.5, borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, boxSizing: "border-box" };
  return (
    <div>
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 10, padding: 16, marginBottom: 18 }}>
        <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12 }}>YENİ ÖDÜL (DÜKKAN)</div>
        <div style={{ display: "grid", gridTemplateColumns: "3fr 1fr", gap: 10, marginBottom: 10 }}>
          <input style={inp} placeholder="Ödül başlığı" value={form.baslik} onChange={(e) => setForm({ ...form, baslik: e.target.value })} />
          <input style={inp} placeholder="Emoji" value={form.gorsel} onChange={(e) => setForm({ ...form, gorsel: e.target.value })} />
        </div>
        <input style={{ ...inp, marginBottom: 10 }} placeholder="Açıklama" value={form.aciklama} onChange={(e) => setForm({ ...form, aciklama: e.target.value })} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10, marginBottom: 12 }}>
          <input style={inp} type="number" placeholder="Kredi ₺" value={form.krediFiyat} onChange={(e) => setForm({ ...form, krediFiyat: Number(e.target.value) })} />
          <input style={inp} type="number" placeholder="Min seviye" value={form.minSeviye} onChange={(e) => setForm({ ...form, minSeviye: Number(e.target.value) })} />
          <select style={inp} value={form.kademe} onChange={(e) => setForm({ ...form, kademe: e.target.value })}>
            <option value="kucuk">Küçük</option><option value="orta">Orta</option><option value="buyuk">Büyük</option><option value="efsane">Efsane</option>
          </select>
          <select style={inp} value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value })}>
            <option value="reklam">Reklam</option><option value="ai_kredi">AI Kredi</option><option value="tasarim">Tasarım</option><option value="video">Video</option><option value="podcast">Podcast</option><option value="kendi_kitap">Kendi Kitabı</option><option value="baska_kitap">Başka Kitap</option><option value="ceviri_yayin">Çeviri+Yayın</option><option value="pr">PR</option>
          </select>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn onClick={ekle}>Ödül Ekle</Btn></div>
      </div>
      <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 10 }}>MEVCUT ÖDÜLLER ({list.length})</div>
      {list.map((o) => (
        <div key={o.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 14px", marginBottom: 6 }}>
          <div style={{ fontSize: 13, color: THEME.textLight }}>{o.gorsel} {o.baslik} <span style={{ fontSize: 11, color: THEME.warn, fontFamily: FONT_MONO }}>{Number(o.kredi_fiyat)}₺</span> <span style={{ fontSize: 10, color: THEME.textFaint }}>(sv{o.min_seviye})</span></div>
          <Btn small variant="danger" onClick={() => sil(o.id)}>Sil</Btn>
        </div>
      ))}
    </div>
  );
}

function OdulTeslim({ authFetch }) {
  const [list, setList] = useState([]);
  const load = () => authFetch("/api/admin/oyun/odul-talepleri").then((r) => r.json()).then((d) => setList(d.talepler || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  const teslim = async (odulId) => { await authFetch("/api/admin/oyun/odul-teslim", { method: "POST", body: JSON.stringify({ odulId }) }); load(); };
  if (!list.length) return <div style={{ color: THEME.textMuted, fontSize: 13 }}>Teslim bekleyen ödül yok.</div>;
  return (
    <div>
      <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 10 }}>Yazarların kazandığı/aldığı, teslim edilecek ödüller.</div>
      {list.map((t) => (
        <div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "12px 14px", marginBottom: 8 }}>
          <div>
            <div style={{ fontSize: 13.5, color: THEME.textLight, fontWeight: 600 }}>{t.odul_baslik}</div>
            <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>Yazar: {t.yazar} · {new Date(t.created_at).toLocaleDateString("tr-TR")} · {t.durum}</div>
          </div>
          <Btn small variant="success" onClick={() => teslim(t.id)}>Teslim Edildi</Btn>
        </div>
      ))}
    </div>
  );
}

function ManuelMudahale({ authFetch, authors }) {
  const [authorId, setAuthorId] = useState("");
  const [durum, setDurum] = useState(null);
  const [xp, setXp] = useState("");
  const [kredi, setKredi] = useState("");
  const [odul, setOdul] = useState("");
  const [msg, setMsg] = useState(null);
  const inp = { width: "100%", padding: "8px 10px", fontSize: 12.5, borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, boxSizing: "border-box" };

  const durumCek = async (id) => {
    setAuthorId(id); setDurum(null); setMsg(null);
    if (!id) return;
    const res = await authFetch(`/api/admin/oyun/yazar-durum/${id}`);
    const d = await res.json();
    if (res.ok) setDurum(d.yazar);
  };
  const dondurToggle = async () => {
    const yeni = !durum.oyun_dondur;
    const res = await authFetch("/api/admin/oyun/dondur", { method: "POST", body: JSON.stringify({ authorId, dondur: yeni }) });
    const d = await res.json();
    setMsg({ ok: res.ok, text: d.mesaj || d.error });
    durumCek(authorId);
  };
  const manuelVer = async () => {
    const res = await authFetch("/api/admin/oyun/manuel-ver", {
      method: "POST", body: JSON.stringify({ authorId, xp: xp ? Number(xp) : 0, kredi: kredi ? Number(kredi) : 0, odulBaslik: odul || null }),
    });
    const d = await res.json();
    setMsg({ ok: res.ok, text: d.mesaj || d.error });
    if (res.ok) { setXp(""); setKredi(""); setOdul(""); durumCek(authorId); }
  };

  return (
    <div>
      <div style={{ background: "rgba(255,138,61,.08)", border: `1px solid rgba(255,138,61,.3)`, borderRadius: 10, padding: 14, marginBottom: 16, fontSize: 12.5, color: THEME.textLight, lineHeight: 1.6 }}>
        <b style={{ color: THEME.warn }}>⚠ Manuel müdahale</b> — Geçmişte toplu/ucuz basım yapılmış yazarlarda sistemin otomatik ödül vermesini engelleyebilir, elle XP/kredi/ödül verebilirsin. Otomatik ödüller donduğunda sistem o yazara hiçbir otomatik ödül vermez; sadece buradan elle verirsin.
      </div>
      <Field label="YAZAR SEÇ">
        <select style={inp} value={authorId} onChange={(e) => durumCek(e.target.value)}>
          <option value="">— Yazar seçin —</option>
          {(authors || []).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.plan})</option>)}
        </select>
      </Field>

      {durum && (
        <div style={{ marginTop: 16 }}>
          <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 16, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: THEME.textLight }}>{durum.name}</div>
                <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>Plan: {durum.plan} · Seviye {durum.seviye} · {durum.xp} XP</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 4 }}>Otomatik ödüller</div>
                <button onClick={dondurToggle} style={{ fontSize: 12, fontWeight: 600, borderRadius: 6, padding: "6px 14px", cursor: "pointer", border: "none",
                  background: durum.oyun_dondur ? THEME.danger : THEME.success, color: "#FFFFFF" }}>
                  {durum.oyun_dondur ? "🔒 DONDURULDU (aç)" : "✓ AÇIK (dondur)"}
                </button>
              </div>
            </div>
            {durum.oyun_dondur && <div style={{ fontSize: 11.5, color: THEME.warn }}>Bu yazara sistem otomatik ödül vermiyor. Sadece elle verebilirsin.</div>}
          </div>

          <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 16 }}>
            <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12 }}>ELLE ÖDÜL VER</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
              <div><div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 4 }}>XP (eksi de olabilir)</div><input style={inp} type="number" value={xp} onChange={(e) => setXp(e.target.value)} placeholder="örn. 500" /></div>
              <div><div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 4 }}>Kredi ₺</div><input style={inp} type="number" value={kredi} onChange={(e) => setKredi(e.target.value)} placeholder="örn. 1000" /></div>
            </div>
            <div style={{ marginBottom: 12 }}><div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 4 }}>Somut ödül (opsiyonel)</div><input style={inp} value={odul} onChange={(e) => setOdul(e.target.value)} placeholder="örn. Kendi kitabından 1 adet" /></div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn onClick={manuelVer} disabled={!xp && !kredi && !odul}>Ödülü Ver</Btn></div>
          </div>
        </div>
      )}
      {msg && <div style={{ fontSize: 12.5, color: msg.ok ? THEME.success : THEME.danger, marginTop: 12 }}>{msg.text}</div>}
    </div>
  );
}

function ToplulukHedefYonetimi({ authFetch }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ baslik: "", aciklama: "", hedefTur: "toplam_satis", hedefDeger: 10000, odulAciklama: "" });
  const [msg, setMsg] = useState(null);
  const load = () => authFetch("/api/admin/sosyal/topluluk-hedefleri").then((r) => r.json()).then((d) => setList(d.hedefler || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  const ekle = async () => {
    if (!form.baslik.trim()) return;
    const res = await authFetch("/api/admin/sosyal/topluluk-hedefi", { method: "POST", body: JSON.stringify(form) });
    setMsg({ ok: res.ok, text: res.ok ? "Topluluk hedefi oluşturuldu." : "Hata" });
    if (res.ok) { setForm({ ...form, baslik: "", aciklama: "", odulAciklama: "" }); load(); }
  };
  const sil = async (id) => { await authFetch(`/api/admin/sosyal/topluluk-hedefi/${id}`, { method: "DELETE" }); load(); };
  const inp = { width: "100%", padding: "8px 10px", fontSize: 12.5, borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.panelBgAlt, color: THEME.textLight, boxSizing: "border-box" };
  return (
    <div>
      <div style={{ background: "rgba(45,106,79,.06)", border: `1px solid ${THEME.cyan}`, borderRadius: 10, padding: 14, marginBottom: 16, fontSize: 12.5, color: THEME.textLight, lineHeight: 1.6 }}>
        <b style={{ color: THEME.cyan }}>🌍 Ortak topluluk hedefi</b> — Tüm MST yazarlarının birlikte ulaşacağı kolektif bir hedef koy (örn. "Bu ay hep birlikte 10.000 satış"). Yazarlar ilerlemeyi canlı görür, ulaşınca herkes ödül kazanır. Birlik hissi + toplam satışı artırır.
      </div>
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 16, marginBottom: 18 }}>
        <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 12 }}>YENİ TOPLULUK HEDEFİ</div>
        <input style={{ ...inp, marginBottom: 10 }} placeholder="Başlık (örn. Temmuz'da birlikte 10.000 satış)" value={form.baslik} onChange={(e) => setForm({ ...form, baslik: e.target.value })} />
        <input style={{ ...inp, marginBottom: 10 }} placeholder="Açıklama" value={form.aciklama} onChange={(e) => setForm({ ...form, aciklama: e.target.value })} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
          <select style={inp} value={form.hedefTur} onChange={(e) => setForm({ ...form, hedefTur: e.target.value })}>
            <option value="toplam_satis">Toplam Satış</option><option value="toplam_kitap">Toplam Kitap</option>
          </select>
          <input style={inp} type="number" placeholder="Hedef değer" value={form.hedefDeger} onChange={(e) => setForm({ ...form, hedefDeger: Number(e.target.value) })} />
        </div>
        <input style={{ ...inp, marginBottom: 12 }} placeholder="Ulaşınca herkese ödül (örn. 200 kredi)" value={form.odulAciklama} onChange={(e) => setForm({ ...form, odulAciklama: e.target.value })} />
        {msg && <div style={{ fontSize: 12, color: msg.ok ? THEME.success : THEME.danger, marginBottom: 8 }}>{msg.text}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end" }}><Btn onClick={ekle}>Hedef Oluştur</Btn></div>
      </div>
      <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 10 }}>MEVCUT HEDEFLER ({list.length})</div>
      {list.map((h) => (
        <div key={h.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: THEME.panelBg, border: `1px solid ${h.aktif ? THEME.cyan : THEME.border}`, borderRadius: 8, padding: "10px 14px", marginBottom: 6 }}>
          <div>
            <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{h.baslik} {h.tamamlandi && <span style={{ color: THEME.success, fontSize: 11 }}>✓ tamamlandı</span>}</div>
            <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>Hedef: {Number(h.hedef_deger).toLocaleString("tr-TR")} {h.hedef_tur}{h.odul_aciklama ? ` · 🎁 ${h.odul_aciklama}` : ""}</div>
          </div>
          <Btn small variant="danger" onClick={() => sil(h.id)}>Sil</Btn>
        </div>
      ))}
    </div>
  );
}

// EKLENDİ (6 Ağu 2026, kullanıcı talebi — "yazar getirmelerinde 2000 TL
// ödül mekanizması"): önceden bu özellik yalnızca görünüşte vardı, yazar
// uygulamasındaki form hiçbir yere kaydetmiyordu. Artık gerçek bir akış:
// admin burada "paket aldı" işaretlediğinde, getiren yazara otomatik
// 2000₺ kredi + kutlama verilir (backend'de tek noktadan, iki kez
// verilmez).
// EKLENDİ (6 Ağu 2026, kullanıcı talebi — "panelde bir özet ekran
// istiyorum"): ai_kullanim_log tablosundan GERÇEK (tahmini değil,
// gerçekleşen) token kullanımına dayalı maliyet özeti. Gerçek zamanlı
// değil — Anthropic Console'daki resmi rakamlarla karşılaştırıp
// doğruluğunu teyit etmek iyi bir alışkanlıktır.
function AiMaliyetOzeti({ authFetch }) {
  const [veri, setVeri] = useState(null);
  const [gun, setGun] = useState(30);
  const [yukleniyor, setYukleniyor] = useState(true);

  const yukle = async (g) => {
    setYukleniyor(true);
    try {
      const r = await authFetch(`/api/admin/ai-maliyet-ozeti?gun=${g}`);
      setVeri(await r.json());
    } catch { setVeri(null); }
    finally { setYukleniyor(false); }
  };
  useEffect(() => { yukle(gun); }, [gun]);

  const ozellikAdi = { eser_inceleme: "Eser İnceleme", editoryal_analiz: "Editöryal Analiz", ai_menajer: "AI Menajer",
    ai_takip_sorusu: "AI Takip Sorusu", admin_arac: "Panel Araçları (diğer)" };
  const kutu = { background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 14, padding: 20, marginBottom: 16 };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <h2 style={{ color: THEME.textLight, fontFamily: FONT_DISPLAY, fontSize: 24, fontWeight: 600, margin: 0 }}>AI Maliyet Özeti</h2>
        <div style={{ display: "flex", gap: 6 }}>
          {[7, 30, 90].map(g => (
            <button key={g} onClick={() => setGun(g)}
              style={{ padding: "6px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer",
                       border: gun === g ? "none" : `1px solid ${THEME.border}`, background: gun === g ? THEME.cyan : THEME.panelBg,
                       color: gun === g ? "#FFFFFF" : THEME.textLight }}>
              {g} gün
            </button>
          ))}
        </div>
      </div>
      <div style={{ fontSize: 13, color: THEME.textMuted, marginBottom: 18 }}>
        Gerçek Anthropic API kullanımına dayalı tahmini maliyet — gerçek zamanlı değil, hesaplanmış. Anthropic Console'daki resmi rakamlarla karşılaştırmanı öneririz.
      </div>

      {yukleniyor && <div style={{ fontSize: 13, color: THEME.textMuted }}>Yükleniyor…</div>}

      {veri && !yukleniyor && (
        <>
          <div style={{ ...kutu, textAlign: "center", padding: "28px 20px" }}>
            <div style={{ fontSize: 11, letterSpacing: ".15em", color: THEME.textFaint, marginBottom: 8 }}>SON {veri.gunAraligi} GÜN TOPLAM TAHMİNİ MALİYET</div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 40, fontWeight: 700, color: THEME.cyan }}>${veri.toplamDolar.toFixed(2)}</div>
          </div>

          {!veri.ozellikler.length && <div style={{ fontSize: 13, color: THEME.textMuted }}>Bu dönemde kayıtlı AI kullanımı yok.</div>}

          {veri.ozellikler.map(o => (
            <div key={o.ozellik} style={kutu}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: THEME.textLight }}>{ozellikAdi[o.ozellik] || o.ozellik}</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: THEME.cyan }}>${o.tahminiDolar.toFixed(4)}</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, fontSize: 12, color: THEME.textMuted }}>
                <div>Çağrı: <b style={{ color: THEME.textLight }}>{o.cagri_sayisi}</b></div>
                <div>Input: <b style={{ color: THEME.textLight }}>{Number(o.input_token).toLocaleString("tr-TR")}</b></div>
                <div>Output: <b style={{ color: THEME.textLight }}>{Number(o.output_token).toLocaleString("tr-TR")}</b></div>
                {(Number(o.cache_okuma_token) > 0 || Number(o.cache_yazma_token) > 0) &&
                  <div>Cache: <b style={{ color: THEME.success }}>{Number(o.cache_okuma_token).toLocaleString("tr-TR")} okuma</b></div>}
              </div>
            </div>
          ))}

          <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 8 }}>
            Fiyatlandırma (Sonnet 4.6, Ağu 2026): ${veri.fiyatlandirma.input}/MTok input · ${veri.fiyatlandirma.output}/MTok output · cache okuma ${veri.fiyatlandirma.cacheOku}/MTok
          </div>
        </>
      )}
    </div>
  );
}

function DuyurularView({ authFetch, authors }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [baslik, setBaslik] = useState("");
  const [icerik, setIcerik] = useState("");
  const [hedef, setHedef] = useState("all");
  const [authorId, setAuthorId] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = () => {
    setLoading(true);
    authFetch("/api/admin/announcements").then((r) => r.json()).then((d) => setList(d.announcements || [])).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line

  const yayinla = async () => {
    if (!baslik.trim() || !icerik.trim()) { setMsg({ ok: false, text: "Başlık ve içerik zorunlu." }); return; }
    if (hedef === "author" && !authorId) { setMsg({ ok: false, text: "Yazar seçin." }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await authFetch("/api/admin/announcements", { method: "POST", body: JSON.stringify({ baslik, icerik, hedef, authorId: hedef === "author" ? authorId : null }) });
      const d = await r.json();
      if (r.ok && d.ok) { setMsg({ ok: true, text: "Duyuru yayınlandı." }); setBaslik(""); setIcerik(""); load(); }
      else setMsg({ ok: false, text: d.error || "Yayınlanamadı." });
    } catch { setMsg({ ok: false, text: "Sunucuya bağlanılamadı." }); } finally { setBusy(false); }
  };
  const sil = async (id) => {
    if (!window.confirm("Bu duyuru KALICI olarak silinsin mi? (Geçmiş kaydı da gider — genelde 'Durdur' daha güvenlidir.)")) return;
    await authFetch(`/api/admin/announcements/${id}`, { method: "DELETE" });
    load();
  };
  // EKLENDİ (6 Ağu 2026, kullanıcı talebi — "iptal edebilmeli,
  // durdurabilmeliyiz"): Sil'in aksine geçmiş kaydı korunur, sadece
  // yazarlara artık gösterilmez.
  const durdurAcVeyaKapat = async (id, yeniAktif) => {
    await authFetch(`/api/admin/announcements/${id}/durdur`, { method: "POST", body: JSON.stringify({ aktif: yeniAktif }) });
    load();
  };

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 18 }}>Duyurular</h2>
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: 18, marginBottom: 22 }}>
        <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 12 }}>YENİ DUYURU</div>
        <Field label="BAŞLIK"><input style={inputStyle} value={baslik} onChange={(e) => setBaslik(e.target.value)} /></Field>
        <Field label="İÇERİK"><textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} value={icerik} onChange={(e) => setIcerik(e.target.value)} /></Field>
        <div style={{ display: "grid", gridTemplateColumns: hedef === "author" ? "1fr 1fr" : "1fr", gap: 12 }}>
          <Field label="HEDEF">
            <select style={inputStyle} value={hedef} onChange={(e) => setHedef(e.target.value)}>
              <option value="all">Herkes (tüm yazarlar)</option>
              <option value="author">Belli bir yazar</option>
            </select>
          </Field>
          {hedef === "author" && (
            <Field label="YAZAR">
              <select style={inputStyle} value={authorId} onChange={(e) => setAuthorId(e.target.value)}>
                <option value="">Seçin...</option>
                {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
          )}
        </div>
        {msg && <div style={{ color: msg.ok ? THEME.success : THEME.danger, fontSize: 12, marginBottom: 10 }}>{msg.text}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Btn disabled={busy} onClick={yayinla}>{busy ? "Yayınlanıyor..." : "Yayınla"}</Btn>
        </div>
      </div>

      <div style={{ fontSize: 11, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 10 }}>YAYINLANANLAR</div>
      {loading && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}
      {!loading && list.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Henüz duyuru yok.</div>}
      {list.map((a) => (
        <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", background: THEME.panelBg, border: `1px solid ${a.aktif === false ? THEME.border : THEME.border}`, borderRadius: 8, padding: "14px 18px", marginBottom: 10, gap: 14, opacity: a.aktif === false ? 0.6 : 1 }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{a.baslik}</div>
              <Badge fg={a.hedef === "all" ? THEME.cyan : THEME.warn} bg={a.hedef === "all" ? "rgba(27,95,168,0.08)" : THEME.warnBg}>{a.hedef === "all" ? "Herkes" : (a.author_name || "Yazar")}</Badge>
              {a.aktif === false && <Badge fg={THEME.textFaint} bg={THEME.panelBgAlt || "rgba(0,0,0,.04)"}>Durduruldu</Badge>}
            </div>
            <div style={{ color: THEME.textMuted, fontSize: 12.5, marginTop: 4, lineHeight: 1.5 }}>{a.icerik}</div>
            <div style={{ color: THEME.textFaint, fontSize: 10.5, marginTop: 4 }}>{new Date(a.created_at).toLocaleDateString("tr-TR")}</div>
          </div>
          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            {a.aktif === false
              ? <Btn small variant="ghost" onClick={() => durdurAcVeyaKapat(a.id, true)}>Tekrar Aç</Btn>
              : <Btn small variant="ghost" onClick={() => durdurAcVeyaKapat(a.id, false)}>Durdur</Btn>}
            <Btn small variant="danger" onClick={() => sil(a.id)}>Sil</Btn>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============ Meta Reklam ============
function MetaReklamView({ authFetch }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = () => {
    setLoading(true);
    authFetch("/api/admin/meta/campaigns").then((r) => r.json()).then(setData).catch(() => setData({ bagli: false, mesaj: "Yüklenemedi." })).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line

  const senkron = async () => {
    setSyncing(true); setMsg(null);
    try {
      const r = await authFetch("/api/admin/meta/sync", { method: "POST" });
      const d = await r.json();
      if (d.bagli === false) setMsg({ ok: false, text: d.mesaj });
      else setMsg({ ok: true, text: `${d.senkronize ?? 0} kampanya senkronlandı (${d.eslesmeyaen ?? 0} eşleşmeyen).` });
      load();
    } catch { setMsg({ ok: false, text: "Hata." }); } finally { setSyncing(false); }
  };
  const esle = async (metaId, bookId) => {
    await authFetch(`/api/admin/meta/campaigns/${metaId}/match`, { method: "PATCH", body: JSON.stringify({ bookId: bookId || null }) });
    load();
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, margin: 0 }}>Meta Reklam</h2>
        <Btn onClick={senkron} disabled={syncing}>{syncing ? "Senkronlanıyor..." : "↻ Verileri Senkronla"}</Btn>
      </div>
      {msg && <div style={{ color: msg.ok ? THEME.success : THEME.danger, fontSize: 13, marginBottom: 14 }}>{msg.text}</div>}
      {loading && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}

      {!loading && data && data.bagli === false && (
        <div style={{ color: THEME.warn, fontSize: 13, background: THEME.warnBg, border: `1px solid rgba(255,138,61,.3)`, borderRadius: 8, padding: 20 }}>
          {data.mesaj || "Meta bağlı değil."}
          <div style={{ color: THEME.textMuted, fontSize: 12, marginTop: 8 }}>Vercel → mst-backend → Settings → Environment Variables → META_ACCESS_TOKEN ve META_AD_ACCOUNT_ID ekleyip Redeploy edin.</div>
        </div>
      )}

      {!loading && data && data.bagli && data.campaigns.length > 0 && (
        <div style={{ marginBottom: 26 }}>
          <ReklamDashboard kampanyalar={data.campaigns} C={RG_ADMIN} />
        </div>
      )}

      {!loading && data && data.bagli && (
        <>
          <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 10 }}>KAMPANYALAR ({data.campaigns.length}) — kampanya adındaki ISBN ile otomatik eşleşir, gerekirse elle bağlayın</div>
          {data.campaigns.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Kampanya bulunamadı.</div>}
          {data.campaigns.map((c) => (
            <div key={c.metaId} style={{ background: THEME.panelBg, border: `1px solid ${c.eslesenKitap ? THEME.border : "rgba(255,138,61,.4)"}`, borderRadius: 8, padding: "14px 18px", marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 14 }}>{c.name}</div>
                  <div style={{ display: "flex", gap: 16, marginTop: 6, flexWrap: "wrap", fontSize: 12.5 }}>
                    <span style={{ color: THEME.textMuted }}>Harcama <span style={{ color: THEME.cyan, fontFamily: FONT_MONO }}>{Number(c.spend).toLocaleString("tr-TR")}₺</span></span>
                    <span style={{ color: THEME.textMuted }}>Gösterim <span style={{ color: THEME.textLight }}>{Number(c.impressions).toLocaleString("tr-TR")}</span></span>
                    <span style={{ color: THEME.textMuted }}>Tıklama <span style={{ color: THEME.textLight }}>{Number(c.clicks).toLocaleString("tr-TR")}</span></span>
                    <span style={{ color: THEME.textMuted }}>Satış <span style={{ color: THEME.success }}>{Number(c.conversions).toLocaleString("tr-TR")}</span></span>
                  </div>
                </div>
                <Badge fg={/ACTIVE/i.test(c.status) ? THEME.success : THEME.textMuted} bg={/ACTIVE/i.test(c.status) ? "rgba(93,214,163,.1)" : THEME.panelBgAlt}>{c.status}</Badge>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, paddingTop: 10, borderTop: `1px solid ${THEME.divider}` }}>
                <span style={{ fontSize: 12, color: THEME.textMuted }}>Kitap:</span>
                {c.eslesenKitap ? (
                  <Badge fg={THEME.success} bg="rgba(93,214,163,.1)">{c.eslesenKitap.title} — {c.eslesenKitap.author} {c.eslesmeTuru === "manuel" ? "(elle)" : "(oto)"}</Badge>
                ) : (
                  <span style={{ fontSize: 12, color: THEME.warn }}>Eşleşmedi {c.isbn ? `(ISBN ${c.isbn} kitapta yok)` : "(adında ISBN yok)"}</span>
                )}
                <select style={{ ...inputStyle, width: "auto", marginLeft: "auto", padding: "4px 8px", fontSize: 12 }} value={c.eslesenKitap?.id || ""} onChange={(e) => esle(c.metaId, e.target.value)}>
                  <option value="">— elle bağla —</option>
                  {(data.kitaplar || []).map((b) => <option key={b.id} value={b.id}>{b.title} ({b.author})</option>)}
                </select>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function BulkIsbnUpload({ onSubmit }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const parseLines = () => {
    return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
      const idx = line.lastIndexOf(",");
      if (idx === -1) return null;
      const title = line.slice(0, idx).trim();
      const isbn = line.slice(idx + 1).trim();
      return { title, isbn };
    }).filter(Boolean);
  };

  const submit = async () => {
    const pairs = parseLines();
    if (!pairs.length) { setError("Önce en az bir satır girin: Kitap Adı,ISBN"); return; }
    setError(""); setBusy(true); setResult(null);
    try {
      const data = await onSubmit(pairs);
      setResult(data);
    } catch (e) {
      setError("Yükleme başarısız: " + (e.message || e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, marginBottom: 8 }}>Toplu ISBN Yükleme</h2>
      <div style={{ color: THEME.textMuted, fontSize: 12.5, marginBottom: 14, lineHeight: 1.6 }}>
        Her satıra bir kitap: <strong style={{ color: THEME.textLight }}>Kitap Adı,ISBN</strong> formatında yapıştırın.
        Örnek: <code style={{ color: THEME.cyan }}>Meçhul Tren,9786258758153</code><br />
        Kitap adı, sistemde kayıtlı en yakın başlıkla otomatik eşleştirilir; ISBN 13 haneli olmalıdır (tireler önemli değil).
      </div>
      <textarea
        value={text} onChange={(e) => setText(e.target.value)}
        placeholder={"Meçhul Tren,978-625-8758-15-3\nBlue Sandal,9786258758016"}
        rows={10}
        style={{ width: "100%", boxSizing: "border-box", padding: 12, border: `1px solid ${THEME.border}`, borderRadius: 6, background: THEME.panelBgAlt, color: THEME.textLight, fontFamily: FONT_MONO, fontSize: 13, resize: "vertical", marginBottom: 10 }}
      />
      {error && <div style={{ color: THEME.danger, fontSize: 12.5, marginBottom: 10 }}>{error}</div>}
      <Btn onClick={submit} disabled={busy}>{busy ? "Yükleniyor..." : "Toplu Yükle"}</Btn>

      {result && (
        <div style={{ marginTop: 20 }}>
          <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
            <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "10px 14px" }}>
              <div style={{ fontSize: 10.5, color: THEME.textMuted }}>TOPLAM</div>
              <div style={{ fontSize: 18, color: THEME.textLight, fontFamily: FONT_MONO }}>{result.toplam}</div>
            </div>
            <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "10px 14px" }}>
              <div style={{ fontSize: 10.5, color: THEME.textMuted }}>EŞLEŞEN</div>
              <div style={{ fontSize: 18, color: THEME.success, fontFamily: FONT_MONO }}>{result.eslesen}</div>
            </div>
            <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "10px 14px" }}>
              <div style={{ fontSize: 10.5, color: THEME.textMuted }}>EŞLEŞMEYEN</div>
              <div style={{ fontSize: 18, color: result.eslesmeyen > 0 ? THEME.danger : THEME.textLight, fontFamily: FONT_MONO }}>{result.eslesmeyen}</div>
            </div>
          </div>
          <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, overflow: "hidden" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: THEME.panelBgAlt, textAlign: "left" }}>
                  {["Girilen Başlık", "Durum", "Eşleşen Kitap / Sebep"].map((h) => (
                    <th key={h} style={{ padding: "8px 12px", fontSize: 10, color: THEME.textMuted, letterSpacing: "0.04em" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.sonuclar.map((r, i) => (
                  <tr key={i} style={{ borderTop: `1px solid ${THEME.divider}` }}>
                    <td style={{ padding: "8px 12px", color: THEME.textLight }}>{r.title}</td>
                    <td style={{ padding: "8px 12px" }}>{r.ok ? <Badge fg={THEME.success} bg="rgba(93,214,163,.1)">✓ Eşleşti</Badge> : <Badge fg={THEME.danger} bg="rgba(255,107,107,.1)">✗ Eşleşmedi</Badge>}</td>
                    <td style={{ padding: "8px 12px", color: THEME.textMuted }}>{r.ok ? r.eslesenKitap : r.sebep}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}


function AuthorList({ authors, onSelect, onAddClick, onSetStatus, showPassive, onTogglePassive }) {
  const [arama, setArama] = React.useState("");

  // Ad, e-posta veya kitap adına göre filtrele
  const q = arama.trim().toLocaleLowerCase("tr");
  const goruntulenen = !q ? authors : authors.filter((a) => {
    const kitapEslesme = (a.books || []).some((b) => (b.title || "").toLocaleLowerCase("tr").includes(q));
    return (a.name || "").toLocaleLowerCase("tr").includes(q)
      || (a.email || "").toLocaleLowerCase("tr").includes(q)
      || kitapEslesme;
  });

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 12, flexWrap: "wrap" }}>
        {/* SOL: yeni yazar butonu + başlık */}
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <Btn onClick={onAddClick}>+ Yeni Yazar Ekle</Btn>
          <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, margin: 0 }}>Yazarlar</h2>
        </div>
        {/* SAĞ: pasif göster */}
        <Btn small variant="ghost" onClick={onTogglePassive}>{showPassive ? "Aktifleri Göster" : "Pasifleri Göster"}</Btn>
      </div>

      {/* ARAMA ÇUBUĞU */}
      <div style={{ marginBottom: 14, position: "relative" }}>
        <input
          value={arama}
          onChange={(e) => setArama(e.target.value)}
          placeholder="Yazar adı, e-posta veya kitap adı ile ara..."
          style={{
            width: "100%", boxSizing: "border-box", padding: "10px 12px 10px 34px",
            borderRadius: 8, border: `1px solid ${THEME.border}`,
            background: THEME.panelBg, color: THEME.textLight,
            fontSize: 13.5, fontFamily: FONT,
          }}
        />
        <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: THEME.textFaint, fontSize: 14 }}>⌕</span>
        {arama && (
          <span
            onClick={() => setArama("")}
            style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: THEME.textMuted, fontSize: 16, cursor: "pointer" }}
            title="Aramayı temizle"
          >×</span>
        )}
      </div>

      {arama && (
        <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 10 }}>
          <b style={{ color: THEME.textLight }}>{goruntulenen.length}</b> sonuç bulundu
          {goruntulenen.length === 0 && " — arama teriminizi değiştirmeyi deneyin."}
        </div>
      )}
      <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: THEME.panelBgAlt, textAlign: "left" }}>
              {["Ad Soyad", "E-posta", "Plan", "Kitap", "Toplam Satış", "Cüzdan", ""].map((h) => (
                <th key={h} style={{ padding: "10px 14px", fontSize: 10.5, color: THEME.textMuted, letterSpacing: "0.04em", fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {goruntulenen.map((a) => {
              const sold = a.books.reduce((s, b) => s + b.totalSold, 0);
              const pending = a.wallet.pendingReceipts.length;
              const pasif = a.status === "pasif";
              return (
                <tr key={a.id} style={{ borderTop: `1px solid ${THEME.divider}`, opacity: pasif ? 0.5 : 1 }}>
                  <td style={{ padding: "12px 14px", color: THEME.textLight, fontWeight: 600 }}>
                    {a.name}{pasif && <span style={{ marginLeft: 8, fontSize: 10, color: THEME.textFaint, letterSpacing: "0.05em" }}>PASİF</span>}
                  </td>
                  <td style={{ padding: "12px 14px", color: THEME.textMuted }}>{a.email}</td>
                  <td style={{ padding: "12px 14px" }}><Badge fg={THEME.cyan} bg="rgba(27,95,168,0.10)">{PLAN_LABELS[a.plan]}</Badge></td>
                  <td style={{ padding: "12px 14px", color: THEME.textLight }}>{a.books.length}</td>
                  <td style={{ padding: "12px 14px", color: THEME.textLight, fontFamily: FONT_MONO }}>{sold}</td>
                  <td style={{ padding: "12px 14px" }}>
                    {pending > 0 ? <Badge fg={THEME.warn} bg={THEME.warnBg}>{pending} bekleyen dekont</Badge> : <span style={{ color: THEME.textFaint }}>—</span>}
                  </td>
                  <td style={{ padding: "12px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                    <Btn small variant="ghost" onClick={() => onSelect(a.id)}>Detay →</Btn>
                    {pasif ? (
                      <Btn small variant="ghost" onClick={() => onSetStatus(a.id, "aktif", a.name)} style={{ marginLeft: 6 }}>Aktifleştir</Btn>
                    ) : (
                      <Btn small variant="ghost" onClick={() => onSetStatus(a.id, "pasif", a.name)} style={{ marginLeft: 6, color: THEME.warn }}>Pasifleştir</Btn>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============ Yeni yazar ekleme modalı ============
function AddAuthorModal({ onClose, onAdd }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("Hanım");
  const [plan, setPlan] = useState("baslangic");
  const [bookTitle, setBookTitle] = useState("");
  const [bookIsbn, setBookIsbn] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null); // { username, tempPassword }

  const isbnClean = bookIsbn.replace(/[^0-9]/g, "");
  const isbnGecerli = isbnClean.length === 0 || isbnClean.length === 13;

  const create = async () => {
    setSubmitting(true); setError("");
    try {
      const data = await onAdd({
        name, email, plan, title,
        book: bookTitle.trim() ? { title: bookTitle.trim(), isbn: isbnClean || null } : null,
      });
      if (data && data.ok) setResult(data);
      else setError(data?.error || "Yazar eklenemedi.");
    } catch {
      setError("Sunucuya bağlanılamadı.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(3,4,10,.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
      <div style={{ width: 400, background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 24 }}>
        <h3 style={{ color: THEME.textLight, fontFamily: FONT, marginTop: 0 }}>Yeni Yazar Ekle</h3>

        {result ? (
          <>
            <div style={{ color: THEME.success, fontSize: 13, marginBottom: 14 }}>✓ Yazar oluşturuldu. Bu bilgileri yazara iletin:</div>
            <Field label="KULLANICI ADI">
              <div style={{ ...inputStyle, fontFamily: FONT_MONO, color: THEME.cyan }}>{result.username}</div>
            </Field>
            <Field label="GEÇİCİ ŞİFRE">
              <div style={{ ...inputStyle, fontFamily: FONT_MONO, color: THEME.cyan }}>{result.tempPassword}</div>
            </Field>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
              <Btn onClick={onClose}>Kapat</Btn>
            </div>
          </>
        ) : (
          <>
            <Field label="AD SOYAD"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="E-POSTA"><input style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="HİTAP">
              <select style={inputStyle} value={title} onChange={(e) => setTitle(e.target.value)}>
                <option value="Hanım">Hanım</option>
                <option value="Bey">Bey</option>
              </select>
            </Field>
            <Field label="ÜYELİK PAKETİ">
              <select style={inputStyle} value={plan} onChange={(e) => setPlan(e.target.value)}>
                {PAKET_SECENEKLERI.map((p) => <option key={p.kod} value={p.kod}>{p.ad} — {p.fiyatEtiket}</option>)}
              </select>
            </Field>

            <div style={{ borderTop: `1px solid ${THEME.divider}`, margin: "16px 0 12px", paddingTop: 12 }}>
              <div style={{ fontSize: 11, color: THEME.textMuted, letterSpacing: "0.05em", marginBottom: 10 }}>
                İLK KİTAP <span style={{ color: THEME.textFaint }}>(opsiyonel — sonra da eklenebilir)</span>
              </div>
              <Field label="KİTAP ADI"><input style={inputStyle} value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} placeholder="örn. Meçhul Tren" /></Field>
              <Field label="ISBN (13 HANE — BARKOD)">
                <input style={{ ...inputStyle, fontFamily: FONT_MONO, borderColor: isbnGecerli ? undefined : THEME.danger }}
                  value={bookIsbn} onChange={(e) => setBookIsbn(e.target.value)} placeholder="9786250000000" />
              </Field>
              {bookTitle.trim() && (
                <div style={{ fontSize: 11, color: isbnClean.length === 13 ? THEME.textMuted : THEME.warn, marginTop: -4 }}>
                  {isbnClean.length === 13
                    ? "✓ Kitap eklenecek. Stok senkronunda bu ISBN ile pazaryeri verisi çekilir."
                    : isbnClean.length === 0
                      ? "ISBN girilmezse kitap eklenir ama pazaryeri verisi çekilmez."
                      : `ISBN ${isbnClean.length}/13 hane.`}
                </div>
              )}
            </div>

            {error && <div style={{ color: THEME.danger, fontSize: 12, marginBottom: 10 }}>{error}</div>}
            <div style={{ display: "flex", gap: 8, marginTop: 18, justifyContent: "flex-end" }}>
              <Btn variant="ghost" onClick={onClose} disabled={submitting}>Vazgeç</Btn>
              <Btn disabled={!name.trim() || !email.trim() || !isbnGecerli || submitting} onClick={create}>{submitting ? "Oluşturuluyor..." : "Yazarı Oluştur"}</Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ============ Baskı Maliyeti & Kitap Türü Editörü (istisna override) ============
function MaliyetEditor({ book, onSave, flash }) {
  const [turu, setTuru] = useState(book.kitapTuru || "roman");
  const [sayfa, setSayfa] = useState(book.sayfaSayisi != null ? String(book.sayfaSayisi) : "");
  const [override, setOverride] = useState(book.baskiMaliyetOverride != null ? String(book.baskiMaliyetOverride) : "");
  const [saving, setSaving] = useState(false);

  const KDV_CARPAN = 1.2; // sunucuyla ayni: cocuk = sayfa x 2.26 + 17, roman = sayfa x 0.21 + 15 (KDV haric); sonuc x 1.20
  const formulHaric = sayfa ? (Number(sayfa) * (turu === "cocuk" ? 2.26 : 0.21) + (turu === "cocuk" ? 17 : 15)) : null;
  const formulMaliyet = formulHaric != null ? formulHaric * KDV_CARPAN : null;
  const etkinMaliyet = override !== "" ? Number(override) * KDV_CARPAN : formulMaliyet;

  const kaydet = async () => {
    setSaving(true);
    const ok = await onSave(book.id, {
      kitapTuru: turu,
      sayfaSayisi: sayfa ? Number(sayfa) : null,
      baskiMaliyet: override !== "" ? Number(override) : null,
    });
    setSaving(false);
    if (flash) flash(ok, ok ? "Baskı maliyeti güncellendi." : "Güncellenemedi.");
  };

  return (
    <div style={{ background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 16, marginBottom: 14 }}>
      <div style={{ fontSize: 11, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 12 }}>BASKI MALİYETİ & TÜR</div>
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
        <Field label="KİTAP TÜRÜ">
          <select style={inputStyle} value={turu} onChange={(e) => setTuru(e.target.value)}>
            <option value="roman">Roman (siyah-beyaz)</option>
            <option value="cocuk">Çocuk kitabı</option>
          </select>
        </Field>
        <Field label="SAYFA SAYISI"><input style={inputStyle} value={sayfa} onChange={(e) => setSayfa(e.target.value.replace(/[^0-9]/g, ""))} placeholder="200" /></Field>
        <Field label="FORMÜL MALİYETİ">
          <div style={{ ...inputStyle, display: "flex", alignItems: "center", color: THEME.textMuted, fontFamily: FONT_MONO }}>
            {formulMaliyet != null ? `${formulHaric.toFixed(2)}₺ + KDV = ${formulMaliyet.toFixed(2)}₺` : "—"}
          </div>
        </Field>
      </div>
      <Field label="İSTİSNA MALİYET (elle, KDV HARİÇ yazın) — boş bırakılırsa formül kullanılır">
        <input style={{ ...inputStyle, borderColor: override !== "" ? THEME.warn : undefined }} value={override}
          onChange={(e) => setOverride(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="örn. 80 (özel baskı maliyeti)" />
      </Field>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 12 }}>
        <div style={{ fontSize: 12, color: THEME.cyan, fontFamily: FONT_MONO }}>
          Etkin maliyet (KDV dahil): {etkinMaliyet != null ? `${Number(etkinMaliyet).toFixed(2)}₺` : "—"}
          {override !== "" && <span style={{ color: THEME.warn, fontSize: 10, marginLeft: 8 }}>(istisna)</span>}
        </div>
        <Btn small disabled={saving} onClick={kaydet}>{saving ? "Kaydediliyor..." : "Kaydet"}</Btn>
      </div>
    </div>
  );
}

// ============ Telif Özeti göstergesi (kilitli/çekilebilir) ============
// ============ Yazar geneli telif özeti — tüm kitapların toplamı ============
// Kitap kartlarındaki tek tek telifleri toplar; birden fazla eseri olan yazarda
// "bu yazar toplam ne hak etti?" sorusunun cevabı tek yerde görünsün.
function YazarTelifToplami({ books, wallet }) {
  const telifli = (books || []).filter((b) => b.telif && b.telif.toplamAdet);
  if (!telifli.length) return null;
  const topla = (alan) => telifli.reduce((t, b) => t + (Number(b.telif[alan]) || 0), 0);
  const toplamTelif = topla("toplamTelif");
  const cekilebilir = topla("cekilebilir");
  const kilitli = topla("kilitli");
  const toplamAdet = topla("toplamAdet");
  const maliyetEksik = telifli.filter((b) => b.telif.maliyetGirilmemis);
  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: 16, marginBottom: 18 }}>
      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 12 }}>
        YAZAR GENELİ TELİF — {telifli.length} eserin toplamı
        <span style={{ color: THEME.textFaint, fontSize: 11 }}>{" · "}{toplamAdet} satış</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
        {[
          { etiket: "Toplam Telif", deger: toplamTelif, renk: THEME.textLight },
          { etiket: "Çekilebilir", deger: cekilebilir, renk: THEME.success },
          { etiket: "Kilitli (stok tükenmeden)", deger: kilitli, renk: THEME.warn },
          { etiket: "Cüzdan Bakiyesi", deger: Number(wallet?.balance || 0), renk: THEME.cyan },
        ].map((k, i) => (
          <div key={i} style={{ background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 12px" }}>
            <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>{k.etiket}</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: k.renk, fontFamily: FONT_MONO }}>{Number(k.deger).toLocaleString("tr-TR")}₺</div>
          </div>
        ))}
      </div>
      {maliyetEksik.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 11.5, color: THEME.warn, lineHeight: 1.5 }}>
          ⚠️ {maliyetEksik.length} kitapta baskı maliyeti girilmemiş — toplam olduğundan yüksek görünüyor
          ({maliyetEksik.map((b) => b.title).join(", ")}).
        </div>
      )}
    </div>
  );
}

// ============ Yazara özel bilgilendirme ============
// Yazarın gerçek durumuna bakıp mesaj taslağı önerir; onaylayıp gönderirsin.
// Gönderilen mesaj yazarın uygulamasında "Duyuru & Destek" sekmesinde görünür.
const ONCELIK_RENK = { yuksek: "#C0392B", orta: "#C9A227", dusuk: "#7A7A7A" };

function BilgilendirmeKutusu({ author, authFetch }) {
  const [oneriler, setOneriler] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState("");
  const [baslik, setBaslik] = useState("");
  const [icerik, setIcerik] = useState("");
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [sonuc, setSonuc] = useState("");

  const oneriGetir = async () => {
    setYukleniyor(true); setHata(""); setOneriler(null);
    try {
      const r = await authFetch(`/api/admin/authors/${author.id}/mesaj-onerileri`);
      const d = await r.json();
      if (d.ok) setOneriler(d.oneriler || []);
      else setHata(d.error || "Öneri alınamadı.");
    } catch { setHata("Sunucuya ulaşılamadı."); }
    finally { setYukleniyor(false); }
  };

  const gonder = async () => {
    if (!baslik.trim() || !icerik.trim() || gonderiliyor) return;
    setGonderiliyor(true); setSonuc("");
    try {
      const r = await authFetch("/api/admin/announcements", {
        method: "POST",
        body: JSON.stringify({ baslik: baslik.trim(), icerik: icerik.trim(), hedef: "author", authorId: author.id }),
      });
      const d = await r.json();
      if (r.ok && d.ok) { setSonuc(`Gönderildi — ${author.name} uygulamasında görecek.`); setBaslik(""); setIcerik(""); }
      else setSonuc(d.error || "Gönderilemedi.");
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
    finally { setGonderiliyor(false); }
  };

  const inputStyle = { background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "8px 11px", fontSize: 13, fontFamily: "inherit", width: "100%", boxSizing: "border-box" };

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 16, marginBottom: 18 }}>
      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 4 }}>
        {String(author.name).toLocaleUpperCase("tr-TR")} — ÖZEL BİLGİLENDİRME
      </div>
      <div style={{ fontSize: 11.5, color: THEME.textFaint, marginBottom: 12, lineHeight: 1.5 }}>
        Gönderdiğin mesaj yalnızca bu yazara gider, uygulamasındaki Duyuru &amp; Destek sekmesinde görünür.
      </div>

      <Btn small variant="ghost" disabled={yukleniyor} onClick={oneriGetir}>
        {yukleniyor ? "Durumu inceleniyor..." : "💡 Ne yazmalıyım? — öneri getir"}
      </Btn>
      {hata && <div style={{ fontSize: 12, color: THEME.warn, marginTop: 8 }}>{hata}</div>}

      {oneriler && oneriler.length === 0 && (
        <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 10 }}>
          Şu an bu yazara gönderilmesi gereken özel bir şey görünmüyor — her şey yolunda.
        </div>
      )}

      {oneriler && oneriler.length > 0 && (
        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          {oneriler.map((o, i) => (
            <div key={i} style={{ background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "10px 12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: THEME.textLight }}>{o.baslik}</div>
                <span style={{ fontSize: 9.5, color: ONCELIK_RENK[o.oncelik] || THEME.textFaint, border: `1px solid ${ONCELIK_RENK[o.oncelik] || THEME.border}`, borderRadius: 10, padding: "2px 7px", whiteSpace: "nowrap" }}>
                  {o.oncelik === "yuksek" ? "öncelikli" : o.oncelik === "orta" ? "orta" : "düşük"}
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 5, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{o.icerik}</div>
              {o.neden && <div style={{ fontSize: 11, color: THEME.cyan, marginTop: 6 }}>Neden: {o.neden}</div>}
              <div style={{ marginTop: 8 }}>
                <Btn small variant="ghost" onClick={() => { setBaslik(o.baslik); setIcerik(o.icerik); setSonuc(""); }}>Bu taslağı kullan</Btn>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: 14, borderTop: `1px solid ${THEME.border}`, paddingTop: 12, display: "grid", gap: 8 }}>
        <div style={{ fontSize: 10.5, color: THEME.textMuted }}>MESAJ GÖNDER</div>
        <input value={baslik} onChange={(e) => setBaslik(e.target.value)} placeholder="Başlık" style={inputStyle} />
        <textarea value={icerik} onChange={(e) => setIcerik(e.target.value)} rows={5} placeholder="Mesaj — taslağı seçip düzenleyebilir ya da sıfırdan yazabilirsin"
          style={{ ...inputStyle, resize: "vertical", lineHeight: 1.6 }} />
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Btn small disabled={gonderiliyor || !baslik.trim() || !icerik.trim()} onClick={gonder}>
            {gonderiliyor ? "Gönderiliyor..." : "Gönder"}
          </Btn>
          {sonuc && <span style={{ fontSize: 12, color: sonuc.indexOf("Gönderildi") === 0 ? THEME.success : THEME.danger }}>{sonuc}</span>}
        </div>
      </div>

      <OzelGorevKutusu author={author} authFetch={authFetch} />
    </div>
  );
}

// Yazara özel görev atama — sadece bu yazarın uygulamasında görünür
function OzelGorevKutusu({ author, authFetch }) {
  const [gorevler, setGorevler] = useState(null);
  const [baslik, setBaslik] = useState("");
  const [aciklama, setAciklama] = useState("");
  const [xp, setXp] = useState("50");
  const [kredi, setKredi] = useState("0");
  const [calisiyor, setCalisiyor] = useState(false);
  const [sonuc, setSonuc] = useState("");

  const yukle = async () => {
    try {
      const r = await authFetch(`/api/admin/authors/${author.id}/ozel-gorevler`);
      const d = await r.json();
      setGorevler(d.gorevler || []);
    } catch { setGorevler([]); }
  };
  useEffect(() => { yukle(); }, [author.id]);

  const ata = async () => {
    if (!baslik.trim() || calisiyor) return;
    setCalisiyor(true); setSonuc("");
    try {
      const r = await authFetch(`/api/admin/authors/${author.id}/ozel-gorev`, {
        method: "POST",
        body: JSON.stringify({ baslik: baslik.trim(), aciklama: aciklama.trim() || null, xpOdul: Number(xp) || 0, krediOdul: Number(kredi) || 0 }),
      });
      const d = await r.json();
      if (r.ok && d.ok) { setSonuc(d.mesaj); setBaslik(""); setAciklama(""); yukle(); }
      else setSonuc(d.error || "Görev atanamadı.");
    } catch { setSonuc("Sunucuya ulaşılamadı."); }
    finally { setCalisiyor(false); }
  };

  const inputStyle = { background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "8px 11px", fontSize: 13, fontFamily: "inherit", width: "100%", boxSizing: "border-box" };

  return (
    <div style={{ marginTop: 16, borderTop: `1px solid ${THEME.border}`, paddingTop: 14 }}>
      <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 3 }}>ÖZEL GÖREV ATA</div>
      <div style={{ fontSize: 11, color: THEME.textFaint, marginBottom: 10, lineHeight: 1.5 }}>
        Sadece {author.name} görecek. Uygulamasında Kariyer & Görevler bölümünde, genel görevlerin üstünde çıkar.
      </div>

      {gorevler && gorevler.length > 0 && (
        <div style={{ display: "grid", gap: 5, marginBottom: 12 }}>
          {gorevler.map((g) => (
            <div key={g.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, background: THEME.panelBgAlt, borderRadius: 5, padding: "7px 10px" }}>
              <span style={{ color: THEME.textLight }}>{g.baslik}</span>
              <span style={{ fontSize: 11, fontFamily: FONT_MONO, color: g.durum === "tamamlandi" ? THEME.success : THEME.textMuted }}>
                {g.durum === "tamamlandi" ? "✓ tamamlandı" : "devam ediyor"}
                {g.xp_odul > 0 && <span style={{ color: THEME.textFaint }}>{" · "}{g.xp_odul} XP</span>}
              </span>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "grid", gap: 8 }}>
        <input value={baslik} onChange={(e) => setBaslik(e.target.value)} placeholder="Görev başlığı — örn: Kapak taslağını onayla" style={inputStyle} />
        <textarea value={aciklama} onChange={(e) => setAciklama(e.target.value)} rows={2} placeholder="Açıklama (opsiyonel)" style={{ ...inputStyle, resize: "vertical" }} />
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ width: 90 }}>
            <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 3 }}>XP ÖDÜLÜ</div>
            <input value={xp} onChange={(e) => setXp(e.target.value.replace(/[^0-9]/g, ""))} style={{ ...inputStyle, fontFamily: FONT_MONO }} />
          </div>
          <div style={{ width: 90 }}>
            <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 3 }}>KREDİ</div>
            <input value={kredi} onChange={(e) => setKredi(e.target.value.replace(/[^0-9]/g, ""))} style={{ ...inputStyle, fontFamily: FONT_MONO }} />
          </div>
          <Btn small disabled={calisiyor || !baslik.trim()} onClick={ata}>{calisiyor ? "Atanıyor..." : "Görevi Ata"}</Btn>
        </div>
        {sonuc && <div style={{ fontSize: 12, color: sonuc.indexOf("atandı") > -1 ? THEME.success : THEME.danger, lineHeight: 1.5 }}>{sonuc}</div>}
      </div>
    </div>
  );
}

// ============ MST sitesi stok düşümü ============
// Havale / telefon / elden satışta tek tek ürüne girmeden stok düşürmek için.
// İstek MST sitesine (WooCommerce) gider; site kabul ederse kayıtlar güncellenir.
const STOK_DUSUM_TURLERI = [
  { key: "okuyucu",   ad: "Okuyucu satışı",       aciklama: "Havale/telefon/elden satış. Stok düşer, yazarın telifi İŞLER." },
  { key: "indirimli", ad: "Yazarın indirimli alımı", aciklama: "Yazar kendi kitabını indirimli aldı. Stok düşer, telif DÜŞÜLÜR." },
  { key: "hediye",    ad: "Hediye / tanıtım",     aciklama: "Basına, jüriye, tanıtıma gönderildi. Stok düşer, telif DÜŞÜLÜR." },
];

function StokDusumEditor({ book, onSubmit }) {
  const [adet, setAdet] = useState("1");
  const [tur, setTur] = useState("okuyucu");
  const [not, setNot] = useState("");
  const [calisiyor, setCalisiyor] = useState(false);
  const [sonuc, setSonuc] = useState(null);

  const secili = STOK_DUSUM_TURLERI.find((t) => t.key === tur);
  const gonder = async () => {
    const n = Number(adet);
    if (!n || n < 1 || calisiyor) return;
    setCalisiyor(true); setSonuc(null);
    const cevap = await onSubmit(book.id, { adet: n, tur, not });
    setSonuc(cevap);
    if (cevap?.ok) { setAdet("1"); setNot(""); }
    setCalisiyor(false);
  };

  const inputStyle = { background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "7px 10px", fontSize: 12.5, fontFamily: "inherit" };

  return (
    <div style={{ marginTop: 12, background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 14 }}>
      <div style={{ fontSize: 11.5, color: THEME.textMuted, marginBottom: 10, lineHeight: 1.5 }}>
        MST SİTESİ STOK DÜŞÜMÜ — istek doğrudan siteye gider, ürüne tek tek girmeye gerek yok.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 10, marginBottom: 10 }}>
        <div>
          <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 3 }}>ADET</div>
          <input value={adet} onChange={(e) => setAdet(e.target.value.replace(/[^0-9]/g, ""))}
            style={{ ...inputStyle, width: "100%", fontFamily: FONT_MONO, boxSizing: "border-box" }} />
        </div>
        <div>
          <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 3 }}>İŞLEM TÜRÜ</div>
          <select value={tur} onChange={(e) => setTur(e.target.value)} style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }}>
            {STOK_DUSUM_TURLERI.map((t) => <option key={t.key} value={t.key}>{t.ad}</option>)}
          </select>
        </div>
      </div>
      <div style={{ fontSize: 11, color: tur === "okuyucu" ? THEME.success : THEME.warn, marginBottom: 10, lineHeight: 1.5 }}>
        {secili.aciklama}
      </div>
      <input value={not} onChange={(e) => setNot(e.target.value)} placeholder="Not (örn: havale — Ahmet Y., 28.07)"
        style={{ ...inputStyle, width: "100%", boxSizing: "border-box", marginBottom: 10 }} />
      <Btn small disabled={calisiyor || !adet} onClick={gonder}>
        {calisiyor ? "Siteye yazılıyor..." : "Stoğu Düş"}
      </Btn>
      {sonuc && (
        <div style={{ marginTop: 10, fontSize: 12, lineHeight: 1.55, color: sonuc.ok ? THEME.success : THEME.danger }}>
          {sonuc.ok ? sonuc.mesaj : sonuc.error}
        </div>
      )}
    </div>
  );
}

function TelifOzetiKutu({ book }) {
  const t = book.telif;
  if (!t || !t.toplamAdet) return (
    <div style={{ fontSize: 11.5, color: THEME.textFaint, padding: "8px 0" }}>Henüz satış yok — telif hesaplanmadı.</div>
  );
  return (
    <div style={{ marginBottom: 12 }}>
      {t.maliyetGirilmemis && (
        <div style={{ background: "rgba(201,162,39,0.12)", border: `1px solid ${THEME.warn}`, borderRadius: 8, padding: "8px 12px", marginBottom: 10, fontSize: 11.5, color: THEME.warn, lineHeight: 1.5 }}>
          ⚠️ Baskı maliyeti girilmemiş — telif olduğundan <b>yüksek</b> görünüyor. Doğru hesap için "Baskı Maliyeti" ile sayfa sayısı / maliyet girin.
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
        {[
          { etiket: "Toplam Telif", deger: t.toplamTelif, renk: THEME.textLight },
          { etiket: "Çekilebilir", deger: t.cekilebilir, renk: THEME.success },
          { etiket: "Kilitli (stok tükenmeden)", deger: t.kilitli, renk: THEME.warn },
        ].map((k, i) => (
          <div key={i} style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 12px" }}>
            <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>{k.etiket}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: k.renk, fontFamily: FONT_MONO }}>{Number(k.deger).toLocaleString("tr-TR")}₺</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============ ALYA Telefon Eşleştirme Önerileri (30 Kas 2026, pano KY3) ============
// ALYA, sözleşmeli yazarların telefonunu gönderir. E-postası birebir tutanlar kendiliğinden işlenir; tutmayanlar
// burada ÖNERİ olur (18 Kas kararı: ad benzerliğiyle otomatik eşleştirme yok). Yönetici tek tıkla onaylar ya da geçer.
function AlyaTelefonOnerileri({ authFetch, flash }) {
  const [veri, setVeri] = useState(null);
  const [busy, setBusy] = useState(false);
  const [acik, setAcik] = useState(true);
  const yukle = async () => {
    try {
      const r = await authFetch("/api/admin/alya-telefon-onerileri");
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) setVeri(d);
    } catch { /* öneri kutusu sessizce gizli kalır */ }
  };
  useEffect(() => { yukle(); }, []);
  const gonder = async (yol, govde) => {
    setBusy(true);
    try {
      const r = await authFetch(`/api/admin/alya-telefon-onerileri/${yol}`, { method: "POST", body: JSON.stringify(govde || {}) });
      const d = await r.json().catch(() => ({}));
      const ok = r.ok && d.ok;
      flash(ok, ok ? (d.mesaj || "Tamam.") : (d.error || "İşlem yapılamadı."));
      if (ok) await yukle();
    } catch { flash(false, "Sunucuya bağlanılamadı."); }
    finally { setBusy(false); }
  };
  if (!veri || !veri.toplam) return null;
  const tel = (t) => { const s = String(t || ""); return s.length === 10 ? `0${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6, 8)} ${s.slice(8)}` : s; };
  return (
    <div style={{ border: `1px solid ${THEME.warn}`, background: THEME.warnBg, borderRadius: 10, padding: "12px 14px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13.5, color: THEME.textLight, fontWeight: 700 }}>ALYA telefon eşleştirme önerileri ({veri.toplam})</div>
        <Btn small variant="ghost" onClick={() => setAcik(!acik)}>{acik ? "Gizle" : "Göster"}</Btn>
      </div>
      <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 4, lineHeight: 1.5 }}>
        ALYA'daki bu kişilerin e-postası panelde birebir bulunamadı. Doğru yazarı sen seçersin; onaylayınca telefon yazara işlenir ve ALYA kitaplarını tanır. Emin değilsen "Geç".
      </div>
      {acik && veri.oneriler.map((o) => (
        <div key={o.id} style={{ border: `1px solid ${THEME.border}`, background: THEME.panelBg, borderRadius: 8, padding: "9px 12px", marginTop: 8 }}>
          <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600 }}>{o.ad || "Adı yok"} <span style={{ color: THEME.textMuted, fontWeight: 400, fontSize: 12 }}>· {tel(o.telefon)}</span></div>
          {o.kitaplar.length > 0 && <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 2 }}>ALYA'daki kitap: {o.kitaplar.join(", ")}</div>}
          {o.adaylar.length === 0 && <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 6 }}>Panelde benzer bir yazar bulunamadı.</div>}
          {o.adaylar.map((c) => (
            <div key={c.yazarId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
              <div style={{ flex: "1 1 220px", minWidth: 0, fontSize: 12.5, color: THEME.textLight }}>
                {c.ad} <span style={{ color: THEME.textMuted, fontSize: 11.5 }}>· benzerlik %{c.puan}{c.kitapEslesti ? " · kitap adı tuttu" : ""}{c.telefonVar ? " · telefonu zaten var" : ""}</span>
                {c.kitaplar.length > 0 && <div style={{ fontSize: 11, color: THEME.textMuted }}>{c.kitaplar.join(", ")}</div>}
              </div>
              <Btn small disabled={busy || c.telefonVar} onClick={() => gonder(`${o.id}/onayla`, { yazarId: c.yazarId })}>Onayla</Btn>
            </div>
          ))}
          <div style={{ marginTop: 8 }}>
            <Btn small variant="ghost" disabled={busy} onClick={() => gonder(`${o.id}/gec`)}>Geç</Btn>
          </div>
        </div>
      ))}
      {acik && veri.toplam > veri.oneriler.length && <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 8 }}>İlk {veri.oneriler.length} öneri gösteriliyor; işledikçe diğerleri gelir.</div>}
    </div>
  );
}

// ============ N11 Eşleştirme Önerisi (18 Kas 2026, yönetim kararı) ============
// N11'de ISBN/stok kodu bulunamazsa sistem artık ismen OTOMATİK eşleştirmez. Benzer ürünler burada
// ÖNERİ olarak çıkar; eşleşme yalnız yöneticinin "onayla" demesiyle kaydedilir. Reddedilen öneri bir daha çıkmaz.
function N11OneriKutusu({ book, authFetch, flash, onYenile }) {
  const [yukleniyor, setYukleniyor] = useState(false);
  const [veri, setVeri] = useState(null);
  const [hata, setHata] = useState("");
  const [busy, setBusy] = useState(false);

  const ara = async () => {
    setYukleniyor(true); setHata("");
    try {
      const r = await authFetch(`/api/admin/books/${book.id}/n11-oneri`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setVeri(null); setHata(d.error || "N11 araması yapılamadı."); }
      else setVeri(d);
    } catch { setVeri(null); setHata("Sunucuya bağlanılamadı."); }
    finally { setYukleniyor(false); }
  };

  const gonder = async (yol, govde, basarili) => {
    setBusy(true);
    try {
      const r = await authFetch(`/api/admin/books/${book.id}/${yol}`, { method: "POST", body: JSON.stringify(govde) });
      const d = await r.json().catch(() => ({}));
      const ok = r.ok && d.ok;
      flash(ok, ok ? (d.mesaj || basarili) : (d.error || "İşlem yapılamadı."));
      if (ok) { await ara(); if (onYenile) onYenile(); }
    } catch { flash(false, "Sunucuya bağlanılamadı."); }
    finally { setBusy(false); }
  };

  const sifirla = () => {
    if (!window.confirm(`"${book.title}" için N11 satırı sıfırlanacak: stok başlangıca döner, N11 satışı 0 olur. MST ve diğer pazar yerlerine dokunulmaz. Onaylıyor musun?`)) return;
    gonder("n11-reddet", { sifirla: true }, "N11 satırı sıfırlandı.");
  };

  const kutu = (renk, bg) => ({ background: bg, border: `1px solid ${renk}`, borderRadius: 8, padding: "9px 12px", fontSize: 12.5, color: THEME.textLight, lineHeight: 1.55, marginTop: 10 });

  return (
    <div style={{ borderTop: `1px solid ${THEME.border}`, marginTop: 12, paddingTop: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 11.5, color: THEME.textFaint, lineHeight: 1.5, flex: "1 1 260px" }}>
          N11 eşleştirmesi yalnız ISBN / stok kodu ile yapılır. İsim benzerliği kendiliğinden eşleştirmez: benzer ürünleri aratıp sen onaylarsın. Onayladığın eşleşme KOD alanına yazılır.
        </div>
        <Btn small variant="ghost" disabled={yukleniyor || busy} onClick={ara}>{yukleniyor ? "Aranıyor..." : "🔎 N11'de ara"}</Btn>
      </div>
      {hata && <div style={kutu(THEME.danger, THEME.dangerBg)}>{hata}</div>}
      {veri && veri.durum === "eslesti" && (
        <div style={kutu(THEME.success, THEME.successBg)}>✓ N11'de eşleşti: <b>{veri.urun && veri.urun.ad}</b> · N11 stoğu {veri.urun && veri.urun.stok}</div>
      )}
      {veri && veri.durum === "eslesmedi" && (
        <div>
          <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 10 }}>
            Bu kitap N11'de ISBN / stok koduyla bulunamadı.{veri.kodGirilmis ? " (Bu kitap için bir N11 kodu girilmiş ama N11'de o ürün görünmüyor.)" : ""}
          </div>
          {veri.supheli && veri.kayit && (
            <div style={kutu(THEME.warn, THEME.warnBg)}>
              <b>Dikkat:</b> kayıtta N11 için stok {veri.kayit.stok}, satış {veri.kayit.satis} görünüyor (başlangıç {veri.kayit.baslangic == null ? "—" : veri.kayit.baslangic}). Kitap N11'de gerçekten yoksa bu satış hayalidir; satırı sıfırlayabilirsin.
              <div style={{ marginTop: 8 }}>
                <Btn small variant="danger" disabled={busy} onClick={sifirla}>N11'de bu kitap yok — satırı sıfırla</Btn>
              </div>
            </div>
          )}
          {(veri.adaylar || []).length === 0 && <div style={{ fontSize: 12.5, color: THEME.textMuted, marginTop: 8 }}>İsim olarak benzer bir N11 ürünü bulunamadı.</div>}
          {(veri.adaylar || []).map((a) => (
            <div key={a.anahtar} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", border: `1px solid ${THEME.border}`, background: THEME.panelBg, borderRadius: 8, padding: "9px 12px", marginTop: 8 }}>
              <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                <div style={{ fontSize: 13, color: THEME.textLight, fontWeight: 600, wordBreak: "break-word" }}>{a.ad}</div>
                <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 2 }}>N11 stoğu {a.stok} · isim benzerliği %{a.benzerlik}{a.kod ? ` · N11 kodu ${a.kod}` : ""}</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <Btn small variant="success" disabled={busy} onClick={() => gonder("n11-onayla", { anahtar: a.anahtar }, "Eşleşme onaylandı.")}>✓ Bu ürün, onayla</Btn>
                <Btn small variant="ghost" disabled={busy} onClick={() => gonder("n11-reddet", { anahtar: a.anahtar }, "Öneri reddedildi.")}>✗ Değil</Btn>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============ Kitap Eşleştirme & Satış Editörü (başlangıç stok + platform kodları) ============
function MatchingEditor({ book, onSave, flash, authFetch, onYenile }) {
  const PLATFORMS = [
    { key: "mst", label: "MST (WooCommerce)" },
    { key: "trendyol", label: "Trendyol" },
    { key: "n11", label: "N11" },
    { key: "hepsiburada", label: "Hepsiburada" },
    { key: "pazarama", label: "Pazarama" },
    { key: "idefix", label: "İdefix" },
  ];
  const bas = book.baslangicStok || {};
  const kod = book.platformCodes || {};
  const kalan = book.kalanStok || {};
  const [baslangic, setBaslangic] = useState(() => {
    const o = {}; PLATFORMS.forEach((p) => { o[p.key] = bas[p.key] != null ? String(bas[p.key]) : ""; }); return o;
  });
  const [kodlar, setKodlar] = useState(() => {
    const o = {}; PLATFORMS.forEach((p) => { o[p.key] = kod[p.key] || ""; }); return o;
  });
  const [busy, setBusy] = useState(false);
  // Panelden onaylanan N11 eşleşmesi book.platformCodes'a yazılır; alan eski değerde kalırsa
  // sonraki "Kaydet" onu silerdi. Sunucudaki kodlar değişince alanı yeniden doldur.
  const kodImza = JSON.stringify(book.platformCodes || {});
  useEffect(() => {
    const k = book.platformCodes || {};
    const o = {}; PLATFORMS.forEach((p) => { o[p.key] = k[p.key] || ""; });
    setKodlar(o);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kodImza]);

  const kaydet = async () => {
    setBusy(true);
    try {
      const baslangicStok = {}, platformCodes = {};
      PLATFORMS.forEach((p) => {
        if (baslangic[p.key] !== "") baslangicStok[p.key] = parseInt(baslangic[p.key], 10);
        platformCodes[p.key] = kodlar[p.key].trim(); // boş = override sil
      });
      const d = await onSave(book.id, { baslangicStok, platformCodes });
      flash(d?.ok, d?.ok ? "Eşleştirme kaydedildi. Bir sonraki senkronda satışlar hesaplanır." : (d?.error || "Hata"));
    } catch { flash(false, "Sunucuya bağlanılamadı."); } finally { setBusy(false); }
  };

  return (
    <div style={{ background: THEME.panelBgAlt, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: 16, marginBottom: 14 }}>
      <div style={{ fontSize: 11, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 4 }}>EŞLEŞTİRME & SATIŞ HESABI</div>
      <div style={{ fontSize: 11.5, color: THEME.textFaint, marginBottom: 12, lineHeight: 1.5 }}>
        Satış = Başlangıç stok − Mevcut stok. Platform kodu boşsa ISBN kullanılır; farklıysa (örn. Hepsiburada) o platforma özel kod girin.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr 1.3fr", gap: 8, alignItems: "center", fontSize: 10.5, color: THEME.textMuted, marginBottom: 6 }}>
        <div>PLATFORM</div><div>BAŞLANGIÇ</div><div>MEVCUT (kalan)</div><div>KOD (ISBN'den farklıysa)</div>
      </div>
      {PLATFORMS.map((p) => (
        <div key={p.key} style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr 1.3fr", gap: 8, alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontSize: 12.5, color: THEME.textLight }}>{p.label}</div>
          <input style={{ ...inputStyle, padding: "5px 8px", fontSize: 12 }} value={baslangic[p.key]} onChange={(e) => setBaslangic({ ...baslangic, [p.key]: e.target.value.replace(/[^0-9]/g, "") })} placeholder="—" />
          <div style={{ fontSize: 12.5, color: THEME.textMuted, fontFamily: FONT_MONO }}>{kalan[p.key] != null ? kalan[p.key] : "—"}</div>
          <input style={{ ...inputStyle, padding: "5px 8px", fontSize: 12, fontFamily: FONT_MONO }} value={kodlar[p.key]} onChange={(e) => setKodlar({ ...kodlar, [p.key]: e.target.value })} placeholder="ISBN kullanılır" />
        </div>
      ))}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
        <Btn small disabled={busy} onClick={kaydet}>{busy ? "Kaydediliyor..." : "Kaydet"}</Btn>
      </div>
      {authFetch && <N11OneriKutusu book={book} authFetch={authFetch} flash={flash} onYenile={onYenile} />}
    </div>
  );
}

// ============ Giriş Bilgileri Paneli ============
function CredentialsPanel({ author, onSave, flash, onClose }) {
  const [name, setName] = useState(author.name || "");
  const [title, setTitle] = useState(author.title || "");
  const [plan, setPlan] = useState(author.plan || "standart");
  const [username, setUsername] = useState(author.username || "");
  const [email, setEmail] = useState(author.email || "");
  const [yeniSifre, setYeniSifre] = useState("");
  const [busy, setBusy] = useState(false);
  // EKLENDİ (14 Kas 2026 — ALYA köprüsü): yazarın WhatsApp telefonu. ALYA,
  // WhatsApp'tan yazan kişiyi bu numarayla yazar hesabına eşler. Ayrı uçtan
  // (alya-kopru.js: /admin/authors/:id/telefon) okunur ve kaydedilir.
  const [telefon, setTelefon] = useState("");
  const [telefonIlk, setTelefonIlk] = useState(null);
  const [telBusy, setTelBusy] = useState(false);
  useEffect(() => {
    let iptal = false;
    (async () => {
      try {
        const d = await onSave(author.id, { __telefonOku: true });
        if (!iptal && d && d.ok) { setTelefon(d.telefon || ""); setTelefonIlk(d.telefon || ""); }
      } catch { /* köprü dosyası yayında değilse alan boş kalır */ }
    })();
    return () => { iptal = true; };
  }, [author.id]);
  const telefonKaydet = async () => {
    setTelBusy(true);
    try {
      const d = await onSave(author.id, { __telefon: telefon.trim() });
      if (d && d.ok) { setTelefon(d.telefon || ""); setTelefonIlk(d.telefon || ""); flash(true, d.mesaj || "Telefon kaydedildi."); }
      else flash(false, d?.error || "Telefon kaydedilemedi.");
    } catch { flash(false, "Sunucuya bağlanılamadı."); }
    finally { setTelBusy(false); }
  };

  const kaydet = async () => {
    setBusy(true);
    try {
      const body = {};
      if (name.trim() && name.trim() !== author.name) body.name = name.trim();
      if (title.trim() !== (author.title || "")) body.title = title.trim();
      if (plan !== author.plan) body.plan = plan;
      if (username.trim() && username.trim() !== author.username) body.username = username.trim();
      if (email.trim() && email.trim() !== author.email) body.email = email.trim();
      if (yeniSifre) body.yeniSifre = yeniSifre;
      if (!Object.keys(body).length) { flash(false, "Değişiklik yok."); setBusy(false); return; }
      const data = await onSave(author.id, body);
      if (data && data.ok) { flash(true, data.mesaj || "Güncellendi."); setYeniSifre(""); }
      else flash(false, data?.error || "Güncellenemedi.");
    } catch { flash(false, "Sunucuya bağlanılamadı."); }
    finally { setBusy(false); }
  };

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: 18, marginBottom: 22 }}>
      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 12 }}>YAZAR BİLGİLERİ</div>

      {/* Kimlik bilgileri — yanlış girişleri buradan düzeltebilirsiniz */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 12 }}>
        <Field label="AD SOYAD"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="UNVAN"><input style={inputStyle} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Bey / Hanım" /></Field>
        <Field label="PAKET">
          <select style={inputStyle} value={plan} onChange={(e) => setPlan(e.target.value)}>
            {PAKET_SECENEKLERI.map((p) => <option key={p.kod} value={p.kod}>{p.ad}</option>)}
          </select>
        </Field>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr auto", gap: 12, alignItems: "end" }}>
        <Field label="WHATSAPP TELEFONU (ALYA yazarı bu numaradan tanır)">
          <input style={{ ...inputStyle, fontFamily: FONT_MONO }} value={telefon} onChange={(e) => setTelefon(e.target.value)} placeholder="0532 111 22 33" inputMode="tel" />
        </Field>
        <div style={{ paddingBottom: 14 }}>
          <Btn small disabled={telBusy || telefonIlk === null || telefon.trim() === (telefonIlk || "")} onClick={telefonKaydet}>{telBusy ? "Kaydediliyor..." : "Telefonu kaydet"}</Btn>
        </div>
      </div>
      <div style={{ fontSize: 11, color: THEME.textFaint, margin: "-8px 0 12px" }}>{telefonIlk === null ? "Telefon alanı için arka uçtaki ALYA köprüsü dosyasının yayında olması gerekir." : "Boş bırakıp kaydederseniz telefon silinir. Aynı numara iki yazara verilemez."}</div>

      <div style={{ height: 1, background: THEME.divider, margin: "6px 0 14px" }} />
      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 12 }}>GİRİŞ BİLGİLERİ</div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="KULLANICI ADI"><input style={{ ...inputStyle, fontFamily: FONT_MONO }} value={username} onChange={(e) => setUsername(e.target.value)} /></Field>
        <Field label="E-POSTA"><input style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      </div>
      <Field label="YENİ ŞİFRE (belirlemek için yaz, boş bırakırsan değişmez)">
        <input style={{ ...inputStyle, fontFamily: FONT_MONO }} value={yeniSifre} onChange={(e) => setYeniSifre(e.target.value)} placeholder="En az 4 hane" />
      </Field>
      <div style={{ fontSize: 11, color: THEME.textFaint, margin: "-4px 0 12px" }}>Not: Şifreler güvenlik için gizli tutulur; eskisini göremezsin ama yenisini belirleyebilirsin.</div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <Btn variant="ghost" small onClick={onClose}>Kapat</Btn>
        <Btn disabled={busy} onClick={kaydet}>{busy ? "Kaydediliyor..." : "Kaydet"}</Btn>
      </div>
    </div>
  );
}

// ============ GÖREV TAKİP (CRM) ============
// Tüm kitapların bekleyen işleri tek ekranda: kim nerede takıldı, ne gecikti?
function GorevTakip({ authFetch, onSelectAuthor }) {
  const [veri, setVeri] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [filtre, setFiltre] = useState("surecte"); // surecte | gecikmis | takilan | onay | yayinda | hepsi
  const [islemde, setIslemde] = useState(null);    // bookId
  const [msg, setMsg] = useState(null);            // {bookId, ok, text}
  const [acikKitap, setAcikKitap] = useState(null); // adım listesi açık olan kitap
  const [sirala, setSirala] = useState("oncelik");  // oncelik | gecikme | ilerleme | kitap | yazar | yeni
  const [yenile, setYenile] = useState(0);

  useEffect(() => {
    let iptal = false;
    setYukleniyor(true);
    authFetch("/api/admin/gorev-takip")
      .then((r) => r.json())
      .then((d) => { if (!iptal) { setVeri(d); setYukleniyor(false); } })
      .catch(() => { if (!iptal) { setVeri(null); setYukleniyor(false); } });
    return () => { iptal = true; };
  }, [yenile]);

  // Tek adımı bağımsız işaretle — süreç sıralı değildir
  const adimIsaretle = async (bookId, stageKey, status, adimLabel) => {
    setIslemde(bookId); setMsg(null);
    try {
      const r = await authFetch(`/api/admin/books/${bookId}/stage`, {
        method: "PATCH", body: JSON.stringify({ stageKey, status }),
      });
      const d = await r.json();
      if (d.ok) {
        const durumMetin = status === "tamamlandi" ? "tamamlandı" : status === "devam" ? "devam ediyor" : status === "atlandi" ? "atlandı" : "beklemede";
        setMsg({ bookId, ok: true, text: d.hediye ? `"${adimLabel}" ${durumMetin}. ${d.hediye}` : `"${adimLabel}" ${durumMetin}.` });
        setYenile((n) => n + 1);
      } else {
        setMsg({ bookId, ok: false, text: d.error || "İşlem yapılamadı." });
      }
    } catch { setMsg({ bookId, ok: false, text: "Sunucuya bağlanılamadı." }); }
    finally { setIslemde(null); }
  };

  if (yukleniyor) return <div style={{ color: THEME.textMuted, fontSize: 13 }}>Görevler yükleniyor...</div>;
  if (!veri?.ok) return <div style={{ color: THEME.danger, fontSize: 13 }}>Görev listesi alınamadı.</div>;

  const { kitaplar = [], ozet = {}, hedefSure = 30 } = veri;
  const filtreli = kitaplar.filter((k) => {
    if (filtre === "hepsi") return true;
    if (filtre === "surecte") return !k.yayinda;
    if (filtre === "gecikmis") return k.gecikmis;
    if (filtre === "takilan") return k.takildi;
    if (filtre === "onay") return k.onayBekliyor;
    if (filtre === "yayinda") return k.yayinda;
    return true;
  }).sort((x, y) => {
    const tr = (a, b) => String(a || "").localeCompare(String(b || ""), "tr");
    switch (sirala) {
      case "gecikme":  // en çok geciken önce
        return (x.kalanGun ?? 999) - (y.kalanGun ?? 999);
      case "ilerleme": // en az ilerleyen önce
        return (x.yuzde || 0) - (y.yuzde || 0);
      case "kitap":
        return tr(x.title, y.title);
      case "yazar":
        return tr(x.yazar, y.yazar);
      case "yeni":     // en uzun süredir devam eden önce
        return (y.gecenGun || 0) - (x.gecenGun || 0);
      case "oncelik":
      default:         // gecikmiş → takılan → onay bekleyen → diğerleri
        if (x.yayinda !== y.yayinda) return x.yayinda ? 1 : -1;
        if (x.gecikmis !== y.gecikmis) return x.gecikmis ? -1 : 1;
        if (x.takildi !== y.takildi) return x.takildi ? -1 : 1;
        if (x.onayBekliyor !== y.onayBekliyor) return x.onayBekliyor ? -1 : 1;
        return (y.adimGun || 0) - (x.adimGun || 0);
    }
  });

  const kart = (etiket, deger, renk, key) => (
    <div onClick={() => setFiltre(key)} style={{
      background: filtre === key ? renk : THEME.panelBg,
      border: `1px solid ${filtre === key ? renk : THEME.border}`,
      borderRadius: 8, padding: "10px 12px", cursor: "pointer", flex: 1, minWidth: 96,
    }}>
      <div style={{ fontSize: 10, color: filtre === key ? THEME.onAccent : THEME.textMuted, marginBottom: 3 }}>{etiket}</div>
      <div style={{ fontSize: 19, fontWeight: 700, fontFamily: FONT_MONO, color: filtre === key ? THEME.onAccent : renk }}>{deger}</div>
    </div>
  );

  return (
    <div>
      <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 20, margin: "0 0 4px" }}>Görev Takip</h2>
      <div style={{ fontSize: 12, color: THEME.textMuted, marginBottom: 14 }}>
        Yayın süreci {veri.asamalar?.length || 17} adımdan oluşur · hedef süre {hedefSure} gün
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {kart("SÜREÇTE", ozet.surecte || 0, THEME.cyan, "surecte")}
        {kart("GECİKMİŞ", ozet.gecikmis || 0, THEME.danger, "gecikmis")}
        {kart("TAKILAN", ozet.takilan || 0, THEME.warn, "takilan")}
        {kart("ONAY BEKLİYOR", ozet.onayBekleyen || 0, THEME.secondary, "onay")}
        {kart("YAYINDA", ozet.yayinda || 0, THEME.success, "yayinda")}
        {kart("TÜMÜ", ozet.toplam || 0, THEME.textMuted, "hepsi")}
      </div>

      {/* SIRALAMA */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
        <span style={{ fontSize: 11.5, color: THEME.textMuted }}>Sırala:</span>
        {[
          ["oncelik", "Öncelik"],
          ["gecikme", "En çok geciken"],
          ["ilerleme", "En az ilerleyen"],
          ["yeni", "En uzun süredir"],
          ["kitap", "Kitap adı"],
          ["yazar", "Yazar adı"],
        ].map(([k, l]) => (
          <span key={k} onClick={() => setSirala(k)} style={{
            padding: "4px 10px", borderRadius: 5, fontSize: 11.5, cursor: "pointer",
            background: sirala === k ? THEME.cyan : "transparent",
            color: sirala === k ? THEME.onAccent : THEME.textMuted,
            border: `1px solid ${sirala === k ? THEME.cyan : THEME.border}`,
            fontWeight: sirala === k ? 700 : 500,
          }}>{l}</span>
        ))}
        <span style={{ fontSize: 11, color: THEME.textFaint, marginLeft: "auto" }}>
          {filtreli.length} kitap
        </span>
      </div>

      {filtreli.length === 0 ? (
        <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "22px 16px", textAlign: "center", color: THEME.textMuted, fontSize: 13 }}>
          Bu filtrede kitap yok.
        </div>
      ) : filtreli.map((k) => (
        <div key={k.bookId} style={{
          background: THEME.panelBg,
          border: `1px solid ${k.gecikmis ? THEME.danger : k.takildi ? THEME.warn : THEME.border}`,
          borderLeft: `4px solid ${k.yayinda ? THEME.success : k.gecikmis ? THEME.danger : k.takildi ? THEME.warn : THEME.cyan}`,
          borderRadius: 8, padding: "12px 14px", marginBottom: 10,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 240px" }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: THEME.textLight }}>{k.title}</div>
              <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>
                <span onClick={() => onSelectAuthor && onSelectAuthor(k.authorId)} style={{ color: THEME.cyan, cursor: "pointer" }}>{k.yazar}</span>
                {" · "}{String(k.plan || "").toUpperCase()}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: k.yayinda ? THEME.success : THEME.textLight }}>
                {k.aktifAdimLabel}
              </div>
              <div style={{ fontSize: 11, color: THEME.textMuted, marginTop: 2 }}>
                {k.tamamlanan}/{k.toplamAdim} adım · %{k.yuzde}
              </div>
            </div>
          </div>

          {/* İlerleme çubuğu */}
          <div style={{ height: 6, background: THEME.panelBgAlt, borderRadius: 3, overflow: "hidden", margin: "10px 0 8px" }}>
            <div style={{ height: "100%", width: `${k.yuzde}%`, background: k.yayinda ? THEME.success : k.gecikmis ? THEME.danger : THEME.cyan }} />
          </div>

          {/* Uyarı etiketleri */}
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", fontSize: 11, marginBottom: 8 }}>
            {!k.yayinda && (
              <span style={{ color: k.gecikmis ? THEME.danger : THEME.textMuted }}>
                {k.gecikmis ? `⚠ ${Math.abs(k.kalanGun)} gün gecikmiş` : `${k.kalanGun} gün kaldı`}
              </span>
            )}
            {k.takildi && <span style={{ color: THEME.warn, fontWeight: 600 }}>⏸ {k.adimGun} gündür aynı adımda</span>}
            {k.onayBekliyor && <span style={{ color: THEME.secondary, fontWeight: 600 }}>✋ Yazar onayı bekliyor</span>}
            {k.hediyeVerildi && <span style={{ color: THEME.success }}>🎁 Hediye gönderildi</span>}
            {k.redaksiyonIstendi && <span style={{ color: THEME.textMuted }}>📝 Redaksiyon dahil</span>}
          </div>

          {/* İŞLEM ALANI — adımlar bağımsız işaretlenir, sıra zorunlu değildir */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", borderTop: `1px solid ${THEME.divider}`, paddingTop: 9 }}>
            <Btn small variant={acikKitap === k.bookId ? "success" : "ghost"}
              onClick={() => setAcikKitap(acikKitap === k.bookId ? null : k.bookId)}>
              {acikKitap === k.bookId ? "Adımları gizle" : "⚙ Adımları yönet"}
            </Btn>
            <Btn small variant="ghost" onClick={() => onSelectAuthor && onSelectAuthor(k.authorId)}>
              Yazar detayı
            </Btn>
            {!k.yayinda && (
              <span style={{ fontSize: 11, color: THEME.textFaint }}>
                Yazar uygulaması "Yayında" işaretlenince açılır
              </span>
            )}
          </div>

          {/* ADIM YÖNETİMİ — her adım bağımsız */}
          {acikKitap === k.bookId && (
            <div style={{ marginTop: 10, background: THEME.panelBgAlt, borderRadius: 6, padding: "10px 12px" }}>
              <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 8, lineHeight: 1.5 }}>
                Süreç <b style={{ color: THEME.textLight }}>sıralı değildir</b> — her adımı bağımsız işaretleyebilirsiniz.
                Adımın yanındaki butonlara tıklayın.
              </div>
              {(veri.asamalar || []).map((a, i) => {
                const durum = k.adimlar?.[a.key]?.status || "beklemede";
                const onayli = ONAY_ADIMLARI.includes(a.key);
                const renk = durum === "tamamlandi" ? THEME.success
                  : durum === "devam" ? THEME.cyan
                  : durum === "atlandi" ? THEME.textFaint : THEME.textMuted;
                const simge = durum === "tamamlandi" ? "✓" : durum === "devam" ? "▶" : durum === "atlandi" ? "–" : "○";
                const yayinAdimi = a.key === "yayin";
                return (
                  <div key={a.key} style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8,
                    padding: "6px 8px", borderRadius: 4, marginBottom: 2,
                    background: durum === "devam" ? THEME.successBg : yayinAdimi ? THEME.warnBg : "transparent",
                    border: yayinAdimi ? `1px solid ${THEME.warn}` : "1px solid transparent",
                  }}>
                    <span style={{ color: renk, fontSize: 12, flex: 1 }}>
                      {simge} {i + 1}. {a.label}
                      {yayinAdimi && <b style={{ color: THEME.warn, fontSize: 10, marginLeft: 6 }}>← yazar erişimi</b>}
                    </span>
                    {onayli ? (
                      <span style={{ fontSize: 10, color: THEME.secondary, whiteSpace: "nowrap" }}>yazar onaylar</span>
                    ) : (
                      <span style={{ display: "flex", gap: 4 }}>
                        {durum !== "tamamlandi" && (
                          <span onClick={() => islemde !== k.bookId && adimIsaretle(k.bookId, a.key, "tamamlandi", a.label)}
                            style={{ fontSize: 10, padding: "3px 7px", borderRadius: 4, cursor: "pointer",
                              background: THEME.successBg, color: THEME.success, fontWeight: 600 }}>✓ Bitti</span>
                        )}
                        {durum !== "devam" && durum !== "tamamlandi" && (
                          <span onClick={() => islemde !== k.bookId && adimIsaretle(k.bookId, a.key, "devam", a.label)}
                            style={{ fontSize: 10, padding: "3px 7px", borderRadius: 4, cursor: "pointer",
                              background: THEME.panelBg, color: THEME.cyan, border: `1px solid ${THEME.border}` }}>▶ Başlat</span>
                        )}
                        {durum !== "beklemede" && (
                          <span onClick={() => islemde !== k.bookId && adimIsaretle(k.bookId, a.key, "beklemede", a.label)}
                            style={{ fontSize: 10, padding: "3px 7px", borderRadius: 4, cursor: "pointer",
                              background: THEME.panelBg, color: THEME.textMuted, border: `1px solid ${THEME.border}` }}>↺ Geri al</span>
                        )}
                        {durum !== "atlandi" && durum !== "tamamlandi" && (
                          <span onClick={() => islemde !== k.bookId && adimIsaretle(k.bookId, a.key, "atlandi", a.label)}
                            style={{ fontSize: 10, padding: "3px 7px", borderRadius: 4, cursor: "pointer",
                              background: THEME.panelBg, color: THEME.textFaint, border: `1px solid ${THEME.border}` }}>– Atla</span>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {msg && msg.bookId === k.bookId && (
            <div style={{ marginTop: 8, fontSize: 11.5, padding: "6px 10px", borderRadius: 5,
              color: msg.ok ? THEME.success : THEME.danger,
              background: msg.ok ? THEME.successBg : THEME.dangerBg }}>{msg.text}</div>
          )}
        </div>
      ))}
    </div>
  );
}

// ============ İndirimli & Hediye Kayıtları Paneli ============
// Yazar detayında: hangi kitap, kaç adet, hediye mi indirimli mi, neden verildi.
function IndirimliHediyePanel({ author, authFetch }) {
  const [veri, setVeri] = useState(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [filtre, setFiltre] = useState("hepsi"); // hepsi | indirimli | hediye
  const [iptalEdilen, setIptalEdilen] = useState(null); // iptal formu açık olan kayıt id
  const [iptalSebep, setIptalSebep] = useState("");
  const [islemMsg, setIslemMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [yenile, setYenile] = useState(0);

  useEffect(() => {
    let iptal = false;
    setYukleniyor(true);
    authFetch(`/api/admin/authors/${author.id}/indirimli-hediye`)
      .then((r) => r.json())
      .then((d) => { if (!iptal) { setVeri(d); setYukleniyor(false); } })
      .catch(() => { if (!iptal) { setVeri(null); setYukleniyor(false); } });
    return () => { iptal = true; };
  }, [author.id, yenile]);

  // Kaydı iptal et (kayıt kalır, telife girmez)
  const kaydiIptalEt = async (id) => {
    if (!iptalSebep.trim()) { setIslemMsg({ ok: false, text: "İptal sebebi yazın." }); return; }
    setBusy(true); setIslemMsg(null);
    try {
      const r = await authFetch(`/api/admin/discount/${id}/iptal`, {
        method: "PATCH", body: JSON.stringify({ sebep: iptalSebep.trim() }),
      });
      const d = await r.json();
      if (d.ok) {
        setIslemMsg({ ok: true, text: d.mesaj || "İptal edildi." });
        setIptalEdilen(null); setIptalSebep(""); setYenile((n) => n + 1);
      } else setIslemMsg({ ok: false, text: d.error || "İptal edilemedi." });
    } catch { setIslemMsg({ ok: false, text: "Sunucuya bağlanılamadı." }); }
    finally { setBusy(false); }
  };

  // Kaydı kalıcı sil (geri alınamaz)
  const kaydiSil = async (id, adet, tur) => {
    const etiket = tur === "hediye" ? "hediye" : "indirimli alım";
    if (!window.confirm(`${adet} adetlik ${etiket} kaydı KALICI olarak silinecek.\n\nBu işlem geri alınamaz. Kayıt geçmişte kalmaz.\n\nDevam edilsin mi?`)) return;
    setBusy(true); setIslemMsg(null);
    try {
      const r = await authFetch(`/api/admin/discount/${id}`, { method: "DELETE" });
      const d = await r.json();
      if (d.ok) { setIslemMsg({ ok: true, text: d.mesaj || "Silindi." }); setYenile((n) => n + 1); }
      else setIslemMsg({ ok: false, text: d.error || "Silinemedi." });
    } catch { setIslemMsg({ ok: false, text: "Sunucuya bağlanılamadı." }); }
    finally { setBusy(false); }
  };

  if (yukleniyor) return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 18, marginBottom: 22, color: THEME.textMuted, fontSize: 13 }}>
      Kayıtlar yükleniyor...
    </div>
  );

  const kayitlar = veri?.kayitlar || [];
  const ozet = veri?.ozet || { indirimliAdet: 0, hediyeAdet: 0 };
  const gosterilen = filtre === "hepsi" ? kayitlar : kayitlar.filter((k) => k.tur === filtre);

  const durumEtiket = (s) => s === "onaylandi" ? "Onaylandı" : s === "bekliyor" ? "Bekliyor" : s === "reddedildi" ? "Reddedildi" : s === "iptal" ? "İPTAL EDİLDİ" : s;
  const durumRenk = (s) => s === "onaylandi" ? THEME.success : s === "bekliyor" ? THEME.warn : s === "iptal" ? THEME.textFaint : THEME.danger;

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 18, marginBottom: 22 }}>
      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 12 }}>İNDİRİMLİ ALIM & HEDİYE KAYITLARI</div>

      {/* Özet — ikisi de telif hesabından düşülür (gerçek satış değil) */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
        <div style={{ background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 12px" }}>
          <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 3 }}>🏷️ İNDİRİMLİ</div>
          <div style={{ fontSize: 17, fontWeight: 700, color: THEME.textLight, fontFamily: FONT_MONO }}>{ozet.indirimliAdet} adet</div>
        </div>
        <div style={{ background: THEME.warnBg, border: `1px solid ${THEME.warn}`, borderRadius: 8, padding: "10px 12px" }}>
          <div style={{ fontSize: 10.5, color: THEME.warn, marginBottom: 3 }}>
            🎁 HEDİYE {ozet.hediyeKota != null && <span style={{ opacity: 0.85 }}>· kota {ozet.hediyeKota}</span>}
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, color: THEME.warn, fontFamily: FONT_MONO }}>
            {ozet.hediyeAdet} adet
            {ozet.hediyeKota > 0 && (
              <span style={{ fontSize: 11.5, fontWeight: 600, marginLeft: 8, color: ozet.hediyeAsim > 0 ? THEME.danger : THEME.textMuted }}>
                {ozet.hediyeAsim > 0 ? `⚠ ${ozet.hediyeAsim} aşım` : `${ozet.hediyeKalan} hak kaldı`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Telif etkisi + elle stok düşme hatırlatması */}
      <div style={{ background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "9px 12px", marginBottom: 14, fontSize: 11.5, color: THEME.textMuted, lineHeight: 1.6 }}>
        <b style={{ color: THEME.textLight }}>Telif:</b> Her iki tür de telif hesabından düşülür — gerçek satış olmadıkları için yazar bu kitaplardan telif kazanmaz.<br />
        <b style={{ color: THEME.warn }}>Stok:</b> Bu kayıtlar stoğu <b>otomatik düşürmez</b>. MST Yayıncılık sitesinden stoğu <b>elle düşmeniz</b> gerekir.
      </div>

      {/* Filtre */}
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        {[["hepsi", "Hepsi"], ["indirimli", "🏷️ İndirimli"], ["hediye", "🎁 Hediye"]].map(([k, l]) => (
          <div key={k} onClick={() => setFiltre(k)} style={{
            padding: "5px 12px", borderRadius: 6, fontSize: 12, cursor: "pointer",
            background: filtre === k ? THEME.cyan : "transparent",
            color: filtre === k ? THEME.onAccent : THEME.textMuted,
            border: `1px solid ${filtre === k ? THEME.cyan : THEME.border}`,
            fontWeight: filtre === k ? 700 : 500,
          }}>{l}</div>
        ))}
      </div>

      {islemMsg && (
        <div style={{ marginBottom: 10, fontSize: 12.5, padding: "7px 11px", borderRadius: 6,
          color: islemMsg.ok ? THEME.success : THEME.danger,
          background: islemMsg.ok ? THEME.successBg : THEME.dangerBg }}>
          {islemMsg.text}
        </div>
      )}

      {gosterilen.length === 0 ? (
        <div style={{ fontSize: 12.5, color: THEME.textFaint, padding: "10px 0" }}>
          {filtre === "hepsi" ? "Bu yazara ait kayıt yok." : `Bu türde kayıt yok.`}
        </div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
          <thead>
            <tr style={{ background: THEME.panelBgAlt, textAlign: "left" }}>
              {["Tür", "Kitap", "Adet", "Sebep", "Durum", "Tarih", "İşlem"].map((h) => (
                <th key={h} style={{ padding: "8px 10px", fontSize: 10.5, color: THEME.textMuted, fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {gosterilen.map((k) => {
              const iptalli = k.status === "iptal";
              return (
              <React.Fragment key={k.id}>
              <tr style={{ borderTop: `1px solid ${THEME.divider}`, opacity: iptalli ? 0.55 : 1 }}>
                <td style={{ padding: "9px 10px" }}>
                  <span style={{
                    padding: "2px 7px", borderRadius: 4, fontSize: 10.5, fontWeight: 700,
                    background: k.tur === "hediye" ? THEME.warnBg : THEME.successBg,
                    color: k.tur === "hediye" ? THEME.warn : THEME.success,
                    textDecoration: iptalli ? "line-through" : "none",
                  }}>{k.tur === "hediye" ? "🎁 HEDİYE" : "🏷️ İNDİRİMLİ"}</span>
                </td>
                <td style={{ padding: "9px 10px", color: THEME.textLight, textDecoration: iptalli ? "line-through" : "none" }}>
                  {k.kitap || <span style={{ color: THEME.danger }}>⚠ Kitap seçilmemiş</span>}
                </td>
                <td style={{ padding: "9px 10px", color: THEME.textLight, fontFamily: FONT_MONO, fontWeight: 700, textDecoration: iptalli ? "line-through" : "none" }}>{k.quantity}</td>
                <td style={{ padding: "9px 10px", color: THEME.textMuted }}>{k.sebep || k.note || "—"}</td>
                <td style={{ padding: "9px 10px", color: durumRenk(k.status), fontWeight: 600 }}>{durumEtiket(k.status)}</td>
                <td style={{ padding: "9px 10px", color: THEME.textFaint, fontSize: 11.5 }}>
                  {k.created_at ? new Date(k.created_at).toLocaleDateString("tr-TR") : "—"}
                </td>
                <td style={{ padding: "9px 10px", whiteSpace: "nowrap" }}>
                  {!iptalli && (
                    <span
                      onClick={() => { setIptalEdilen(iptalEdilen === k.id ? null : k.id); setIptalSebep(""); setIslemMsg(null); }}
                      style={{ color: THEME.warn, cursor: "pointer", fontSize: 11.5, fontWeight: 600, marginRight: 10 }}
                      title="Kaydı iptal et — kayıt kalır, telife girmez"
                    >İptal</span>
                  )}
                  <span
                    onClick={() => !busy && kaydiSil(k.id, k.quantity, k.tur)}
                    style={{ color: THEME.danger, cursor: busy ? "default" : "pointer", fontSize: 11.5, fontWeight: 600 }}
                    title="Kaydı kalıcı olarak sil — geri alınamaz"
                  >Sil</span>
                </td>
              </tr>
              {/* İptal sebebi formu */}
              {iptalEdilen === k.id && (
                <tr style={{ background: THEME.warnBg }}>
                  <td colSpan={7} style={{ padding: "10px 12px" }}>
                    <div style={{ fontSize: 12, color: THEME.warn, marginBottom: 6, fontWeight: 600 }}>
                      Bu kayıt neden iptal ediliyor? (kayıt geçmişinde saklanır)
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input
                        value={iptalSebep}
                        onChange={(e) => setIptalSebep(e.target.value)}
                        placeholder="Örn: yanlış kitap seçildi / adet hatalı girildi"
                        style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: `1px solid ${THEME.warn}`, background: THEME.panelBg, color: THEME.textLight, fontSize: 12.5, fontFamily: FONT }}
                      />
                      <Btn small variant="success" disabled={busy} onClick={() => kaydiIptalEt(k.id)}>{busy ? "..." : "İptal Et"}</Btn>
                      <Btn small variant="ghost" onClick={() => { setIptalEdilen(null); setIptalSebep(""); }}>Vazgeç</Btn>
                    </div>
                  </td>
                </tr>
              )}
              </React.Fragment>
            );})}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ============ Kazanç & Telif Paneli ============
function TelifPanel({ author, onPayout, onUpdateRoyalty, onUpdateWallet, flash }) {
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutNote, setPayoutNote] = useState("");
  const [cuzdandanDus, setCuzdandanDus] = useState(true);
  const [royalty, setRoyalty] = useState(author.royaltyRate != null ? String(author.royaltyRate) : "");
  const [nextDate, setNextDate] = useState(author.nextPayoutDate ? String(author.nextPayoutDate).slice(0, 10) : "");
  const [walletDelta, setWalletDelta] = useState("");
  // EKLENDİ (19 Ağu 2026): elle cüzdan düzeltmesi cüzdan hareketlerine
  // GEREKÇESİZ yazılıyordu. Yazar "param nereye gitti" diye sorduğunda
  // cevap verecek kayıt olmuyordu. Gerekçe artık zorunlu.
  const [walletSebep, setWalletSebep] = useState("");
  const [busy, setBusy] = useState("");

  const bakiye = Number(author.wallet?.balance || 0);

  const yapPayout = async () => {
    if (!payoutAmount || Number(payoutAmount) <= 0) return flash(false, "Geçerli bir tutar girin.");
    setBusy("payout");
    try {
      const d = await onPayout(author.id, { amount: Number(payoutAmount), note: payoutNote, cuzdandanDus });
      if (d?.ok) { flash(true, d.mesaj || "Telif ödemesi kaydedildi."); setPayoutAmount(""); setPayoutNote(""); }
      else flash(false, d?.error || "İşlem başarısız.");
    } catch { flash(false, "Sunucuya bağlanılamadı."); } finally { setBusy(""); }
  };
  const kaydetRoyalty = async () => {
    setBusy("royalty");
    try {
      const d = await onUpdateRoyalty(author.id, { royaltyRate: royalty || null, nextPayoutDate: nextDate || null });
      flash(d?.ok, d?.ok ? "Telif ayarları güncellendi." : (d?.error || "Hata"));
    } catch { flash(false, "Sunucuya bağlanılamadı."); } finally { setBusy(""); }
  };
  const yapWallet = async () => {
    if (!walletDelta || Number(walletDelta) === 0) return flash(false, "Miktar girin (+ ekle, - çıkar).");
    if (walletSebep.trim().length < 5)
      return flash(false, "Gerekçe yazın — bu düzeltme yazarın cüzdan dökümünde görünecek.");
    setBusy("wallet");
    try {
      const d = await onUpdateWallet(author.id, { delta: Number(walletDelta), sebep: walletSebep.trim() });
      if (d?.ok) { flash(true, "Cüzdan güncellendi."); setWalletDelta(""); setWalletSebep(""); }
      else flash(false, d?.error || "Hata");
    } catch { flash(false, "Sunucuya bağlanılamadı."); } finally { setBusy(""); }
  };

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: 18, marginBottom: 22 }}>
      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 4 }}>KAZANÇ & TELİF</div>
      <div style={{ fontSize: 13, color: THEME.textLight, marginBottom: 14 }}>Cüzdan bakiyesi: <span style={{ fontFamily: FONT_MONO, color: THEME.cyan }}>{bakiye.toLocaleString("tr-TR")}₺</span></div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
        {/* Telif ödemesi */}
        <div style={{ border: `1px solid ${THEME.divider}`, borderRadius: 6, padding: 14 }}>
          <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 10 }}>TELİF ÖDEMESİ KAYDET</div>
          <Field label="TUTAR (₺)"><input style={inputStyle} value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0" /></Field>
          <Field label="AÇIKLAMA"><input style={inputStyle} value={payoutNote} onChange={(e) => setPayoutNote(e.target.value)} placeholder="örn. Ağustos telifi" /></Field>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: THEME.textMuted, marginBottom: 10, cursor: "pointer" }}>
            <input type="checkbox" checked={cuzdandanDus} onChange={(e) => setCuzdandanDus(e.target.checked)} /> Cüzdandan düş
          </label>
          <Btn small disabled={busy === "payout"} onClick={yapPayout}>{busy === "payout" ? "..." : "Ödeme Kaydet"}</Btn>
        </div>

        {/* Telif oranı + cüzdan */}
        <div style={{ border: `1px solid ${THEME.divider}`, borderRadius: 6, padding: 14 }}>
          <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 10 }}>TELİF ORANI & TARİH</div>
          <Field label="TELİF ORANI (%)"><input style={inputStyle} value={royalty} onChange={(e) => setRoyalty(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="örn. 15" /></Field>
          <Field label="SONRAKİ ÖDEME TARİHİ"><input type="date" style={inputStyle} value={nextDate} onChange={(e) => setNextDate(e.target.value)} /></Field>
          <Btn small variant="ghost" disabled={busy === "royalty"} onClick={kaydetRoyalty}>{busy === "royalty" ? "..." : "Kaydet"}</Btn>
          <div style={{ borderTop: `1px solid ${THEME.divider}`, margin: "12px 0" }} />
          <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 8 }}>CÜZDAN DÜZELT (+/−)</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input style={inputStyle} value={walletDelta} onChange={(e) => setWalletDelta(e.target.value.replace(/[^0-9.\-]/g, ""))} placeholder="+500 / -200" />
            <Btn small disabled={busy === "wallet"} onClick={yapWallet}>Uygula</Btn>
          </div>
          <input style={{ ...inputStyle, marginTop: 8 }} value={walletSebep}
            onChange={(e) => setWalletSebep(e.target.value)}
            placeholder="Gerekçe (zorunlu) — örn. eksik yatan Temmuz telifi" />
          <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 4, lineHeight: 1.5 }}>
            Bu gerekçe yazarın cüzdan dökümüne düşer. Düşüm bakiyeden fazlaysa işlem reddedilir.
          </div>
        </div>
      </div>
    </div>
  );
}

// ============ Sözleşme Paneli ============
function SozlesmePanel({ author, onSave, flash }) {
  const c = author.contract || {};
  const [term, setTerm] = useState(c.term || "");
  const [exclusivity, setExclusivity] = useState(c.exclusivity || "");
  const [signedDate, setSignedDate] = useState(c.signedDate ? String(c.signedDate).slice(0, 10) : "");
  const [busy, setBusy] = useState(false);

  const kaydet = async () => {
    setBusy(true);
    try {
      const d = await onSave(author.id, { term, exclusivity, signedDate: signedDate || null });
      flash(d?.ok, d?.ok ? "Sözleşme güncellendi." : (d?.error || "Hata"));
    } catch { flash(false, "Sunucuya bağlanılamadı."); } finally { setBusy(false); }
  };

  return (
    <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: 18, marginBottom: 22 }}>
      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 12 }}>SÖZLEŞME</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
        <Field label="SÜRE"><input style={inputStyle} value={term} onChange={(e) => setTerm(e.target.value)} placeholder="örn. 2 yıl" /></Field>
        <Field label="MÜNHASIRLIK"><input style={inputStyle} value={exclusivity} onChange={(e) => setExclusivity(e.target.value)} placeholder="örn. Münhasır / Değil" /></Field>
        <Field label="İMZA TARİHİ"><input type="date" style={inputStyle} value={signedDate} onChange={(e) => setSignedDate(e.target.value)} /></Field>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Btn disabled={busy} onClick={kaydet}>{busy ? "Kaydediliyor..." : "Kaydet"}</Btn>
      </div>
    </div>
  );
}

// ============ Yazar detayı — kapak onayı, aşama ilerletme, stok düzenleme ============
// ============ Cüzdan/Kredi hareket geçmişi (denetim) ============
function CuzdanGecmisi({ authorId, authFetch }) {
  const [acik, setAcik] = React.useState(false);
  const [hareketler, setHareketler] = React.useState([]);
  const [yuklendi, setYuklendi] = React.useState(false);
  const ac = async () => {
    if (!acik && !yuklendi) {
      try {
        const r = await authFetch(`/api/admin/authors/${authorId}/cuzdan-gecmisi`);
        const d = await r.json();
        setHareketler(d.hareketler || []);
      } catch { setHareketler([]); }
      setYuklendi(true);
    }
    setAcik(!acik);
  };
  return (
    <div style={{ marginBottom: 24 }}>
      <button onClick={ac} style={{ background: "transparent", border: `1px solid ${THEME.border}`, color: THEME.cyan, borderRadius: 6, padding: "6px 12px", fontSize: 12, cursor: "pointer" }}>
        {acik ? "▲ Kredi geçmişini gizle" : "▼ Kredi hareket geçmişi"}
      </button>
      {acik && (
        <div style={{ marginTop: 10 }}>
          {hareketler.length === 0 && <div style={{ color: THEME.textFaint, fontSize: 12 }}>Henüz kredi hareketi yok.</div>}
          {hareketler.map((h) => (
            <div key={h.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: `1px solid ${THEME.border}`, fontSize: 12.5 }}>
              <div>
                <span style={{ color: h.yon === "ekleme" ? THEME.success : THEME.danger, fontWeight: 700 }}>
                  {h.yon === "ekleme" ? "+" : "−"}{Number(h.miktar).toLocaleString("tr-TR")}₺
                </span>
                <span style={{ color: THEME.textMuted, marginLeft: 8 }}>{h.sebep || "—"}</span>
              </div>
              <div style={{ color: THEME.textFaint, fontSize: 11 }}>
                {h.bakiye_sonrasi != null ? `bakiye: ${Number(h.bakiye_sonrasi).toLocaleString("tr-TR")}₺ · ` : ""}
                {new Date(h.created_at).toLocaleDateString("tr-TR")}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AuthorDetail({ author, onBack, onAdvanceStage, onApproveCover, onEditStock, onApprovePayment, onRejectPayment, onEditIsbn, onEditCover, onSyncStock, onAddBook, onDeleteBook, onDeleteAuthor, onUpdateCredentials, onPayout, onUpdateRoyalty, onUpdateWallet, onUpdateContract, onUpdateMatching, onUpdateMaliyet, onStokDus, onRefresh, authFetch }) {
  const [editingStock, setEditingStock] = useState(null); // {bookId, key}
  const [stockDraft, setStockDraft] = useState("");
  // Manuel satış girişi (D&R / Kitapyurdu)
  const [editingManuel, setEditingManuel] = useState(null); // {bookId, key}
  const [manuelDraft, setManuelDraft] = useState("");
  const [manuelMsg, setManuelMsg] = useState(null);

  const manuelSatisKaydet = async (bookId, platform, satis) => {
    setManuelMsg(null);
    try {
      const r = await authFetch(`/api/admin/books/${bookId}/manuel-satis`, {
        method: "PATCH", body: JSON.stringify({ platform, satis }),
      });
      const d = await r.json();
      if (d.ok) {
        setManuelMsg({ bookId, ok: true, text: d.mesaj || "Kaydedildi." });
        // ÖNEMLİ: window.location.reload() KULLANMA — oturum sadece bellekte tutuluyor,
        // sayfa yenilenince admin giriş ekranına düşüyor. Sadece veriyi tazele.
        if (onRefresh) onRefresh();
        setTimeout(() => setManuelMsg(null), 2500);
      } else setManuelMsg({ bookId, ok: false, text: d.error || "Kaydedilemedi." });
    } catch { setManuelMsg({ bookId, ok: false, text: "Sunucuya bağlanılamadı." }); }
  };

  // Dekont geri alma (yanlış onaylanan ödemeler için)
  const [dekontGeriAl, setDekontGeriAl] = useState(null); // receipt id
  const [dekontSebep, setDekontSebep] = useState("");
  const [dekontBusy, setDekontBusy] = useState(false);
  const [dekontMsg, setDekontMsg] = useState(null);

  const dekontuGeriAl = async (receiptId) => {
    if (!dekontSebep.trim()) { setDekontMsg({ ok: false, text: "Geri alma sebebi yazın." }); return; }
    setDekontBusy(true); setDekontMsg(null);
    try {
      const r = await authFetch(`/api/admin/receipts/${receiptId}/geri-al`, {
        method: "PATCH", body: JSON.stringify({ sebep: dekontSebep.trim() }),
      });
      const d = await r.json();
      if (d.ok) {
        setDekontMsg({ ok: true, text: d.mesaj || "Geri alındı." });
        setDekontGeriAl(null); setDekontSebep("");
        if (onRefresh) onRefresh(); // sayfa yenileme YOK — oturum düşer
      } else setDekontMsg({ ok: false, text: d.error || "Geri alınamadı." });
    } catch { setDekontMsg({ ok: false, text: "Sunucuya bağlanılamadı." }); }
    finally { setDekontBusy(false); }
  };

  const [editingIsbn, setEditingIsbn] = useState(null); // bookId
  const [isbnDraft, setIsbnDraft] = useState("");
  const [editingCover, setEditingCover] = useState(null); // bookId
  const [coverDraft, setCoverDraft] = useState("");
  const [syncing, setSyncing] = useState(null); // bookId
  const [syncResult, setSyncResult] = useState(null); // {bookId, text}
  // Yeni kitap ekleme formu
  const [showBookForm, setShowBookForm] = useState(false);
  const [nbTitle, setNbTitle] = useState("");
  const [nbIsbn, setNbIsbn] = useState("");
  const [nbPrice, setNbPrice] = useState("");
  const [nbTuru, setNbTuru] = useState("roman");
  const [nbSayfa, setNbSayfa] = useState("");
  // Başlangıç stok = baskı adedi. Pakete göre otomatik gelir, elle değiştirilebilir.
  const PAKET_BASKI = { standart: 500, profesyonel: 1000, vip: 1000 };
  const paketBaski = author.paketKurali?.minBaski ?? PAKET_BASKI[String(author.plan || "standart").toLowerCase()] ?? 500;
  const [nbStok, setNbStok] = useState(String(paketBaski));
  // Yazar değişirse (başka yazara geçince) varsayılanı yenile
  useEffect(() => { setNbStok(String(paketBaski)); }, [author.id, paketBaski]);
  const [nbSaving, setNbSaving] = useState(false);
  const [nbMsg, setNbMsg] = useState(null);
  const nbIsbnClean = nbIsbn.replace(/[^0-9]/g, "");
  const nbIsbnOk = nbIsbnClean.length === 0 || nbIsbnClean.length === 13;
  // Yönetim paneli (giriş/telif/sözleşme)
  const [mgmtTab, setMgmtTab] = useState(null); // "cred" | "telif" | "sozlesme" | null
  const [msg, setMsg] = useState(null);
  // Kitap eşleştirme (başlangıç stok + platform kodları) düzenleme
  const [matchingBook, setMatchingBook] = useState(null); // bookId
  const [maliyetBook, setMaliyetBook] = useState(null); // bookId (baskı maliyeti editörü)
  const [stokBook, setStokBook] = useState(null); // bookId (MST sitesi stok düşümü)
  const [silAcik, setSilAcik] = useState(null);   // bookId — silme onay kutusu açık olan kitap
  const [silMetin, setSilMetin] = useState("");   // kitap adı doğrulama metni

  const saveNewBook = async () => {
    setNbSaving(true); setNbMsg(null);
    try {
      const data = await onAddBook(author.id, {
        title: nbTitle.trim(),
        isbn: nbIsbnClean || null,
        salePrice: nbPrice ? Number(nbPrice) : null,
        kitapTuru: nbTuru,
        sayfaSayisi: nbSayfa ? Number(nbSayfa) : null,
        baslangicStok: nbStok !== "" ? Number(nbStok) : null,
      });
      if (data && data.ok) {
        setNbMsg({ ok: true, text: data.mesaj || "Kitap eklendi." });
        setNbTitle(""); setNbIsbn(""); setNbPrice(""); setNbTuru("roman"); setNbSayfa(""); setNbStok(String(paketBaski));
        setShowBookForm(false);
      } else {
        setNbMsg({ ok: false, text: data?.error || "Kitap eklenemedi." });
      }
    } catch {
      setNbMsg({ ok: false, text: "Sunucuya bağlanılamadı." });
    } finally {
      setNbSaving(false);
    }
  };

  const flash = (ok, text) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 4000); };

  return (
    <div>
      <Btn variant="ghost" small onClick={onBack}>← Yazarlara dön</Btn>
      <div style={{ marginTop: 14, marginBottom: 22, display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ color: THEME.textLight, fontFamily: FONT, fontSize: 22, margin: "0 0 4px" }}>{author.name}</h2>
          <div style={{ color: THEME.textMuted, fontSize: 13 }}>{author.email} · <Badge fg={THEME.cyan} bg="rgba(27,95,168,0.10)">{PLAN_LABELS[author.plan]}</Badge>{author.status === "pasif" && <span style={{ marginLeft: 8, fontSize: 10, color: THEME.textFaint }}>PASİF</span>}</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <Btn small variant="ghost" onClick={() => { setMgmtTab(mgmtTab === "cred" ? null : "cred"); setMsg(null); }}>Yazar Bilgileri</Btn>
          <Btn small variant="ghost" onClick={() => { setMgmtTab(mgmtTab === "telif" ? null : "telif"); setMsg(null); }}>Kazanç & Telif</Btn>
          <Btn small variant="ghost" onClick={() => { setMgmtTab(mgmtTab === "indirimli" ? null : "indirimli"); setMsg(null); }}>İndirimli & Hediye</Btn>
          <Btn small variant="ghost" onClick={() => { setMgmtTab(mgmtTab === "mesaj" ? null : "mesaj"); setMsg(null); }}>✉️ Bilgilendirme & Görev</Btn>
          <Btn small variant="ghost" onClick={() => { setMgmtTab(mgmtTab === "sozlesme" ? null : "sozlesme"); setMsg(null); }}>Sözleşme</Btn>
          <Btn onClick={() => { setShowBookForm((v) => !v); setNbMsg(null); }}>{showBookForm ? "Vazgeç" : "+ Kitap Ekle"}</Btn>
          {author.status === "pasif" && onDeleteAuthor && (
            <Btn small variant="danger" onClick={() => onDeleteAuthor(author.id, author.name)}>Kalıcı Sil</Btn>
          )}
        </div>
      </div>

      {msg && <div style={{ color: msg.ok ? THEME.success : THEME.danger, fontSize: 13, marginBottom: 14, padding: "8px 12px", background: msg.ok ? "rgba(93,214,163,.08)" : "rgba(255,107,107,.08)", borderRadius: 6 }}>{msg.text}</div>}

      {/* Giriş Bilgileri yönetimi */}
      {mgmtTab === "cred" && <CredentialsPanel author={author} onSave={onUpdateCredentials} flash={flash} onClose={() => setMgmtTab(null)} />}
      {/* Kazanç & Telif yönetimi */}
      {mgmtTab === "telif" && <TelifPanel author={author} onPayout={onPayout} onUpdateRoyalty={onUpdateRoyalty} onUpdateWallet={onUpdateWallet} flash={flash} />}
      {mgmtTab === "indirimli" && <IndirimliHediyePanel author={author} authFetch={authFetch} />}
      {/* Sözleşme yönetimi */}
      {mgmtTab === "mesaj" && <BilgilendirmeKutusu author={author} authFetch={authFetch} />}

      {mgmtTab === "sozlesme" && <SozlesmePanel author={author} onSave={onUpdateContract} flash={flash} />}


      {/* Yeni kitap ekleme formu */}
      {showBookForm && (
        <div style={{ background: THEME.panelBg, border: `1px solid ${THEME.cyan}`, borderRadius: 8, padding: 18, marginBottom: 22 }}>
          <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 12 }}>YENİ KİTAP — {author.name}</div>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1.4fr 1fr", gap: 12 }}>
            <Field label="KİTAP ADI"><input style={inputStyle} value={nbTitle} onChange={(e) => setNbTitle(e.target.value)} placeholder="Kitap adı" /></Field>
            <Field label="ISBN (13 HANE)"><input style={{ ...inputStyle, fontFamily: FONT_MONO, borderColor: nbIsbnOk ? undefined : THEME.danger }} value={nbIsbn} onChange={(e) => setNbIsbn(e.target.value)} placeholder="9786250000000" /></Field>
            <Field label="FİYAT (₺)"><input style={inputStyle} value={nbPrice} onChange={(e) => setNbPrice(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="180" /></Field>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1.2fr 1.6fr", gap: 12, marginTop: 10 }}>
            <Field label="KİTAP TÜRÜ">
              <select style={inputStyle} value={nbTuru} onChange={(e) => setNbTuru(e.target.value)}>
                <option value="roman">Roman (siyah-beyaz)</option>
                <option value="cocuk">Çocuk kitabı</option>
              </select>
            </Field>
            <Field label="SAYFA SAYISI"><input style={inputStyle} value={nbSayfa} onChange={(e) => setNbSayfa(e.target.value.replace(/[^0-9]/g, ""))} placeholder="200" /></Field>
            <Field label="BAŞLANGIÇ STOK (BASKI ADEDİ)">
              <input style={{ ...inputStyle, fontFamily: FONT_MONO, borderColor: Number(nbStok) !== paketBaski ? THEME.warn : undefined }}
                value={nbStok} onChange={(e) => setNbStok(e.target.value.replace(/[^0-9]/g, ""))} placeholder={String(paketBaski)} />
              <div style={{ fontSize: 10, color: Number(nbStok) !== paketBaski ? THEME.warn : THEME.textFaint, marginTop: 3 }}>
                {Number(nbStok) === paketBaski
                  ? `${PLAN_LABELS[author.plan] || author.plan} paketi varsayılanı — 5 platforma da yazılır`
                  : `Pakette ${paketBaski}. Değiştirdin — bilerek yapıyorsan sorun yok.`}
              </div>
            </Field>
            <Field label="TAHMİNİ BASKI MALİYETİ">
              <div style={{ ...inputStyle, display: "flex", alignItems: "center", color: THEME.cyan, fontFamily: FONT_MONO }}>
                {nbSayfa ? `${(Number(nbSayfa) * (nbTuru === "cocuk" ? 1.25 : 0.21) + 15).toFixed(2)}₺` : "— sayfa girin"}
                <span style={{ fontSize: 10, color: THEME.textFaint, marginLeft: 8 }}>
                  ({nbTuru === "cocuk" ? "sf×1,25" : "sf×0,21"}+15)
                </span>
              </div>
            </Field>
          </div>
          <div style={{ fontSize: 11, color: nbIsbnClean.length === 13 ? THEME.textMuted : THEME.warn, margin: "2px 0 12px" }}>
            {nbIsbnClean.length === 13
              ? "✓ ISBN geçerli. Stok senkronunda pazaryeri verisi bu ISBN ile çekilir."
              : nbIsbnClean.length === 0
                ? "ISBN opsiyonel; girilmezse pazaryeri verisi çekilmez, sonra eklenebilir."
                : `ISBN ${nbIsbnClean.length}/13 hane.`}
          </div>
          {nbMsg && <div style={{ color: nbMsg.ok ? THEME.success : THEME.danger, fontSize: 12, marginBottom: 10 }}>{nbMsg.text}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Btn disabled={!nbTitle.trim() || !nbIsbnOk || nbSaving} onClick={saveNewBook}>{nbSaving ? "Ekleniyor..." : "Kitabı Ekle"}</Btn>
          </div>
        </div>
      )}
      {nbMsg && nbMsg.ok && !showBookForm && <div style={{ color: THEME.success, fontSize: 12, marginBottom: 16 }}>{nbMsg.text}</div>}

      {/* Ödeme onayları */}
      {author.wallet.pendingReceipts.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 10 }}>BEKLEYEN ÖDEME DEKONTLARI</div>
          {author.wallet.pendingReceipts.map((r) => (
            <div key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: THEME.warnBg, border: `1px solid rgba(255,138,61,.3)`, borderRadius: 8, padding: "12px 16px", marginBottom: 8 }}>
              <div>
                <div style={{ color: THEME.textLight, fontWeight: 600, fontSize: 13 }}>{Number(r.amount).toLocaleString("tr-TR")}₺ <span style={{ color: THEME.textMuted, fontWeight: 400 }}>· {new Date(r.created_at).toLocaleDateString("tr-TR")}</span></div>
                <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>{r.note}{r.file_url ? <> · 📎 {r.file_url}</> : null}</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <Btn small variant="success" onClick={() => onApprovePayment(author.id, r.id)}>Onayla</Btn>
                <Btn small variant="danger" onClick={() => onRejectPayment(author.id, r.id)}>Reddet</Btn>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Onaylanmış dekontlar — yanlış onay durumunda geri alınabilir */}
      {(author.wallet.onayliReceipts || []).length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 10 }}>ONAYLANMIŞ DEKONTLAR</div>
          {(author.wallet.onayliReceipts || []).map((r) => (
            <div key={r.id}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "10px 14px", marginBottom: 6 }}>
                <div>
                  <div style={{ color: THEME.textLight, fontWeight: 600, fontSize: 13 }}>
                    {Number(r.amount).toLocaleString("tr-TR")}₺
                    <span style={{ color: THEME.success, fontWeight: 600, fontSize: 11, marginLeft: 8 }}>✓ Onaylandı</span>
                    <span style={{ color: THEME.textMuted, fontWeight: 400, fontSize: 11.5 }}> · {new Date(r.created_at).toLocaleDateString("tr-TR")}</span>
                  </div>
                  {r.note && <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 2 }}>{r.note}</div>}
                </div>
                <span
                  onClick={() => { setDekontGeriAl(dekontGeriAl === r.id ? null : r.id); setDekontSebep(""); }}
                  style={{ color: THEME.danger, cursor: "pointer", fontSize: 11.5, fontWeight: 600 }}
                  title="Onayı geri al — yüklenen bakiye düşülür"
                >Geri Al</span>
              </div>
              {dekontGeriAl === r.id && (
                <div style={{ background: THEME.dangerBg, border: `1px solid ${THEME.danger}`, borderRadius: 8, padding: "11px 14px", marginBottom: 8 }}>
                  <div style={{ fontSize: 12, color: THEME.danger, marginBottom: 6, fontWeight: 600 }}>
                    ⚠ {Number(r.amount).toLocaleString("tr-TR")}₺ yazarın bakiyesinden düşülecek. Sebep yazın:
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      value={dekontSebep}
                      onChange={(e) => setDekontSebep(e.target.value)}
                      placeholder="Örn: dekont sahte çıktı / tutar hatalı"
                      style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: `1px solid ${THEME.danger}`, background: THEME.panelBg, color: THEME.textLight, fontSize: 12.5, fontFamily: FONT }}
                    />
                    <Btn small variant="danger" disabled={dekontBusy} onClick={() => dekontuGeriAl(r.id)}>{dekontBusy ? "..." : "Geri Al"}</Btn>
                    <Btn small variant="ghost" onClick={() => { setDekontGeriAl(null); setDekontSebep(""); }}>Vazgeç</Btn>
                  </div>
                </div>
              )}
            </div>
          ))}
          {dekontMsg && (
            <div style={{ fontSize: 12.5, padding: "7px 11px", borderRadius: 6, marginTop: 4,
              color: dekontMsg.ok ? THEME.success : THEME.danger,
              background: dekontMsg.ok ? THEME.successBg : THEME.dangerBg }}>{dekontMsg.text}</div>
          )}
        </div>
      )}

      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 10 }}>CÜZDAN BAKİYESİ</div>
      <div style={{ fontFamily: FONT_MONO, fontSize: 20, color: THEME.cyan, marginBottom: 12 }}>{author.wallet.balance.toLocaleString("tr-TR")}₺</div>
      <CuzdanGecmisi authorId={author.id} authFetch={authFetch} />

      {/* Kitaplar */}
      <YazarTelifToplami books={author.books} wallet={author.wallet} />

      <div style={{ fontSize: 12, letterSpacing: "0.05em", color: THEME.textMuted, marginBottom: 10 }}>
        KİTAPLAR — <span style={{ color: THEME.cyan, fontFamily: FONT_MONO }}>{author.books.length} eser</span>
        {author.books.length > 0 && (
          <span style={{ color: THEME.textFaint }}>
            {" · "}{author.books.filter((b) => b.pipeline[b.pipeline.length - 1].status === "tamamlandi").length} yayında
            {" · "}{author.books.reduce((t, b) => t + (b.totalSold || 0), 0)} toplam satış
          </span>
        )}
      </div>
      {author.books.map((book) => {
        const lastStage = book.pipeline[book.pipeline.length - 1];
        const published = lastStage.status === "tamamlandi";
        const activeIdx = book.pipeline.findIndex((s) => s.status !== "tamamlandi");
        const activeStageIdx = activeIdx === -1 ? book.pipeline.length - 1 : activeIdx;

        return (
          <div key={book.id} style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: 18, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
              <div>
                <div style={{ color: THEME.textLight, fontWeight: 700, fontSize: 15 }}>{book.title}</div>
                <div style={{ fontSize: 12, color: THEME.textMuted, marginTop: 2 }}>{book.totalSold} toplam satış</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {published
                  ? <Badge fg={THEME.success} bg={THEME.successBg}>✓ Yayınlandı</Badge>
                  : <Badge fg={THEME.warn} bg={THEME.warnBg}>{book.pipeline[activeStageIdx].label}</Badge>}
              </div>
            </div>

            {!published && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 8 }}>YAYIN SÜRECİ — AŞAMA İLERLET</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {book.pipeline.map((s, i) => (
                    <button
                      key={s.key}
                      onClick={() => onAdvanceStage(author.id, book.id, i)}
                      style={{
                        fontSize: 11, padding: "6px 10px", borderRadius: 6, cursor: "pointer", fontFamily: "inherit",
                        background: s.status === "tamamlandi" ? THEME.successBg : i === activeStageIdx ? THEME.warnBg : THEME.panelBgAlt,
                        color: s.status === "tamamlandi" ? THEME.success : i === activeStageIdx ? THEME.warn : THEME.textFaint,
                        border: `1px solid ${s.status === "tamamlandi" ? "rgba(89,227,157,.3)" : i === activeStageIdx ? "rgba(255,138,61,.3)" : THEME.border}`,
                      }}
                    >
                      {s.status === "tamamlandi" ? "✓ " : ""}{s.label}
                    </button>
                  ))}
                </div>
                {book.pipeline.find((s) => s.key === "kapak").status !== "tamamlandi" && (
                  <div style={{ marginTop: 10 }}>
                    <Btn small variant={book.coverApproved ? "success" : "primary"} onClick={() => onApproveCover(author.id, book.id)}>
                      {book.coverApproved ? "✓ Kapak Onaylandı" : "Kapağı Onayla"}
                    </Btn>
                  </div>
                )}
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <div style={{ fontSize: 10.5, color: THEME.textMuted }}>ISBN:</div>
              {editingIsbn === book.id ? (
                <input
                  autoFocus value={isbnDraft} onChange={(e) => setIsbnDraft(e.target.value)}
                  onBlur={() => { onEditIsbn(book.id, isbnDraft.trim()); setEditingIsbn(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
                  placeholder="978..." style={{ background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.cyan}`, borderRadius: 4, padding: "4px 8px", fontSize: 12.5, fontFamily: FONT_MONO, width: 160 }}
                />
              ) : (
                <span onClick={() => { setEditingIsbn(book.id); setIsbnDraft(book.isbn || ""); }} style={{ fontFamily: FONT_MONO, fontSize: 12.5, color: book.isbn ? THEME.textLight : THEME.textFaint, cursor: "pointer", borderBottom: `1px dashed ${THEME.border}` }}>
                  {book.isbn || "girilmemiş — tıkla ve ekle"}
                </span>
              )}
              {book.isbn && (
                <Btn small variant="ghost" disabled={syncing === book.id} onClick={async () => {
                  setSyncing(book.id); setSyncResult(null);
                  const r = await onSyncStock();
                  const match = r?.detay?.find((d) => d.book === book.title);
                  setSyncResult({ bookId: book.id, text: match ? `✓ Güncellendi: ${match.guncellenenPlatformlar.join(", ")}` : "Eşleşme bulunamadı" });
                  setSyncing(null);
                }}>{syncing === book.id ? "Senkronize ediliyor..." : "🔄 Stok Senkronize Et"}</Btn>
              )}
              {syncResult && syncResult.bookId === book.id && <span style={{ fontSize: 11.5, color: THEME.success }}>{syncResult.text}</span>}
              <Btn small variant="ghost" onClick={() => setMaliyetBook(maliyetBook === book.id ? null : book.id)} style={{ marginLeft: "auto" }}>
                {maliyetBook === book.id ? "Maliyeti Kapat" : "₺ Baskı Maliyeti"}
              </Btn>
              <Btn small variant="ghost" onClick={() => setMatchingBook(matchingBook === book.id ? null : book.id)}>
                {matchingBook === book.id ? "Eşleştirmeyi Kapat" : "⚙ Eşleştirme & Satış"}
              </Btn>
              {onStokDus && (
                <Btn small variant="ghost" onClick={() => setStokBook(stokBook === book.id ? null : book.id)}>
                  {stokBook === book.id ? "Stok Düşümünü Kapat" : "📦 Stok Düş"}
                </Btn>
              )}
            </div>

            {/* Telif özeti — her kitapta görünür */}
            <TelifOzetiKutu book={book} />

            {stokBook === book.id && onStokDus && (
              <StokDusumEditor book={book} onSubmit={onStokDus} />
            )}

            {maliyetBook === book.id && onUpdateMaliyet && (
              <MaliyetEditor book={book} onSave={onUpdateMaliyet} flash={(ok, t) => setMsg({ ok, text: t })} />
            )}

            {matchingBook === book.id && (
              <>
                <MatchingEditor book={book} onSave={onUpdateMatching} flash={(ok, t) => setMsg({ ok, text: t })} authFetch={authFetch} onYenile={onRefresh} />
                {onDeleteBook && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${THEME.border}` }}>
                    {silAcik === book.id ? (
                      <div style={{ background: THEME.dangerBg, border: `1px solid rgba(255,107,107,.3)`, borderRadius: 6, padding: 12 }}>
                        <div style={{ fontSize: 12.5, color: THEME.danger, marginBottom: 8 }}>
                          "{book.title}" kalıcı olarak silinecek. Onaylamak için kitap adını birebir yaz:
                        </div>
                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <input
                            autoFocus value={silMetin} onChange={(e) => setSilMetin(e.target.value)}
                            placeholder={book.title}
                            style={{ background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.border}`, borderRadius: 4, padding: "6px 10px", fontSize: 12.5, minWidth: 220 }}
                          />
                          <Btn small variant="danger"
                            disabled={silMetin.trim() !== book.title.trim()}
                            onClick={() => { onDeleteBook(book.id, book.title); setSilAcik(null); setSilMetin(""); }}>
                            Kalıcı Sil
                          </Btn>
                          <Btn small variant="ghost" onClick={() => { setSilAcik(null); setSilMetin(""); }}>Vazgeç</Btn>
                        </div>
                      </div>
                    ) : (
                      <Btn small variant="ghost" onClick={() => { setSilAcik(book.id); setSilMetin(""); }}>
                        🗑 Bu kitabı sil
                      </Btn>
                    )}
                  </div>
                )}
              </>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <div style={{ fontSize: 10.5, color: THEME.textMuted }}>Kapak görsel linki:</div>
              {editingCover === book.id ? (
                <input
                  autoFocus value={coverDraft} onChange={(e) => setCoverDraft(e.target.value)}
                  onBlur={() => { onEditCover(book.id, coverDraft.trim()); setEditingCover(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
                  placeholder="https://... .jpg" style={{ background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.cyan}`, borderRadius: 4, padding: "4px 8px", fontSize: 12, width: 280 }}
                />
              ) : (
                <span onClick={() => { setEditingCover(book.id); setCoverDraft(book.coverUrl || ""); }} style={{ fontSize: 12, color: book.coverUrl ? THEME.textLight : THEME.textFaint, cursor: "pointer", borderBottom: `1px dashed ${THEME.border}`, maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {book.coverUrl || "girilmemiş — tıkla ve kapak linki ekle"}
                </span>
              )}
              {book.coverUrl && <img src={book.coverUrl} alt="" style={{ width: 24, height: 32, objectFit: "cover", borderRadius: 2, border: `1px solid ${THEME.border}` }} onError={(e) => { e.currentTarget.style.display = "none"; }} />}
            </div>

            <div style={{ fontSize: 10.5, color: THEME.textMuted, marginBottom: 8 }}>PAZARYERİ STOKLARI — DÜZENLE</div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${PLATFORMS.length}, 1fr)`, gap: 8 }}>
              {PLATFORMS.map((p) => {
                const isEditing = editingStock && editingStock.bookId === book.id && editingStock.key === p.key;
                return (
                  <div key={p.key} style={{ background: THEME.panelBgAlt, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "8px 6px", textAlign: "center" }}>
                    <div style={{ fontSize: 9, color: THEME.textMuted, marginBottom: 4 }}>{p.label}</div>
                    {isEditing ? (
                      <input
                        autoFocus type="number" value={stockDraft}
                        onChange={(e) => setStockDraft(e.target.value)}
                        onBlur={() => { onEditStock(author.id, book.id, p.key, Number(stockDraft) || 0); setEditingStock(null); }}
                        onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
                        style={{ width: "100%", background: THEME.bg, color: THEME.textLight, border: `1px solid ${THEME.cyan}`, borderRadius: 4, textAlign: "center", fontSize: 13, fontFamily: FONT_MONO }}
                      />
                    ) : (
                      <div onClick={() => { setEditingStock({ bookId: book.id, key: p.key }); setStockDraft(String(book.stock[p.key] ?? 0)); }}
                        style={{ fontFamily: FONT_MONO, fontSize: 15, fontWeight: 700, color: THEME.textLight, cursor: "pointer" }}>
                        {book.stock[p.key] ?? 0}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* MANUEL SATIŞ GİRİŞİ — D&R ve Kitapyurdu (API senkronu yok, toplu bildirim gelir) */}
            <div style={{ marginTop: 12, background: THEME.warnBg, border: `1px solid ${THEME.warn}`, borderRadius: 6, padding: "10px 12px" }}>
              <div style={{ fontSize: 10.5, color: THEME.warn, marginBottom: 3, fontWeight: 600 }}>
                MANUEL SATIŞ GİRİŞİ — D&R / KİTAPYURDU
              </div>
              <div style={{ fontSize: 11, color: THEME.textMuted, marginBottom: 8, lineHeight: 1.5 }}>
                Bu platformlar otomatik senkronlanmaz. Toplu bildirim geldiğinde <b>toplam satış adedini</b> girin
                (ekleme değil, güncel toplam).
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {MANUEL_PLATFORMLAR.map((p) => {
                  const isEditing = editingManuel && editingManuel.bookId === book.id && editingManuel.key === p.key;
                  return (
                    <div key={p.key} style={{ background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "8px 10px", textAlign: "center" }}>
                      <div style={{ fontSize: 9.5, color: THEME.textMuted, marginBottom: 4 }}>{p.label}</div>
                      {isEditing ? (
                        <input
                          autoFocus type="number" min="0" value={manuelDraft}
                          onChange={(e) => setManuelDraft(e.target.value)}
                          onBlur={() => {
                            const yeni = Number(manuelDraft);
                            const eski = Number(book.stock?.[p.key] ?? 0);
                            // Tıklayıp hiçbir şey yapmadan çıkıldıysa kaydetme
                            if (manuelDraft !== "" && Number.isFinite(yeni) && yeni !== eski) {
                              manuelSatisKaydet(book.id, p.key, yeni);
                            }
                            setEditingManuel(null);
                          }}
                          onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
                          style={{ width: "100%", background: THEME.panelBgAlt, color: THEME.textLight, border: `1px solid ${THEME.warn}`, borderRadius: 4, textAlign: "center", fontSize: 14, fontFamily: FONT_MONO }}
                        />
                      ) : (
                        <div onClick={() => { setEditingManuel({ bookId: book.id, key: p.key }); setManuelDraft(String(book.stock?.[p.key] ?? 0)); }}
                          style={{ fontFamily: FONT_MONO, fontSize: 16, fontWeight: 700, color: THEME.textLight, cursor: "pointer" }}>
                          {book.stock?.[p.key] ?? 0}
                          <span style={{ fontSize: 9.5, color: THEME.textFaint, fontWeight: 400, marginLeft: 4 }}>satış</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {manuelMsg && manuelMsg.bookId === book.id && (
                <div style={{ marginTop: 7, fontSize: 11.5, color: manuelMsg.ok ? THEME.success : THEME.danger }}>{manuelMsg.text}</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ============ Ana panel ============
export default function AdminPanel() {
  useEffect(() => { fontlariYukle(); }, []);
  const [session, setSession] = useState(null); // { token, admin }
  const [hoverMenu, setHoverMenu] = useState(null); // sol menüde fareyle üzerinde olunan öğe
  const [authors, setAuthors] = useState([]);
  const [loadingAuthors, setLoadingAuthors] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState("overview"); // overview | authors | authorDetail
  const [selectedId, setSelectedId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [discountRequests, setDiscountRequests] = useState([]);
  const [loadingDiscounts, setLoadingDiscounts] = useState(false);
  const [serviceOrders, setServiceOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [adRequests, setAdRequests] = useState([]);
  const [loadingAdRequests, setLoadingAdRequests] = useState(false);
  const [translationRequests, setTranslationRequests] = useState([]);
  const [loadingTranslations, setLoadingTranslations] = useState(false);
  const [destekTalepleri, setDestekTalepleri] = useState([]);
  const [loadingDestek, setLoadingDestek] = useState(false);
  const [showPassive, setShowPassive] = useState(false);
  const [bildirimler, setBildirimler] = useState([]);
  const [bildirimAcik, setBildirimAcik] = useState(false);

  const authFetch = async (path, options = {}) => {
    const basliklar = { "Content-Type": "application/json", Authorization: `Bearer ${session.token}`, ...(options.headers || {}) };
    // Para harcatan / reklam aktifleştiren uçlarda önce 6 haneli onay kodu iste.
    const islem = riskliReklamUcu(path, options);
    if (islem) {
      const kod = await reklamOnayKoduIste(islem);
      if (!kod) {
        // Kullanıcı iptal etti — isteği hiç gönderme, 403 gibi yanıt üret.
        return new Response(
          JSON.stringify({ error: "Onay iptal edildi", kod: "TOTP_IPTAL", islem }),
          { status: 403, headers: { "Content-Type": "application/json" } });
      }
      basliklar["x-mst-totp"] = kod;
    }
    return fetch(`${BACKEND_URL}${path}`, { ...options, headers: basliklar });
  };

  const loadAuthors = (includePassive = showPassive) => {
    setLoadingAuthors(true); setLoadError("");
    authFetch(`/api/admin/authors${includePassive ? "?includePassive=1" : ""}`)
      .then((r) => r.json())
      .then((data) => setAuthors(data.authors || []))
      .catch(() => setLoadError("Yazarlar yüklenemedi. Sayfayı yenileyin."))
      .finally(() => setLoadingAuthors(false));
  };

  const loadBildirimler = () => {
    authFetch("/api/admin/bildirimler")
      .then((r) => r.json())
      .then((data) => setBildirimler(data.bildirimler || []))
      .catch(() => { /* sessiz */ });
  };
  useEffect(() => {
    if (!session) return;
    loadBildirimler();
    const t = setInterval(loadBildirimler, 60000); // her dakika yenile
    return () => clearInterval(t);
  }, [session]);

  const togglePassive = () => {
    const next = !showPassive;
    setShowPassive(next);
    loadAuthors(next);
  };

  // Yazar pasifleştir / aktifleştir (yumuşak — veri korunur)
  const setAuthorStatus = async (id, status, name) => {
    const soru = status === "pasif"
      ? `"${name}" pasifleştirilsin mi?\n\nListede görünmeyecek ama tüm verileri (kitaplar, cüzdan) korunur. İstediğinde geri alabilirsin.`
      : `"${name}" yeniden aktifleştirilsin mi?`;
    if (!window.confirm(soru)) return;
    const res = await authFetch(`/api/admin/authors/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    if (res.ok) loadAuthors();
    else { const d = await res.json().catch(() => ({})); alert(d.error || "İşlem başarısız."); }
  };

  // Yazara kitap ekle (ISBN ile — sync-stock pazaryeri verisini çeker)
  const addBookToAuthor = async (authorId, book) => {
    const res = await authFetch(`/api/admin/authors/${authorId}/books`, {
      method: "POST",
      body: JSON.stringify(book),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) loadAuthors();
    return data;
  };

  // MST sitesinde stok düşümü — istek siteye gider, sonuç kullanıcıya döner
  const stokDus = async (bookId, { adet, tur, not }) => {
    try {
      const r = await authFetch(`/api/admin/books/${bookId}/stok-dus`, {
        method: "POST", body: JSON.stringify({ adet, tur, not }),
      });
      const d = await r.json();
      if (r.ok && d.ok) { loadAuthors(); return d; }
      return { ok: false, error: d.error || "Stok düşülemedi." };
    } catch {
      return { ok: false, error: "Sunucuya ulaşılamadı." };
    }
  };

  // Kitabı sil (yanlış eklenen kitap) — geçmiş kayıt varsa ikinci onay ister
  const deleteBook = async (bookId, title) => {
    if (!window.confirm(
      `"${title}" kitabı silinsin mi?\n\nKitap, stok kayıtları ve yayın süreci kalıcı olarak silinir. Bu işlem geri alınamaz.`
    )) return;

    let res = await authFetch(`/api/admin/books/${bookId}`, { method: "DELETE", body: JSON.stringify({}) });
    let data = await res.json().catch(() => ({}));

    // Kitapta geçmiş kayıt varsa backend silmez, raporlar → ikinci onay
    if (res.status === 409 && data.onayGerekli) {
      const g = data.gecmis || {};
      const satirlar = [];
      if (g.satis) satirlar.push(`• ${g.satis} adet satış kaydı`);
      if (g.indirimHediye) satirlar.push(`• ${g.indirimHediye} indirimli/hediye kaydı`);
      if (g.reklam) satirlar.push(`• ${g.reklam} reklam kaydı`);
      if (g.hizmet) satirlar.push(`• ${g.hizmet} hizmet siparişi`);
      if (g.ceviri) satirlar.push(`• ${g.ceviri} çeviri talebi`);
      const onayli = window.confirm(
        `DİKKAT — "${title}" kitabının geçmiş kaydı var:\n\n${satirlar.join("\n")}\n\n` +
        `Silersen:\n` +
        `– Satış/stok verisi ve indirimli/hediye kayıtları tamamen silinir (telif hesabından da çıkar).\n` +
        `– Reklam, hizmet ve çeviri kayıtları kitap adıyla geçmişte kalır.\n\n` +
        `Yine de kalıcı olarak silinsin mi?`
      );
      if (!onayli) return;
      res = await authFetch(`/api/admin/books/${bookId}?onay=SIL`, {
        method: "DELETE", body: JSON.stringify({ onay: "SIL" }),
      });
      data = await res.json().catch(() => ({}));
    }

    if (res.ok) { loadAuthors(); alert(data.mesaj || "Kitap silindi."); }
    else alert(data.error || "Kitap silinemedi.");
  };

  // Yazarı kalıcı sil (sadece pasif) — çift onay
  const deleteAuthor = async (id, name) => {
    if (!window.confirm(`"${name}" KALICI olarak silinsin mi?\n\nBu işlem geri alınamaz. Yazarın tüm kitapları, cüzdanı ve talepleri de silinir.`)) return;
    if (!window.confirm(`Son onay: "${name}" ve tüm verileri kalıcı silinecek. Emin misin?`)) return;
    const res = await authFetch(`/api/admin/authors/${id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (res.ok) { setSelectedId(null); loadAuthors(); alert(data.mesaj || "Silindi."); }
    else alert(data.error || "Silinemedi.");
  };

  const updateCredentials = async (id, body) => {
    // ALYA köprüsü: yazar telefonu ayrı uçtan okunur ve kaydedilir
    if (body && body.__telefonOku) {
      const r = await authFetch(`/api/admin/authors/${id}/telefon`);
      return await r.json().catch(() => ({}));
    }
    if (body && Object.prototype.hasOwnProperty.call(body, "__telefon")) {
      const r = await authFetch(`/api/admin/authors/${id}/telefon`, { method: "PATCH", body: JSON.stringify({ telefon: body.__telefon }) });
      return await r.json().catch(() => ({}));
    }
    const res = await authFetch(`/api/admin/authors/${id}/credentials`, { method: "PATCH", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) loadAuthors();
    return data;
  };
  const doPayout = async (id, body) => {
    const res = await authFetch(`/api/admin/authors/${id}/payout`, { method: "POST", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) loadAuthors();
    return data;
  };
  const updateRoyalty = async (id, body) => {
    const res = await authFetch(`/api/admin/authors/${id}/royalty`, { method: "PATCH", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) loadAuthors();
    return data;
  };
  const updateWallet = async (id, body) => {
    const res = await authFetch(`/api/admin/authors/${id}/wallet`, { method: "PATCH", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) loadAuthors();
    return data;
  };
  const updateContract = async (id, body) => {
    const res = await authFetch(`/api/admin/authors/${id}/contract`, { method: "PATCH", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) loadAuthors();
    return data;
  };
  const updateMatching = async (bookId, body) => {
    const res = await authFetch(`/api/admin/books/${bookId}/matching`, { method: "PATCH", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) loadAuthors();
    return data;
  };

  const updateMaliyet = async (bookId, body) => {
    const res = await authFetch(`/api/admin/books/${bookId}/baski-maliyet`, { method: "PATCH", body: JSON.stringify(body) });
    if (res.ok) loadAuthors();
    return res.ok;
  };

  // Tüm sistemi manuel senkronize et: pazaryeri stok/satış verisini şimdi çek,
  // ardından yazar listesini tazele ki güncel rakamlar ekrana yansısın.
  const syncAll = async () => {
    const res = await authFetch("/api/admin/sync-stock", { method: "POST" });
    if (res.ok) loadAuthors();
    return res;
  };

  const loadDiscountRequests = () => {
    setLoadingDiscounts(true);
    authFetch("/api/admin/discount-requests")
      .then((r) => r.json())
      .then((data) => setDiscountRequests(data.requests || []))
      .catch(() => {})
      .finally(() => setLoadingDiscounts(false));
  };

  const loadServiceOrders = () => {
    setLoadingOrders(true);
    authFetch("/api/admin/service-orders")
      .then((r) => r.json())
      .then((data) => setServiceOrders(data.orders || []))
      .catch(() => {})
      .finally(() => setLoadingOrders(false));
  };
  const loadAdRequests = () => {
    setLoadingAdRequests(true);
    authFetch("/api/admin/ad-requests")
      .then((r) => r.json())
      .then((data) => setAdRequests(data.requests || []))
      .catch(() => {})
      .finally(() => setLoadingAdRequests(false));
  };
  const loadTranslationRequests = () => {
    setLoadingTranslations(true);
    authFetch("/api/admin/translation-requests")
      .then((r) => r.json())
      .then((data) => setTranslationRequests(data.requests || []))
      .catch(() => {})
      .finally(() => setLoadingTranslations(false));
  };
  const loadDestekTalepleri = () => {
    setLoadingDestek(true);
    authFetch("/api/admin/destek-talepleri")
      .then((r) => r.json())
      // GERÇEK HATA (5 Ağu 2026, kullanıcı raporu — "destek bildirimi
      // geliyor ama Destek & Şikayet ekranında hiçbir şey görünmüyor"):
      // backend bu ucu { requests: [...] } olarak döndürüyor, burada ise
      // data.talepler okunuyordu. İsim uyuşmadığı için liste HER ZAMAN
      // boş kalıyordu — "Henüz destek talebi yok" yazıyordu, oysa talep
      // vardı. Her iki adı da kabul ediyoruz (ileride uç değişse de bozulmasın).
      .then((data) => setDestekTalepleri(data.requests || data.talepler || []))
      .catch(() => {})
      .finally(() => setLoadingDestek(false));
  };
  const updateDestekStatus = (id, status, yanit) => {
    authFetch(`/api/admin/destek-talepleri/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, yanit }) })
      .then((r) => r.json())
      .then(() => loadDestekTalepleri())
      .catch(() => {});
  };

  useEffect(() => { if (session) { loadAuthors(); loadDiscountRequests(); loadServiceOrders(); loadAdRequests(); loadTranslationRequests(); } }, [session]);
  useEffect(() => { if (session && view === "discounts") loadDiscountRequests(); }, [session, view]);
  useEffect(() => { if (session && view === "orders") loadServiceOrders(); }, [session, view]);
  useEffect(() => { if (session && view === "ads") loadAdRequests(); }, [session, view]);
  useEffect(() => { if (session && view === "translations") loadTranslationRequests(); }, [session, view]);
  useEffect(() => { if (session && view === "destek") loadDestekTalepleri(); }, [session, view]);

  if (!session) return <AdminLogin onLogin={setSession} />;

  const selected = authors.find((a) => a.id === selectedId);

  const advanceStage = async (authorId, bookId, stageIdx) => {
    await authFetch(`/api/admin/books/${bookId}/stage`, { method: "PATCH", body: JSON.stringify({ stageIndex: stageIdx }) });
    loadAuthors();
  };
  const approveCover = async (authorId, bookId) => {
    await authFetch(`/api/admin/books/${bookId}/approve-cover`, { method: "PATCH" });
    loadAuthors();
  };
  const editStock = async (authorId, bookId, platformKey, value) => {
    // iyimser (optimistic) güncelleme — beklerken ekranda hemen görünsün
    setAuthors((prev) => prev.map((a) => a.id !== authorId ? a : {
      ...a, books: a.books.map((b) => b.id !== bookId ? b : { ...b, stock: { ...b.stock, [platformKey]: value } }),
    }));
    await authFetch(`/api/admin/books/${bookId}/stock`, { method: "PATCH", body: JSON.stringify({ platform: platformKey, stock: value }) });
    loadAuthors();
  };
  const approvePayment = async (authorId, receiptId) => {
    await authFetch(`/api/admin/receipts/${receiptId}/approve`, { method: "POST" });
    loadAuthors();
  };
  const rejectPayment = async (authorId, receiptId) => {
    await authFetch(`/api/admin/receipts/${receiptId}/reject`, { method: "POST" });
    loadAuthors();
  };
  const addAuthor = async ({ name, email, plan, title, book }) => {
    const res = await authFetch("/api/admin/authors", { method: "POST", body: JSON.stringify({ name, email, plan, title }) });
    const data = await res.json();
    // Yazar oluştuysa ve ilk kitap bilgisi girildiyse, kitabı da ekle
    if (data && data.ok && data.authorId && book && book.title) {
      try {
        const bookRes = await authFetch(`/api/admin/authors/${data.authorId}/books`, {
          method: "POST",
          body: JSON.stringify({ title: book.title, isbn: book.isbn }),
        });
        const bookData = await bookRes.json().catch(() => ({}));
        data.bookAdded = bookRes.ok;
        data.bookMesaj = bookData.mesaj || bookData.error;
      } catch { data.bookAdded = false; }
    }
    loadAuthors();
    return data; // { ok, authorId, username, tempPassword, bookAdded?, bookMesaj? }
  };
  const approveDiscount = async (id) => {
    await authFetch(`/api/admin/discount-requests/${id}/approve`, { method: "POST" });
    loadDiscountRequests();
  };
  const rejectDiscount = async (id) => {
    await authFetch(`/api/admin/discount-requests/${id}/reject`, { method: "POST" });
    loadDiscountRequests();
  };
  const manualDiscountAdd = async ({ authorId, bookId, quantity, note, tur, sebep }) => {
    try {
      const res = await authFetch("/api/admin/discount-manual", {
        method: "POST",
        body: JSON.stringify({ authorId: parseInt(authorId, 10), bookId: bookId ? parseInt(bookId, 10) : null, quantity, note, tur, sebep }),
      });
      const data = await res.json();
      loadDiscountRequests();
      return data;
    } catch { return { ok: false, error: "Bağlantı hatası" }; }
  };
  const editIsbn = async (bookId, isbn) => {
    await authFetch(`/api/admin/books/${bookId}/isbn`, { method: "PATCH", body: JSON.stringify({ isbn }) });
    loadAuthors();
  };
  const editCover = async (bookId, coverUrl) => {
    await authFetch(`/api/admin/books/${bookId}/cover`, { method: "PATCH", body: JSON.stringify({ coverUrl }) });
    loadAuthors();
  };
  const syncStock = async () => {
    const res = await authFetch("/api/admin/sync-stock", { method: "POST" });
    const data = await res.json();
    loadAuthors();
    return data;
  };
  const bulkIsbn = async (pairs) => {
    const res = await authFetch("/api/admin/books/bulk-isbn", { method: "POST", body: JSON.stringify({ pairs }) });
    if (!res.ok) throw new Error("Sunucu hatası: " + res.status);
    const data = await res.json();
    loadAuthors();
    return data;
  };
  const updateOrderStatus = async (id, status) => {
    await authFetch(`/api/admin/service-orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    loadServiceOrders();
  };
  const updateAdRequestStatus = async (id, status) => {
    await authFetch(`/api/admin/ad-requests/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    loadAdRequests();
  };
  const updateTranslationStatus = async (id, status) => {
    await authFetch(`/api/admin/translation-requests/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    loadTranslationRequests();
  };

  const nav = [
    ["overview", "Genel Bakış"], ["gorevTakip", "Görev Takip"], ["authors", "Yazarlar"], ["discounts", "Hediye & İndirimli"],
    ["indirimliOzet", "Hediye & İnd. Özet"],
    ["orders", "Mağaza Siparişleri"], ["ads", "Reklam Talepleri"], ["translations", "Çeviri Talepleri"],
    ["destek", "Destek & Şikayet"], ["duyurular", "Duyurular"], ["aiMaliyet", "AI Maliyet Özeti"], ["meta", "Meta Reklam"],
    ["oyun", "Görev & Ödül"],
    ["demoHesap", "Demo Hesaplar"],
    ["senkronUyarilari", "Senkron Uyarıları"],
    ["versiyonTest", "Versiyon Testi"],
    ["reklamMerkezi", "Reklam Merkezi"],
    ["yazarKampanya", "Yazar Kampanyaları"],
    ["reklamTeklif", "Reklam Başvuruları"],
    ["eslesme", "Eşleşme Teşhisi"],
    ["isbn", "Toplu ISBN"],
    // ── STÜDYO BURADAN ÇIKARILDI (22 Ağu 2026) ──
    // Kitap Stüdyosu ve Yazar Stüdyo Takibi artık YALNIZ
    // tasarim.mstyayincilik.com'da. Sebebi yalnız düzen değil, yetki:
    // stüdyo tasarımcı hesabıyla çalışıyor ve o hesabın satış, stok,
    // sözleşme, cüzdan verilerine erişmemesi gerekiyor. İki iş aynı
    // uygulamada durduğu sürece bu ayrım kâğıt üstünde kalıyordu.
    ["kullanicilar", "Kullanıcı Yönetimi"],
  ];

  return (
    <div style={{ minHeight: "100vh", background: THEME.bg, display: "flex", fontFamily: FONT }}>
      <div style={{ width: 220, background: THEME.sidebarBg, borderRight: `1px solid ${THEME.border}`, padding: "20px 14px", flexShrink: 0 }}>
        <div style={{ fontFamily: FONT, fontWeight: 800, color: THEME.textLight, fontSize: 15, marginBottom: 2 }}>MST Yayıncılık</div>
        <div style={{ fontSize: 10.5, color: THEME.textMuted, letterSpacing: "0.05em", marginBottom: 4 }}>YÖNETİM PANELİ</div>
        <div style={{ fontSize: 10, color: THEME.cyan, marginBottom: 24 }}>{session.admin?.name || session.admin?.email}</div>
        {nav.map(([key, label]) => (
          <div key={key}
            onClick={() => { setView(key); setSelectedId(null); }}
            onMouseEnter={() => setHoverMenu(key)}
            onMouseLeave={() => setHoverMenu(null)}
            style={{
              padding: "9px 12px", borderRadius: 6, marginBottom: 4, cursor: "pointer", fontSize: 13,
              background: view === key ? THEME.cyan
                : hoverMenu === key ? "rgba(27,95,168,0.09)" : "transparent",
              color: view === key ? THEME.onAccent
                : hoverMenu === key ? THEME.cyan : THEME.textMuted,
              fontWeight: view === key ? 700 : hoverMenu === key ? 600 : 500,
              display: "flex", alignItems: "center", justifyContent: "space-between",
              borderLeft: `3px solid ${view === key ? THEME.cyan : hoverMenu === key ? "rgba(27,95,168,0.35)" : "transparent"}`,
              transition: "background 120ms, color 120ms, border-color 120ms",
            }}>
            <span>{label}</span>
            {key === "discounts" && discountRequests.length > 0 && (
              <span style={{ background: THEME.warnBg, color: THEME.warn, borderRadius: 20, padding: "1px 7px", fontSize: 10.5, fontWeight: 700 }}>{discountRequests.length}</span>
            )}
            {key === "orders" && serviceOrders.filter((o) => o.status === "Onay bekliyor" || o.status === "İnceleniyor").length > 0 && (
              <span style={{ background: THEME.warnBg, color: THEME.warn, borderRadius: 20, padding: "1px 7px", fontSize: 10.5, fontWeight: 700 }}>{serviceOrders.filter((o) => o.status === "Onay bekliyor" || o.status === "İnceleniyor").length}</span>
            )}
            {key === "ads" && adRequests.filter((r) => r.kind === "request" && r.status === "açık").length > 0 && (
              <span style={{ background: THEME.warnBg, color: THEME.warn, borderRadius: 20, padding: "1px 7px", fontSize: 10.5, fontWeight: 700 }}>{adRequests.filter((r) => r.kind === "request" && r.status === "açık").length}</span>
            )}
            {key === "translations" && translationRequests.filter((r) => r.status === "devam").length > 0 && (
              <span style={{ background: THEME.warnBg, color: THEME.warn, borderRadius: 20, padding: "1px 7px", fontSize: 10.5, fontWeight: 700 }}>{translationRequests.filter((r) => r.status === "devam").length}</span>
            )}
          </div>
        ))}
        <div onClick={() => setSession(null)} style={{ marginTop: 24, padding: "9px 12px", borderRadius: 6, cursor: "pointer", fontSize: 12, color: THEME.textFaint }}>Çıkış Yap</div>
      </div>

      <div style={{ flex: 1, padding: "28px 32px", overflowY: "auto" }}>
        {/* Sağ üst bildirim merkezi */}
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16, position: "relative" }}>
          <div
            onClick={() => setBildirimAcik((v) => !v)}
            style={{ position: "relative", cursor: "pointer", padding: "8px 10px", borderRadius: 8, background: bildirimAcik ? "rgba(27,95,168,0.08)" : "transparent", display: "flex", alignItems: "center", gap: 6 }}
          >
            <span style={{ fontSize: 19 }}>🔔</span>
            {bildirimler.length > 0 && (
              <span style={{ position: "absolute", top: 2, right: 4, background: THEME.danger, color: "#FFFFFF", borderRadius: 20, minWidth: 17, height: 17, fontSize: 10.5, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px" }}>
                {bildirimler.length}
              </span>
            )}
          </div>

          {bildirimAcik && (
            <div style={{ position: "absolute", top: 44, right: 0, width: 340, maxHeight: 440, overflowY: "auto", background: THEME.panelBg, border: `1px solid ${THEME.border}`, borderRadius: 12, boxShadow: "0 12px 32px rgba(0,0,0,0.18)", zIndex: 50 }}>
              <div style={{ padding: "12px 16px", borderBottom: `1px solid ${THEME.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: THEME.textLight }}>Bildirimler</span>
                <span style={{ fontSize: 11, color: THEME.textMuted }}>{bildirimler.length} bekleyen</span>
              </div>
              {bildirimler.length === 0 ? (
                <div style={{ padding: "24px 16px", textAlign: "center", fontSize: 12.5, color: THEME.textMuted }}>Bekleyen işlem yok 🎉</div>
              ) : (
                bildirimler.map((b, i) => (
                  <div key={i}
                    onClick={() => { setView(b.view); setSelectedId(null); setBildirimAcik(false); }}
                    style={{ padding: "11px 16px", borderBottom: `1px solid ${THEME.divider}`, cursor: "pointer", display: "flex", gap: 10, alignItems: "flex-start" }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(27,95,168,0.05)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <span style={{ fontSize: 15, marginTop: 1 }}>{BILDIRIM_IKON[b.tur] || "•"}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: THEME.textLight }}>{b.baslik}</div>
                      <div style={{ fontSize: 11.5, color: THEME.textMuted, marginTop: 1 }}>{b.detay}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
        {loadingAuthors && authors.length === 0 && <div style={{ color: THEME.textMuted, fontSize: 13 }}>Yükleniyor...</div>}
        {loadError && <div style={{ color: THEME.danger, fontSize: 13, marginBottom: 16 }}>{loadError}</div>}
        {view === "overview" && <Overview authors={authors} onSyncAll={syncAll} authFetch={authFetch} />}
        {view === "authors" && !selected && <AlyaTelefonOnerileri authFetch={authFetch} flash={typeof flash === 'function' ? flash : () => {}} />}
        {view === "authors" && !selected && <AuthorList authors={authors} onSelect={(id) => setSelectedId(id)} onAddClick={() => setShowAddModal(true)} onSetStatus={setAuthorStatus} showPassive={showPassive} onTogglePassive={togglePassive} />}
        {view === "authors" && selected && (
          <AuthorDetail
            author={selected}
            authFetch={authFetch}
            onBack={() => setSelectedId(null)}
            onAdvanceStage={advanceStage}
            onApproveCover={approveCover}
            onEditStock={editStock}
            onApprovePayment={approvePayment}
            onRejectPayment={rejectPayment}
            onEditIsbn={editIsbn}
            onEditCover={editCover}
            onSyncStock={syncStock}
            onAddBook={addBookToAuthor}
            onDeleteBook={deleteBook}
            onStokDus={stokDus}
            onRefresh={loadAuthors}
            onDeleteAuthor={deleteAuthor}
            onUpdateCredentials={updateCredentials}
            onPayout={doPayout}
            onUpdateRoyalty={updateRoyalty}
            onUpdateWallet={updateWallet}
            onUpdateContract={updateContract}
            onUpdateMatching={updateMatching}
            onUpdateMaliyet={updateMaliyet}
          />
        )}
        {view === "discounts" && (
          <DiscountRequests requests={discountRequests} loading={loadingDiscounts} onApprove={approveDiscount} onReject={rejectDiscount} authors={authors} onManualAdd={manualDiscountAdd} />
        )}
        {view === "gorevTakip" && <GorevTakip authFetch={authFetch} onSelectAuthor={(id) => { setView("authors"); setSelectedId(id); }} />}
        {view === "indirimliOzet" && <IndirimliOzet session={session} authFetch={authFetch} />}
        {view === "orders" && <ServiceOrdersView orders={serviceOrders} loading={loadingOrders} onUpdateStatus={updateOrderStatus} />}
        {view === "ads" && <AdRequestsView requests={adRequests} loading={loadingAdRequests} onUpdateStatus={updateAdRequestStatus} />}
        {view === "translations" && <TranslationRequestsView requests={translationRequests} loading={loadingTranslations} onUpdateStatus={updateTranslationStatus} />}
        {view === "destek" && <DestekTalepleriView requests={destekTalepleri} loading={loadingDestek} onUpdateStatus={updateDestekStatus} />}
        {view === "duyurular" && <DuyurularView authFetch={authFetch} authors={authors} />}
        {view === "aiMaliyet" && <AiMaliyetOzeti authFetch={authFetch} />}
        {view === "meta" && <MetaReklamView authFetch={authFetch} />}
        {view === "oyun" && <OyunView authFetch={authFetch} authors={authors} />}
        {view === "demoHesap" && <DemoHesaplar authFetch={authFetch} />}
        {view === "senkronUyarilari" && <SenkronUyarilari authFetch={authFetch} />}
        {/* DÜZELTİLDİ (19 Ağu 2026): menüde "Versiyon Testi" vardı ama router'da
            karşılığı YOKTU — tıklayan herkes boş ekran görüyordu. Bileşen
            (VersiyonSkorboard) baştan beri yazılıydı, yalnız bağlanmamıştı. */}
        {view === "versiyonTest" && <VersiyonSkorboard authFetch={authFetch} />}
        {view === "reklamMerkezi" && <ReklamMerkezi authFetch={authFetch} />}
        {view === "yazarKampanya" && <YazarKampanyalari authFetch={authFetch} />}
        {view === "reklamTeklif" && <ReklamBasvurulari authFetch={authFetch} />}
        {view === "eslesme" && <EslesmeTeshisi authFetch={authFetch} onSelectAuthor={(id) => { setView("authors"); setSelectedId(id); }} />}
        {view === "isbn" && <BulkIsbnUpload onSubmit={bulkIsbn} />}
        {view === "kullanicilar" && <KullaniciYonetimi authFetch={authFetch} />}
      </div>

      {showAddModal && <AddAuthorModal onClose={() => setShowAddModal(false)} onAdd={addAuthor} />}
    </div>
  );
}
