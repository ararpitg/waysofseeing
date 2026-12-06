/* Ways of Seeing: guided story map (counter-mapping-story.html).
   A fixed MapLibre map behind scrolling chapters, after the Mapbox storytelling
   template. Each chapter sets the camera, the ground (satellite or paper), the
   district shading, and which films stand on the map. Films are placed only at
   the district their own record names; the camera flies close only to sites
   capital has built. Data: assets/data/*.json (same files as counter-mapping). */
(function () {
  "use strict";
  if (!window.maplibregl) return;

  var REDUCE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

  /* ---------- the chapters: camera and layers ----------
     cam: c [lng,lat], z zoom, p pitch, b bearing
     base: sat | paper     fill: none | outline | st | mined | overlap | move:<keys>
     now: films lit and labelled     upto: earlier films shown small (chronology fills in)
     era: [from, to] lit on the ribbon */
  var CH = {
    hero: { cam: { c: [83, 21], z: 2.6, p: 0, b: 0 }, base: "sat", fill: "none", upto: 0, ribbon: false },
    ground: { cam: { c: [85.5, 23.35], z: 7.15, p: 52, b: -18 }, base: "sat", fill: "outline", upto: 0, era: [1990, 2026], labels: true, legend: "ground" },
    risings: { cam: { c: [86.0, 23.9], z: 7.0, p: 40, b: 10 }, base: "sat", fill: "move:hul,ulgulan", upto: 0, era: [1855, 1900], notes: ["hul", "ulgulan"], legend: "risings" },
    counted: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "st", upto: 0, era: [1950, 2026], inst: ["tri"], labels: true, legend: "st" },
    koelkaro: { cam: { c: [85.15, 22.98], z: 9.2, p: 55, b: -20 }, base: "sat", fill: "move:koelkaro", now: ["WOS-116"], upto: 1995, era: [1995, 1995], notes: ["koelkaro"], legend: "makers" },
    bauxite: { cam: { c: [84.48, 23.32], z: 9.3, p: 60, b: 20 }, base: "sat", fill: "outline", now: ["WOS-020"], upto: 1996, era: [1996, 1996], notes: ["pats"], legend: "makers" },
    kutku: { cam: { c: [84.15, 24.05], z: 9.7, p: 55, b: -10 }, base: "sat", fill: "outline", now: ["WOS-021"], upto: 1996, era: [1996, 1996], notes: ["kutku"], legend: "makers" },
    jadugoda: { cam: { c: [86.40, 22.62], z: 11.0, p: 50, b: 20 }, base: "sat", fill: "outline", now: ["WOS-117"], upto: 1999, era: [1999, 1999], notes: ["jaduguda"], legend: "makers" },
    statehood: { cam: { c: [84.2, 21.5], z: 5.6, p: 25, b: 0 }, base: "sat", fill: "outline", now: ["WOS-022"], upto: 2003, era: [2000, 2003], arcs: ["WOS-022"], notes: ["kashipur", "nagarnar"], legend: "makers" },
    migration: { cam: { c: [89.6, 24.6], z: 5.2, p: 30, b: 0 }, base: "sat", fill: "outline", now: ["WOS-107"], upto: 2009, era: [2005, 2009], arcs: ["WOS-107"], notes: ["tea1", "tea2"], legend: "makers" },
    train: { cam: { c: [85.0, 23.3], z: 9.3, p: 50, b: -70 }, base: "sat", fill: "outline", now: ["WOS-109"], upto: 2005, era: [2005, 2005], route: true, notes: ["lohardaga", "ranchi"], legend: "makers" },
    iron: { cam: { c: [85.62, 22.5], z: 8.7, p: 55, b: 15 }, base: "sat", fill: "outline", now: ["WOS-108"], upto: 2007, era: [2007, 2007], notes: ["noamundi", "kiriburu"], legend: "makers" },
    development: { cam: { c: [85.6, 23.62], z: 7.0, p: 0, b: 0 }, base: "paper", fill: "none", now: ["WOS-074", "WOS-069", "P-11"], upto: 2021, era: [2006, 2021], labels: true, legend: "makers" },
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

  Promise.all(["films-all.json", "jharkhand-districts.geojson", "jharkhand-extraction.json", "film-places.json", "screenings.json"].map(function (f) { return getJSON("assets/data/" + f); }))
    .then(function (r) { D.fa = r[0]; D.geo = r[1]; D.ext = r[2]; D.fp = r[3]; D.scr = r[4]; prepare(); fillText(); build(); })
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
      attributionControl: { compact: true }, interactive: true, scrollZoom: false, dragRotate: false, touchZoomRotate: false,
      doubleClickZoom: false, keyboard: false, touchPitch: false, dragPan: !narrow(),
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
          { id: "d-fill", type: "fill", source: "districts", paint: { "fill-color": "#000", "fill-opacity": 0, "fill-opacity-transition": { duration: 700 } } },
          { id: "d-line", type: "line", source: "districts", paint: { "line-color": "#ffffff", "line-width": 0.8, "line-opacity": 0, "line-opacity-transition": { duration: 600 } } },
          { id: "d-hl", type: "line", source: "districts", filter: ["==", ["get", "name"], ""], paint: { "line-color": "#d4552b", "line-width": 3.2, "line-opacity": 0.95 } },
          { id: "route", type: "line", source: "route", layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#f2c27b", "line-width": 3.5, "line-dasharray": [1.2, 1.2] } },
          { id: "arcs-glow", type: "line", source: "arcs", layout: { "line-cap": "round" }, paint: { "line-color": "#f2c27b", "line-width": 7, "line-opacity": 0.22, "line-blur": 3 } },
          { id: "arcs", type: "line", source: "arcs", layout: { "line-cap": "round" }, paint: { "line-color": "#f6d29a", "line-width": 2.2, "line-dasharray": [2, 1.5] } },
          { id: "screen", type: "circle", source: "screen", layout: { visibility: "none" }, paint: { "circle-color": "#1f7a7a", "circle-opacity": 0.35, "circle-stroke-color": "#bff0ea", "circle-stroke-width": 2, "circle-radius": ["+", 7, ["*", 4, ["sqrt", ["get", "events"]]]] } },
          { id: "screen-label", type: "symbol", source: "screen", layout: { visibility: "none", "text-field": ["get", "label"], "text-font": FONT, "text-size": 12, "text-offset": [0, 2.2], "text-anchor": "top" }, paint: { "text-color": "#ffffff", "text-halo-color": "#0d3b3b", "text-halo-width": 1.6 } },
          { id: "d-label", type: "symbol", source: "districts", layout: { visibility: "none", "text-field": ["get", "short"], "text-font": FONT, "text-size": 11, "text-letter-spacing": 0.04, "text-transform": "uppercase", "text-max-width": 7 },
            paint: { "text-color": "#5c5346", "text-halo-color": "#ece5d6", "text-halo-width": 1.4, "text-opacity": 0.85 } }
        ]
      }
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), "top-right");
    map.on("load", function () {
      try { map.setTerrain({ source: "dem", exaggeration: 1.5 }); } catch (e) { console.warn("terrain", e); }
      addMarkers(); addNotes(); addInstitutions(); ribbon(); explorePanel(); observe();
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
    var plain = kind === "none" || kind === "outline";
    if (plain && paper) { map.setPaintProperty("d-fill", "fill-color", "#fbf7ee"); map.setPaintProperty("d-fill", "fill-opacity", 0.6); }
    else map.setPaintProperty("d-fill", "fill-opacity", plain ? 0 : (kind === "st" ? 0.92 : 1));
    var hl = hlNames(kind);
    map.setFilter("d-hl", ["in", ["get", "name"], ["literal", hl.length ? hl : ["__"]]]);
    map.setPaintProperty("d-hl", "line-color", kind === "overlap" ? "#d4552b" : (paper ? "#a4502f" : "#f6b27a"));
    if (kind === "none") map.setPaintProperty("d-line", "line-opacity", paper ? 0.45 : 0);
  }
  function showFilms(c) {
    var lit = c.now === "placeevent" ? D.placed.filter(function (f) { return f.unit === "place or event"; }).map(function (f) { return f.id; }) : [];
    var now = c.now === "placeevent" ? [] : (c.now || []);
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
    map.setLayoutProperty("d-label", "visibility", c.labels ? "visible" : "none");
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
    interactive(!!c.explore);
    fly(c.cam, id);
  }
  function fly(cam, id) {
    var al = (document.querySelector('[data-ch="' + id + '"]') || {}).getAttribute ? document.querySelector('[data-ch="' + id + '"]').getAttribute("data-align") : null;
    var pad = { top: 40, bottom: narrow() ? Math.round(window.innerHeight * 0.5) : 90, left: 40, right: 40 };
    if (!narrow()) { var cw = Math.min(460, window.innerWidth * 0.38) + 60; if (al === "left") pad.left = cw; if (al === "right") pad.right = cw; }
    var opts = { center: cam.c, zoom: narrow() ? cam.z - 0.6 : cam.z, pitch: cam.p, bearing: cam.b, padding: pad, essential: true };
    if (REDUCE) map.jumpTo(opts); else map.flyTo(Object.assign(opts, { duration: cam.z < 3 || cam.z > 10.5 ? 4200 : 2800, curve: 1.5 }));
  }
  function interactive(on) {
    if (on) { map.scrollZoom.enable(); map.touchZoomRotate.enable(); map.dragPan.enable(); map.doubleClickZoom.enable(); map.keyboard.enable(); try { map.cooperativeGestures.enable(); } catch (e) {} }
    else { map.scrollZoom.disable(); map.touchZoomRotate.disable(); map.doubleClickZoom.disable(); map.keyboard.disable(); if (narrow()) map.dragPan.disable(); try { map.cooperativeGestures.disable(); } catch (e) {} }
  }

  /* ---------- legend ---------- */
  var legEl = document.getElementById("sp-legend");
  function makersKey() {
    var used = {}; D.placed.forEach(function (f) { used[f.maker_type] = true; });
    return Object.keys(D.fa.maker_types).filter(function (k) { return used[k]; }).map(function (k) { return '<span><i class="sp-k-dot" style="background:' + D.fa.maker_types[k].color + '"></i>' + esc(D.fa.maker_types[k].label.replace(/ \(.*\)/, "")) + "</span>"; }).join("");
  }
  function legendHTML(key) {
    if (key === "st") return "<b>Scheduled Tribe share, 2011</b>" + ["#f1e9d8:under 10%", "#e6d3b2:10\u201325%", "#d3ae84:25\u201345%", "#b8794f:45\u201365%", "#8a3b1f:65% and over"].map(function (s) { var p = s.split(":"); return '<span><i style="background:' + p[0] + '"></i>' + p[1] + "</span>"; }).join("") + '<span><i class="sp-k-sq"></i>Institution</span>';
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

  /* ---------- chronology ribbon ---------- */
  var ribEl = document.getElementById("sp-ribbon"), ribState = { era: null, now: [] };
  function rx(y, w) {
    var L = 34, R = w - 14, split = L + (R - L) * 0.2;
    if (y < 1990) return L + (split - L) * (Math.max(1850, y) - 1850) / 140;
    return split + 10 + (R - split - 10) * (Math.min(2026, y) - 1990) / 36;
  }
  function ribbon() {
    if (!ribEl) return;
    var w = ribEl.clientWidth || window.innerWidth, h = 58, svg = [];
    svg.push('<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" xmlns="http://www.w3.org/2000/svg">');
    svg.push('<rect class="sp-r-era" x="0" y="4" width="0" height="' + (h - 8) + '" rx="3"/>');
    svg.push('<line class="sp-r-axis" x1="34" x2="' + (w - 14) + '" y1="' + (h - 16) + '" y2="' + (h - 16) + '"/>');
    var split = rx(1989.99, w);
    svg.push('<text class="sp-r-break" x="' + (split + 5) + '" y="' + (h - 12) + '" text-anchor="middle">//</text>');
    var ticks = [1855, 1900, 1950, 1995, 2000, 2005, 2010, 2015, 2020, 2025];
    if (w < 600) ticks = [1855, 1950, 1995, 2005, 2015, 2025];
    ticks.forEach(function (y) { var x = rx(y, w); svg.push('<line class="sp-r-tick" x1="' + x + '" x2="' + x + '" y1="' + (h - 18) + '" y2="' + (h - 13) + '"/><text class="sp-r-lab" x="' + x + '" y="' + (h - 3) + '" text-anchor="middle">' + y + "</text>"); });
    [[1855, "Hul"], [1899, "Ulgulan"], [1950, "Fifth Schedule"], [2000, "Statehood"]].forEach(function (e) { var x = rx(e[0], w); svg.push('<path class="sp-r-ev" d="M' + x + " " + (h - 22) + " l4 4 l-4 4 l-4 -4 z\"><title>" + e[0] + " · " + e[1] + "</title></path>"); });
    var stack = {};
    D.films.filter(function (f) { return D.yr(f); }).sort(function (a, b) { return D.yr(a) - D.yr(b); }).forEach(function (f) {
      var y = D.yr(f), n = stack[y] = (stack[y] || 0) + 1, x = rx(y + 0.5, w), cy = h - 24 - (n - 1) * 4.2;
      if (cy < 6) return;
      svg.push('<circle class="sp-r-dot" data-id="' + esc(f.id) + '" data-y="' + y + '" cx="' + x.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="1.9" fill="' + D.color(f) + '"><title>' + esc(f.title) + " (" + y + ")</title></circle>");
    });
    svg.push('<text class="sp-r-title" x="2" y="12">Films</text><text class="sp-r-title" x="2" y="23">by year</text>');
    svg.push("</svg>");
    ribEl.innerHTML = svg.join("");
    if (ribState.era) ribbonEra(ribState.c);
  }
  function ribbonEra(c) {
    ribState.c = c; if (!ribEl) return;
    document.body.classList.toggle("sp-no-ribbon", c.ribbon === false || !!c.explore);
    var svg = ribEl.querySelector("svg"); if (!svg || !c.era) { ribState.era = null; return; }
    ribState.era = c.era; var w = svg.width.baseVal.value, r = svg.querySelector(".sp-r-era");
    var x0 = rx(c.era[0], w) - 4, x1 = rx(c.era[1] + 1, w) + 4;
    r.setAttribute("x", x0); r.setAttribute("width", Math.max(8, x1 - x0));
    var now = c.now === "placeevent" ? [] : (c.now || []);
    svg.querySelectorAll(".sp-r-dot").forEach(function (d) {
      var y = +d.getAttribute("data-y"), inEra = y >= c.era[0] && y <= c.era[1], isNow = now.indexOf(d.getAttribute("data-id")) >= 0;
      d.setAttribute("r", isNow ? 3.6 : (inEra ? 2.3 : 1.7));
      d.classList.toggle("is-out", !inEra && !isNow);
      d.classList.toggle("is-now", isNow);
    });
  }
  window.addEventListener("resize", function () { clearTimeout(ribbon._t); ribbon._t = setTimeout(function () { if (D.films) ribbon(); }, 200); });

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
    seg("[data-shade]", function (v) { EX.shade = v; if (current === "explore") { setFill(v, EX.base === "paper"); legend(CH.explore); } });
    seg("[data-base]", function (v) { EX.base = v; if (current === "explore") { setBase(v); setFill(EX.shade, v === "paper"); } });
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
    /* past the last step: keep the explore state but hide the overlays */
    var close = document.getElementById("refusals");
    if (close) new IntersectionObserver(function (en) { document.body.classList.toggle("sp-past-story", en[0].isIntersecting); }, { rootMargin: "0px 0px -40% 0px" }).observe(close);
    apply("hero");
    /* preview hook for testing: ?step=<chapter> jumps there */
    var m = /[?&]step=([a-z]+)/.exec(location.search); if (m && CH[m[1]]) { var el = document.querySelector('[data-ch="' + m[1] + '"]'); if (el) el.scrollIntoView(); apply(m[1]); }
  }
})();
