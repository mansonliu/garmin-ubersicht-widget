// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: heartbeat;

// Garmin Connect iPhone 主畫面小工具（Scriptable）
// 資料由 Mac 上 Übersicht 的 fetch.py 每 15 分鐘另存一份 garmin-data.json 到
// iCloud Drive 的 Scriptable 資料夾，這支程式只讀那份檔案，不碰 Garmin API。
//
// 尺寸與參數（長按小工具 → 編輯小工具 → Parameter）：
//   小：hr｜hrv（預設）｜run｜load，單張卡片
//   中：body（預設，心率＋HRV）｜train（跑步＋運動負荷）
//   大：四張卡片（2×2）
//   超大直式（iOS 27，一整頁）：四張卡片由上到下，每張左邊數字、右邊圖表
//   超大橫式（iPad）：四張同樣的寬卡片排成 2×2
//   鎖定畫面：圓形＝HRV、長方形＝三行摘要、單行＝一句話

const DATA_FILE = "garmin-data.json";
const OLD_AFTER_MIN = 90; // 資料檔超過這麼久沒更新，就標「舊資料」（多半是 Mac 睡了或 Übersicht 沒開）

const C = {
  bg: new Color("#101218"),
  card: new Color("#ffffff", 0.07),
  text: new Color("#ffffff", 0.93),
  dim: new Color("#ffffff", 0.62),
  faint: new Color("#ffffff", 0.42),
  accent: new Color("#5aa9ff"),
  warn: new Color("#f5b942"),
};
const STATUS = {
  BALANCED: { label: "平衡", color: "#4cd37b" },
  UNBALANCED: { label: "不平衡", color: "#f5b942" },
  LOW: { label: "偏低", color: "#ff6b6b" },
  POOR: { label: "差", color: "#ff6b6b" },
};
// 運動負荷三個分類，顏色與桌面版一致；堆疊由下往上 lo → hi → an
const LOAD = [
  { key: "an", label: "無氧", color: "#b48cff" },
  { key: "hi", label: "高有氧", color: "#ff9f45" },
  { key: "lo", label: "低有氧", color: "#5ac8fa" },
];
const LOAD_STACK = [
  { key: "lo", color: "#5ac8fa" },
  { key: "hi", color: "#ff9f45" },
  { key: "an", color: "#b48cff" },
  { key: "other", color: "#8a8d96" },
];

// ---------- 讀資料 ----------

// Mac 每 15 分鐘整份換掉這個檔，iPhone 剛好碰上 iCloud 還在同步時會讀到空的或只有一半的檔案。
// 所以：每次都先要求下載最新版、讀不懂就稍等重試，成功讀到的內容另存一份在手機本機；
// 真的讀不到就沿用上次成功的那份（照它原本的時間判斷是不是舊資料），兩者都沒有才顯示錯誤。
const LAST_GOOD = "garmin-data-last-good.json";

function sleep(ms) {
  return new Promise(resolve => Timer.schedule(ms, false, resolve));
}
function withAge(d, modMs) {
  d._ageMin = modMs ? (Date.now() - modMs) / 60000 : 0;
  d._old = d._ageMin > OLD_AFTER_MIN;
  return d;
}

async function loadData() {
  const fm = FileManager.iCloud();
  const path = fm.joinPath(fm.documentsDirectory(), DATA_FILE);
  const lfm = FileManager.local();
  const lastPath = lfm.joinPath(lfm.documentsDirectory(), LAST_GOOD);
  let err = null;

  if (fm.fileExists(path)) {
    for (let i = 0; i < 3; i++) {
      try {
        await fm.downloadFileFromiCloud(path);
        const raw = fm.readString(path);
        if (!raw) throw new Error("檔案是空的");
        const d = JSON.parse(raw);
        if (!d || typeof d !== "object") throw new Error("內容不是資料物件");
        const mod = fm.modificationDate(path);
        const modMs = mod ? mod.getTime() : Date.now();
        try { lfm.writeString(lastPath, JSON.stringify({ modMs, data: d })); } catch (e) {}
        return withAge(d, modMs);
      } catch (e) {
        err = e;
        if (i < 2) await sleep(1000);
      }
    }
  } else {
    err = "找不到 " + DATA_FILE + "，請確認 Mac 上的 Übersicht 有在跑";
  }

  if (lfm.fileExists(lastPath)) {
    try {
      const c = JSON.parse(lfm.readString(lastPath));
      return withAge(c.data, c.modMs);
    } catch (e) {}
  }
  return { error: typeof err === "string" ? err : "資料檔讀不懂：" + err };
}

