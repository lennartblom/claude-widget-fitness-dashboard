// Training Check: Wochenload, Lauf-km mit Grenze, Pause, harte Einheiten und Zonen aus training.json vom Raspberry Pi (nur im Tailnet).
const URL_JSON = "https://raspberry.your-tailnet.ts.net/training.json";
const P = (light, dark) => ({ light, dark });
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const GROUND = P("#FFFFFF", "#10161F"), INK = P("#14202E", "#EDF2F8"), GRAY = P("#14202EB3", "#EDF2F8B3"), BLUE = P("#1F6FC4", "#6FB1F2");
const SOFT = P("#14202E24", "#EDF2F82E"), LOAD = P("#7C8A9B", "#8090A3"), REST = P("#A9CDF0", "#35597F");
const ZONES = [P("#A9CDF0", "#3F6C9B"), BLUE, P("#EFC069", "#E3B75F"), P("#E08A2E", "#E8923A"), P("#C4483A", "#E0685A")];
const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: BLUE, color: INK, lineGap: 3, padding: 4, spacing: 0, align: "leading", ...FULL };
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const second = (s, font = 15, o = {}) => t(s, font, "regular", { color: GRAY, ...o });
const gap = () => Spacer({ minLength: 4 });

// Pausenrhythmus: so viele Belastungswochen, dann 1 Pausenwoche (0 = aus). Gleiche Regeln wie auf dem Pi, hier neu gerechnet, damit der Knopf sofort wirkt
const NEXT = { 3: 0, 0: 2, 2: 3 }, MODE = { 3: "3:1", 2: "2:1", 0: "Off" };
const data = state => {
  const d = state.log, cycle = state.rest ?? 3;
  if (!d) return null;
  const loads = d.weeks.filter(w => !w.rest).slice(-3).map(w => w.load), base = loads.reduce((a, b) => a + b, 0) / (loads.length || 1);
  let k = d.streak ?? 0;
  const plan = (d.plan ?? []).map(p => { const rest = cycle > 0 && k >= cycle; k = rest ? 0 : k + 1;
    return { kw: p.kw, rest, load: Math.round(base * (rest ? 0.65 : cycle ? 0.97 + 0.05 * Math.min(k, cycle) : 1)) }; });
  return { ...d, plan, cycle };
};
// Kennzahlen aus der Datei
const facts = d => {
  const target = d.plan?.[0]?.load ?? 0, wait = (d.plan ?? []).findIndex(p => p.rest), last = a => Math.round(a[a.length - 1]), n = d.form?.fit?.length ? last(d.form.fit) - last(d.form.tired) : null;
  const short = wait < 0 ? "Rest off" : wait === 0 ? "Rest now" : "Rest in " + wait + " wk";
  return { load: d.week.load, target, short, hard: d.week.hard?.length ?? 0, form: n == null ? "Open" : (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n) };
};
const hero = f => VStack({ align: "leading", spacing: 2 }, second(f.target ? "TSS of " + f.target : "TSS"), t(f.load, 34, "bold", { contentTransition: "numericText", accentable: true, privacy: true }));
// Große Größen: oben links der Knopf für den Pausenrhythmus, darunter der Wochenwert
const heroRest = (f, d) => VStack({ align: "leading", spacing: 2 },
  Button({ action: "rest" }, HStack({ spacing: 4, height: 32, padding: { leading: 8, trailing: 12 }, background: SOFT, clip: "capsule", label: "Rest rhythm " + MODE[d.cycle] }, Icon("moon", { font: 17, style: d.cycle ? "fill" : "regular", color: BLUE }), t(MODE[d.cycle], 13, "semibold"))),
  HStack({ spacing: 5, align: "center" }, t(f.load, 34, "bold", { minScale: 0.6, contentTransition: "numericText", accentable: true, privacy: true }), VStack({ align: "leading", spacing: 0 }, second("TSS", 13), f.target ? second("/ " + f.target, 13, { privacy: true }) : null)));
const meter = (value, max, w, h) => ZStack({ align: "leading", width: w, height: h, clip: "capsule", label: "Share of the weekly target" }, Rectangle({ fill: SOFT, width: w, height: h }), Rectangle({ fill: BLUE, width: w * (max ? Math.min(1, value / max) : 0), height: h, accentable: true }));
const refresh = () => Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Refresh", font: 17, color: GRAY, width: 32, height: 32, frameAlign: "topTrailing" }));

