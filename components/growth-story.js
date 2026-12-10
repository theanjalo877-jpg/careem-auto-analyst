// Scroll-to-zoom 3D growth story: cohort surface, CLV vs CAC pillars, churn-risk segments.
const storyRegistry = Symbol.for("atw.growth.story");
if (!globalThis[storyRegistry]) globalThis[storyRegistry] = new Map();
const stories = globalThis[storyRegistry];
const G = globalThis.THREE;
const HUE = {em: 0x10b981, neon: 0x00e784, cu: 0xc87d4b, ink: 0xe6eae8, dim: 0x23302b};
const nf = (digits) => new Intl.NumberFormat("en-US", {minimumFractionDigits: digits, maximumFractionDigits: digits});
const aed = (v) => v == null ? "Unavailable" : "AED " + nf(2).format(v);
const pct = (v, d = 1) => v == null ? "Unavailable" : nf(d).format(v * 100) + "%";
const int = (v) => nf(0).format(v);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

function el(parent, tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  parent.append(node);
  return node;
}

function label(text, {size = 46, color = "#e6eaE8", weight = 500, scale = 1} = {}) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `${weight} ${size}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 24;
  canvas.height = Math.ceil(size * 1.45);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 12, canvas.height / 2);
  const texture = new G.CanvasTexture(canvas);
  texture.colorSpace = G.SRGBColorSpace;
  const sprite = new G.Sprite(new G.SpriteMaterial({map: texture, transparent: true, depthWrite: false}));
  const h = .32 * scale;
  sprite.scale.set(h * canvas.width / canvas.height, h, 1);
  return sprite;
}

function mix(a, b, t) { return new G.Color(a).lerp(new G.Color(b), t); }

function buildIntro(data) {
  const group = new G.Group();
  const count = 2400, churn = clamp01(data.churn_share ?? .45);
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const em = new G.Color(HUE.em), cu = new G.Color(HUE.cu), neon = new G.Color(HUE.neon);
  for (let i = 0; i < count; i++) {
    const arm = i % 3, r = .35 + Math.pow(Math.random(), .7) * 5.2;
    const a = arm * 2.094 + r * .78 + (Math.random() - .5) * .55;
    pos.set([Math.cos(a) * r, (Math.random() - .5) * .5 * (1.4 - r / 6), Math.sin(a) * r], i * 3);
    const c = Math.random() < churn ? cu : (Math.random() < .25 ? neon : em);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new G.BufferGeometry();
  geo.setAttribute("position", new G.BufferAttribute(pos, 3));
  geo.setAttribute("color", new G.BufferAttribute(col, 3));
  const points = new G.Points(geo, new G.PointsMaterial({size: .055, vertexColors: true, transparent: true, opacity: .92, depthWrite: false, blending: G.AdditiveBlending}));
  const core = new G.Mesh(new G.IcosahedronGeometry(.62, 1), new G.MeshStandardMaterial({color: HUE.em, emissive: HUE.em, emissiveIntensity: .35, metalness: .4, roughness: .3, wireframe: true, transparent: true, opacity: .7}));
  group.add(points, core);
  group.userData.tick = (time) => { points.rotation.y = time * .05; core.rotation.set(time * .2, time * .31, 0); };
  return {group, hits: []};
}

function buildCohorts(data) {
  const group = new G.Group(), hits = [];
  const rows = data.cohorts || [];
  const ages = 7, n = rows.length;
  if (!n) return {group, hits};
  const W = 7.2, D = 6.4, H = 3.4;
  const x = (age) => (age / (ages - 1) - .5) * W;
  const z = (row) => (n === 1 ? 0 : (row / (n - 1) - .5) * D);
  const verts = [], colors = [], index = [], lookup = new Map();
  rows.forEach(([, values], r) => values.forEach((v, a) => {
    if (v == null) return;
    lookup.set(r * ages + a, verts.length / 3);
    verts.push(x(a), v * H, z(r));
    const c = mix(HUE.cu, HUE.neon, smooth((v - .15) / .85));
    colors.push(c.r, c.g, c.b);
  }));
  for (let r = 0; r < n - 1; r++) for (let a = 0; a < ages - 1; a++) {
    const p = [r * ages + a, r * ages + a + 1, (r + 1) * ages + a, (r + 1) * ages + a + 1].map((k) => lookup.get(k));
    if (p[0] != null && p[1] != null && p[2] != null) index.push(p[0], p[2], p[1]);
    if (p[1] != null && p[2] != null && p[3] != null) index.push(p[1], p[2], p[3]);
  }
  const geo = new G.BufferGeometry();
  geo.setAttribute("position", new G.Float32BufferAttribute(verts, 3));
  geo.setAttribute("color", new G.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const surface = new G.Mesh(geo, new G.MeshStandardMaterial({vertexColors: true, side: G.DoubleSide, metalness: .15, roughness: .42, transparent: true, opacity: .9, emissive: 0x06150f}));
  const wire = new G.LineSegments(new G.WireframeGeometry(geo), new G.LineBasicMaterial({color: HUE.neon, transparent: true, opacity: .18}));
  group.add(surface, wire);
  const dot = new G.SphereGeometry(.075, 14, 10);
  const count = verts.length / 3;
  const nodes = new G.InstancedMesh(dot, new G.MeshStandardMaterial({color: 0xffffff, emissive: 0x0b2a1f, roughness: .3, transparent: true, opacity: .95}), count);
  const m = new G.Matrix4(), info = [];
  let k = 0;
  rows.forEach(([cohort, values], r) => values.forEach((v, a) => {
    if (v == null) return;
    m.makeTranslation(x(a), v * H, z(r));
    nodes.setMatrixAt(k, m);
    nodes.setColorAt(k, mix(HUE.cu, HUE.neon, smooth((v - .15) / .85)));
    info.push({title: `Cohort ${cohort} · Month ${a}`, lines: [`${pct(v, 2)} of acquired customers active`, a ? `${pct(1 - v, 2)} lapsed since acquisition` : "Acquisition month baseline"], tone: v >= .5 ? "em" : "cu"});
    k++;
  }));
  nodes.userData.info = (id) => info[id];
  group.add(nodes); hits.push(nodes);
  const floor = new G.GridHelper(8.6, 14, HUE.dim, HUE.dim);
  floor.material.transparent = true; floor.material.opacity = .55; floor.position.y = -.02;
  group.add(floor);
  for (let a = 0; a < ages; a++) { const s = label(`M${a}`, {size: 40, color: "#8e9893", scale: .8}); s.position.set(x(a), -.32, D / 2 + .55); group.add(s); }
  [0, n - 1].forEach((r) => { const s = label(rows[r][0], {size: 40, color: "#8e9893", scale: .8}); s.position.set(-W / 2 - .95, -.2, z(r)); group.add(s); });
  const axis = label("RETENTION ↑", {size: 38, color: "#00e784", scale: .8}); axis.position.set(-W / 2 - .4, H + .5, -D / 2); group.add(axis);
  group.position.set(0, -1.2, 0);
  return {group, hits};
}

function buildPillars(data) {
  const group = new G.Group(), hits = [];
  const items = (data.channels || []).filter((c) => c.cac != null);
  if (!items.length) return {group, hits};
  const peak = Math.max(...items.flatMap((c) => [c.cac || 0, c.cltv || 0]), 1);
  const H = 4.6, gap = 2.15, start = -(items.length - 1) * gap / 2;
  const plinth = new G.Mesh(new G.CylinderGeometry(5.4, 5.6, .12, 64), new G.MeshStandardMaterial({color: 0x0c100e, metalness: .6, roughness: .5, transparent: true, opacity: .85}));
  plinth.position.y = -.06; group.add(plinth);
  const ring = new G.Mesh(new G.TorusGeometry(5.45, .012, 8, 128), new G.MeshBasicMaterial({color: HUE.em, transparent: true, opacity: .5}));
  ring.rotation.x = Math.PI / 2; group.add(ring);
  items.forEach((c, i) => {
    const cx = start + i * gap;
    const tip = {title: c.name, lines: [`12M CLTV ${aed(c.cltv)}`, `CAC ${aed(c.cac)}`, `LTV : CAC ${c.ltv_cac == null ? "Unavailable" : nf(2).format(c.ltv_cac) + "×"}`, `${int(c.customers)} customers acquired`], tone: (c.ltv_cac || 0) >= 1 ? "em" : "cu"};
    [[c.cltv, HUE.em, -.36, "CLTV"], [c.cac, HUE.cu, .36, "CAC"]].forEach(([value, color, dx, kind]) => {
      if (value == null) return;
      const h = Math.max(.04, value / peak * H);
      const geo = new G.BoxGeometry(.56, 1, .56); geo.translate(0, .5, 0);
      const mesh = new G.Mesh(geo, new G.MeshStandardMaterial({color, emissive: color, emissiveIntensity: .16, metalness: .55, roughness: .26, transparent: true, opacity: .93}));
      mesh.position.set(cx + dx, 0, 0);
      mesh.userData.height = h; mesh.scale.y = h;
      mesh.userData.info = () => ({...tip, focus: kind});
      const edge = new G.LineSegments(new G.EdgesGeometry(geo), new G.LineBasicMaterial({color: 0xffffff, transparent: true, opacity: .16}));
      mesh.add(edge);
      group.add(mesh); hits.push(mesh);
      const v = label(kind === "CLTV" ? nf(0).format(value) : nf(0).format(value), {size: 40, color: kind === "CLTV" ? "#00e784" : "#c87d4b", scale: .72});
      v.position.set(cx + dx, h + .3, 0); v.userData.follow = mesh; group.add(v);
    });
    const name = label(c.name, {size: 40, color: "#e6eaE8", scale: .8});
    name.material.depthTest = false; name.renderOrder = 2;
    name.position.set(cx, .22, .85); group.add(name);
  });
  group.position.y = -1.9;
  group.userData.grow = (amount) => group.children.forEach((child) => {
    if (child.userData.height) child.scale.y = Math.max(.001, child.userData.height * amount);
    if (child.userData.follow) child.position.y = child.userData.follow.scale.y + .3;
  });
  return {group, hits};
}

function buildSegments(data) {
  const group = new G.Group(), hits = [];
  const bands = (data.segments || []).filter((s) => s.customers > 0);
  if (!bands.length) return {group, hits};
  const total = bands.reduce((s, b) => s + b.customers, 0);
  let angle = Math.PI / 2;
  bands.forEach((b, i) => {
    const sweep = b.customers / total * Math.PI * 2 - .045;
    const shape = new G.Shape();
    const r0 = 1.9, r1 = 3.3 + i * .1;
    shape.absarc(0, 0, r1, angle, angle + sweep, false);
    shape.absarc(0, 0, r0, angle + sweep, angle, true);
    const h = .25 + b.observed_churn * 1.9;
    const geo = new G.ExtrudeGeometry(shape, {depth: h, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 48});
    geo.rotateX(-Math.PI / 2);
    const tone = mix(HUE.neon, HUE.cu, smooth(i / Math.max(1, bands.length - 1)));
    const mesh = new G.Mesh(geo, new G.MeshStandardMaterial({color: tone, emissive: tone, emissiveIntensity: .14, metalness: .45, roughness: .3, transparent: true, opacity: .94}));
    const mid = angle + sweep / 2;
    mesh.userData.home = new G.Vector3(Math.cos(mid) * .12, 0, -Math.sin(mid) * .12);
    mesh.userData.info = () => ({title: `${b.name} churn risk`, lines: [`${int(b.customers)} customers · ${pct(b.customers / total)} of scored base`, `Predicted churn probability ${pct(b.predicted_churn, 1)}`, `Observed churn ${pct(b.observed_churn, 1)}`, `Risk band ${b.range}`], tone: i < bands.length / 2 ? "em" : "cu"});
    mesh.add(new G.LineSegments(new G.EdgesGeometry(geo, 30), new G.LineBasicMaterial({color: 0xffffff, transparent: true, opacity: .14})));
    group.add(mesh); hits.push(mesh);
    const tag = label(b.name.toUpperCase(), {size: 38, color: i < bands.length / 2 ? "#00e784" : "#c87d4b", scale: .78});
    tag.position.set(Math.cos(mid) * (r1 + .75), h + .15, -Math.sin(mid) * (r1 + .75)); group.add(tag);
    angle += sweep + .045;
  });
  const core = new G.Mesh(new G.TorusGeometry(1.35, .05, 16, 160, Math.PI * 2 * clamp01(data.accuracy ?? 0)), new G.MeshBasicMaterial({color: HUE.neon}));
  core.rotation.x = -Math.PI / 2; core.position.y = .02;
  const track = new G.Mesh(new G.TorusGeometry(1.35, .018, 8, 160), new G.MeshBasicMaterial({color: HUE.dim}));
  track.rotation.x = -Math.PI / 2;
  const acc = label(pct(data.accuracy, 0), {size: 72, color: "#00e784", weight: 400, scale: 1.5});
  acc.position.y = .55;
  group.add(core, track, acc);
  group.position.y = -.9;
  return {group, hits};
}

function buildReport() {
  const group = new G.Group();
  [["SQL", -3.05, .35], ["EXCEL", 0, 0], ["POWER BI", 3.05, -.35]].forEach(([name, x, rot], i) => {
    const panel = new G.Group();
    const glass = new G.Mesh(new G.PlaneGeometry(2.7, 1.9), new G.MeshStandardMaterial({color: 0x0d1411, emissive: i === 1 ? 0x05140e : 0x0a0f0c, metalness: .3, roughness: .5, transparent: true, opacity: .9, side: G.DoubleSide}));
    panel.add(glass);
    for (let b = 0; b < 6; b++) {
      const h = .25 + ((b * 37 + i * 13) % 10) / 10 * 1.0;
      const bar = new G.Mesh(new G.BoxGeometry(.24, h, .06), new G.MeshStandardMaterial({color: b === 4 ? HUE.cu : HUE.em, emissive: b === 4 ? HUE.cu : HUE.em, emissiveIntensity: .3}));
      bar.position.set(-.95 + b * .38, -.72 + h / 2, .05); panel.add(bar);
    }
    const tag = label(name, {size: 44, color: "#e6eaE8", scale: .85}); tag.position.set(0, 1.25, 0); panel.add(tag);
    panel.position.set(x, 0, -Math.abs(x) * .25); panel.rotation.y = rot;
    panel.userData.phase = i;
    group.add(panel);
  });
  group.userData.tick = (time) => group.children.forEach((p) => { p.position.y = Math.sin(time * .8 + p.userData.phase) * .12; });
  return {group, hits: []};
}

// Camera keyframes per chapter: target y, azimuth, elevation, far distance, near distance.
const SHOTS = [
  {y: 0, az: .2, el: .52, far: 17, near: 10.5},
  {y: 0, az: -.62, el: .55, far: 19, near: 12.4},
  {y: .3, az: .34, el: .26, far: 19, near: 13.2},
  {y: 0, az: -.25, el: .9, far: 18, near: 12.2},
  {y: 0, az: 0, el: .16, far: 15, near: 10.8},
];

function chapterCopy(data) {
  const lead = data.retention_rate;
  return [
    {kick: "Customer growth model", title: "Who stays, what they cost, what they are worth.", body: "Python, Pandas and NumPy shape the customer panel. SQL rolls up cohorts. Excel and Power BI carry the reporting.", stat: pct(data.accuracy, 0), statLabel: "Predictive retention accuracy · project dataset", chips: ["Python", "Pandas", "NumPy", "SQL", "Excel", "Power BI"]},
    {kick: "01 · Cohort retention surface", title: "Every ridge is an acquisition cohort.", body: "Height is the share of each cohort still ordering, month by month. Hover a node for its exact rate.", stat: pct(lead), statLabel: "Blended Month 1 retention", chips: [`${data.cohorts.length} cohorts`, "Month 0 → 6"]},
    {kick: "02 · CLV vs CAC pillars", title: "Value created against the cost to acquire.", body: "Emerald pillars are projected 12-month contribution per customer. Copper pillars are acquisition cost.", stat: data.ltv_cac == null ? "—" : nf(2).format(data.ltv_cac) + "×", statLabel: `Blended LTV : CAC · CLTV ${aed(data.cltv)} · CAC ${aed(data.cac)}`, chips: (data.channels || []).map((c) => c.name)},
    {kick: "03 · Churn-risk segments", title: "Scored customers, banded by risk.", body: "Arc length is the share of customers. Height is the churn actually observed in each band. Hover a segment for its counts.", stat: pct(data.accuracy, 0), statLabel: "Predictive retention accuracy · project dataset", chips: [data.demo_note]},
    {kick: "04 · Reporting", title: "From query to boardroom.", body: "SQL cohort roll-ups feed an Excel workbook and Power BI-ready tables. Download them below, or open the live workspace.", stat: "", statLabel: "", chips: ["Excel workbook", "Power BI tables"], cta: true},
  ];
}

function scrollParent(node) {
  const up = (n) => n.parentElement || (n.getRootNode() instanceof ShadowRoot ? n.getRootNode().host : null);
  for (let p = up(node); p; p = up(p)) {
    const s = getComputedStyle(p);
    if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 4) return p;
  }
  return document.scrollingElement || document.documentElement;
}

function mountStory(host) {
  const N = SHOTS.length;
  const story = el(host, "section", "story");
  story.style.setProperty("--chapters", N);
  const pin = el(story, "div", "pin");
  const glow = el(pin, "div", "glow");
  const canvas = el(pin, "canvas", "");
  canvas.setAttribute("aria-hidden", "true");
  const cards = el(pin, "div", "cards");
  const rail = el(pin, "nav", "rail");
  rail.setAttribute("aria-label", "Story chapters");
  const zoomHud = el(pin, "div", "zoom-hud");
  const zoomBar = el(el(zoomHud, "div", "zoom-track"), "span", "zoom-fill");
  const zoomText = el(zoomHud, "span", "zoom-text", "Scroll to zoom");
  const tip = el(pin, "div", "tip"); tip.hidden = true; tip.setAttribute("role", "status");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let renderer;
  try { renderer = new G.WebGLRenderer({canvas, alpha: true, antialias: true, powerPreference: "high-performance"}); }
  catch (e) { story.classList.add("no-gl"); }
  const scene = new G.Scene();
  const camera = new G.PerspectiveCamera(38, 1, .1, 120);
  if (renderer) {
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = G.SRGBColorSpace;
    renderer.toneMapping = G.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
  }
  scene.add(new G.HemisphereLight(0xdff7ec, 0x07080a, .75));
  const key = new G.DirectionalLight(0xffffff, 1.6); key.position.set(5, 9, 6); scene.add(key);
  const emLight = new G.PointLight(HUE.neon, 30, 22); emLight.position.set(-6, 4, 3); scene.add(emLight);
  const cuLight = new G.PointLight(HUE.cu, 26, 22); cuLight.position.set(6, 2, -4); scene.add(cuLight);

  let chapters = [], cardNodes = [], dots = [], data = null, setTrigger = null;
  let target = 0, shown = 0, visible = true, raf = 0, hovered = null, pointer = null, px = 0, py = 0, opened = 0;
  const ray = new G.Raycaster(), ndc = new G.Vector2(), clock = new G.Clock();

  function materials(obj, fn) { obj.traverse((o) => [].concat(o.material || []).forEach(fn)); }
  function fade(group, w) {
    group.visible = w > .01;
    materials(group, (m) => { if (m.userData.base == null) m.userData.base = m.opacity; m.opacity = m.userData.base * w; m.transparent = true; });
  }

  function build(next) {
    data = next;
    chapters.forEach((c) => { scene.remove(c.group); c.group.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => { m.map?.dispose(); m.dispose(); }); }); });
    chapters = [buildIntro(data), buildCohorts(data), buildPillars(data), buildSegments(data), buildReport(data)];
    chapters.forEach((c) => scene.add(c.group));
    cards.replaceChildren(); rail.replaceChildren();
    cardNodes = chapterCopy(data).map((copy, i) => {
      const card = el(cards, "article", "card" + (i === 0 ? " hero" : ""));
      el(card, "p", "kick", copy.kick);
      el(card, i === 0 ? "h2" : "h3", "title", copy.title);
      el(card, "p", "body", copy.body);
      if (copy.stat) { const s = el(card, "div", "stat"); el(s, "strong", "", copy.stat); el(s, "span", "", copy.statLabel); }
      const chips = el(card, "div", "chips"); copy.chips.filter(Boolean).forEach((c) => el(chips, "span", "chip", c));
      if (copy.cta) { const b = el(card, "button", "cta", "Enter the live workspace →"); b.type = "button"; b.addEventListener("click", () => setTrigger?.("enter", Date.now())); }
      if (i === 0) el(card, "p", "cue", "Scroll — the camera zooms through each model");
      return card;
    });
    dots = cardNodes.map((_, i) => {
      const b = el(rail, "button", "dot"); b.type = "button";
      b.setAttribute("aria-label", chapterCopy(data)[i].kick);
      el(b, "span", "", ["Model", "Cohorts", "CLV · CAC", "Churn risk", "Reporting"][i]);
      b.addEventListener("click", () => jump(i));
      return b;
    });
    schedule();
  }

  function progress() {
    const r = story.getBoundingClientRect(), vh = window.innerHeight;
    return clamp01(-r.top / Math.max(1, r.height - vh)) * (N - 1);
  }
  function jump(i) {
    const r = story.getBoundingClientRect(), vh = window.innerHeight;
    const desired = -(i / (N - 1)) * (r.height - vh);
    const scroller = scrollParent(story);
    (scroller === document.documentElement || scroller === document.scrollingElement ? window : scroller)
      .scrollBy({top: r.top - desired, behavior: reduce ? "auto" : "smooth"});
  }

  function shot(t) {
    // Two keyframes per chapter: far at i - .42, near at i + .3. Scroll dollies between them.
    const keys = [];
    SHOTS.forEach((s, i) => { keys.push([i - .42, s, s.far]); keys.push([i + .3, s, s.near]); });
    let a = keys[0], b = keys[0];
    for (let k = 0; k < keys.length - 1; k++) if (t >= keys[k][0]) { a = keys[k]; b = keys[k + 1]; }
    if (t >= keys[keys.length - 1][0]) a = b = keys[keys.length - 1];
    const u = a === b ? 0 : smooth((t - a[0]) / (b[0] - a[0]));
    const L = (p) => a[1][p] + (b[1][p] - a[1][p]) * u;
    return {y: L("y"), az: L("az"), el: L("el"), d: a[2] + (b[2] - a[2]) * u};
  }

  function resize() {
    if (!renderer) return;
    const w = pin.clientWidth, h = pin.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    // Wide screens: shift the projection so the 3D subject sits right of the copy column.
    if (w > 900 && camera.aspect > 1.1) camera.setViewOffset(w, h, -w * .17, 0, w, h);
    else if (camera.aspect < .85) camera.setViewOffset(w, h, 0, h * .21, w, h); // portrait: lift subject above the copy
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    schedule();
  }

  function showTip(info, x, y) {
    if (!info) { tip.hidden = true; return; }
    tip.replaceChildren();
    tip.dataset.tone = info.tone || "em";
    el(tip, "strong", "", info.title);
    info.lines.forEach((line) => el(tip, "span", "", line));
    tip.hidden = false;
    const box = pin.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.min(box.width - tw - 10, Math.max(10, x - box.left + 16)) + "px";
    tip.style.top = Math.min(box.height - th - 10, Math.max(10, y - box.top - th - 14)) + "px";
  }

  function pick() {
    if (!pointer || !chapters.length) { if (hovered) { hovered = null; showTip(null); } return; }
    const active = Math.round(shown);
    const pool = Math.abs(shown - active) < .3 ? chapters[active].hits : [];
    const box = canvas.getBoundingClientRect();
    ndc.set((pointer.x - box.left) / box.width * 2 - 1, -(pointer.y - box.top) / box.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pool, false)[0];
    const next = hit ? (hit.instanceId != null ? hit.object.userData.info(hit.instanceId) : hit.object.userData.info()) : null;
    hovered = hit ? hit.object : null;
    canvas.style.cursor = hit ? "crosshair" : "";
    pool.forEach((m) => { if (!m.isInstancedMesh && m.material.emissiveIntensity != null) m.material.emissiveIntensity = m === hovered ? .55 : .16; });
    showTip(next, pointer.x, pointer.y);
  }

  function frame() {
    raf = 0;
    if (!renderer || !visible || !chapters.length) return;
    target = progress();
    shown += (target - shown) * (reduce ? 1 : .085);
    if (Math.abs(target - shown) < .0005) shown = target;
    const time = clock.getElapsedTime();
    const s = shot(shown);
    const portrait = camera.aspect < .85;
    const d = s.d * (portrait ? Math.min(2.25, 1 / Math.pow(camera.aspect, .92)) : 1);
    const az = s.az + (reduce ? 0 : px * .12 + Math.sin(time * .12) * .03), elv = s.el + (reduce ? 0 : py * .06);
    camera.position.set(Math.sin(az) * Math.cos(elv) * d, s.y + Math.sin(elv) * d, Math.cos(az) * Math.cos(elv) * d);
    camera.lookAt(0, s.y, 0);
    chapters.forEach((c, i) => {
      const w = smooth(1 - Math.abs(shown - i) * 1.55);
      fade(c.group, w);
      if (c.group.visible) {
        c.group.userData.tick?.(reduce ? 0 : time);
        c.group.userData.grow?.(smooth((shown - (i - .55)) / .55));
        c.group.rotation.y = (shown - i) * .35;
      }
    });
    cardNodes.forEach((card, i) => {
      const off = shown - i;
      const o = clamp01(1 - Math.max(0, Math.abs(off) - .22) * 3.6);
      card.style.opacity = o.toFixed(3);
      card.style.transform = `translate3d(0, ${(-off * 40).toFixed(1)}px, 0) scale(${(1 + off * .16).toFixed(4)})`;
      card.style.filter = Math.abs(off) > .22 ? `blur(${((Math.abs(off) - .22) * 14).toFixed(2)}px)` : "none";
      card.style.visibility = o < .01 ? "hidden" : "visible";
      card.inert = o < .5;
      dots[i]?.classList.toggle("on", Math.round(shown) === i);
    });
    const local = shown - Math.round(shown);
    const zoom = clamp01((local + .42) / .72);
    zoomBar.style.transform = `scaleX(${zoom.toFixed(3)})`;
    zoomText.textContent = `Zoom ${(SHOTS[Math.round(shown)].far / s.d).toFixed(2)}× · ${["Model", "Cohorts", "CLV · CAC", "Churn risk", "Reporting"][Math.round(shown)]}`;
    glow.style.setProperty("--warm", clamp01(shown - 1.6).toFixed(3));
    if (pointer) pick();
    renderer.render(scene, camera);
    if (Math.abs(target - shown) > .0005 || !reduce) schedule();
  }
  function schedule() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); }

  const onScroll = () => schedule();
  document.addEventListener("scroll", onScroll, {capture: true, passive: true});
  window.addEventListener("resize", resize);
  canvas.addEventListener("pointermove", (e) => {
    pointer = {x: e.clientX, y: e.clientY};
    const b = canvas.getBoundingClientRect();
    px = (e.clientX - b.left) / b.width - .5; py = (e.clientY - b.top) / b.height - .5;
    schedule();
  });
  canvas.addEventListener("pointerleave", () => { pointer = null; hovered = null; tip.hidden = true; canvas.style.cursor = ""; schedule(); });
  canvas.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { pointer = {x: e.clientX, y: e.clientY}; schedule(); } });
  const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); });
  io.observe(story);
  const ro = new ResizeObserver(resize); ro.observe(pin);
  document.addEventListener("visibilitychange", schedule);
  resize();

  return {
    story,
    setTrigger(fn) { setTrigger = fn; },
    update(next) { const sig = JSON.stringify(next); if (sig !== opened) { opened = sig; build(next); } },
    dispose() {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      document.removeEventListener("scroll", onScroll, {capture: true});
      window.removeEventListener("resize", resize);
      renderer?.dispose();
    },
  };
}

export default function ({parentElement, data, setTriggerValue}) {
  const host = parentElement.querySelector(".story-host");
  if (!host || !data || !G) return;
  let story = stories.get("main");
  if (!story) { story = mountStory(host); stories.set("main", story); }
  else if (story.story.parentElement !== host) host.append(story.story);
  story.setTrigger(setTriggerValue);
  story.update(data);
}