// ---------- 小工具尺寸（依機型的近似值，寧小勿大） ----------

function widgetSizes() {
  const z = baseSizes();
  z.tall = 3 * z.small + 2 * (z.large - 2 * z.small) - 4;
  return z;
}
function baseSizes() {
  const s = Device.screenSize();
  const w = Math.min(s.width, s.height), h = Math.max(s.width, s.height);
  // iPad：依螢幕短邊分機型；xlW＝超大橫式的寬，高度同大尺寸
  if (Device.isPad()) {
    if (w >= 1024) return { small: 170, medW: 379, large: 379, xlW: 795 }; // 12.9／13 吋
    if (w >= 820) return { small: 155, medW: 342, large: 342, xlW: 715 };  // 11 吋、Air、iPad 10 代
    if (w >= 810) return { small: 146, medW: 321, large: 321, xlW: 676 };  // 10.2 吋
    return { small: 141, medW: 306, large: 306, xlW: 643 };                // mini
  }
  if (w >= 428) return { small: 170, medW: 364, large: 382 };
  if (w >= 414) return { small: 169, medW: 360, large: 379 };
  if (w >= 390) return { small: 158, medW: 338, large: 354 };
  if (w >= 375 && h < 700) return { small: 148, medW: 321, large: 324 }; // SE
  if (w >= 375) return { small: 155, medW: 329, large: 345 };
  return { small: 141, medW: 292, large: 311 };
}

// ---------- 小工具函式 ----------

function fmtHM(min) {
  if (!min) return "0 分";
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h} 小時 ${m} 分` : `${m} 分`;
}
function md(iso) {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${+m}/${+d}`;
}
function parseIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function sinceText(iso) {
  if (!iso) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today - parseIso(iso)) / 86400000);
  if (days <= 0) return "今天";
  if (days === 1) return "昨天";
  return `${days} 天前`;
}
function dayLabels(startIso, n) {
  if (!startIso) return Array(n).fill("");
  const s = parseIso(startIso);
  return Array.from({ length: n }, (_, i) => String(new Date(s.getFullYear(), s.getMonth(), s.getDate() + i).getDate()));
}
function signed(n, digits = 0) {
  const v = digits ? n.toFixed(digits) : String(Math.round(n));
  return n > 0 ? "+" + v : v;
}
function val(v, fallback = "–") {
  return v == null ? fallback : v;
}

function addText(stack, s, size, color, bold = false) {
  const t = stack.addText(String(s));
  t.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}
// 一列靠左的橫向 stack（垂直 stack 裡的東西預設置中，要靠左得自己包一層）
function row(parent) {
  const r = parent.addStack();
  r.layoutHorizontally();
  r.centerAlignContent();
  return r;
}

// ---------- 圖表（DrawContext 畫成圖片） ----------

function newCtx(w, h) {
  const c = new DrawContext();
  c.size = new Size(w, h);
  c.opaque = false;
  c.respectScreenScale = true;
  return c;
}
function roundRect(c, x, y, w, h, r, color) {
  const p = new Path();
  p.addRoundedRect(new Rect(x, y, w, h), r, r);
  c.addPath(p);
  c.setFillColor(color);
  c.fillPath();
}
const LABEL_H = 11;
function drawDayLabels(c, labels, w, h, n) {
  const gap = 4, bw = (w - gap * (n - 1)) / n;
  labels.forEach((s, i) => {
    const today = i === n - 1;
    c.setFont(today ? Font.boldSystemFont(8.5) : Font.systemFont(8.5));
    c.setTextColor(today ? C.text : C.faint);
    c.setTextAlignedCenter();
    c.drawTextInRect(s, new Rect(i * (bw + gap) - 2, h - LABEL_H, bw + 4, LABEL_H));
  });
  return { gap, bw };
}