// Die Welle: vergangene Wochen, diese Woche in ihrem Ziel, Vorschlag für die nächsten
const wave = (d, past, ahead, w, h) => {
  const cols = [...d.weeks.slice(-past), { ...d.week, now: true }, ...(d.plan ?? []).slice(1, 1 + ahead).map(p => ({ ...p, plan: true }))];
  const target = d.plan?.[0]?.load ?? 0, top = Math.max(1, target, ...cols.map(c => c.load)), step = w / cols.length, bw = Math.min(16, step - 5), bh = h - 20;
  const shape = (v, fill, o = {}) => RoundedRectangle({ radius: 3, fill, width: bw, height: Math.max(3, bh * v / top), ...o });
  return HStack({ spacing: 0, align: "bottom", width: w, height: h }, cols.map(c => VStack({ spacing: 4, width: step, height: h },
    ZStack({ align: "bottom", frameAlign: "bottom", width: bw, height: bh, privacy: true, label: "Week " + c.kw + ", " + c.load + " TSS" + (c.rest ? ", rest" : "") + (c.plan ? ", suggested" : "") },
      c.now ? [shape(Math.max(target, c.load), SOFT), shape(c.load, BLUE, { accentable: true })] : shape(c.load, c.rest ? REST : c.plan ? SOFT : LOAD)),
    t(c.kw, 13, c.now ? "semibold" : "regular", { color: c.now ? INK : GRAY, height: 16 }))));
};

