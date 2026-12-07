/* Ways of Seeing: guided story map (counter-mapping-story.html).
   A fixed MapLibre map behind scrolling chapters, after the Mapbox storytelling
   template. Each chapter sets the camera, the ground (satellite or paper), the
   district shading, and which films stand on the map. Films are placed only at
   the district their own record names; the camera flies close only to sites
   capital has built. Data: assets/data/*.json (same files as counter-mapping). */
(function () {
  "use strict";
  if (!window.maplibregl) return;

  /* motion follows the reader's system setting; ?motion=on or ?motion=off in the address overrides it */
  var MOTION = (/[?&]motion=(on|off)/.exec(location.search) || [])[1];
  var REDUCE = MOTION ? MOTION === "off" : !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function narrow() { return window.matchMedia("(max-width: 860px)").matches; }
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function short(n) { return String(n || "").replace(/ \(.*\)/, ""); }
  var W = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  var T = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function words(n) { if (n < 20) return W[n]; if (n < 100) return T[Math.floor(n / 10)] + (n % 10 ? "-" + W[n % 10] : ""); return String(n); }
  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + ", and " + a[a.length - 1]; }

  /* ---------- places the camera and the arcs use (public sites only) ---------- */
  var PLACES = {
    ranchi: [85.3096, 23.3441], lohardaga: [84.683, 23.435], jamshedpur: [86.2029, 22.8046],
    rourkela: [84.8536, 22.2604], rayagada: [83.4163, 19.1712], bastar: [82.008, 19.0748],
    jalpaiguri: [88.7333, 26.5167], dibrugarh: [94.912, 27.4728], andaman: [92.7265, 11.6234],
    southwest: [-107.9, 35.3], jajpur: [86.03, 20.95], mayurbhanj: [86.43, 21.93]
  };
  /* where films that leave Jharkhand go (from each film's own record) */
  var BEYOND = {
    "WOS-022": { from: "Khunti", to: ["rayagada", "bastar"] },
    "WOS-107": { from: "Ranchi", to: ["jalpaiguri", "dibrugarh"] },
    "WOS-023": { from: "Ranchi", to: ["rourkela"] },
    "WOS-123": { from: "Purbi Singhbhum (East Singhbhum)", to: ["southwest"] },
    "X-TAPU": { from: "Ranchi", to: ["andaman"] }
  };
  /* labels for what the camera flies over: rivers, dams, mines, plants */
  var NOTES = {
    koelkaro: { at: [85.02, 22.93], t: "Koel and Karo rivers" },
    pats: { at: [84.38, 23.55], t: "Bauxite plateau (pats)" },
    hul: { at: [87.35, 24.72], t: "Santal Hul, 1855\u201356" },
    ulgulan: { at: [85.27, 23.0], t: "Ulgulan, 1899\u20131900" },
    kutku: { at: [84.12, 23.93], t: "North Koel dam, Kutku" },
    jaduguda: { at: [86.352, 22.652], t: "Jaduguda uranium mine and tailings" },
    noamundi: { at: [85.51, 22.16], t: "Noamundi iron ore" },
    kiriburu: { at: [85.27, 22.1], t: "Kiriburu and Meghahatuburu" },
    jharia: { at: [86.41, 23.76], t: "Jharia coalfield" },
    tatasteel: { at: [86.195, 22.79], t: "Tata Steel works, Jamshedpur" },
    kalinganagar: { at: [86.03, 20.95], t: "Kalinganagar (Jajpur, Odisha)" },
    rourkela: { at: [84.87, 22.21], t: "Rourkela Steel Plant" },
    andaman: { at: [92.73, 11.62], t: "South Andaman" },
    southwest: { at: [-107.9, 35.3], t: "Diné, Laguna, and Acoma lands" },
    kashipur: { at: [83.4163, 19.1712], t: "Kashipur, Odisha" },
    nagarnar: { at: [82.008, 19.0748], t: "Nagarnar, Chhattisgarh" },
    tea1: { at: [88.7333, 26.5167], t: "Tea gardens, North Bengal" },
    tea2: { at: [94.912, 27.4728], t: "Tea gardens, Assam" },
    lohardaga: { at: [84.683, 23.435], t: "Lohardaga" },
    ranchi: { at: [85.3096, 23.3441], t: "Ranchi" }
  };
  var JH_C = [85.55, 23.62];

  /* orientation labels for the two opening maps (k: country | sea | jh | state | city1 | city2; cap: national or state capital) */
  var POL = [
    ["country", "INDIA", [78.6, 19.6]], ["country", "PAKISTAN", [69.4, 28.6]], ["country", "CHINA", [86.0, 33.2]], ["country", "NEPAL", [83.9, 28.35]],
    ["country", "BHUTAN", [90.45, 27.45]], ["country", "BANGLADESH", [90.2, 24.2]], ["country", "MYANMAR", [95.8, 21.4]], ["country", "SRI LANKA", [80.7, 7.7]],
    ["sea", "Arabian Sea", [65.8, 15.5]], ["sea", "Bay of Bengal", [88.6, 16.0]], ["sea", "Indian Ocean", [79.0, 3.2]],
    ["jh", "JHARKHAND", [85.75, 24.05]],
    ["state", "BIHAR", [86.4, 26.15]], ["state", "WEST BENGAL", [88.5, 24.15]], ["state", "ODISHA", [84.5, 20.6]], ["state", "CHHATTISGARH", [82.0, 22.25]],
    ["state", "UTTAR PRADESH", [82.3, 26.7]], ["state", "MADHYA PRADESH", [79.3, 23.6]],
    ["city1", "New Delhi", [77.209, 28.6139], 1], ["city1", "Mumbai", [72.8777, 19.076]], ["city1", "Kolkata", [88.3639, 22.5726]], ["city1", "Chennai", [80.2707, 13.0827]],
    ["city2", "Ranchi, state capital", [85.3096, 23.3441], 1], ["city2", "Patna", [85.1376, 25.5941]], ["city2", "Bhubaneswar", [85.8245, 20.2961]], ["city2", "Raipur", [81.6296, 21.2514]]
  ];
  function polLabels() {
    return { type: "FeatureCollection", features: POL.map(function (r) { return { type: "Feature", properties: { k: r[0], t: r[1], cap: r[3] || 0 }, geometry: { type: "Point", coordinates: r[2] } }; }) };
  }
  var POL_LAYERS = ["pol-water", "pol-state", "pol-country", "pol-disputed", "pol-city", "pol-lab", "pol-lab2"];

  /* ---------- the chapters: camera and layers ----------
     cam: c [lng,lat], z zoom, p pitch, b bearing
     base: sat | paper     fill: none | outline | st | mined | overlap | move:<keys>
     now: films lit and labelled     upto: earlier films shown small (chronology fills in)
     era: [from, to] lit on the ribbon     yr: the scene's year for the film counter (default: upto, else the era's end)
     ribbon: false hides the timeline (only the orientation maps) */
  var CH = {
    hero: { cam: { c: [83, 21], z: 2.6, p: 0, b: 0 }, base: "sat", fill: "none", upto: 0, ribbon: false },
    prologue: { cam: { c: [84, 21.5], z: 2.95, p: 0, b: 0 }, base: "sat", fill: "none", upto: 0, ribbon: false, reading: true },
    "p-where": { cam: { c: [80.5, 22.0], z: 3.5, p: 0, b: 0 }, base: "sat", fill: "none", upto: 0, ribbon: false },
    india: { cam: { c: [80.5, 22.0], z: 4.15, p: 0, b: 0 }, base: "paper", fill: "state", political: true, upto: 0, ribbon: false, legend: "where" },
    eastern: { cam: { c: [85.2, 23.4], z: 5.95, p: 0, b: 0 }, base: "paper", fill: "state", political: true, upto: 0, ribbon: false, legend: "where" },
    ground: { cam: { c: [85.5, 23.35], z: 7.15, p: 52, b: -18 }, base: "sat", fill: "outline", upto: 0, era: [1990, 2026], labels: true, legend: "ground" },
    "p-maps": { cam: { c: [85.6, 23.5], z: 7.0, p: 62, b: 38 }, base: "sat", fill: "none", upto: 0 },
    nolines: { cam: { c: [85.6, 23.6], z: 7.0, p: 0, b: 0 }, base: "sat", fill: "none", upto: 0 },
    "read-signal": { cam: { c: [85.6, 23.6], z: 6.7, p: 0, b: 0 }, base: "paper", fill: "state", political: true, upto: 0, reading: true },
    "read-india": { cam: { c: [85.4, 23.5], z: 6.35, p: 0, b: 0 }, base: "paper", fill: "state", political: true, upto: 0, reading: true },
    "p-adivasi": { cam: { c: [85.2, 23.4], z: 5.95, p: 0, b: 0 }, base: "paper", fill: "state", political: true, upto: 0 },
    "read-list": { cam: { c: [85.2, 23.4], z: 5.95, p: 0, b: 0 }, base: "paper", fill: "state", political: true, upto: 0, reading: true },
    "read-trail": { cam: { c: [86.0, 23.9], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "move:hul,ulgulan", upto: 0, era: [1855, 1900], yr: 1900, labels: true, reading: true },
    "read-stone": { cam: { c: [85.32, 23.16], z: 8.3, p: 0, b: 0 }, base: "paper", fill: "move:pathalgadi", upto: 0, era: [2017, 2019], yr: 2019, labels: true, reading: true },
    "p-counted": { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "st", upto: 0, era: [1950, 2026], labels: true, legend: "st" },
    list: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "st", upto: 0, era: [1950, 2026], labels: true, legend: "st" },
    schedule: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "schedule", upto: 0, era: [1950, 2026], labels: true, legend: "schedule" },
    "p-extracted": { cam: { c: [85.6, 23.5], z: 7.0, p: 35, b: -10 }, base: "sat", fill: "mined", upto: 0, legend: "mined" },
    beneath: { cam: { c: [85.6, 23.5], z: 7.0, p: 35, b: -10 }, base: "sat", fill: "mined", minerals: true, upto: 0, era: [1950, 2026], legend: "minerals" },
    corps: { cam: { c: [85.8, 23.3], z: 7.1, p: 30, b: 10 }, base: "sat", fill: "mined", corps: true, upto: 0, era: [1950, 2026], legend: "corps" },
    "p-witnessed": { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "none", upto: 0, labels: true },
    "read-outside": { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "none", upto: 0, labels: true, reading: true },
    "read-paid": { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "none", upto: 0, labels: true, inst: ["tri", "tsf"], reading: true },
    all: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "none", now: "all", upto: 0, era: [1995, 2025], labels: true, inst: ["tri", "tsf"], legend: "makers" },
    risings: { cam: { c: [86.0, 23.9], z: 7.0, p: 40, b: 10 }, base: "sat", fill: "move:hul,ulgulan", upto: 0, era: [1855, 1900], yr: 1900, notes: ["hul", "ulgulan"], legend: "risings" },
    counted: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "st", upto: 0, era: [1950, 2026], inst: ["tri"], labels: true, legend: "st" },
    koelkaro: { cam: { c: [85.15, 22.98], z: 9.2, p: 55, b: -20 }, base: "sat", fill: "move:koelkaro", now: ["WOS-116"], upto: 1995, era: [1995, 1995], notes: ["koelkaro"], legend: "makers" },
    bauxite: { cam: { c: [84.48, 23.32], z: 9.3, p: 60, b: 20 }, base: "sat", fill: "outline", now: ["WOS-020"], upto: 1996, era: [1996, 1996], notes: ["pats"], legend: "makers" },
    kutku: { cam: { c: [84.15, 24.05], z: 9.7, p: 55, b: -10 }, base: "sat", fill: "outline", now: ["WOS-021"], upto: 1996, era: [1996, 1996], notes: ["kutku"], legend: "makers" },
    jadugoda: { cam: { c: [86.40, 22.62], z: 11.0, p: 50, b: 20 }, base: "sat", fill: "outline", now: ["WOS-117"], upto: 1999, era: [1999, 1999], notes: ["jaduguda"], legend: "makers" },
    statehood: { cam: { c: [84.2, 21.5], z: 5.6, p: 25, b: 0 }, base: "sat", fill: "outline", now: ["WOS-022"], upto: 2003, era: [2000, 2003], arcs: ["WOS-022"], notes: ["kashipur", "nagarnar"], legend: "makers" },
    migration: { cam: { c: [89.6, 24.6], z: 5.2, p: 30, b: 0 }, base: "sat", fill: "outline", now: ["WOS-107"], upto: 2009, era: [2005, 2009], yr: 2005, arcs: ["WOS-107"], notes: ["tea1", "tea2"], legend: "makers" },
    train: { cam: { c: [85.0, 23.3], z: 9.3, p: 50, b: -70 }, base: "sat", fill: "outline", now: ["WOS-109"], upto: 2005, era: [2005, 2005], route: true, notes: ["lohardaga", "ranchi"], legend: "makers" },
    iron: { cam: { c: [85.62, 22.5], z: 8.7, p: 55, b: 15 }, base: "sat", fill: "outline", now: ["WOS-108"], upto: 2007, era: [2007, 2007], notes: ["noamundi", "kiriburu"], legend: "makers" },
    development: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "none", now: ["WOS-074", "WOS-069", "P-11"], upto: 2021, era: [2006, 2021], yr: 2009, labels: true, legend: "makers" },
    psbt: { cam: { c: [86.3, 23.9], z: 7.0, p: 38, b: 15 }, base: "paper", fill: "move:hul", now: ["WOS-119", "WOS-121", "WOS-122"], upto: 2012, era: [2008, 2012], labels: true, legend: "makers" },
    beyond: { cam: { c: [178, 58], z: 1.3, p: 0, b: 0 }, base: "sat", fill: "outline", now: ["WOS-023", "WOS-123"], upto: 2017, era: [2015, 2017], arcs: ["WOS-023", "WOS-123"], notes: ["southwest"], legend: "makers" },
    honour: { cam: { c: [85.32, 23.16], z: 8.7, p: 40, b: -15 }, base: "paper", fill: "move:pathalgadi", now: ["WOS-024"], upto: 2019, era: [2017, 2019], labels: true, legend: "pathalgadi" },
    second: { cam: { c: [86.40, 23.75], z: 12.3, p: 40, b: 25 }, base: "sat", fill: "outline", now: [], upto: 2023, era: [2021, 2023], notes: ["jharia"], legend: "makers" },
    screens: { cam: { c: [86.1, 22.0], z: 6.9, p: 30, b: 0 }, base: "sat", fill: "outline", now: [], upto: 2023, era: [2014, 2023], screen: true, inst: ["tsf"], notes: ["tatasteel", "kalinganagar"], legend: "screen" },
    island: { cam: { c: [92.72, 11.75], z: 7.6, p: 35, b: 0 }, base: "sat", fill: "outline", now: ["X-TAPU"], upto: 2024, era: [2024, 2024], arcs: ["X-TAPU"], notes: ["andaman"], legend: "makers" },
    commission: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "none", now: [], upto: 2025, era: [2017, 2025], inst: ["tri"], labels: true, legend: "makers" },
    seen: { cam: { c: [85.6, 23.62], z: 7.0, p: 30, b: -10 }, base: "sat", fill: "outline", now: [], upto: 2025, era: [1990, 2026], legend: "makers" },
    overlap: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "overlap", now: "placeevent", upto: 2025, era: [1995, 2025], labels: true, legend: "overlap" },
    explore: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "none", upto: 9999, era: [1995, 2025], labels: true, legend: "makers", explore: true }
  };

  var D = {};          // loaded data
  var map, markers = [], notes = {}, insts = {}, current = null;
  var EX = { year: 2025, makers: null, shade: "none", base: "paper" };

  function getJSON(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }

  Promise.all(["films-all.json", "jharkhand-districts.geojson", "jharkhand-extraction.json", "film-places.json", "screenings.json", "corporations.json"].map(function (f) { return getJSON("assets/data/" + f); }))
    .then(function (r) { D.fa = r[0]; D.geo = r[1]; D.ext = r[2]; D.fp = r[3]; D.scr = r[4]; D.corp = r[5]; prepare(); fillText(); build(); })
    .catch(function (e) { console.error(e); var m = document.getElementById("sp-map"); if (m) m.classList.add("sp-map-failed"); });

  /* ---------- data preparation ---------- */
  function mined(n) { var x = D.ext.districts[n]; return !!(x && x.mined.filter(function (m) { return m !== "stone"; }).length); }
  function prepare() {
    D.films = D.fa.films.filter(function (f) { return !f.series; });
    D.byId = {}; D.films.forEach(function (f) { D.byId[f.id] = f; });
    D.color = function (f) { return (D.fa.maker_types[f.maker_type] || D.fa.maker_types.unknown).color; };
    D.yr = function (f) { var y = parseInt(f.year, 10); return isNaN(y) ? null : y; };

    /* centroids: area-weighted, from the district polygons */
    D.cent = {};
    D.geo.features.forEach(function (f) { D.cent[f.properties.name] = centroid(f.geometry); });

    /* movements by district */
    D.moveBy = {}; D.moves = {};
    D.fp.movements.forEach(function (m) { D.moves[m.key] = m; m.districts.forEach(function (n) { (D.moveBy[n] = D.moveBy[n] || []).push(m.key); }); });

    /* placed films: first district, spread on a ring in screen pixels */
    D.placed = D.films.filter(function (f) { return f.districts && f.districts.length && D.cent[f.districts[0]]; });
    var groups = {};
    D.placed.forEach(function (f) { (groups[f.districts[0]] = groups[f.districts[0]] || []).push(f); });
    Object.keys(groups).forEach(function (n) {
      var g = groups[n].sort(function (a, b) { return (D.yr(a) || 3000) - (D.yr(b) || 3000); });
      g.forEach(function (f, i) {
        var r = g.length > 1 ? 9 + 3.2 * g.length : 0, a = 2 * Math.PI * i / g.length - Math.PI / 2;
        f._lnglat = D.cent[n]; f._off = [Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a))];
      });
    });

    /* district flags */
    var filmBy = {}; D.placed.forEach(function (f) { f.districts.forEach(function (n) { filmBy[n] = true; }); });
    D.overlap = [];
    D.geo.features.forEach(function (ft) {
      var n = ft.properties.name, p = ft.properties;
      p.short = short(n); p.mined = mined(n);
      var xm = D.ext.districts[n]; p.minsym = xm ? xm.mined.filter(function (m) { return m !== "stone"; }).map(function (m) { return D.ext.symbols[m] || m; }).join(" \u00b7 ") : "";
      p.overlap = p.scheduled !== "none" && p.mined && !!(D.moveBy[n] || filmBy[n]);
      if (p.overlap) D.overlap.push(n);
    });

    /* statistics used in the text */
    var inJH = D.placed;
    var pe = inJH.filter(function (f) { return f.unit === "place or event"; });
    var cp = inJH.filter(function (f) { return f.unit === "culture or person"; });
    D.stats = {
      "pe-total": words(pe.length), "pe-mined": words(pe.filter(function (f) { return f.districts.some(mined); }).length),
      "cp-total": words(cp.length), "cp-mined": words(cp.filter(function (f) { return f.districts.some(mined); }).length),
      "overlap-list": words(D.overlap.length) + " of them, " + list(D.overlap.map(short)),
      "placed": words(D.placed.length), "total": String(D.films.length)
    };
  }
  function ringArea(r) { var a = 0; for (var i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] * r[i][1] - r[i][0] * r[j][1]); return a / 2; }
  function centroid(g) {
    var polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates, A = 0, X = 0, Y = 0;
    polys.forEach(function (p) {
      var r = p[0], a = ringArea(r); if (!a) return;
      var cx = 0, cy = 0;
      for (var i = 0, j = r.length - 1; i < r.length; j = i++) { var f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f; }
      var w = Math.abs(a); X += cx / (6 * a) * w; Y += cy / (6 * a) * w; A += w;
    });
    return [X / A, Y / A];
  }

  /* ---------- text filled from data ---------- */
  function fillText() {
    document.querySelectorAll("[data-stat]").forEach(function (el) { var v = D.stats[el.getAttribute("data-stat")]; if (v) el.textContent = v; });
    document.querySelectorAll("[data-films]").forEach(function (box) {
      box.innerHTML = box.getAttribute("data-films").split(/\s+/).map(function (id) { var f = D.byId[id]; return f ? filmCard(f) : ""; }).join("");
    });
    document.querySelectorAll("[data-shelf]").forEach(function (box) {
      var k = box.getAttribute("data-shelf"), rows;
      if (k === "state") rows = D.films.filter(function (f) { return f.maker_type === "state"; });
      else rows = D.films.filter(function (f) { return f.maker_type === "development" && !(f.districts && f.districts.length); });
      rows.sort(function (a, b) { return (D.yr(a) || 3000) - (D.yr(b) || 3000); });
      box.innerHTML = '<p class="sp-shelf-head">' + (k === "state" ? "The state&rsquo;s shelf: films that address a tribe or a culture, not a place" : "Films with no district: the development shelf") + " &middot; " + rows.length + "</p><ul>" +
        rows.map(function (f) { return '<li style="--c:' + D.color(f) + '" title="' + esc(f.maker || "") + '">' + esc(f.title) + (f.year ? " <span>" + esc(f.year) + "</span>" : "") + "</li>"; }).join("") + "</ul>";
    });
  }
  function filmCard(f) {
    var link = f.url ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.urlLabel || (/youtube|player/.test(f.url) ? "Watch" : "Record")) + "</a>" : "";
    var cat = f.catalog ? '<a href="' + esc(f.catalog) + '">Catalog</a>' : "";
    var where = f.districts && f.districts.length ? f.districts.map(short).join(", ") : (f.beyond ? "Beyond Jharkhand" : "No district named");
    return '<article class="sp-film" style="--c:' + D.color(f) + '">' +
      (f.thumb ? '<div class="sp-film-img"><img src="' + esc(f.thumb) + '" alt="" loading="lazy"></div>' : '<div class="sp-film-img sp-film-noimg"><span>' + esc(f.year || "") + "</span></div>") +
      '<div class="sp-film-body"><h3>' + esc(f.title) + (f.year ? " <span>" + esc(f.year) + "</span>" : "") + "</h3>" +
      '<p class="sp-film-meta"><i></i>' + esc(f.maker || "Maker to identify") + "</p>" +
      '<p class="sp-film-where">' + esc(where) + (f.provisional ? " &middot; provisional" : "") + "</p>" +
      ((link || cat) ? '<p class="sp-film-links">' + [link, cat].filter(Boolean).join(" &middot; ") + "</p>" : "") + "</div></article>";
  }

  /* ---------- great-circle arcs ---------- */
  function arc(a, b, n) {
    n = n || 96; var rad = Math.PI / 180, out = [];
    var p1 = [a[0] * rad, a[1] * rad], p2 = [b[0] * rad, b[1] * rad];
    var v1 = [Math.cos(p1[1]) * Math.cos(p1[0]), Math.cos(p1[1]) * Math.sin(p1[0]), Math.sin(p1[1])];
    var v2 = [Math.cos(p2[1]) * Math.cos(p2[0]), Math.cos(p2[1]) * Math.sin(p2[0]), Math.sin(p2[1])];
    var d = Math.acos(Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2])));
    if (d < 1e-6) return [a, b];
    var prev = null;
    for (var i = 0; i <= n; i++) {
      var t = i / n, A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
      var x = A * v1[0] + B * v2[0], y = A * v1[1] + B * v2[1], z = A * v1[2] + B * v2[2];
      var lat = Math.atan2(z, Math.sqrt(x * x + y * y)) / rad, lng = Math.atan2(y, x) / rad;
      if (prev !== null) { while (lng - prev > 180) lng -= 360; while (lng - prev < -180) lng += 360; }
      prev = lng; out.push([lng, lat]);
    }
    return out;
  }
  function arcsFor(ids) {
    var feats = [];
    (ids || []).forEach(function (id) {
      var b = BEYOND[id]; if (!b) return; var from = D.cent[b.from] || JH_C;
      b.to.forEach(function (k) { feats.push({ type: "Feature", properties: { id: id }, geometry: { type: "LineString", coordinates: arc(from, PLACES[k]) } }); });
    });
    return { type: "FeatureCollection", features: feats };
  }

  /* ---------- screenings by district (venues never shown) ---------- */
  function screenPoints() {
    var by = {};
    D.scr.screenings.forEach(function (s) {
      var at = s.in_jharkhand ? D.cent[s.district] : (/Jajpur/.test(s.district) ? PLACES.jajpur : /Mayurbhanj/.test(s.district) ? PLACES.mayurbhanj : null);
      if (!at) return; var k = s.district;
      var b = by[k] = by[k] || { at: at, events: 0, audience: 0, name: short(k) }; b.events += s.events || 0; b.audience += s.audience || 0;
    });
    return { type: "FeatureCollection", features: Object.keys(by).map(function (k) { var b = by[k]; return { type: "Feature", properties: { events: b.events, audience: b.audience, name: b.name, label: b.name + " · " + b.events }, geometry: { type: "Point", coordinates: b.at } }; }) };
  }

  /* ---------- the map ---------- */
  var FONT = ["Noto Sans Regular"];
  function build() {
    var start = CH.hero.cam;
    map = new maplibregl.Map({
      container: "sp-map", center: start.c, zoom: start.z, pitch: 0, bearing: 0, maxPitch: 70,
      attributionControl: { compact: true }, interactive: true, scrollZoom: true, dragRotate: false, touchZoomRotate: true,
      doubleClickZoom: true, keyboard: true, touchPitch: false, dragPan: true, cooperativeGestures: true,
      style: {
        version: 8,
        projection: { type: "globe" },
        glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
        sky: { "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0] },
        sources: {
          sat: { type: "raster", tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg"], tileSize: 256, maxzoom: 14,
            attribution: 'Sentinel-2 cloudless 2024 by <a href="https://s2maps.eu" target="_blank" rel="noopener">EOX IT Services GmbH</a> (modified Copernicus Sentinel data 2024)' },
          hi: { type: "raster", tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], tileSize: 256, maxzoom: 19,
            attribution: "Close views &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community" },
          dem: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], encoding: "terrarium", tileSize: 256, maxzoom: 12,
            attribution: "Terrain: Mapzen terrain tiles, AWS Open Data" },
          hs: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], encoding: "terrarium", tileSize: 256, maxzoom: 12 },
          omt: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>' },
          pol: { type: "geojson", data: polLabels() },
          districts: { type: "geojson", data: D.geo },
          arcs: { type: "geojson", data: arcsFor([]) },
          route: { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [PLACES.lohardaga, [84.85, 23.38], [85.05, 23.36], PLACES.ranchi] } } },
          screen: { type: "geojson", data: screenPoints() }
        },
        layers: [
          { id: "space", type: "background", paint: { "background-color": "#101b26" } },
          { id: "sat", type: "raster", source: "sat", paint: { "raster-opacity": 1, "raster-saturation": -0.15 } },
          { id: "hi", type: "raster", source: "hi", minzoom: 8, paint: { "raster-opacity": 0, "raster-opacity-transition": { duration: 800 }, "raster-saturation": -0.1, "raster-contrast": 0.05 } },
          { id: "paper", type: "background", paint: { "background-color": "#ddd2bd", "background-opacity": 0, "background-opacity-transition": { duration: 900 } } },
          { id: "hill", type: "hillshade", source: "hs", layout: { visibility: "none" }, paint: { "hillshade-exaggeration": 0.45, "hillshade-shadow-color": "#6b5d48", "hillshade-highlight-color": "#fbf6ea", "hillshade-accent-color": "#6b5d48" } },
          { id: "pol-water", type: "fill", source: "omt", "source-layer": "water", layout: { visibility: "none" }, paint: { "fill-color": "#b9cdd2" } },
          { id: "pol-state", type: "line", source: "omt", "source-layer": "boundary", minzoom: 3, filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]], layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": "#8c7f6a", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.4, 6, 1.1], "line-opacity": 0.8 } },
          { id: "pol-country", type: "line", source: "omt", "source-layer": "boundary", filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1], ["!=", ["get", "disputed"], 1]], layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": "#3d362d", "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.9, 6, 2.2] } },
          { id: "pol-disputed", type: "line", source: "omt", "source-layer": "boundary", filter: ["all", ["==", ["get", "admin_level"], 2], ["==", ["get", "disputed"], 1]], layout: { visibility: "none" }, paint: { "line-color": "#3d362d", "line-width": 1.3, "line-dasharray": [3, 2] } },
          { id: "d-fill", type: "fill", source: "districts", paint: { "fill-color": "#000", "fill-opacity": 0, "fill-opacity-transition": { duration: 700 } } },
          { id: "d-line", type: "line", source: "districts", paint: { "line-color": "#ffffff", "line-width": 0.8, "line-opacity": 0, "line-opacity-transition": { duration: 600 } } },
          { id: "d-hl", type: "line", source: "districts", filter: ["==", ["get", "name"], ""], paint: { "line-color": "#d4552b", "line-width": 3.2, "line-opacity": 0.95 } },
          { id: "route", type: "line", source: "route", layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#f2c27b", "line-width": 3.5, "line-dasharray": [1.2, 1.2] } },
          { id: "arcs-glow", type: "line", source: "arcs", layout: { "line-cap": "round" }, paint: { "line-color": "#f2c27b", "line-width": 7, "line-opacity": 0.22, "line-blur": 3 } },
          { id: "arcs", type: "line", source: "arcs", layout: { "line-cap": "round" }, paint: { "line-color": "#f6d29a", "line-width": 2.2, "line-dasharray": [2, 1.5] } },
          { id: "screen", type: "circle", source: "screen", layout: { visibility: "none" }, paint: { "circle-color": "#1f7a7a", "circle-opacity": 0.35, "circle-stroke-color": "#bff0ea", "circle-stroke-width": 2, "circle-radius": ["+", 7, ["*", 4, ["sqrt", ["get", "events"]]]] } },
          { id: "screen-label", type: "symbol", source: "screen", layout: { visibility: "none", "text-field": ["get", "label"], "text-font": FONT, "text-size": 12, "text-offset": [0, 2.2], "text-anchor": "top" }, paint: { "text-color": "#ffffff", "text-halo-color": "#0d3b3b", "text-halo-width": 1.6 } },
          { id: "d-min", type: "symbol", source: "districts", filter: ["!=", ["get", "minsym"], ""], layout: { visibility: "none", "text-field": ["get", "minsym"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-letter-spacing": 0.04 },
            paint: { "text-color": "#fff6e6", "text-halo-color": "rgba(20,18,16,.85)", "text-halo-width": 1.8 } },
          { id: "d-label", type: "symbol", source: "districts", layout: { visibility: "none", "text-field": ["get", "short"], "text-font": FONT, "text-size": 11, "text-letter-spacing": 0.04, "text-transform": "uppercase", "text-max-width": 7 },
            paint: { "text-color": "#443c32", "text-halo-color": "#ece5d6", "text-halo-width": 1.6, "text-opacity": 1 } },
          { id: "pol-city", type: "circle", source: "pol", filter: ["in", ["get", "k"], ["literal", ["city1", "city2"]]], layout: { visibility: "none" },
            paint: { "circle-radius": ["case", ["==", ["get", "cap"], 1], 4.5, 3], "circle-color": ["case", ["==", ["get", "cap"], 1], "#fbf7ee", "#3d362d"], "circle-stroke-color": "#3d362d", "circle-stroke-width": ["case", ["==", ["get", "cap"], 1], 2, 0],
              "circle-opacity": ["step", ["zoom"], ["match", ["get", "k"], "city2", 0, 1], 4.6, 1], "circle-stroke-opacity": ["step", ["zoom"], ["match", ["get", "k"], "city2", 0, 1], 4.6, 1] } },
          { id: "pol-lab", type: "symbol", source: "pol", filter: ["in", ["get", "k"], ["literal", ["country", "sea", "jh", "city1"]]], layout: { visibility: "none",
              "text-field": ["get", "t"], "text-allow-overlap": true, "text-ignore-placement": true,
              "text-font": ["match", ["get", "k"], "sea", ["literal", ["Noto Sans Italic"]], "jh", ["literal", ["Noto Sans Bold"]], "country", ["literal", ["Noto Sans Bold"]], ["literal", ["Noto Sans Regular"]]],
              "text-size": ["interpolate", ["linear"], ["zoom"], 3, ["match", ["get", "k"], "jh", 12, "country", 11, "sea", 12.5, 12], 6, ["match", ["get", "k"], "jh", 17, "country", 14, "sea", 12.5, 12]],
              "text-letter-spacing": ["match", ["get", "k"], "country", 0.2, "jh", 0.12, 0.02],
              "text-anchor": ["match", ["get", "k"], "city1", "left", "center"], "text-offset": ["match", ["get", "k"], "city1", ["literal", [0.7, 0]], ["literal", [0, 0]]] },
            paint: { "text-color": ["match", ["get", "k"], "jh", "#8a2d14", "sea", "#3d5963", "country", "#443c32", "#2c2722"], "text-halo-color": ["match", ["get", "k"], "sea", "#b9cdd2", "#efe8da"], "text-halo-width": ["match", ["get", "k"], "jh", 2.2, 1.5] } },
          { id: "pol-lab2", type: "symbol", source: "pol", minzoom: 4.6, filter: ["in", ["get", "k"], ["literal", ["state", "city2"]]], layout: { visibility: "none",
              "text-field": ["get", "t"], "text-allow-overlap": true, "text-ignore-placement": true,
              "text-font": ["match", ["get", "k"], "city2", ["case", ["==", ["get", "cap"], 1], ["literal", ["Noto Sans Bold"]], ["literal", ["Noto Sans Regular"]]], ["literal", ["Noto Sans Regular"]]],
              "text-size": ["match", ["get", "k"], "state", 12.5, 12.5], "text-letter-spacing": ["match", ["get", "k"], "state", 0.14, 0.01],
              "text-anchor": ["match", ["get", "k"], "city2", "left", "center"], "text-offset": ["match", ["get", "k"], "city2", ["literal", [0.75, 0]], ["literal", [0, 0]]] },
            paint: { "text-color": ["match", ["get", "k"], "state", "#5f533f", "#2c2722"], "text-halo-color": "#efe8da", "text-halo-width": 1.5 } }
        ]
      }
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), "top-right");
    map.addControl({ onAdd: storyControl, onRemove: function () {} }, "top-right");
    map.on("load", function () {
      try { map.setTerrain({ source: "dem", exaggeration: 1.5 }); } catch (e) { console.warn("terrain", e); }
      addMarkers(); addNotes(); addInstitutions(); addCorps(); prepTimeline(); ribbon(); ribbonInput(); explorePanel(); observe(); startDrive();
      if (narrow()) document.querySelectorAll(".maplibregl-ctrl-attrib").forEach(function (e) { e.classList.remove("maplibregl-compact-show"); e.removeAttribute("open"); });
      if (legEl) legEl.addEventListener("click", function () { legEl.classList.toggle("open"); });
      document.body.classList.add("sp-ready");
    });
    map.on("error", function (e) { if (e && e.error) console.warn("map", e.error.message || e.error); });
  }

  /* ---------- markers: films, notes, institutions ---------- */
  function addMarkers() {
    D.placed.forEach(function (f) {
      var el = document.createElement("button");
      el.type = "button"; el.className = "sp-pin" + (f.provisional ? " is-prov" : "");
      el.style.setProperty("--c", D.color(f));
      el.setAttribute("aria-label", f.title + (f.year ? ", " + f.year : "") + ", " + short(f.districts[0]));
      el.innerHTML = '<span class="sp-dot"></span><span class="sp-label">' + esc(f.title.replace(/ \(.*$/, "")) + (f.year ? " <em>" + esc(f.year) + "</em>" : "") + "</span>";
      el.addEventListener("mouseenter", function () { tip(el, f); });
      el.addEventListener("mouseleave", untip);
      el.addEventListener("focus", function () { tip(el, f); });
      el.addEventListener("blur", untip);
      el.addEventListener("click", function (e) { e.stopPropagation(); info(f); });
      var m = new maplibregl.Marker({ element: el, offset: f._off, anchor: "center" }).setLngLat(f._lnglat).addTo(map);
      markers.push({ f: f, el: el, m: m });
    });
    /* films that live beyond Jharkhand stand at their place, shown with their chapter only */
    Object.keys(BEYOND).forEach(function (id) {
      var f = D.byId[id]; if (!f) return;
      BEYOND[id].to.forEach(function (k, i) {
        var el = document.createElement("button");
        el.type = "button"; el.className = "sp-pin sp-pin-away"; el.style.setProperty("--c", D.color(f));
        el.setAttribute("aria-label", f.title);
        el.innerHTML = '<span class="sp-dot"></span>';
        el.addEventListener("mouseenter", function () { tip(el, f); }); el.addEventListener("mouseleave", untip);
        el.addEventListener("click", function (e) { e.stopPropagation(); info(f); });
        var m = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(PLACES[k]).addTo(map);
        markers.push({ f: f, el: el, m: m, away: true });
      });
    });
  }
  function addNotes() {
    Object.keys(NOTES).forEach(function (k) {
      var el = document.createElement("div"); el.className = "sp-note"; el.innerHTML = "<i></i><span>" + esc(NOTES[k].t) + "</span>";
      notes[k] = new maplibregl.Marker({ element: el, anchor: "left", offset: [-5, 0] }).setLngLat(NOTES[k].at).addTo(map);
      el.hidden = true;
    });
  }
  function addInstitutions() {
    (D.fa.institutions || []).forEach(function (it) {
      if (it.key !== "tri" && it.key !== "tsf") return;
      var el = document.createElement("button"); el.type = "button"; el.className = "sp-inst";
      el.innerHTML = "<i></i><span>" + esc(it.key === "tri" ? "Tribal Research Institute, Ranchi" : "Tata Steel Foundation, Jamshedpur") + "</span>";
      el.addEventListener("click", function (e) { e.stopPropagation(); showInfo("<h4>" + esc(it.name) + '</h4><p class="sp-meta">' + esc(it.city) + "</p><p>" + esc(it.role) + "</p>" + (it.catalog ? '<p class="sp-links"><a href="catalog.html#' + esc(it.catalog) + '">Catalog record</a></p>' : "")); });
      insts[it.key] = new maplibregl.Marker({ element: el, anchor: "left", offset: [-8, 0] }).setLngLat([it.lng, it.lat]).addTo(map);
      el.hidden = true;
    });
  }

  var corpMk = [];
  function addCorps() {
    var ds = (D.corp && D.corp.districts) || {};
    Object.keys(ds).forEach(function (k) {
      var name = k.replace(/ \(.*\)$/, ""), at = D.cent[name]; if (!at) return;
      var list = ds[k], el = document.createElement("button");
      el.type = "button"; el.className = "sp-corp"; el.hidden = true;
      el.innerHTML = "<i></i><span>" + esc(list.map(function (c) { return c.company.replace(/ \(Coal India\)/, ""); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(", ")) + "</span>";
      el.setAttribute("aria-label", short(name) + ": " + list.map(function (c) { return c.company; }).join(", "));
      el.addEventListener("click", function (e) { e.stopPropagation(); showInfo("<h4>" + esc(short(name)) + "</h4>" + list.map(function (c) { return "<p><b>" + esc(c.company) + "</b><br>" + esc(c.operation) + "</p>"; }).join("") + '<p class="sp-meta">Shown at the district, not the site. From public company information.</p>'); });
      corpMk.push(new maplibregl.Marker({ element: el, anchor: "left", offset: [-7, 0] }).setLngLat(at).addTo(map));
    });
  }

  /* ---------- tooltip and info panel ---------- */
  var tipEl = document.getElementById("sp-tip"), infoEl = document.getElementById("sp-info");
  function tip(el, f) {
    if (!tipEl) return;
    var blurb = f.description || ""; if (blurb.length > 140) blurb = blurb.slice(0, 135).replace(/\s+\S*$/, "") + "…";
    tipEl.innerHTML = (f.thumb ? '<img src="' + esc(f.thumb) + '" alt="">' : "") + "<b>" + esc(f.title) + (f.year ? " (" + esc(f.year) + ")" : "") + "</b><span>" + esc(f.maker || "Maker to identify") + "</span>" + esc(blurb);
    tipEl.hidden = false;
    var r = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var x = Math.min(window.innerWidth - w - 10, Math.max(10, r.left + r.width / 2 - w / 2)), y = r.top - h - 12;
    if (y < 10) y = r.bottom + 12;
    tipEl.style.left = x + "px"; tipEl.style.top = y + "px";
  }
  function untip() { if (tipEl) tipEl.hidden = true; }
  function showInfo(h) {
    infoEl.innerHTML = '<button type="button" class="sp-info-close" aria-label="Close">&times;</button>' + h; infoEl.hidden = false;
    infoEl.querySelector(".sp-info-close").addEventListener("click", function () { infoEl.hidden = true; });
  }
  function info(f) {
    untip();
    var where = f.districts && f.districts.length ? f.districts.map(short).join(", ") : "";
    if (f.beyond) where = where ? where + "; beyond: " + f.beyond : "Beyond Jharkhand: " + f.beyond;
    var link = f.url ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.urlLabel || "Open") + "</a>" : "";
    var cat = f.catalog ? '<a href="' + esc(f.catalog) + '">Catalog record</a>' : "";
    showInfo((f.thumb ? '<img src="' + esc(f.thumb) + '" alt="">' : "") + "<h4>" + esc(f.title) + "</h4>" +
      '<p class="sp-meta"><i style="background:' + D.color(f) + '"></i>' + esc([f.year, f.maker].filter(Boolean).join(" · ")) + "</p>" +
      (f.description ? "<p>" + esc(f.description) + "</p>" : "") +
      '<p class="sp-meta">' + esc(where) + (f.provisional ? " · placed provisionally by the author" : "") + "</p>" +
      ((link || cat) ? '<p class="sp-links">' + [link, cat].filter(Boolean).join(" · ") + "</p>" : ""));
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && infoEl) infoEl.hidden = true; });

  /* ---------- applying a chapter ---------- */
  function fillPaint(kind, paper) {
    var none = ["literal", "rgba(0,0,0,0)"];
    if (kind === "st") return ["step", ["get", "st_pct"], "#f1e9d8", 10, "#e6d3b2", 25, "#d3ae84", 45, "#b8794f", 65, "#8a3b1f"];
    if (kind === "schedule") return ["match", ["get", "scheduled"], "full", "rgba(164,80,47,0.55)", "partial", "rgba(164,80,47,0.22)", "rgba(251,247,238,0.6)"];
    if (kind === "mined") return ["case", ["get", "mined"], paper ? "rgba(38,36,34,0.30)" : "rgba(20,20,20,0.45)", paper ? "rgba(251,247,238,0.6)" : "rgba(0,0,0,0)"];
    if (kind === "overlap") return ["case", ["get", "overlap"], paper ? "rgba(212,85,43,0.20)" : "rgba(212,85,43,0.35)", ["get", "mined"], "rgba(38,36,34,0.16)", paper ? "rgba(251,247,238,0.6)" : "rgba(0,0,0,0)"];
    if (kind && kind.indexOf("move:") === 0) {
      var names = []; kind.slice(5).split(",").forEach(function (k) { if (D.moves[k]) names = names.concat(D.moves[k].districts); });
      return ["case", ["in", ["get", "name"], ["literal", names]], paper ? "rgba(164,80,47,0.38)" : "rgba(242,150,90,0.42)", paper ? "rgba(251,247,238,0.6)" : "rgba(0,0,0,0)"];
    }
    return none;
  }
  function hlNames(kind) {
    if (kind === "overlap") return D.overlap;
    if (kind && kind.indexOf("move:") === 0) { var n = []; kind.slice(5).split(",").forEach(function (k) { if (D.moves[k]) n = n.concat(D.moves[k].districts); }); return n; }
    return [];
  }
  function setBase(base) {
    var paper = base === "paper";
    map.setPaintProperty("paper", "background-opacity", paper ? 1 : 0);
    map.setLayoutProperty("hill", "visibility", paper ? "visible" : "none");
    map.setPaintProperty("hi", "raster-opacity", paper ? 0 : 1);
    map.setPaintProperty("d-line", "line-color", paper ? "#262422" : "#fff8ea");
    map.setPaintProperty("d-line", "line-opacity", paper ? 0.55 : 0.7);
    document.body.classList.toggle("sp-on-paper", paper);
  }
  function setFill(kind, paper) {
    map.setPaintProperty("d-fill", "fill-color", fillPaint(kind, paper));
    if (kind === "state") {
      map.setPaintProperty("d-fill", "fill-color", "#c4472a"); map.setPaintProperty("d-fill", "fill-opacity", 0.88);
      map.setFilter("d-hl", ["in", ["get", "name"], ["literal", ["__"]]]); map.setPaintProperty("d-line", "line-opacity", 0);
      return;
    }
    var plain = kind === "none" || kind === "outline";
    if (plain && paper) { map.setPaintProperty("d-fill", "fill-color", "#fbf7ee"); map.setPaintProperty("d-fill", "fill-opacity", 0.6); }
    else map.setPaintProperty("d-fill", "fill-opacity", plain ? 0 : (kind === "st" ? 0.92 : 1));
    if (kind === "schedule") map.setPaintProperty("d-line", "line-opacity", 0.55);
    var hl = hlNames(kind);
    map.setFilter("d-hl", ["in", ["get", "name"], ["literal", hl.length ? hl : ["__"]]]);
    map.setPaintProperty("d-hl", "line-color", kind === "overlap" ? "#d4552b" : (paper ? "#a4502f" : "#f6b27a"));
    if (kind === "none") map.setPaintProperty("d-line", "line-opacity", paper ? 0.45 : 0);
  }
  function showFilms(c) {
    var lit = c.now === "all" ? D.placed.map(function (f) { return f.id; }) : c.now === "placeevent" ? D.placed.filter(function (f) { return f.unit === "place or event"; }).map(function (f) { return f.id; }) : [];
    var now = (c.now === "placeevent" || c.now === "all") ? [] : (c.now || []);
    markers.forEach(function (k) {
      var f = k.f, y = D.yr(f), cls = "hide";
      if (k.away) cls = now.indexOf(f.id) >= 0 ? "now" : "hide";
      else if (c.explore) {
        var okY = y == null ? EX.year >= 2025 : y <= EX.year, okM = !EX.makers || EX.makers.indexOf(f.maker_type) >= 0;
        cls = okY && okM ? "ex" : "hide";
      } else if (now.indexOf(f.id) >= 0) cls = "now";
      else if (lit.indexOf(f.id) >= 0) cls = "ex";
      else if (c.upto && y != null && y <= c.upto) cls = "past";
      k.el.classList.toggle("is-now", cls === "now");
      k.el.classList.toggle("is-past", cls === "past");
      k.el.classList.toggle("is-ex", cls === "ex");
      k.el.classList.toggle("is-hidden", cls === "hide");
      k.el.tabIndex = cls === "hide" ? -1 : 0;
    });
  }
  function apply(id) {
    var c = CH[id]; if (!c || !map) return;
    current = id; untip();
    var paper = (c.explore ? EX.base : c.base) === "paper";
    setBase(c.explore ? EX.base : c.base);
    setFill(c.explore ? EX.shade : c.fill, paper);
    refreshDrape();
    if (backEl) backEl.hidden = true;
    map.setLayoutProperty("d-label", "visibility", c.labels ? "visible" : "none");
    map.setLayoutProperty("d-min", "visibility", c.minerals ? "visible" : "none");
    corpMk.forEach(function (m) { m.getElement().hidden = !c.corps; });
    document.body.classList.toggle("sp-reading", !!c.reading);
    POL_LAYERS.forEach(function (l) { if (map.getLayer(l)) map.setLayoutProperty(l, "visibility", c.political ? "visible" : "none"); });
    map.setLayoutProperty("route", "visibility", c.route ? "visible" : "none");
    map.setLayoutProperty("screen", "visibility", c.screen ? "visible" : "none");
    map.setLayoutProperty("screen-label", "visibility", c.screen ? "visible" : "none");
    map.getSource("arcs").setData(arcsFor(c.arcs));
    Object.keys(notes).forEach(function (k) { notes[k].getElement().hidden = !(c.notes && c.notes.indexOf(k) >= 0); });
    Object.keys(insts).forEach(function (k) { insts[k].getElement().hidden = !(c.inst && c.inst.indexOf(k) >= 0); });
    showFilms(c);
    legend(c);
    ribbonEra(c);
    document.body.classList.toggle("sp-exploring", !!c.explore);
    if (drive.on) resume(); else fly(c.cam, id);
  }
  /* map padding for a step: keep the camera's centre in the open side of the screen, beside the text */
  function padFor(el) {
    var al = el && el.getAttribute ? el.getAttribute("data-align") : null;
    var pad = { top: 40, bottom: narrow() ? Math.round(window.innerHeight * 0.5) : 90, left: 40, right: 40 };
    if (!narrow() && (al === "left" || al === "right")) {
      var box = el.querySelector(".sp-card, .sp-read-inner, .sp-part-inner");
      var w = box ? box.getBoundingClientRect().width : Math.min(460, window.innerWidth * 0.38);
      var side = Math.round(w + window.innerWidth * 0.04 + 40);
      if (al === "left") pad.left = side; else pad.right = side;
    }
    return pad;
  }
  function fly(cam, id) {
    var pad = padFor(document.querySelector('[data-ch="' + id + '"]'));
    var opts = { center: cam.c, zoom: narrow() ? cam.z - 0.6 : cam.z, pitch: cam.p, bearing: cam.b, padding: pad, essential: true };
    /* reduced motion: a short straight glide, no flight arc */
    if (REDUCE) map.easeTo(Object.assign(opts, { duration: 700, easing: function (t) { return t * (2 - t); } }));
    else map.flyTo(Object.assign(opts, { duration: cam.z < 3 || cam.z > 10.5 ? 4200 : 2800, curve: 1.5 }));
  }
  /* With terrain on, MapLibre caches the draped layers (paper, fills) per tile and does not
     always redraw them after a paint change, so the satellite can stay on screen under a
     paper chapter. Clearing the cache a few times while the transitions run fixes it. */
  function refreshDrape() {
    [60, 450, 1000, 1750].forEach(function (t) {
      setTimeout(function () {
        try { var tr = map.terrain; if (!tr) return; var sc = tr.tileManager || tr.sourceCache; sc.getRenderableTiles().forEach(function (tl) { tl.rtt = []; }); map.triggerRepaint(); } catch (e) {}
      }, t);
    });
  }

  /* ---------- the camera follows the scroll ----------
     Every step is a keyframe: its camera is reached when the step card sits in the middle of the
     screen. Between two steps the camera position is tied to the scroll position, so scrolling
     down moves into the next view and scrolling up moves back out. A long move pulls back to fit
     both places, then dives in, tilting toward the ground as it lands; two steps that share a
     view get a small push-in between them. The camera eases toward that target every frame, so
     a scroll wheel glides rather than steps. A jump (timeline click, section link) or a return
     from the reader's own zoom flies there instead. Reduced motion turns all of this off. */
  var drive = { on: !REDUCE, free: false, flying: null, now: null, kf: [], raf: 0, t0: 0 };
  function mercOf(c) { var m = maplibregl.MercatorCoordinate.fromLngLat(c); return [m.x, m.y]; }
  function camOf(id, el) {
    var cam = CH[id].cam, m = mercOf(cam.c), pad = padFor(el);
    return { x: m[0], y: m[1], z: narrow() ? cam.z - 0.6 : cam.z, p: cam.p, b: cam.b, pad: pad };
  }
  function buildKeys() {
    drive.kf = [].slice.call(document.querySelectorAll("[data-ch]")).filter(function (el) {
      var c = CH[el.getAttribute("data-ch")]; return c && c.cam;
    }).map(function (el) { return { el: el, cam: camOf(el.getAttribute("data-ch"), el), arc: null }; });
  }
  function smooth5(t) { t = Math.max(0, Math.min(1, t)); return t * t * t * (t * (t * 6 - 15) + 10); }
  function angDiff(a, b) { return ((b - a + 540) % 360) - 180; }
  function arcFor(a, b) {
    var m = map.getContainer(), side = Math.min(m.clientWidth, m.clientHeight) || 600;
    var d = Math.hypot(b.x - a.x, b.y - a.y), mid = (a.z + b.z) / 2;
    var fit = d > 0 ? Math.log2(0.55 * side / (d * 512)) : 99;   // zoom at which both places fit on screen
    var pull = Math.min(2.4, Math.max(0, mid - Math.min(fit, mid)));   // capped: rise high enough to see both, not the whole country
    var same = pull < 0.15 && Math.abs(a.z - b.z) < 0.3 && Math.abs(a.p - b.p) < 8;
    return { pull: pull, breath: same ? 0.32 : 0 };
  }
  function between(a, b, arc, t) {
    var e = smooth5((t - 0.1) / 0.8), s = Math.sin(Math.PI * e);
    var ec = arc.pull > 0.3 ? smooth5(e) : e;                  // when pulling back, travel mostly while high
    var flat = Math.min(1, arc.pull / 1.5);
    return {
      x: a.x + (b.x - a.x) * ec, y: a.y + (b.y - a.y) * ec,
      z: a.z + (b.z - a.z) * e - arc.pull * 4 * e * (1 - e) + arc.breath * s,
      p: Math.min(75, (a.p + (b.p - a.p) * e) * (1 - flat * s) + (arc.breath ? 10 * s : 0)),
      b: a.b + angDiff(a.b, b.b) * e + (arc.breath ? 4 * s : 0),
      pad: { top: a.pad.top + (b.pad.top - a.pad.top) * e, bottom: a.pad.bottom + (b.pad.bottom - a.pad.bottom) * e,
             left: a.pad.left + (b.pad.left - a.pad.left) * e, right: a.pad.right + (b.pad.right - a.pad.right) * e }
    };
  }
  function goal() {
    var kf = drive.kf, mid = window.innerHeight / 2, k = -1, cs = [];
    if (!kf.length) return null;
    for (var i = 0; i < kf.length; i++) { var r = kf[i].el.getBoundingClientRect(); cs.push(r.top + r.height / 2 - mid); if (cs[i] <= 0) k = i; }
    if (k < 0) return kf[0].cam;
    if (k >= kf.length - 1) return kf[kf.length - 1].cam;
    var a = kf[k], b = kf[k + 1];
    if (!a.arc) a.arc = arcFor(a.cam, b.cam);
    return between(a.cam, b.cam, a.arc, -cs[k] / (cs[k + 1] - cs[k]));
  }
  function readCam() {
    var c = map.getCenter(), m = mercOf([c.lng, c.lat]), pd = map.getPadding();
    return { x: m[0], y: m[1], z: map.getZoom(), p: map.getPitch(), b: map.getBearing(), pad: { top: pd.top, bottom: pd.bottom, left: pd.left, right: pd.right } };
  }
  function toOpts(c) {
    return { center: new maplibregl.MercatorCoordinate(c.x, c.y, 0).toLngLat(), zoom: c.z, pitch: c.p, bearing: c.b, padding: c.pad };
  }
  function far(a, b) {   // too far to glide: more than a screen away, or a big zoom change
    var m = map.getContainer(), side = Math.max(m.clientWidth, m.clientHeight) || 900;
    return Math.hypot(b.x - a.x, b.y - a.y) * 512 * Math.pow(2, Math.min(a.z, b.z)) > 1.2 * side || Math.abs(b.z - a.z) > 1.4;
  }
  function frame(ts) {
    drive.raf = 0;
    if (!drive.on || drive.free || !map) return;
    var g = goal(); if (!g) return;
    if (!drive.now) { drive.now = g; map.jumpTo(toOpts(g)); return; }
    if (drive.flying) {                                         // let a flight land unless the target moves far
      if (!far(drive.flying, g)) { drive.raf = requestAnimationFrame(frame); return; }
      drive.flying = null;
    }
    if (far(drive.now, g)) {
      drive.flying = g;
      map.flyTo(Object.assign(toOpts(g), { duration: 2400, curve: 1.42, essential: true }));
      map.once("moveend", function () { if (drive.flying === g) { drive.flying = null; drive.now = readCam(); kick(); } });
      drive.raf = requestAnimationFrame(frame); return;
    }
    var dt = drive.t0 ? Math.min(0.1, (ts - drive.t0) / 1000) : 0.016; drive.t0 = ts;
    var k = 1 - Math.exp(-dt / 0.16), n = drive.now, done = true;
    function step(a, b) { var v = a + (b - a) * k; if (Math.abs(b - v) > 1e-4) done = false; return Math.abs(b - v) < 1e-4 ? b : v; }
    var nb = n.b + angDiff(n.b, g.b) * k;
    if (Math.abs(angDiff(nb, g.b)) > 0.02) done = false;
    var nx = n.x + (g.x - n.x) * k, ny = n.y + (g.y - n.y) * k;
    if (Math.hypot(g.x - nx, g.y - ny) * 512 * Math.pow(2, n.z) > 0.3) done = false;
    drive.now = { x: nx, y: ny, z: step(n.z, g.z), p: step(n.p, g.p), b: nb,
      pad: { top: step(n.pad.top, g.pad.top), bottom: step(n.pad.bottom, g.pad.bottom), left: step(n.pad.left, g.pad.left), right: step(n.pad.right, g.pad.right) } };
    map.jumpTo(toOpts(drive.now));
    if (!done) drive.raf = requestAnimationFrame(frame); else drive.t0 = 0;
  }
  function kick() {
    if (!drive.on || drive.raf) return;
    drive.raf = requestAnimationFrame(frame);
  }
  function resume() {           // hand the camera back to the story, from wherever the reader left it
    if (drive.free) { drive.free = false; drive.flying = null; if (drive.now) drive.now = readCam(); }
    kick();
  }
  function startDrive() {
    if (!drive.on) return;
    buildKeys();
    window.addEventListener("scroll", kick, { passive: true });
    var rz; window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { buildKeys(); kick(); }, 150); });
    kick();
  }

  /* ---------- zoom anywhere, a way back, and the sound switch ---------- */
  var backEl, hintEl;
  function storyControl() {
    var d = document.createElement("div"); d.className = "maplibregl-ctrl sp-ctrl";
    var touch = window.matchMedia("(pointer: coarse)").matches;
    d.innerHTML = '<p class="sp-zoom-hint">' + (touch ? "Pinch to zoom, two fingers to move" : "Zoom: + and \u2212, or Ctrl/\u2318 + scroll") + "</p>" +
      '<button type="button" class="sp-back" hidden>Back to the story view</button>';
    backEl = d.querySelector(".sp-back"); hintEl = d.querySelector(".sp-zoom-hint");
    backEl.addEventListener("click", function () { backEl.hidden = true; if (drive.on) resume(); else if (current && CH[current]) fly(CH[current].cam, current); });
    map.on("movestart", function (e) {
      if (!e.originalEvent) return;                       // the story's own flights carry no event
      drive.free = true; drive.flying = null;             // the reader has the map until the next step or Back
      document.body.classList.add("sp-hint-done");
      if (current && CH[current] && !CH[current].explore) backEl.hidden = false;
    });
    var sb = document.createElement("div"); sb.className = "sp-sound-box";
    sb.innerHTML = '<button type="button" class="sp-sound" aria-pressed="false" hidden><span aria-hidden="true">\u266a</span> <b>Sound off</b></button><p class="sp-sound-cap" hidden></p>';
    document.body.appendChild(sb);
    sound(sb.querySelector(".sp-sound"), sb.querySelector(".sp-sound-cap"));
    return d;
  }
  /* Theme sound: off until the reader turns it on. The recording is named on the map element
     (data-sound, data-sound-credit) only once it has been chosen and cleared with AKHRA. */
  function sound(btn, cap) {
    var el = document.getElementById("sp-map"), src = el && el.getAttribute("data-sound");
    if (!src) return;
    btn.hidden = false;
    var credit = el.getAttribute("data-sound-credit"); if (credit) btn.title = credit;
    var a = new Audio(); a.src = src; a.loop = true; a.preload = "none";
    var on = false, LEVEL = 0.5;
    /* The sound follows the camera. Seen from far off (the globe, all of India) the song is heard from
       a distance: muffled, wide and echoing, mostly the drum. As the camera dives toward Jharkhand the
       filter opens and the voices come close and dry. While a reading panel is open it sits lower. */
    var ac = null, master, lp, dry, wet, rev, pan, raf = 0, cur = null;
    function graph() {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ac = new AC();
        var srcN = ac.createMediaElementSource(a);
        lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.7;
        dry = ac.createGain(); wet = ac.createGain(); master = ac.createGain(); master.gain.value = 0;
        rev = ac.createConvolver(); rev.buffer = room(ac, 3.2);
        pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
        srcN.connect(lp); lp.connect(dry); lp.connect(rev); rev.connect(wet);
        var out = pan || master; dry.connect(out); wet.connect(out); if (pan) pan.connect(master);
        master.connect(ac.destination);
        return true;
      } catch (e) { ac = null; return false; }
    }
    function room(ctx, secs) {   /* a soft synthetic hall: decaying noise, a little darker each second */
      var n = Math.round(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (var c = 0; c < 2; c++) {
        var d = b.getChannelData(c), lpv = 0;
        for (var k = 0; k < n; k++) { var t = k / n; lpv += (Math.random() * 2 - 1 - lpv) * (0.5 - 0.42 * t); d[k] = lpv * Math.pow(1 - t, 2.6); }
      }
      return b;
    }
    function target() {
      var z = map ? map.getZoom() : 4, near = Math.max(0, Math.min(1, (z - 3) / 4.5));   /* zoom 3 = far, 7.5+ = close */
      var reading = document.body.classList.contains("sp-reading");
      var b = map ? ((map.getBearing() % 360) + 540) % 360 - 180 : 0;
      return {
        cut: 380 * Math.pow(16000 / 380, near),          /* 380 Hz far -> 16 kHz close, on a log scale */
        dry: 0.45 + 0.55 * near, wet: 0.75 - 0.6 * near,
        pan: Math.max(-0.35, Math.min(0.35, -b / 120)),   /* turning the map turns the sound a little */
        lvl: reading ? 0.62 : 1
      };
    }
    function tick() {
      raf = requestAnimationFrame(tick);
      var g = target();
      if (!cur) cur = g;
      for (var k in g) cur[k] += (g[k] - cur[k]) * 0.06;  /* ~0.3 s glide, so jumps never click */
      var t = ac.currentTime;
      lp.frequency.setTargetAtTime(cur.cut, t, 0.05);
      dry.gain.setTargetAtTime(cur.dry, t, 0.05); wet.gain.setTargetAtTime(cur.wet, t, 0.05);
      if (pan) pan.pan.setTargetAtTime(cur.pan, t, 0.05);
      master.gain.setTargetAtTime(on ? LEVEL * cur.lvl : 0, t, on ? 0.5 : 0.25);
    }
    function show() {
      btn.setAttribute("aria-pressed", String(on)); btn.classList.toggle("is-on", on);
      btn.querySelector("b").textContent = on ? "Sound on" : "Sound off";
      cap.textContent = el.getAttribute("data-sound-credit") || ""; cap.hidden = !on || !cap.textContent;
      /* the credit shows for a few seconds when the sound starts, then stays on the button as a tooltip */
      clearTimeout(show.t); cap.classList.remove("is-faded");
      if (on && cap.textContent) show.t = setTimeout(function () { cap.classList.add("is-faded"); }, 6000);
    }
    var ft;
    function plainFade(to, done) {   /* fallback where Web Audio is missing: volume only */
      clearInterval(ft);
      ft = setInterval(function () {
        var v = a.volume + (to > a.volume ? 0.03 : -0.03);
        if ((to > a.volume && v >= to) || (to <= a.volume && v <= to)) { a.volume = to; clearInterval(ft); if (done) done(); }
        else a.volume = Math.max(0, Math.min(1, v));
      }, 60);
    }
    function start() {
      if (!ac && !graph()) { a.volume = 0; return a.play().then(function () { plainFade(0.45); }); }
      return (ac.state === "suspended" ? ac.resume() : Promise.resolve()).then(function () { return a.play(); })
        .then(function () { if (!raf) tick(); });
    }
    function stop() {
      if (!ac) { plainFade(0, function () { a.pause(); }); return; }
      clearTimeout(stop.t); stop.t = setTimeout(function () { if (!on) { a.pause(); cancelAnimationFrame(raf); raf = 0; } }, 1200);
    }
    btn.addEventListener("click", function () {
      on = !on; show();
      if (on) start().catch(function () { on = false; show(); });
      else stop();
    });
    document.addEventListener("visibilitychange", function () {
      if (!on) return;
      if (document.hidden) { if (ac) ac.suspend(); else plainFade(0, function () { a.pause(); }); }
      else start().catch(function () {});
    });
  }

  /* ---------- legend ---------- */
  var legEl = document.getElementById("sp-legend");
  function makersKey() {
    var used = {}; D.placed.forEach(function (f) { used[f.maker_type] = true; });
    return Object.keys(D.fa.maker_types).filter(function (k) { return used[k]; }).map(function (k) { return '<span><i class="sp-k-dot" style="background:' + D.fa.maker_types[k].color + '"></i>' + esc(D.fa.maker_types[k].label.replace(/ \(.*\)/, "")) + "</span>"; }).join("");
  }
  function legendHTML(key) {
    if (key === "st") return "<b>Scheduled Tribe share, 2011</b>" + ["#f1e9d8:under 10%", "#e6d3b2:10\u201325%", "#d3ae84:25\u201345%", "#b8794f:45\u201365%", "#8a3b1f:65% and over"].map(function (s) { var p = s.split(":"); return '<span><i style="background:' + p[0] + '"></i>' + p[1] + "</span>"; }).join("") + '<span><i class="sp-k-sq"></i>Institution</span>';
    if (key === "where") return '<b>Where Jharkhand is</b><span><i style="background:#c4472a"></i>Jharkhand</span><span><i style="background:#3d362d;height:3px"></i>International border</span><span><i style="background:repeating-linear-gradient(90deg,#3d362d 0 4px,transparent 4px 7px);height:2px"></i>Disputed boundary</span><span><i style="background:#8c7f6a;height:1px"></i>State border</span>';
    if (key === "schedule") return '<b>Fifth Schedule, 2007 order</b><span><i style="background:rgba(164,80,47,0.55)"></i>Wholly Scheduled Area</span><span><i style="background:rgba(164,80,47,0.22)"></i>Scheduled in part</span><span><i style="background:rgba(251,247,238,0.9);border:1px solid #bbb"></i>Not scheduled</span>';
    if (key === "minerals") return '<b>Reported mining, 2022</b><span><i style="background:rgba(20,20,20,.45)"></i>Mined district</span><span>C coal &middot; Fe iron &middot; Al bauxite</span><span>U uranium &middot; Cu copper &middot; Mi mica</span>';
    if (key === "corps") return '<b>Who works the ground</b><span><i style="background:rgba(20,20,20,.45)"></i>Mined district</span><span><i class="sp-k-sq" style="background:#f2c27b"></i>Major companies, by district</span>';
    if (key === "risings") return '<b>Before the camera</b><span><i style="background:rgba(242,150,90,.7)"></i>Santal Hul, 1855\u201356</span><span><i style="background:rgba(242,150,90,.7)"></i>Birsa Munda\u2019s Ulgulan, 1899\u20131900</span>';
    if (key === "pathalgadi") return "<b>Films by who made them</b>" + makersKey() + '<span><i style="background:rgba(164,80,47,.5)"></i>Pathalgadi, 2017\u201319</span>';
    if (key === "screen") return '<b>Screenings by district</b><span><i class="sp-k-ring"></i>Size: number of events</span><span><i class="sp-k-sq"></i>Institution</span><small>Tata Steel Foundation: Samvaad 2014\u201321, Samuday Ke Saath 2022\u201323. Venues by district only.</small>';
    if (key === "overlap") return '<b>Where it overlaps</b><span><i style="background:rgba(212,85,43,.35);border:2px solid #d4552b"></i>Scheduled, mined, and witnessed</span><span><i style="background:rgba(38,36,34,.18)"></i>Mined</span>' + makersKey();
    if (key === "mined") return '<b>Reported mining</b><span><i style="background:rgba(38,36,34,.3)"></i>Mined district (IBM 2022)</span>' + makersKey();
    if (key === "ground") return '<b>Jharkhand</b><span><i class="sp-k-line"></i>District boundaries (24)</span><small>Films appear as the story reaches their year.</small>';
    if (key === "makers") return "<b>Films by who made them</b>" + makersKey() + '<span><i class="sp-k-dot sp-k-past"></i>Earlier films</span>';
    return "";
  }
  function legend(c) {
    if (!legEl) return;
    var key = c.legend;
    if (c.explore && EX.shade !== "none") key = EX.shade;
    var h = legendHTML(key);
    legEl.innerHTML = h; legEl.hidden = !h;
  }

  /* ---------- the timeline: a running year, a film counter, and a way to travel ----------
     Every chapter carries a span (era) and, when it stands at a moment, a scene year. Reading
     panels and section titles keep the last chapter's values (worked out once, in page order).
     The counter shows dated films made by the scene year, or within the span. Clicking or
     using the arrow keys on the timeline scrolls the story to the chapter for that year. */
  var ribEl = document.getElementById("sp-ribbon"), ribState = { c: null, shown: null }, STOPS = [];
  function prepTimeline() {
    var last = null;
    [].slice.call(document.querySelectorAll("[data-ch]")).forEach(function (el) {
      var id = el.getAttribute("data-ch"), c = CH[id]; if (!c) return;
      if (c.era) {
        var y = c.yr != null ? c.yr : (c.upto > 0 && c.upto < 9999 ? c.upto : (c.era[1] - c.era[0] > 12 ? null : c.era[1]));
        last = { era: c.era, y: y };
      }
      if (!c._t) c._t = last;
      if (el.classList.contains("sp-step") && c.era && !c.explore) STOPS.push({ id: id, el: el, era: c.era, y: last.y });
    });
    D.dated = D.films.filter(function (f) { return D.yr(f); });
    D.undated = D.films.length - D.dated.length;
    D.firstYr = Math.min.apply(null, D.dated.map(D.yr)); D.lastYr = Math.max.apply(null, D.dated.map(D.yr));
  }
  function madeBy(y) { return D.dated.filter(function (f) { return D.yr(f) <= y; }).length; }
  function madeIn(a, b) { return D.dated.filter(function (f) { var y = D.yr(f); return y >= a && y <= b; }).length; }
  function stopFor(y) {
    var best = null, bs = 1e9;
    function dist(s) { return y < s.era[0] ? s.era[0] - y : (y > s.era[1] ? y - s.era[1] : 0); }
    STOPS.forEach(function (s) { var sp = s.era[1] - s.era[0], d = dist(s); if (sp > 12 || d > 3) return; var sc = d * 100 + sp; if (sc < bs) { bs = sc; best = s; } });
    if (best) return best;
    STOPS.forEach(function (s) { var sc = dist(s) * 100 + (s.era[1] - s.era[0]); if (sc < bs) { bs = sc; best = s; } });
    return best;
  }
  function stopTitle(s) { var h = s.el.querySelector("h2, h3"); return h ? h.textContent.replace(/\s+/g, " ").trim() : ""; }
  function goStop(s) {
    if (!s) return;
    s.el.scrollIntoView({ block: "center", behavior: "instant" });
    /* images further down can still be loading and shift the page: check, and settle on the step */
    setTimeout(function () {
      var r = s.el.getBoundingClientRect(), mid = window.innerHeight / 2;
      if (r.top > mid || r.bottom < mid) s.el.scrollIntoView({ block: "center", behavior: "instant" });
      if (current !== s.id) { document.querySelectorAll("[data-ch]").forEach(function (x) { x.classList.toggle("is-active", x === s.el); }); apply(s.id); }
    }, 300);
  }
  var RL = 0, RH = 58;
  function rx(y, w) {
    var L = RL + 10, R = w - 14, split = L + (R - L) * 0.2;
    if (y < 1990) return L + (split - L) * (Math.max(1850, y) - 1850) / 140;
    return split + 10 + (R - split - 10) * (Math.min(2026, y) - 1990) / 36;
  }
  function yearAt(x, w) {
    var L = RL + 10, R = w - 14, split = L + (R - L) * 0.2;
    if (x < split + 5) return Math.round(1850 + 140 * (x - L) / (split - L));
    return Math.floor(1990 + 36 * (x - split - 10) / (R - split - 10));
  }
  function ribbon() {
    if (!ribEl) return;
    var w = ribEl.clientWidth || window.innerWidth, h = RH = ribEl.clientHeight || 58, svg = [], small = h < 56;
    RL = small ? 78 : 98;
    var ax = h - 16;
    svg.push('<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" xmlns="http://www.w3.org/2000/svg">');
    svg.push('<g class="sp-r-count"><text class="sp-r-num" x="6" y="' + (small ? 22 : 27) + '">0</text>' +
      '<text class="sp-r-cap" x="6" y="' + (small ? 34 : 40) + '"></text>' +
      '<text class="sp-r-sub" x="6" y="' + (small ? 45 : 51) + '">+' + D.undated + " undated</text>" +
      "<title>Films in the archive with a known year. " + D.undated + " more carry no year and are not counted.</title></g>");
    svg.push('<line class="sp-r-sep" x1="' + (RL - 2) + '" x2="' + (RL - 2) + '" y1="8" y2="' + (h - 8) + '"/>');
    svg.push('<rect class="sp-r-era" x="0" y="4" width="0" height="' + (h - 8) + '" rx="3"/>');
    svg.push('<line class="sp-r-axis" x1="' + (RL + 10) + '" x2="' + (w - 14) + '" y1="' + ax + '" y2="' + ax + '"/>');
    var split = rx(1989.99, w);
    svg.push('<text class="sp-r-break" x="' + (split + 5) + '" y="' + (h - 12) + '" text-anchor="middle">//</text>');
    var ticks = [1855, 1900, 1950, 1995, 2000, 2005, 2010, 2015, 2020, 2025];
    if (w < 700) ticks = [1855, 1950, 1995, 2005, 2015, 2025];
    ticks.forEach(function (y) { var x = rx(y, w); svg.push('<line class="sp-r-tick" x1="' + x + '" x2="' + x + '" y1="' + (ax - 2) + '" y2="' + (ax + 3) + '"/><text class="sp-r-lab" x="' + x + '" y="' + (h - 3) + '" text-anchor="middle">' + y + "</text>"); });
    [[1855, "Santal Hul"], [1899, "Ulgulan"], [1950, "Fifth Schedule"], [2000, "Statehood"]].forEach(function (e) { var x = rx(e[0], w); svg.push('<path class="sp-r-ev" d="M' + x + " " + (ax - 6) + " l4 4 l-4 4 l-4 -4 z\"><title>" + e[0] + " · " + e[1] + "</title></path>"); });
    var stack = {};
    D.dated.slice().sort(function (a, b) { return D.yr(a) - D.yr(b); }).forEach(function (f) {
      var y = D.yr(f), n = stack[y] = (stack[y] || 0) + 1, x = rx(y + 0.5, w), cy = ax - 8 - (n - 1) * 3.6;
      if (cy < 6) return;
      svg.push('<circle class="sp-r-dot" data-id="' + esc(f.id) + '" data-y="' + y + '" cx="' + x.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="1.9" fill="' + D.color(f) + '"><title>' + esc(f.title) + " (" + y + ")</title></circle>");
    });
    svg.push('<g class="sp-r-head is-off"><line x1="0" x2="0" y1="3" y2="' + (ax + 1) + '"/><path d="M-4.5 3 h9 l-4.5 5 z"/></g>');
    svg.push('<line class="sp-r-hov" x1="-20" x2="-20" y1="4" y2="' + (ax + 1) + '"/>');
    svg.push("</svg>");
    ribEl.innerHTML = svg.join("") + '<div class="sp-r-tipbox" hidden></div>';
    ribState.shown = null;
    if (ribState.c) ribbonEra(ribState.c, true);
  }
  function countTo(el, n) {
    var from = +el.getAttribute("data-n") || 0; el.setAttribute("data-n", n);
    if (REDUCE || from === n) { el.textContent = n; return; }
    var t0 = performance.now(), dur = Math.min(900, 120 + 25 * Math.abs(n - from));
    (function step(t) { var k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(from + (n - from) * (1 - Math.pow(1 - k, 3))); if (k < 1 && +el.getAttribute("data-n") === n) requestAnimationFrame(step); })(t0);
  }
  function ribbonEra(c, redraw) {
    ribState.c = c; if (!ribEl) return;
    document.body.classList.toggle("sp-no-ribbon", c.ribbon === false || !!c.explore || !c._t);
    var svg = ribEl.querySelector("svg"), t = c._t; if (!svg || !t) return;
    var w = svg.width.baseVal.value, r = svg.querySelector(".sp-r-era");
    var x0 = rx(t.era[0], w) - 4, x1 = rx(t.era[1] + 1, w) + 4;
    r.setAttribute("x", x0); r.setAttribute("width", Math.max(8, x1 - x0));
    var now = (c.now === "placeevent" || c.now === "all") ? [] : (c.now || []);
    svg.querySelectorAll(".sp-r-dot").forEach(function (d) {
      var y = +d.getAttribute("data-y"), inEra = y >= t.era[0] && y <= t.era[1], isNow = now.indexOf(d.getAttribute("data-id")) >= 0;
      if (t.y != null && y > t.y) inEra = false;
      d.setAttribute("r", isNow ? 3.6 : (inEra ? 2.3 : 1.7));
      d.classList.toggle("is-out", !inEra && !isNow);
      d.classList.toggle("is-now", isNow);
    });
    var head = svg.querySelector(".sp-r-head");
    head.classList.toggle("is-off", t.y == null);
    if (t.y != null) head.style.transform = "translateX(" + rx(t.y + 0.5, w).toFixed(1) + "px)";
    var n, cap, val;
    var small = RL < 90, label;
    if (t.y != null) { n = madeBy(t.y); label = (n === 1 ? "film" : "films") + " made by " + t.y; cap = small ? (n === 1 ? "film" : "films") + " by " + t.y : label; val = t.y; }
    else { var a = Math.max(t.era[0], D.firstYr), b = Math.min(t.era[1], D.lastYr); n = madeIn(a, b); label = "films dated " + a + "–" + b; cap = small ? "dated " + a + "–" + String(b).slice(2) : label; val = t.era[1]; }
    countTo(svg.querySelector(".sp-r-num"), n);
    svg.querySelector(".sp-r-cap").textContent = cap;
    ribEl.setAttribute("aria-valuenow", Math.min(2026, val));
    ribEl.setAttribute("aria-valuetext", n + " " + label);
  }
  function ribbonInput() {
    if (!ribEl) return;
    ribEl.removeAttribute("aria-hidden");
    ribEl.setAttribute("role", "slider"); ribEl.setAttribute("tabindex", "0");
    ribEl.setAttribute("aria-label", "Timeline. Choose a year to go to that part of the story");
    ribEl.setAttribute("aria-valuemin", "1855"); ribEl.setAttribute("aria-valuemax", "2026");
    function at(e) { var b = ribEl.getBoundingClientRect(), x = e.clientX - b.left; return x < RL + 4 ? null : Math.max(1855, Math.min(2026, yearAt(x, b.width))); }
    ribEl.addEventListener("pointermove", function (e) {
      var tb = ribEl.querySelector(".sp-r-tipbox"), hv = ribEl.querySelector(".sp-r-hov"), y = at(e);
      if (y == null) { tb.hidden = true; hv.setAttribute("x1", -20); hv.setAttribute("x2", -20); return; }
      var s = stopFor(y), w = ribEl.clientWidth, x = rx(y + 0.5, w);
      hv.setAttribute("x1", x); hv.setAttribute("x2", x);
      tb.innerHTML = "<b>" + y + "</b> · " + madeBy(y) + " films by then" + (s ? '<br><span>Go to: ' + esc(stopTitle(s)) + "</span>" : "");
      tb.hidden = false; tb.style.left = Math.max(4, Math.min(w - 210, x - 100)) + "px";
    });
    ribEl.addEventListener("pointerleave", function () { var tb = ribEl.querySelector(".sp-r-tipbox"), hv = ribEl.querySelector(".sp-r-hov"); if (tb) tb.hidden = true; if (hv) { hv.setAttribute("x1", -20); hv.setAttribute("x2", -20); } });
    ribEl.addEventListener("click", function (e) { var y = at(e); if (y != null) goStop(stopFor(y)); });
    ribEl.addEventListener("keydown", function (e) {
      var c = ribState.c, t = c && c._t, cur = t ? (t.y != null ? t.y : t.era[1]) : 1990, pts = STOPS.filter(function (s) { return s.y != null; }).sort(function (a, b) { return a.y - b.y; }), s = null;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") s = pts.filter(function (p) { return p.y > cur; })[0];
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") s = pts.filter(function (p) { return p.y < cur; }).pop();
      else if (e.key === "Home") s = pts[0]; else if (e.key === "End") s = pts[pts.length - 1];
      else return;
      e.preventDefault(); goStop(s);
      setTimeout(function () { ribEl.focus({ preventScroll: true }); }, 260);
    });
  }
  window.addEventListener("resize", function () { clearTimeout(ribbon._t); ribbon._t = setTimeout(function () { if (D.dated) ribbon(); }, 200); });

  /* ---------- explore controls ---------- */
  function explorePanel() {
    var yr = document.getElementById("sp-year"), out = document.querySelector("[data-year-out]");
    if (yr) yr.addEventListener("input", function () { EX.year = +yr.value; if (out) out.textContent = yr.value; if (current === "explore") showFilms(CH.explore); });
    var box = document.querySelector("[data-makers]");
    if (box) {
      var used = {}; D.placed.forEach(function (f) { used[f.maker_type] = (used[f.maker_type] || 0) + 1; });
      Object.keys(D.fa.maker_types).filter(function (k) { return used[k]; }).forEach(function (k) {
        var id = "sp-mk-" + k, lab = document.createElement("label"); lab.className = "sp-check"; lab.setAttribute("for", id);
        lab.innerHTML = '<input type="checkbox" id="' + id + '" value="' + k + '" checked><i style="background:' + D.fa.maker_types[k].color + '"></i>' + esc(D.fa.maker_types[k].label.replace(/ \(.*\)/, "")) + " <small>" + used[k] + "</small>";
        box.appendChild(lab);
      });
      box.addEventListener("change", function () {
        var on = [].slice.call(box.querySelectorAll("input:checked")).map(function (i) { return i.value; });
        EX.makers = on.length === box.querySelectorAll("input").length ? null : on; if (current === "explore") showFilms(CH.explore);
      });
    }
    seg("[data-shade]", function (v) { EX.shade = v; if (current === "explore") { setFill(v, EX.base === "paper"); refreshDrape(); legend(CH.explore); } });
    seg("[data-base]", function (v) { EX.base = v; if (current === "explore") { setBase(v); setFill(EX.shade, v === "paper"); refreshDrape(); } });
  }
  function seg(sel, fn) {
    var g = document.querySelector(sel); if (!g) return;
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      g.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      fn(b.getAttribute("data-v"));
    });
  }

  /* ---------- scroll: the step crossing the middle of the screen is active ---------- */
  function observe() {
    var steps = [].slice.call(document.querySelectorAll("[data-ch]"));
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.getAttribute("data-ch");
        steps.forEach(function (s) { s.classList.toggle("is-active", s === en.target); });
        if (id !== current) apply(id);
      });
    }, { rootMargin: "-50% 0px -50% 0px", threshold: 0 });
    steps.forEach(function (s) { io.observe(s); });
    /* fallback for fast jumps (keyboard, links, scrollbar drags): check the middle line after scrolling settles */
    var settle;
    window.addEventListener("scroll", function () {
      clearTimeout(settle);
      settle = setTimeout(function () {
        var mid = window.innerHeight / 2, hit = null;
        steps.forEach(function (s) { var r = s.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) hit = s; });
        if (!hit) return;
        steps.forEach(function (s) { s.classList.toggle("is-active", s === hit); });
        var id = hit.getAttribute("data-ch"); if (id !== current) apply(id);
      }, 150);
    }, { passive: true });
    /* section navigation: one link per titled section, the current one marked */
    var toc = document.getElementById("sp-toc"), parts = [].slice.call(document.querySelectorAll(".sp-part"));
    if (toc && parts.length) {
      toc.innerHTML = "<ol>" + parts.map(function (p) { return '<li><a href="#' + p.id + '">' + esc(p.getAttribute("data-title")) + "</a></li>"; }).join("") + "</ol>";
      var links = [].slice.call(toc.querySelectorAll("a")), tocTick = false;
      var markToc = function () {
        tocTick = false; var mid = window.innerHeight * 0.55, cur = -1;
        parts.forEach(function (p, i) { if (p.getBoundingClientRect().top <= mid) cur = i; });
        links.forEach(function (a, i) { if (i === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
        document.body.classList.toggle("sp-in-story", cur >= 0);
        if (cur >= 0 && !markToc.hint) markToc.hint = setTimeout(function () { document.body.classList.add("sp-hint-done"); }, 15000);
      };
      window.addEventListener("scroll", function () { if (!tocTick) { tocTick = true; requestAnimationFrame(markToc); } }, { passive: true });
      markToc();
    }
    var strip = document.querySelector(".cm-strip"), sb = document.querySelector("[data-strip-pause]");
    if (strip && sb) { var paused = REDUCE; var ap = function () { strip.classList.toggle("is-paused", paused); sb.textContent = paused ? "Play" : "Pause"; sb.setAttribute("aria-pressed", String(paused)); }; sb.addEventListener("click", function () { paused = !paused; ap(); }); ap(); }
    /* past the last step: keep the explore state but hide the overlays */
    var close = document.getElementById("refusals");
    if (close) new IntersectionObserver(function (en) { document.body.classList.toggle("sp-past-story", en[0].isIntersecting); }, { rootMargin: "0px 0px -40% 0px" }).observe(close);
    apply("hero");
    /* preview hook for testing: ?step=<chapter> jumps there */
    var m = /[?&]step=([a-z]+)/.exec(location.search); if (m && CH[m[1]]) { var el = document.querySelector('[data-ch="' + m[1] + '"]'); if (el) el.scrollIntoView(); apply(m[1]); }
  }
})();