// 七日長條（跑步公里）
function barsImage(values, labels, w, h) {
  const c = newCtx(w, h);
  const n = values.length;
  const { gap, bw } = drawDayLabels(c, labels, w, h, n);
  const plotH = h - LABEL_H - 2;
  const max = Math.max(1, ...values.map(v => v || 0));
  values.forEach((v, i) => {
    const bh = v ? Math.max(2, (v / max) * plotH) : 2;
    roundRect(c, i * (bw + gap), plotH - bh, bw, bh, 2, v ? C.accent : new Color("#ffffff", 0.14));
  });
  return c.getImage();
}

// 七日堆疊長條（運動負荷）
function stackedImage(days, labels, w, h) {
  const c = newCtx(w, h);
  const n = days.length;
  const { gap, bw } = drawDayLabels(c, labels, w, h, n);
  const plotH = h - LABEL_H - 2;
  const totals = days.map(d => LOAD_STACK.reduce((s, k) => s + (d[k.key] || 0), 0));
  const max = Math.max(1, ...totals);
  days.forEach((d, i) => {
    const x = i * (bw + gap);
    const total = totals[i];
    if (!total) { roundRect(c, x, plotH - 2, bw, 2, 1, new Color("#ffffff", 0.14)); return; }
    const bh = Math.max(2, (total / max) * plotH);
    let y = plotH;
    LOAD_STACK.forEach(k => {
      const v = d[k.key] || 0;
      if (!v) return;
      const sh = (v / total) * bh;
      y -= sh;
      c.setFillColor(new Color(k.color));
      // 段與段之間留 1 點縫：透明／染色模式下顏色會被拿掉，靠縫才分得出三段
      const top = y + (y < plotH - bh + 0.5 ? 0 : 1);
      c.fillRect(new Rect(x, top, bw, Math.max(0.5, y + sh - top)));
    });
  });
  return c.getImage();
}

// HRV 七夜：灰帶＝平衡基線區間，長條依當夜狀態上色，y 軸不從 0 起算
function hrvImage(hist, low, high, w, h) {
  const c = newCtx(w, h);
  const n = hist.length;
  const { gap, bw } = drawDayLabels(c, hist.map(x => md(x.date).split("/")[1] || ""), w, h, n);
  const plotH = h - LABEL_H - 2;
  const present = hist.map(x => x.avg || 0).filter(v => v > 0);
  const lo = Math.min(...present, low ?? Infinity) - 6;
  const hi = Math.max(...present, high ?? -Infinity) + 6;
  const span = Math.max(1, hi - lo);
  const y = v => plotH - ((v - lo) / span) * plotH;
  if (low != null && high != null) {
    c.setFillColor(new Color("#ffffff", 0.1));
    c.fillRect(new Rect(0, y(high), w, Math.max(1, y(low) - y(high))));
  }
  hist.forEach((x, i) => {
    const v = x.avg || 0;
    const col = STATUS[x.status] ? new Color(STATUS[x.status].color) : new Color("#ffffff", 0.4);
    if (!v) { roundRect(c, i * (bw + gap), plotH - 2, bw, 2, 1, new Color("#ffffff", 0.14)); return; }
    const top = y(v);
    roundRect(c, i * (bw + gap), top, bw, Math.max(2, plotH - top), 2, col);
  });
  return c.getImage();
}

// 今日心率折線
function sparkImage(series, w, h) {
  const c = newCtx(w, h);
  if (!series || series.length < 2) return c.getImage();
  const min = Math.min(...series), max = Math.max(...series);
  const span = Math.max(1, max - min);
  const p = new Path();
  series.forEach((v, i) => {
    const pt = new Point((i / (series.length - 1)) * w, h - ((v - min) / span) * (h - 4) - 2);
    if (i === 0) p.move(pt); else p.addLine(pt);
  });
  c.addPath(p);
  c.setStrokeColor(C.accent);
  c.setLineWidth(1.5);
  c.strokePath();
  return c.getImage();
}

// ---------- 卡片 ----------
// box：{ w 內容寬, chartH 圖高, big 大數字字級 }；stale：這段資料是沿用舊快取