// Kraft = Hantel (Umriss, ab 5 t bewegtem Gewicht gefüllt)
const GYM = P("#7650B0", "#B79AEA");
// Ein Tag: Icon der härtesten Einheit (locker = Feder, ab 40 TSS gefüllt), dahinter eine blasse Säule über das ganze Feld, Höhe = TSS des Tages (voll = 100). Zu schmal für Icons: farbige Säulen
const PALE = [P("#CFE3F7", "#1D3349"), P("#F8E3B8", "#3A3322"), P("#F6D5B0", "#422E1C"), P("#F5CBC5", "#472827")];
const KIND = [P("#8DBBE8", "#4A7DB0"), ZONES[2], ZONES[3], P("#D9604F", "#E87A6B")];
const ART = ["Easy", "Tempo", "Threshold", "VO2max"], ICON = ["feather", "speedometer", "lightning", "fire"];
const SIGN = [P("#3F83C6", "#7FB5EA"), P("#9A6A08", "#E9C163"), P("#C25F0A", "#F09A4A"), P("#C4372A", "#F07F70")];
const sign = (name, color, o = {}) => Icon(name, { font: 17, style: "fill", color, ...o });
// Winzige Strichfiguren, 6 Punkt hoch: Kreis = ["O", x, y, r]
const RUNNER = [["O", 4.4, 0.7, 0.5], ["M", 3.9, 2], ["L", 3, 4], ["L", 4.5, 4.8], ["L", 4.2, 6.5], ["M", 3, 4], ["L", 2.2, 5.4], ["L", 0.6, 5.4], ["M", 1.6, 2.9], ["L", 2.4, 2], ["L", 3.9, 2], ["L", 5.6, 3.1]];
const BIKE = [["O", 2, 4.7, 1.6], ["O", 7, 4.7, 1.6], ["M", 2, 4.7], ["L", 3.4, 2.2], ["L", 6.2, 2.2], ["L", 4.5, 4.7], ["L", 3, 1.4], ["M", 7, 4.7], ["L", 5.9, 1.2], ["L", 7, 1.2]];
const days = (w, W, H, gap = 2) => {
  const cw = (W - 6 * gap) / 7, icons = cw >= 16, paths = [[], [], [], []], floor = [], lift = [], marks = [], tiny = [];
  const draw = (figure, x) => figure.forEach(([c, a, b, r]) => { const px = v => (x + v) / W, py = v => (H - 7.5 + v) / H; c === "O" ? tiny.push(["M", px(a + r), py(b)], ["A", px(a), py(b), r / Math.min(W, H), 0, 360]) : tiny.push([c, px(a), py(b)]); });
  const rect = (to, x, from, high, wide = cw) => to.push(["M", x / W, 1 - from / H], ["L", x / W, 1 - (from + high) / H], ["L", (x + wide) / W, 1 - (from + high) / H], ["L", (x + wide) / W, 1 - from / H], ["Z"]);
  w.days.forEach((day, i) => { const x = i * (cw + gap), top = Math.max(0, ...day.map(a => a[1])), gym = w.gym?.[i] > 0, sum = day.reduce((a, b) => a + b[0], 0); let at = 0;
    if (icons) {
      const mark = (name, color, full) => marks.push(sign(name, color, { font: 15, ...(full ? {} : { style: "regular" }), width: 19, height: 18, offset: { x: x + (cw - 19) / 2, y: 0 } }));
      // unten links winzig: Laufen oder Rad, bei beidem nebeneinander
      const run = day.some(a => a[2] === 1), ride = day.some(a => a[2] === 2);
      if (run) draw(RUNNER, x + 0.5); if (ride) draw(BIKE, x + (run ? 7 : 0.5));
      if (sum > 0) rect(paths[top], x, 0, Math.max(2, (H - 1) * Math.min(1, sum / 100))); else rect(floor, x, 0, 2);
      if (top && gym) rect(lift, x, 0, 3); // harte Einheit und Kraft am selben Tag
      if (gym && !top) mark("barbell", GYM, w.lift?.[i] >= 5000); else if (day.length) mark(ICON[top], SIGN[top], top || sum >= 40);
      return;
    }
    if (gym) { rect(lift, x, 0, 6); at = 7; }
    if (!day.length) return gym ? null : rect(floor, x, 0, 2);
    day.slice().sort((a, b) => b[1] - a[1]).forEach(([l, k]) => { const high = Math.min(H - at, Math.max(k ? 8 : 3, (H - 3) * l / 110)); if (high >= 1) { rect(paths[k], x, at, high); at += high; } }); });
  const layer = (d, fill) => d.length ? Path({ d, fill, width: W, height: H }) : null;
  return ZStack({ align: "topLeading", width: W, height: H, privacy: true, label: "Sessions Monday to Sunday: " + (w.days.flat().map(([l, k]) => ART[k] + " " + l).join(", ") || "none") + ". Strength: " + ((w.lift ?? []).filter(m => m > 0).map(m => (m / 1000).toFixed(1) + " t").join(", ") || "none") }, layer(floor, SOFT), paths.map((d, k) => layer(d, (icons ? PALE : KIND)[k])), layer(lift, GYM), tiny.length ? Path({ d: tiny, stroke: P("#14202E66", "#EDF2F866"), lineWidth: 0.9, lineCap: "round", width: W, height: H }) : null, marks);
};
const legend = () => HStack({ spacing: 0, maxWidth: "infinity" }, [["barbell", GYM, "Gym"], ...[1, 2, 3].map(k => [ICON[k], SIGN[k], ART[k]])].map(([icon, color, name], k) => [HStack({ spacing: 4 }, sign(icon, color), second(name, 13)), k < 3 ? Spacer({ minLength: 2 }) : null]));
// Die Zonen einer Woche mit Marke bei 80 %
const zoneBar = (w, W, H) => {
  const m = w.zones, all = m.reduce((a, b) => a + b, 0), used = m.filter(v => v > 0).length, room = W - Math.max(0, used - 1);
  return ZStack({ align: "leading", width: W, height: H + 4, privacy: true, label: all ? "Zones 1 to 5: " + m.map(v => Math.round(100 * v / all) + " %").join(", ") : "No zones" },
    all ? HStack({ spacing: 1, width: W, height: H }, m.map((v, i) => v > 0 ? Rectangle({ fill: ZONES[i], width: room * v / all, height: H }) : null)) : Rectangle({ fill: SOFT, width: W, height: H }),
    Rectangle({ fill: INK, width: 2, height: H + 4, offset: { x: W * 0.8 - 1, y: 0 } }));
};
// 80/20: grün ab 80 % locker, gelb ab 70 %, darunter rot
const easyColor = v => v == null ? GRAY : v >= 80 ? P("#1E7B34", "#6FD08A") : v >= 70 ? P("#8A6400", "#EBC25E") : P("#C4372A", "#F5857A");
// Das Trainingsbuch: 1 Zeile je Woche, die laufende oben
const book = (d, n, W, H, full) => {
  const list = [{ ...d.week, now: true }, ...d.weeks.slice().reverse()].slice(0, n), dw = full ? 124 : 77, run = full ? 28 : 0, tail = full ? 32 : 0, zw = W - 26 - dw - 8 - 26 - run - tail;
  const head = (s, width, frameAlign = "leading") => second(s, 13, { width, frameAlign, height: 16 });
  return VStack({ align: "leading", spacing: 0, width: W },
    full ? HStack({ spacing: 0, height: 21, width: W }, head("Wk", 26), head("Mon to Sun", dw + 8), HStack({ spacing: 4, width: zw + 26 - 15, frameAlign: "leading" }, sign("feather", SIGN[0]), second("Easy %", 13)), HStack({ spacing: 1, width: run + 15, frameAlign: "trailing" }, sign("person-simple-run", BLUE), second("km", 13)), head("TSS", tail, "trailing")) : null,
    list.map(w => HStack({ spacing: 0, height: H, width: W },
      t(w.kw, 13, w.now ? "semibold" : "regular", { width: 26, frameAlign: "leading", color: w.now ? INK : GRAY }),
      days(w, dw, H), Rectangle({ fill: "clear", width: 8, height: 1 }), zoneBar(w, zw, Math.min(12, H - 10)),
      t(w.easy ?? "–", 13, "semibold", { width: 26, frameAlign: "trailing", color: easyColor(w.easy), privacy: true }),
      full ? t(Math.round(w.km), 13, "regular", { width: run, frameAlign: "trailing", privacy: true }) : null,
      full ? t(w.load, 13, w.rest ? "regular" : "semibold", { width: tail, frameAlign: "trailing", color: w.now ? BLUE : w.rest ? GRAY : INK, privacy: true }) : null)));
};
// Wie bei TrainingPeaks: Fitness (42 Tage, Fläche) und Ermüdung (7 Tage) auf einer Skala oben, Form (Fitness minus Ermüdung) mit eigener Skala und Nulllinie unten, 8 Wochen
const PINK = P("#D6249F", "#FF6FCB"), FORM = ZONES[3];
const formChart = (d, W, H) => {
  const { fit, tired } = d.form, form = fit.map((v, i) => v - tired[i]), n = fit.length - 1;
  const scale = (a, from, to) => { const lo = Math.min(...a), hi = Math.max(...a, lo + 1); return v => to - (to - from) * (v - lo) / (hi - lo); };
  const y = scale([...fit, ...tired], 0.03, 0.66), yf = scale([...form, 0], 0.6, 0.97), pts = (a, to) => a.map((v, i) => [i ? "L" : "M", i / n, to(v)]);
  const line = (a, to, stroke, lineWidth) => Path({ d: pts(a, to), stroke, lineWidth, lineCap: "round", width: W, height: H });
  const key = (color, s) => HStack({ spacing: 4 }, RoundedRectangle({ radius: 1, fill: color, width: 8, height: 3 }), second(s, 13, { privacy: true }));
  return VStack({ align: "leading", spacing: 6, width: W }, HStack({ spacing: 8, width: W }, W > 325 ? t("8 weeks", 15, "semibold", { maxWidth: "infinity", frameAlign: "leading" }) : null, key(BLUE, "Fitness " + Math.round(fit[n])), W > 325 ? null : Spacer({ minLength: 0 }), key(PINK, "Fatigue " + Math.round(tired[n])), W > 325 ? null : Spacer({ minLength: 0 }), key(FORM, "Form " + facts(d).form)),
    ZStack({ width: W, height: H, privacy: true, label: "Fitness, fatigue and form, 8 weeks" }, Path({ d: [...pts(fit, y), ["L", 1, 1], ["L", 0, 1], ["Z"]], fill: SOFT, width: W, height: H }),
      Path({ d: [["M", 0, yf(0)], ["L", 1, yf(0)]], stroke: GRAY, lineWidth: 1, dash: [4, 3], width: W, height: H }),
      line(tired, y, PINK, 1.5), line(form, yf, FORM, 2), line(fit, y, BLUE, 2.5)));
};
const fact = (icon, color, value, font = 15, o = {}) => HStack({ spacing: 4 }, sign(icon, color), t(value, font, "semibold", { privacy: true, ...o }));
const factRow = f => HStack({ spacing: 0, maxWidth: "infinity" }, fact("moon", BLUE, f.short), Spacer({ minLength: 2 }), fact("target", SIGN[3], "Hard " + f.hard + "/2"), Spacer({ minLength: 2 }), fact("heartbeat", SIGN[2], "Form " + f.form));