function header(card, title, stale, right) {
  const r = row(card);
  addText(r, title, 11, C.dim, true);
  if (stale) addText(r, " 舊", 11, C.warn, true);
  r.addSpacer();
  if (right) right(r);
  card.addSpacer(3);
}
function bigLine(card, number, unitText, box) {
  const r = row(card);
  r.bottomAlignContent();
  addText(r, number, box.big, C.text, true);
  r.addSpacer(4);
  const u = addText(r, unitText, 10, C.dim);
  u.minimumScaleFactor = 0.8;
  r.addSpacer();
  card.addSpacer(2);
}
function subLine(card, s, color = C.dim) {
  const r = row(card);
  addText(r, s, 10, color);
  r.addSpacer();
}
function chart(card, img, box) {
  card.addSpacer();
  const wi = card.addImage(img);
  wi.imageSize = new Size(box.w, box.chartH);
}
// 一般卡片：文字在上、圖表貼底；寬卡片（box.wide）：左欄文字、右欄圖表
function body(card, box) {
  if (!box.wide) return { left: card, put: img => chart(card, img, box) };
  const b = card.addStack();
  b.layoutHorizontally();
  b.topAlignContent();
  const left = b.addStack();
  left.layoutVertically();
  left.size = new Size(box.leftW, 0); // 高度 0＝自動
  b.addSpacer();
  return {
    left,
    put: img => {
      const wi = b.addImage(img);
      wi.imageSize = new Size(box.chartW, box.chartH);
    },
  };
}
function noData(card, title) {
  header(card, title, false);
  subLine(card, "沒有資料");
  card.addSpacer();
}

function hrCard(card, d, box) {
  const hr = d.hr;
  if (!hr) return noData(card, "心率");
  header(card, "心率", d._stale.has("hr"), r => {
    if (hr.latest) addText(r, `最新 ${hr.latest.hr} · ${hr.latest.time}`, 10, C.faint);
  });
  const { left, put } = body(card, box);
  bigLine(left, val(hr.resting), "靜止 bpm", box);
  if (box.wide) {
    subLine(left, `7 日平均 ${val(hr.resting7d)}`);
    subLine(left, `今日 ${val(hr.min)}–${val(hr.max)} bpm`);
  } else {
    subLine(left, `7 日均 ${val(hr.resting7d)} · 今日 ${val(hr.min)}–${val(hr.max)}`);
  }
  put(sparkImage(hr.series, box.wide ? box.chartW : box.w, box.chartH));
}

function hrvCard(card, d, box) {
  const hrv = d.hrv;
  if (!hrv) return noData(card, "HRV");
  const st = STATUS[hrv.status] || { label: hrv.status || "–", color: "#8a8d96" };
  header(card, "HRV", d._stale.has("hrv"), r => {
    // 不用「色塊底＋深色字」：主畫面透明／染色模式會把內容全轉成同一色，字會跟色塊融在一起
    addText(r, `● ${st.label}`, 10, new Color(st.color), true);
  });
  const { left, put } = body(card, box);
  bigLine(left, val(hrv.lastNight), "ms 昨晚", box);
  if (box.wide) {
    subLine(left, `週平均 ${val(hrv.weekly)} · 基線 ${val(hrv.balancedLow)}–${val(hrv.balancedUpper)}`);
    subLine(left, `5 分鐘高點 ${val(hrv.high5min)}`);
  } else {
    subLine(left, `週均 ${val(hrv.weekly)} · 基線 ${val(hrv.balancedLow)}–${val(hrv.balancedUpper)}`);
  }
  const hist = (hrv.history || []).filter(x => x && x.date);
  put(hrvImage(hist, hrv.balancedLow, hrv.balancedUpper, box.wide ? box.chartW : box.w, box.chartH));
}

function runCard(card, d, box) {
  const run = d.acts && d.acts.run;
  if (!run) return noData(card, "本週跑步");
  const t = run.this, l = run.last, la = run.lastAct;
  header(card, "本週跑步", d._stale.has("acts"), r => {
    addText(r, `上週 ${l.km.toFixed(1)}`, 10, C.faint);
  });
  const { left, put } = body(card, box);
  bigLine(left, t.km.toFixed(1), `km · ${t.count} 次`, box);
  if (box.wide && t.count) subLine(left, `${fmtHM(t.min)} · 爬升 ${t.elev} m`);
  subLine(left, la
    ? `上次 ${md(la.date)}（${sinceText(la.date)}）${la.km.toFixed(1)} km`
    : `${d.acts.lookbackDays || 28} 天內沒有跑步`);
  const recent = run.recent || { start: null, days: t.days };
  put(barsImage(recent.days, dayLabels(recent.start, recent.days.length), box.wide ? box.chartW : box.w, box.chartH));
}

function loadCard(card, d, box) {
  const load = d.acts && d.acts.load;
  if (!load) return noData(card, "運動負荷");
  const t = load.this, l = load.last, recent = load.recent;
  header(card, "本週運動負荷", d._stale.has("acts"), r => {
    addText(r, `上週 ${l.total}`, 10, C.faint);
  });
  const { left, put } = body(card, box);
  bigLine(left, t.total, `${t.count} 次活動`, box);
  const r = row(left);
  LOAD.forEach((k, i) => {
    if (i) r.addSpacer(5);
    addText(r, `${k.label} ${t.cats[k.key] || 0}`, 10, new Color(k.color), true);
  });
  r.addSpacer();
  if (box.wide) subLine(left, `與上週差 ${signed(t.total - l.total)}`);
  put(stackedImage(recent.days, dayLabels(recent.start, recent.days.length), box.wide ? box.chartW : box.w, box.chartH));
}

const CARDS = { hr: hrCard, hrv: hrvCard, run: runCard, load: loadCard };

// ---------- 版面 ----------

function footer(w, d, size = 9) {
  const r = row(w);
  const errs = Object.keys(d.errors || {});
  let s = `更新 ${d.updated || "–"}`;
  if (d._old) s = `Mac 上次更新 ${d.updated}（${Math.round(d._ageMin / 60)} 小時前）`;
  if (errs.length) s += ` · 抓取失敗：${errs.join("、")}`;
  r.addSpacer();
  addText(r, s, size, d._old || errs.length ? C.warn : C.faint);
}

function cardStack(parent, outerW, outerH) {
  const s = parent.addStack();
  s.layoutVertically();
  s.size = new Size(outerW, outerH);
  s.backgroundColor = C.card;
  s.cornerRadius = 14;
  s.setPadding(9, 10, 8, 10);
  return s;
}

function buildSmall(w, d, kind, sz) {
  w.setPadding(12, 13, 10, 13);
  const inner = sz.small - 26;
  const card = w.addStack();
  card.layoutVertically();
  CARDS[kind](card, d, { w: inner, chartH: 42, big: 30 });
  if (d._old) { w.addSpacer(2); const r = row(w); r.addSpacer(); addText(r, `舊資料 ${d.updated}`, 8, C.warn); }
}

function buildMedium(w, d, kinds, sz) {
  w.setPadding(8, 8, 8, 8);
  const gap = 8;
  const outerW = (sz.medW - 16 - gap) / 2;
  const outerH = sz.small - 16 - (d._old ? 12 : 0);
  const r = w.addStack();
  r.layoutHorizontally();
  kinds.forEach((k, i) => {
    if (i) r.addSpacer(gap);
    CARDS[k](cardStack(r, outerW, outerH), d, { w: outerW - 20, chartH: 36, big: 26 });
  });
  if (d._old) { w.addSpacer(2); footer(w, d, 8); }
}

function buildLarge(w, d, sz) {
  w.setPadding(8, 8, 6, 8);
  const gap = 8;
  const outerW = (sz.medW - 16 - gap) / 2;
  const outerH = (sz.large - 14 - gap - 14) / 2;
  const box = { w: outerW - 20, chartH: 46, big: 28 };
  [["hr", "hrv"], ["run", "load"]].forEach((pair, j) => {
    if (j) w.addSpacer(gap);
    const r = w.addStack();
    r.layoutHorizontally();
    pair.forEach((k, i) => {
      if (i) r.addSpacer(gap);
      CARDS[k](cardStack(r, outerW, outerH), d, box);
    });
  });
  w.addSpacer(3);
  footer(w, d);
}

// 超大直式（iOS 27，4×6 格＝一整頁）：四張寬卡片由上到下
// 寬卡片（左欄文字、右欄圖表）的尺寸
function wideBox(outerW, outerH) {
  const innerW = outerW - 20, innerH = outerH - 17;
  return {
    wide: true, big: 30,
    leftW: Math.round(innerW * 0.46),
    chartW: Math.round(innerW * 0.5),
    chartH: Math.max(40, Math.round(innerH - 18)), // 扣掉標題列
  };
}