// Laufen: km der letzten 7 Tage gegen die Grenze (1,3 x Wochenschnitt der 4 Wochen davor)
const WARN = P("#B4470E", "#F09A4A");
const run = d => { const now = Math.round(d.run.km7.at(-1)), max = Math.round(d.run.limit.at(-1)); return { now, max, over: now > max }; };
const runRow = (d, W) => { const r = run(d), top = Math.max(r.now, r.max, 1) * 1.15, bw = W - 206;
  return HStack({ spacing: 0, width: W }, HStack({ spacing: 4, width: 130, frameAlign: "leading" }, sign("sneaker-move", r.over ? WARN : BLUE), t("7 days " + r.now + " km", 15, "semibold", { privacy: true })),
    ZStack({ align: "leading", width: bw, height: 14, privacy: true, label: "Run, last 7 days: " + r.now + " of at most " + r.max + " km" }, Rectangle({ fill: SOFT, width: bw, height: 6 }), Rectangle({ fill: r.over ? WARN : BLUE, width: bw * r.now / top, height: 6 }), Rectangle({ fill: INK, width: 2, height: 14, offset: { x: bw * r.max / top, y: 0 } })),
    t("max " + r.max + " km", 13, "regular", { width: 76, frameAlign: "trailing", color: r.over ? WARN : GRAY, privacy: true })); };
// Dasselbe über 8 Wochen: Fläche = km in 7 Tagen, gestrichelt = Grenze
const runChart = (d, W, H) => { const r = run(d), { km7, limit } = d.run, top = Math.max(1, ...km7, ...limit) * 1.05, n = km7.length - 1, pts = a => a.map((v, i) => [i ? "L" : "M", i / n, 1 - v / top]);
  const over = km7.flatMap((v, i) => i && v > limit[i] ? [["M", (i - 1) / n, 1 - km7[i - 1] / top], ["L", i / n, 1 - v / top]] : []);
  return VStack({ align: "leading", spacing: 6, width: W }, HStack({ spacing: 6, width: W }, HStack({ spacing: 4, maxWidth: "infinity", frameAlign: "leading" }, sign("sneaker-move", r.over ? WARN : BLUE), t("Run, 8 weeks", 15, "semibold")), t("7 days " + r.now + " km", 13, "semibold", { color: r.over ? WARN : INK, privacy: true }), Path({ d: [["M", 0, 0.5], ["L", 1, 0.5]], stroke: GRAY, lineWidth: 1.5, dash: [4, 3], width: 18, height: 4 }), second("max " + r.max, 13, { privacy: true })),
    ZStack({ width: W, height: H, privacy: true, label: "Run km in 7 days against the limit, 8 weeks" }, Path({ d: [...pts(km7), ["L", 1, 1], ["L", 0, 1], ["Z"]], fill: SOFT, width: W, height: H }), Path({ d: pts(limit), stroke: GRAY, lineWidth: 1.5, dash: [4, 3], width: W, height: H }), Path({ d: pts(km7), stroke: BLUE, lineWidth: 2, lineCap: "round", width: W, height: H }), over.length ? Path({ d: over, stroke: WARN, lineWidth: 2.5, lineCap: "round", width: W, height: H }) : null)); };

const empty = ctx => {
  const small = ctx.family === "small", icon = Icon("person-simple-run", { font: 48, style: "duotone", color: INK, fill: REST, label: "Training" });
  const words = VStack({ align: ctx.family === "medium" ? "leading" : "center", spacing: 4, ...(ctx.family === "medium" ? { maxWidth: "infinity", frameAlign: "leading" } : {}) }, t("Training", 17, "semibold"), second("No data yet", 13));
  const button = Button({ action: "refresh" }, t("Load", 15, "semibold", { color: GROUND, background: INK, height: 40, padding: { horizontal: 16 }, clip: "capsule" }));
  return ctx.family === "medium" ? HStack({ ...root, align: "center", spacing: 16 }, icon, words, button) : VStack({ ...root, align: "center", spacing: 12 }, icon, words, small ? null : button);
};