function buildTall(w, d, sz) {
  w.setPadding(8, 8, 6, 8);
  const gap = 8;
  const outerW = sz.medW - 16;
  const outerH = (sz.tall - 14 - gap * 3 - 14) / 4;
  const box = wideBox(outerW, outerH);
  ["hr", "hrv", "run", "load"].forEach((k, i) => {
    if (i) w.addSpacer(gap);
    CARDS[k](cardStack(w, outerW, outerH), d, box);
  });
  w.addSpacer(3);
  footer(w, d);
}

// iPad 超大橫式：寬卡片排成 2×2
function buildWide(w, d, sz) {
  w.setPadding(8, 8, 6, 8);
  const gap = 8;
  const outerW = ((sz.xlW || sz.medW * 2) - 16 - gap) / 2;
  const outerH = (sz.large - 14 - gap - 14) / 2;
  const box = wideBox(outerW, outerH);
  [["hr", "hrv"], ["run", "load"]].forEach((pair, j) => {
    if (j) w.addSpacer(gap);
    const r = w.addStack();
    r.layoutHorizontally();
    pair.forEach((k, i) => {
      if (i) r.addSpacer(gap);
      CARDS[k](cardStack(r, outerW, outerH), d, box);
    });
  });
  w.addSpacer(3);
  footer(w, d);
}

// 鎖定畫面：系統會轉成單色，只放文字
function buildAccessory(w, d, family) {
  const hrv = d.hrv || {}, hr = d.hr || {};
  const run = (d.acts && d.acts.run) || null, load = (d.acts && d.acts.load) || null;
  const st = STATUS[hrv.status];
  const km = run ? run.this.km.toFixed(1) : "–";
  if (family === "accessoryInline") {
    w.addText(`HRV ${val(hrv.lastNight)} · 跑 ${km} km`);
    return;
  }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const a = row(w); a.addSpacer(); addText(a, "HRV", 10, Color.white(), true); a.addSpacer();
    const b = row(w); b.addSpacer(); addText(b, val(hrv.lastNight), 22, Color.white(), true); b.addSpacer();
    if (st) { const c = row(w); c.addSpacer(); addText(c, st.label, 9, Color.white()); c.addSpacer(); }
    return;
  }
  // accessoryRectangular
  const lines = [
    `HRV ${val(hrv.lastNight)} ms${st ? " · " + st.label : ""}`,
    `靜止心率 ${val(hr.resting)}${hr.latest ? ` · 最新 ${hr.latest.hr}` : ""}`,
    `本週跑 ${km} km${load ? ` · 負荷 ${load.this.total}` : ""}`,
  ];
  lines.forEach((s, i) => { const r = row(w); addText(r, s, i ? 12 : 13, Color.white(), i === 0); r.addSpacer(); });
}

// iOS 27 的超大直式在 WidgetKit 叫 systemExtraLargePortrait；Scriptable 回報的字串
// 沒查到文件，所以名字裡有 extraLarge 且在 iPhone 上（iPad 的超大是橫式）、或是不認得的家族，都當直式
function isTall(family) {
  if (/portrait/i.test(family)) return true;
  if (/extraLarge/i.test(family)) return Device.isPhone();
  return true;
}

// ---------- 主程式 ----------

async function main() {
  const param = String(args.widgetParameter || "").trim().toLowerCase();
  const family = config.widgetFamily || "large"; // 在 app 裡直接執行時預覽大尺寸
  const d = await loadData();
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  if (d.error) {
    addText(w, "Garmin", 12, C.dim, true);
    w.addSpacer(4);
    const t = addText(w, d.error, 11, C.warn);
    t.lineLimit = 4;
  } else {
    d._stale = new Set(d.stale || []);
    const sz = widgetSizes();
    if (family.startsWith("accessory")) buildAccessory(w, d, family);
    else if (family === "small") buildSmall(w, d, CARDS[param] ? param : "hrv", sz);
    else if (family === "medium") buildMedium(w, d, param === "train" ? ["run", "load"] : ["hr", "hrv"], sz);
    else if (family === "large") buildLarge(w, d, sz);
    else if (isTall(family)) buildTall(w, d, sz);
    else if (/extraLarge/i.test(family)) buildWide(w, d, sz);
    else buildLarge(w, d, sz);
  }

  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentLarge();
  Script.complete();
}

await main();