widget = {
  layout: 2,
  initialState: { log: null, rest: 3 },
  refreshMinutes: 30,
  leftOut: { small: ["refresh", "rest"], medium: ["rest"] },
  async load(ctx) {
    const r = await fetch(URL_JSON);
    if (!r.ok) throw new Error("HTTP " + r.status + " for training: " + (await r.text()).slice(0, 200));
    const d = await r.json();
    if (typeof d?.week?.load !== "number" || !Array.isArray(d.weeks) || !d.week.days || !d.form || !d.run) throw new Error("training: unexpected shape");
    ctx.state.log = d;
  },
  actions: { async refresh(ctx) { await widget.load(ctx); }, async rest(ctx) { ctx.state.rest = NEXT[ctx.state.rest ?? 3] ?? 3; } },
  render(ctx) {
    const d = data(ctx.state), f = ctx.family;
    if (!d) return empty(ctx);
    const x = facts(d), W = f === "extraWide" ? (ctx.width - 72) / 2 : ctx.width - 40;
    if (f === "small") return VStack(root, hero(x), gap(), days(d.week, W, 24, 1), gap(), fact("moon", BLUE, x.short, 13));
    if (f === "medium") return HStack({ ...root, spacing: 12, align: "top" },
      VStack({ align: "leading", spacing: 0, width: 104, maxHeight: "infinity" }, hero(x), gap(), meter(x.load, x.target, 104, 6), gap(), VStack({ align: "leading", spacing: 4 }, fact("moon", BLUE, x.short, 13), fact("sneaker-move", run(d).over ? WARN : BLUE, run(d).now + " km/7 d", 13, { color: run(d).over ? WARN : INK }))),
      VStack({ align: "leading", spacing: 0, maxWidth: "infinity", maxHeight: "infinity" }, HStack({ spacing: 0, align: "top", maxWidth: "infinity", height: 32 }, second("Last 4 weeks, easy %", 13, { maxWidth: "infinity", frameAlign: "leading" }), refresh()), gap(), book(d, 4, W - 116, 21, false)));
    // Alte Daten: der Pi hat seit über einer Stunde nichts Neues geliefert
    const old = ctx.now - d.updated > 5400000 ? Text({ date: d.updated, style: "relative" }, { font: 13, color: GRAY, lineLimit: 1, fixedSize: true }) : null;
    const top = (past, ahead, w, h, button) => HStack({ spacing: 0, align: "top", maxWidth: "infinity" }, heroRest(x, d), Spacer({ minLength: 4 }), wave(d, past, ahead, w, h), button);
    if (f === "extraWide") return HStack({ ...root, spacing: 32, align: "top" },
      VStack({ align: "leading", spacing: 0, width: W, maxHeight: "infinity" }, top(7, 3, 214, 100, null), gap(), factRow(x), gap(), runChart(d, W, 48), gap(), formChart(d, W, 58)),
      VStack({ align: "leading", spacing: 0, width: W, maxHeight: "infinity" }, HStack({ spacing: 0, align: "top", maxWidth: "infinity" }, t("Training log", 15, "semibold", { maxWidth: "infinity", frameAlign: "leading" }), old, refresh()), gap(), book(d, 9, W, 26, true), gap(), legend()));
    if (f === "large") return VStack(root, top(4, 3, 148, 75, refresh()), gap(), factRow(x), gap(), runRow(d, W), gap(), book(d, 6, W, 24, true), gap(), legend());
    return VStack(root, top(4, 3, 148, 75, refresh()), gap(), factRow(x), gap(), book(d, 7, W, 24, true), gap(), legend(), gap(), runChart(d, W, 48), gap(), formChart(d, W, 58));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const d = data(ctx.state); if (!d) return Icon("person-simple-run", { font: 28, label: "Training" }); const x = facts(d);
      return Gauge({ value: Math.min(x.load, x.target || 1), max: x.target || 1, valueLabel: String(x.load), label: "TSS", style: "circularCapacity", privacy: true }); },
    rectangular: ctx => { const d = data(ctx.state), line = (s, w, o) => Text(s, { font: 15, weight: w, lineLimit: 1, ...o }); const x = d && facts(d);
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, line("Training", "semibold"),
        line(x ? x.load + " of " + x.target + " TSS" : "No data yet", "regular", { privacy: true }), x ? line(x.short, "regular", { privacy: true }) : null); },
    inline: ctx => { const d = data(ctx.state); return Text(d ? facts(d).load + " of " + facts(d).target + " TSS" : "Training", { privacy: true }); },
  },
};
