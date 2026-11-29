/* Ways of Seeing: Counter-Mapping story map.
   Three Leaflet maps driven by narrative cards as they scroll past.
   Map 1, The Counted:   the state's category (Census ST share, Fifth Schedule) and the TRI's films, one per tribe. Paper, no tiles.
   Map 2, The Extracted: capital's map (IBM minerals, companies by district) over Sentinel-2 / Esri imagery, with free zoom.
   Map 3, The Witnessed: every film in the collection by maker, institutions, screenings, and the overlap with Maps 1 and 2. Paper, no tiles.
   Data: jharkhand-districts.geojson, jharkhand-extraction.json, corporations.json, films-map.json (movements),
         films-all.json and screenings.json (built by _tools/build-films-all.py from the film dataset).
   Maps 1 and 3 never go finer than a district. */
(function () {
  "use strict";
  if (!window.L) return;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var narrow = function () { return window.matchMedia && window.matchMedia("(max-width: 860px)").matches; };
  var JH = L.latLngBounds([21.95, 83.3], [25.35, 87.95]);
  var INDIA = L.latLngBounds([6.5, 68.0], [35.6, 97.4]);
  var PAPER = "#efe6d4";
  var BASES = {
    st: { label: "Scheduled Tribe population (% of district, Census 2011)", key: "st_pct", stops: [10, 20, 30, 40, 50, 60], colors: ["#efe6d4", "#e4c9a6", "#d6a57a", "#c37f53", "#a4502f", "#7a3520", "#4e1f12"] },
    forest: { label: "Forest cover (% of area, ISFR 2023)", key: "forest_pct", stops: [10, 20, 30, 40, 50], colors: ["#efe9d8", "#d3dcb5", "#a9c08a", "#7a9f63", "#4f7a45", "#2f5530"] }
  };
  var KIND_COLOR = { steel: "#3f5f73", "iron ore": "#7a3520", coal: "#262422", bauxite: "#b05a2f", uranium: "#6a8a2f", copper: "#b07a1a", power: "#5a4f8a" };

  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var W = ["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
  var T = ["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
  function words(n) { if (n < 20) return W[n]; if (n < 100) return T[Math.floor(n / 10)] + (n % 10 ? "-" + W[n % 10] : ""); var h = Math.floor(n / 100), r = n % 100; return W[h] + " hundred" + (r ? " and " + words(r) : ""); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function short(n) { return String(n || "").replace(/ \(.*\)/, ""); }
  function shade(v, cfg) { if (v == null || v === "") return "#cfc3ab"; for (var i = 0; i < cfg.stops.length; i++) if (v < cfg.stops[i]) return cfg.colors[i]; return cfg.colors[cfg.colors.length - 1]; }

  /* ---------- data ---------- */
  var cache = {};
  function getJSON(u) { if (!cache[u]) cache[u] = fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); return cache[u]; }
  function loadAll() {
    var f = ["jharkhand-districts.geojson", "jharkhand-extraction.json", "corporations.json", "films-map.json", "films-all.json", "screenings.json"];
    return Promise.all(f.map(function (x) { return getJSON("assets/data/" + x); })).then(function (r) {
      return { geo: r[0], ext: r[1], corp: r[2], fm: r[3], fa: r[4], scr: r[5] };
    });
  }
  var CENTERS = null;
  function centers(geo) { if (CENTERS) return CENTERS; CENTERS = {}; L.geoJSON(geo).eachLayer(function (l) { CENTERS[l.feature.properties.name] = l.getBounds().getCenter(); }); return CENTERS; }
  function boundsOf(geo, names) { var b = null; L.geoJSON(geo, { filter: function (f) { return names.indexOf(f.properties.name) >= 0; } }).eachLayer(function (l) { b = b ? b.extend(l.getBounds()) : L.latLngBounds(l.getBounds().getSouthWest(), l.getBounds().getNorthEast()); }); return b; }
  function mined(ext, n) { var x = ext.districts[n]; return !!(x && x.mined.filter(function (m) { return m !== "stone"; }).length); }

  /* ---------- chrome ---------- */
  function move(map, target, z) {
    if (target instanceof L.LatLngBounds) {
      var o = L.extend({ padding: [24, 24], maxZoom: map.getMaxZoom() }, z || {});
      var leg = map.getContainer().parentNode.querySelector(".sm-legend");
      if (leg && leg.innerHTML && !narrow()) { delete o.padding; o.paddingTopLeft = [20, 48]; o.paddingBottomRight = [20, Math.min(leg.offsetHeight + 24, map.getSize().y * 0.45)]; }
      if (reduce) map.fitBounds(target, o); else map.flyToBounds(target, L.extend({ duration: 1.3 }, o));
    } else { if (reduce) map.setView(target, z); else map.flyTo(target, z, { duration: 1.5 }); }
  }
  function infoPanel(media) {
    var box = media.querySelector(".sm-info");
    return {
      show: function (h) { box.innerHTML = '<button type="button" class="sm-info-close" aria-label="Close">&times;</button>' + h; box.hidden = false; box.querySelector(".sm-info-close").addEventListener("click", function () { box.hidden = true; }); },
      hide: function () { box.hidden = true; }
    };
  }
  function setInteractive(map, on) { ["dragging", "touchZoom", "doubleClickZoom", "boxZoom", "keyboard"].forEach(function (h) { if (map[h]) on ? map[h].enable() : map[h].disable(); }); }
  function wireChrome(media, map) {
    var key = media.querySelector("[data-key]");
    if (key) key.addEventListener("click", function () { var on = !media.classList.contains("show-key"); media.classList.toggle("show-key", on); key.setAttribute("aria-pressed", String(on)); });
    var btn = media.querySelector("[data-full]");
    function set(full) {
      media.classList.toggle("is-full", full); btn.textContent = full ? "Close full screen" : "Expand map";
      document.body.style.overflow = full ? "hidden" : ""; setTimeout(function () { map.invalidateSize(); }, 60);
      if (narrow()) setInteractive(map, full);
    }
    if (btn) btn.addEventListener("click", function () { set(!media.classList.contains("is-full")); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && media.classList.contains("is-full")) set(false); });
    setInteractive(map, !narrow());
  }
  function paperMap(el, extra) {
    return L.map(el, L.extend({ scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 6, maxZoom: 9, attributionControl: false, maxBounds: JH.pad(0.6) }, extra || {}));
  }
  function legendRows(cfg) {
    var r = ["<strong>" + esc(cfg.label) + "</strong>"];
    cfg.colors.forEach(function (c, i) { var lo = i ? cfg.stops[i - 1] : 0, hi = cfg.stops[i]; r.push('<span><i style="background:' + c + '"></i>' + (hi === undefined ? lo + "%+" : lo + "&ndash;" + hi + "%") + "</span>"); });
    return r.join("");
  }
  function scheduleLegend() { return '<span><i style="background:none;border:2.5px solid #262422"></i>Wholly Scheduled Area</span><span><i style="background:none;border:2px dashed #262422"></i>Partly Scheduled Area</span>'; }
  function districtTip(layer, f) { layer.bindTooltip(short(f.properties.name), { sticky: true, className: "sm-tip-small" }); }

  /* ---------- story engine ---------- */
  function story(section, build) {
    var media = section.querySelector(".sm-media"), steps = [].slice.call(section.querySelectorAll(".sm-step")), ctl = null, pending = null, started = false;
    function activate(s) { steps.forEach(function (x) { x.classList.toggle("is-active", x === s); }); var n = s.getAttribute("data-step"); if (ctl) ctl.step(n); else pending = n; }
    function start() {
      if (started) return; started = true;
      build(section, media).then(function (c) {
        ctl = c; if (window.ResizeObserver) new ResizeObserver(function () { c.map.invalidateSize(); }).observe(media);
        c.step(pending || steps[0].getAttribute("data-step"));
      }).catch(function (e) { media.querySelector(".sm-map").innerHTML = '<p style="padding:20px;font-family:sans-serif">The map could not be loaded.</p>'; if (window.console) console.warn(e); });
    }
    if (!("IntersectionObserver" in window)) { start(); activate(steps[0]); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) start(); }); }, { rootMargin: "100% 0px" }).observe(section);
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) activate(e.target); }); }, { rootMargin: "-45% 0px -45% 0px" });
    steps.forEach(function (s) { io.observe(s); });
  }

  /* ---------- film card ---------- */
  function filmHTML(fa, f) {
    var mt = fa.maker_types[f.maker_type] || fa.maker_types.unknown, links = [];
    if (f.url) links.push('<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.urlLabel || "Watch") + "</a>");
    if (f.catalog) links.push('<a href="' + esc(f.catalog) + '">Catalog record</a>');
    return (f.thumb ? '<img src="' + esc(f.thumb) + '" alt="" loading="lazy">' : "") +
      "<h4>" + esc(f.title) + (f.year ? " (" + esc(f.year) + ")" : "") + "</h4>" +
      '<span class="sm-meta">' + esc(f.maker || "Maker to identify") + "</span>" +
      '<span class="sm-tag" style="background:' + mt.color + '">' + esc(mt.label.split(" (")[0]) + "</span>" +
      (f.unit ? '<span class="sm-tag" style="background:#5c5346">' + esc(f.unit) + "</span>" : "") +
      (f.description ? "<p>" + esc(f.description) + "</p>" : "") +
      (f.districts.length ? '<span class="sm-meta">District: ' + esc(f.districts.map(short).join(", ")) + (f.provisional ? ' <span class="sm-prov">provisional</span>' : "") + "</span>" : "") +
      (f.community ? '<span class="sm-meta">Community: ' + esc(f.community) + "</span>" : "") +
      (f.beyond ? '<span class="sm-meta">Beyond Jharkhand: ' + esc(f.beyond) + "</span>" : "") +
      (f.funder ? '<span class="sm-meta">Funded, commissioned, or shown by: ' + esc(f.funder) + "</span>" : "") +
      '<span class="sm-meta">Source: ' + esc(f.source) + "</span>" +
      (links.length ? '<div class="sm-links">' + links.join("") + "</div>" : "");
  }

  /* =====================================================================
     MAP 1: The Counted
     ===================================================================== */
  function buildCounted(section, media) {
    return loadAll().then(function (d) {
      var map = paperMap(media.querySelector(".sm-map")); map.fitBounds(JH, { padding: [10, 10] });
      var info = infoPanel(media), legend = media.querySelector("[data-legend]"), S = { base: "st", schedule: false };
      var base = L.geoJSON(d.geo, {
        style: function (f) { return { fillColor: shade(f.properties[BASES[S.base].key], BASES[S.base]), fillOpacity: 0.92, color: "#262422", weight: 0.7, opacity: 0.6 }; },
        onEachFeature: function (f, layer) {
          districtTip(layer, f);
          layer.on("click", function () {
            var p = f.properties, sched = { full: "Wholly a Scheduled Area", partial: "Partly a Scheduled Area", none: "Not a Scheduled Area" }[p.scheduled] || "";
            info.show("<h4>" + esc(p.name) + "</h4><p>Scheduled Tribe share: " + esc(p.st_pct) + "%<br>Forest cover: " + esc(p.forest_pct) + "%<br>" + esc(sched) + "</p>" + '<span class="sm-meta">Census 2011; Forest Survey of India 2023; Scheduled Areas Order 2007.</span>');
          });
        }
      }).addTo(map);
      var sched = L.geoJSON(d.geo, { filter: function (f) { return f.properties.scheduled !== "none"; }, interactive: false,
        style: function (f) { return { fill: false, color: "#262422", weight: f.properties.scheduled === "full" ? 2.8 : 1.8, dashArray: f.properties.scheduled === "full" ? null : "6 5" }; } });
      function apply() {
        base.setStyle(base.options.style); if (S.schedule) sched.addTo(map); else map.removeLayer(sched);
        legend.innerHTML = legendRows(BASES[S.base]) + (S.schedule ? scheduleLegend() : "");
        section.querySelectorAll("[data-base]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-base") === S.base)); });
        section.querySelectorAll("[data-layer]").forEach(function (b) { b.setAttribute("aria-pressed", String(!!S[b.getAttribute("data-layer")])); });
      }
      section.querySelectorAll("[data-base]").forEach(function (b) { b.addEventListener("click", function () { S.base = b.getAttribute("data-base"); apply(); }); });
      section.querySelectorAll("[data-layer]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-layer"); S[k] = !S[k]; apply(); }); });
      /* TRI shelf: grouped by series (maker and year) */
      var tri = d.fa.films.filter(function (f) { return f.maker_type === "state" && /Tribal Research Institute|for TRI|TRI \(/.test((f.maker || "") + " " + (f.funder || "")) && f.unit; });
      var groups = {}; tri.forEach(function (f) { var k = (f.maker || "") + (f.year ? " · " + f.year : ""); (groups[k] = groups[k] || []).push(f); });
      var shelf = section.querySelector('[data-shelf="tri"]');
      if (shelf) shelf.innerHTML = Object.keys(groups).map(function (k) {
        return "<li><b>" + esc(k.replace(" (VCD series; maker not credited)", ", VCD series").replace("Tribal Research Institute", "TRI")) + "</b>: " + groups[k].map(function (f) { return esc(f.title); }).join(", ") + "</li>";
      }).join("");
      wireChrome(media, map); apply();
      var STEPS = { list: { base: "st", schedule: false }, schedule: { base: "st", schedule: true }, tri: { base: "st", schedule: true }, explore: { base: "st", schedule: true } };
      return { map: map, step: function (n) { info.hide(); if (STEPS[n]) { L.extend(S, STEPS[n]); apply(); } move(map, JH, { padding: [10, 10] }); } };
    });
  }

  /* =====================================================================
     MAP 2: The Extracted
     ===================================================================== */
  function buildExtracted(section, media) {
    return loadAll().then(function (d) {
      var C = centers(d.geo), info = infoPanel(media), legend = media.querySelector("[data-legend]");
      var map = L.map(media.querySelector(".sm-map"), { scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 3, maxZoom: 18, attributionControl: true });
      map.attributionControl.setPrefix(false);
      var s2 = L.tileLayer("https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg", { maxNativeZoom: 14, maxZoom: 18,
        attribution: 'Sentinel-2 cloudless 2024 by <a href="https://s2maps.eu" target="_blank" rel="noopener">EOX IT Services GmbH</a> (modified Copernicus Sentinel data 2024)' }).addTo(map);
      var hi = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community" });
      L.control.layers({ "Sentinel-2 (10 m, 2024)": s2, "High-resolution imagery (Esri)": hi }, null, { position: "topleft" }).addTo(map);
      map.fitBounds(INDIA);
      var hl = [];
      var districts = L.geoJSON(d.geo, {
        style: function (f) { var on = hl.indexOf(f.properties.name) >= 0; return { color: on ? "#ffd166" : "#f3ede0", weight: on ? 3 : 1.1, opacity: 0.9, fill: true, fillColor: "#ffd166", fillOpacity: on ? 0.14 : 0.01 }; },
        onEachFeature: function (f, layer) { districtTip(layer, f); }
      });
      var minerals = L.layerGroup();
      Object.keys(d.ext.districts).forEach(function (n) {
        var x = d.ext.districts[n]; if (!x.mined.length || !C[n]) return;
        var m = L.marker([C[n].lat + 0.07, C[n].lng], { icon: L.divIcon({ className: "sm-label", html: esc(x.mined.map(function (k) { return d.ext.symbols[k] || k; }).join(" ")), iconSize: null }) });
        m.on("click", function () {
          info.show("<h4>" + esc(n) + "</h4><p><b>Mined:</b> " + esc(x.mined.join(", ")) + (x.coalfields.length ? "<br><b>Coalfields:</b> " + esc(x.coalfields.join(", ")) : "") + (x.occur.length ? "<br><b>Occurs:</b> " + esc(x.occur.join(", ")) : "") + "</p>" + (x.note ? '<span class="sm-meta">' + esc(x.note) + "</span>" : "") + '<span class="sm-meta">Indian Bureau of Mines, Indian Minerals Yearbook 2022.</span>');
        });
        m.addTo(minerals);
      });
      var companies = L.layerGroup();
      Object.keys(d.corp.districts).forEach(function (n) {
        var list = d.corp.districts[n], c = C[n]; if (!c) return;
        list.forEach(function (co, i) {
          var mk = L.marker([c.lat - 0.13, c.lng - 0.1 * (list.length - 1) / 2 + 0.1 * i], { icon: L.divIcon({ className: "", html: '<div class="sm-inst" style="background:' + (KIND_COLOR[co.kind] || "#262422") + '"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }), title: co.company });
          mk.bindTooltip("<b>" + esc(co.company) + "</b>" + esc(co.operation), { className: "sm-tip", direction: "top" });
          mk.on("click", function () { info.show("<h4>" + esc(short(n)) + "</h4>" + list.map(function (x) { return "<p><b>" + esc(x.company) + "</b><br>" + esc(x.operation) + "</p>"; }).join("") + '<span class="sm-meta">' + esc(d.corp.note) + "</span>"); });
          mk.addTo(companies);
        });
      });
      function setLegend(st) {
        var r = [];
        if (st.minerals) r.push('<strong>What is mined</strong><span>C coal &middot; Fe iron &middot; Al bauxite &middot; U uranium &middot; Cu copper &middot; Mi mica &middot; Ls limestone &middot; Gr graphite &middot; Ky kyanite &middot; Au gold &middot; Mn manganese &middot; St stone</span>');
        if (st.companies) { r.push("<strong>Companies, by district</strong>"); Object.keys(KIND_COLOR).forEach(function (k) { r.push('<span><i style="background:' + KIND_COLOR[k] + '"></i>' + esc(k) + "</span>"); }); }
        legend.innerHTML = r.join("");
      }
      function show(st) {
        if (st.districts) districts.addTo(map); else map.removeLayer(districts);
        if (st.minerals) minerals.addTo(map); else map.removeLayer(minerals);
        if (st.companies) companies.addTo(map); else map.removeLayer(companies);
        hl = st.hl || []; districts.setStyle(districts.options.style); setLegend(st);
      }
      wireChrome(media, map);
      return { map: map, step: function (n) {
        info.hide();
        if (n === "india") { show({}); move(map, INDIA); }
        if (n === "jharkhand") { show({ districts: true }); move(map, JH); }
        if (n === "minerals") { show({ districts: true, minerals: true }); move(map, JH); }
        if (n === "corporations") { show({ districts: true, minerals: true, companies: true }); move(map, JH); }
        if (n === "jharia") { show({ districts: true, hl: ["Dhanbad"] }); move(map, L.latLng(23.76, 86.40), 12.5); }
        if (n === "explore") { show({ districts: true, minerals: true, companies: true }); move(map, JH); }
      } };
    });
  }

  /* =====================================================================
     MAP 3: The Witnessed
     ===================================================================== */
  function buildWitnessed(section, media) {
    return loadAll().then(function (d) {
      var C = centers(d.geo), fa = d.fa, info = infoPanel(media), legend = media.querySelector("[data-legend]");
      var map = paperMap(media.querySelector(".sm-map")); map.fitBounds(JH, { padding: [10, 10] });
      var S = { base: "none", schedule: false, mining: false, companies: false, movements: false, films: true, institutions: true, screenings: false, overlap: false, makers: null, units: null };
      var films = fa.films.filter(function (f) { return !f.series; });
      var placed = films.filter(function (f) { return f.districts.length; });

      /* base and overlays */
      var base = L.geoJSON(d.geo, {
        style: function (f) { return { fillColor: S.base === "none" ? PAPER : shade(f.properties[BASES[S.base].key], BASES[S.base]), fillOpacity: 0.92, color: "#262422", weight: 0.7, opacity: 0.6 }; },
        onEachFeature: function (f, layer) { districtTip(layer, f); layer.on("click", function () { info.show(districtHTML(f.properties)); }); }
      }).addTo(map);
      var sched = L.geoJSON(d.geo, { filter: function (f) { return f.properties.scheduled !== "none"; }, interactive: false,
        style: function (f) { return { fill: false, color: "#262422", weight: f.properties.scheduled === "full" ? 2.6 : 1.6, dashArray: f.properties.scheduled === "full" ? null : "6 5" }; } });
      var mining = L.layerGroup();
      L.geoJSON(d.geo, { filter: function (f) { return mined(d.ext, f.properties.name); }, interactive: false, style: { fillColor: "#262422", fillOpacity: 0.26, weight: 0 } }).addTo(mining);
      Object.keys(d.ext.districts).forEach(function (n) { var x = d.ext.districts[n], m = x.mined.filter(function (k) { return k !== "stone"; }); if (!m.length || !C[n]) return;
        L.marker([C[n].lat + 0.09, C[n].lng], { icon: L.divIcon({ className: "sm-label", html: esc(m.map(function (k) { return d.ext.symbols[k] || k; }).join(" ")), iconSize: null }), interactive: false }).addTo(mining); });
      var companies = L.layerGroup();
      Object.keys(d.corp.districts).forEach(function (n) { var c = C[n]; if (!c) return; var list = d.corp.districts[n];
        var mk = L.marker([c.lat - 0.1, c.lng + 0.14], { icon: L.divIcon({ className: "", html: '<div class="sm-co">' + list.length + "</div>", iconSize: [16, 16], iconAnchor: [8, 8] }) });
        mk.bindTooltip(list.map(function (x) { return esc(x.company); }).join("; "), { className: "sm-tip", direction: "top" });
        mk.on("click", function (e) { L.DomEvent.stop(e); info.show("<h4>" + esc(short(n)) + "</h4>" + list.map(function (x) { return "<p><b>" + esc(x.company) + "</b><br>" + esc(x.operation) + "</p>"; }).join("") + '<span class="sm-meta">' + esc(d.corp.note) + "</span>"); });
        mk.addTo(companies); });
      var moveBy = {}, movements = L.layerGroup();
      d.fm.movements.forEach(function (m) { m.districts.forEach(function (n, i) { (moveBy[n] = moveBy[n] || []).push(m); if (!C[n]) return;
        var mk = L.marker([C[n].lat - 0.05, C[n].lng - 0.14 + 0.07 * (i % 2)], { icon: L.divIcon({ className: "", html: '<div class="sm-dia' + (m.provisional ? " prov" : "") + '"></div>', iconSize: [13, 13], iconAnchor: [7, 7] }), title: m.name });
        mk.bindTooltip("<b>" + esc(m.name) + "</b>" + esc(m.when), { className: "sm-tip", direction: "top" });
        mk.on("click", function (e) { L.DomEvent.stop(e); info.show("<h4>" + esc(m.name) + '</h4><span class="sm-meta">' + esc(m.when) + " &middot; " + esc(m.districts.map(short).join(", ")) + "</span><p>" + esc(m.what) + "</p>" + (m.source ? '<span class="sm-meta">Source: ' + esc(m.source) + "</span>" : "")); });
        mk.addTo(movements); }); });

      /* films: one point per film at its first district, spread in a ring in screen pixels */
      var filmLayer = L.layerGroup(), marks = [];
      placed.forEach(function (f) {
        var c = C[f.districts[0]]; if (!c) return;
        var col = (fa.maker_types[f.maker_type] || fa.maker_types.unknown).color;
        var m = L.circleMarker(c, { radius: 6.5, weight: f.provisional ? 2.2 : 1.4, color: f.provisional ? col : "#f3ede0", fillColor: f.provisional ? "#f3ede0" : col, fillOpacity: 1, dashArray: f.provisional ? "3 3" : null });
        var blurb = f.description || ""; if (blurb.length > 120) blurb = blurb.slice(0, 115).replace(/\s+\S*$/, "") + "…";
        m.bindTooltip((f.thumb ? '<img src="' + esc(f.thumb) + '" alt="">' : "") + "<b>" + esc(f.title) + (f.year ? " (" + esc(f.year) + ")" : "") + '</b><span class="sm-meta">' + esc(f.maker || "Maker to identify") + "</span>" + esc(blurb), { className: "sm-tip", direction: "auto", opacity: 1 });
        m.on("click", function (e) { L.DomEvent.stop(e); info.show(filmHTML(fa, f)); });
        m.addTo(filmLayer); marks.push({ f: f, base: c, m: m });
      });
      function layout() {
        var g = {}; marks.forEach(function (k) { (g[k.f.districts[0]] = g[k.f.districts[0]] || []).push(k); });
        Object.keys(g).forEach(function (n) { var list = g[n].filter(function (k) { return visible(k.f); }), all = g[n], p0 = map.latLngToLayerPoint(all[0].base);
          all.forEach(function (k) { var i = list.indexOf(k); if (i < 0) { k.m.setLatLng(k.base); return; } var r = list.length > 1 ? 8 + 2.6 * list.length : 0, a = 2 * Math.PI * i / Math.max(1, list.length) - Math.PI / 2;
            k.m.setLatLng(map.layerPointToLatLng(L.point(p0.x + r * Math.cos(a), p0.y + r * Math.sin(a)))); }); });
      }
      map.on("zoomend", layout);
      function visible(f) { return (!S.makers || S.makers.indexOf(f.maker_type) >= 0) && (!S.units || S.units.indexOf(f.unit) >= 0); }

      /* institutions inside the frame; those outside are listed in the legend */
      var instLayer = L.layerGroup(), instMarks = [], outside = [];
      fa.institutions.forEach(function (it) {
        var ll = L.latLng(it.lat, it.lng);
        if (!JH.pad(0.05).contains(ll)) { outside.push(it); return; }
        var col = (fa.maker_types[it.kind] || { color: it.kind === "corporate" ? "#2f5f8a" : "#262422" }).color;
        var mk = L.marker(ll, { icon: L.divIcon({ className: "", html: '<div class="sm-inst" style="background:' + col + '"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }), title: it.name });
        mk.bindTooltip("<b>" + esc(it.name) + "</b>" + esc(it.city), { className: "sm-tip", direction: "top" });
        mk.on("click", function (e) { L.DomEvent.stop(e); info.show("<h4>" + esc(it.name) + '</h4><span class="sm-meta">' + esc(it.city) + "</span><p>" + esc(it.role) + "</p>" + (it.catalog ? '<div class="sm-links"><a href="catalog.html#' + esc(it.catalog) + '">Catalog record</a></div>' : "")); });
        mk.addTo(instLayer); instMarks.push({ base: ll, m: mk });
      });
      function layoutInst() {
        var g = {}; instMarks.forEach(function (k) { var key = Math.round(k.base.lat * 4) + "," + Math.round(k.base.lng * 4); (g[key] = g[key] || []).push(k); });
        Object.keys(g).forEach(function (key) { var list = g[key], p0 = map.latLngToLayerPoint(list[0].base);
          list.forEach(function (k, i) { k.m.setLatLng(list.length === 1 ? k.base : map.layerPointToLatLng(L.point(p0.x + (i - (list.length - 1) / 2) * 19, p0.y - 22))); }); });
      }
      map.on("zoomend", layoutInst);

      /* screenings: circles sized by number of events, district level */
      var scrLayer = L.layerGroup(), byD = {}, beyondScr = [];
      d.scr.screenings.forEach(function (s) { if (s.in_jharkhand) { var b = byD[s.district] = byD[s.district] || { events: 0, audience: 0, parts: [] }; b.events += s.events; b.audience += s.audience || 0; b.parts.push(s); } else if (s.district !== "Online") beyondScr.push(s); });
      Object.keys(byD).forEach(function (n) { var c = C[n]; if (!c) return; var b = byD[n];
        var m = L.circleMarker([c.lat + 0.12, c.lng - 0.08], { radius: 6 + 3.2 * Math.sqrt(b.events), color: "#1f7a7a", weight: 2, fillColor: "#1f7a7a", fillOpacity: 0.28 });
        m.bindTooltip("<b>" + esc(short(n)) + "</b>" + b.events + " screening events", { className: "sm-tip", direction: "top" });
        m.on("click", function (e) { L.DomEvent.stop(e); info.show("<h4>Screenings in " + esc(short(n)) + "</h4>" + b.parts.map(function (s) { return "<p><b>" + esc(s.source) + (s.year ? ", " + esc(s.year) : "") + "</b><br>" + s.events + " event" + (s.events > 1 ? "s" : "") + (s.audience ? ", audience " + s.audience : "") + "</p>"; }).join("") + '<span class="sm-meta">Tata Steel Foundation: Samvaad programmes 2014&ndash;21 and the Samuday Ke Saath report for 2022&ndash;23. Venues are shown by district only.</span>'); });
        m.addTo(scrLayer); });

      /* overlap: Scheduled Area + reported mining (IBM, excluding the author's stone attributions) + a movement or a film */
      var filmBy = {}; placed.forEach(function (f) { f.districts.forEach(function (n) { (filmBy[n] = filmBy[n] || []).push(f); }); });
      var overlap = d.geo.features.filter(function (f) { var n = f.properties.name; return f.properties.scheduled !== "none" && mined(d.ext, n) && (moveBy[n] || filmBy[n]); }).map(function (f) { return f.properties.name; });
      var overlapLayer = L.geoJSON(d.geo, { filter: function (f) { return overlap.indexOf(f.properties.name) >= 0; }, style: { fill: false, color: "#d4552b", weight: 4.5 }, interactive: false });
      var ol = section.querySelector("[data-overlap-list]");
      if (ol) ol.textContent = cap(words(overlap.length)) + " districts: " + overlap.map(short).join(", ") + ".";

      function districtHTML(p) {
        var x = d.ext.districts[p.name] || { mined: [], coalfields: [] }, fs = filmBy[p.name] || [], mv = moveBy[p.name] || [], co = d.corp.districts[p.name] || [], sc = byD[p.name];
        return "<h4>" + esc(p.name) + '</h4><span class="sm-meta">ST share ' + esc(p.st_pct) + "% &middot; forest " + esc(p.forest_pct) + "% &middot; " + ({ full: "wholly scheduled", partial: "partly scheduled", none: "not scheduled" }[p.scheduled] || "") + "</span>" +
          "<p>" + (x.mined.length ? "<b>Mined:</b> " + esc(x.mined.join(", ")) : "No major mineral reported mined.") + (co.length ? "<br><b>Companies:</b> " + esc(co.map(function (c) { return c.company; }).join(", ")) : "") + "</p>" +
          (mv.length ? "<p><b>Movements:</b> " + esc(mv.map(function (m) { return m.name; }).join("; ")) + "</p>" : "") +
          (sc ? "<p><b>Screenings:</b> " + sc.events + " events</p>" : "") +
          (fs.length ? '<span class="sm-meta">Films placed here:</span><ul class="sm-shelf">' + fs.map(function (f) { return '<li><button type="button" class="sm-linkbtn" data-film="' + esc(f.id) + '"><em>' + esc(f.title) + "</em></button>" + (f.year ? " (" + esc(f.year) + ")" : "") + "</li>"; }).join("") + "</ul>" : "") +
          (overlap.indexOf(p.name) >= 0 ? '<span class="sm-tag" style="background:#d4552b">Overlap</span>' : "");
      }
      media.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-film]"); if (!b) return; var f = fa.films.filter(function (x) { return x.id === b.getAttribute("data-film"); })[0]; if (f) info.show(filmHTML(fa, f)); });

      /* stats for the cards */
      function count(unit) { var fs = placed.filter(function (f) { return f.unit === unit; }); return [fs.length, fs.filter(function (f) { return f.districts.some(function (n) { return mined(d.ext, n); }); }).length]; }
      var pe = count("place or event"), cu = count("culture or person");
      var st = section.querySelector('[data-stat="place"]');
      if (st) st.textContent = "Of the " + words(pe[0]) + " place-or-event films that name a district, " + words(pe[1]) + " sit in a district with reported mining. Of the " + words(cu[0]) + " films about a culture or a person, " + words(cu[1]) + (cu[1] === 1 ? " does." : " do.");
      var inJ = 0, out = 0; d.scr.screenings.forEach(function (s) { if (s.in_jharkhand) inJ += s.events; else if (s.district !== "Online") out += s.events; });
      var ss = section.querySelector('[data-stat="screenings"]');
      if (ss) ss.textContent = cap(words(inJ)) + " screening events in Jharkhand districts, " + words(out) + " beyond the frame in Odisha and West Bengal. Sources: Samvaad programmes 2014–21; Samuday Ke Saath report 2022–23.";
      var us = section.querySelector('[data-shelf="units"]');
      if (us) us.innerHTML = Object.keys(fa.units).map(function (u) {
        var fs = films.filter(function (f) { return f.unit === u; }), mk = {}; fs.forEach(function (f) { mk[f.maker_type] = (mk[f.maker_type] || 0) + 1; });
        return "<li><b>" + esc(fa.units[u]) + "</b>: " + fs.length + " films, " + fs.filter(function (f) { return f.districts.length; }).length + " placed. Mostly " + Object.keys(mk).sort(function (a, b) { return mk[b] - mk[a]; }).slice(0, 2).map(function (k) { return (fa.maker_types[k] || {}).label ? fa.maker_types[k].label.split(" (")[0].toLowerCase() : k; }).join(" and ") + ".</li>";
      }).join("");

      /* legend and apply */
      function drawLegend() {
        var r = [];
        if (S.base !== "none") r.push(legendRows(BASES[S.base]));
        if (S.films) { r.push("<strong>Films, by maker</strong>"); Object.keys(fa.maker_types).forEach(function (k) { r.push('<span><i class="dot" style="background:' + fa.maker_types[k].color + '"></i>' + esc(fa.maker_types[k].label.split(" (")[0]) + "</span>"); }); r.push('<span><i class="hollow"></i>District still to be confirmed</span>'); }
        if (S.institutions) r.push('<span><i style="background:#262422"></i>Institution (click)</span><span class="sm-meta sm-legend-wide">Beyond the frame: ' + esc(outside.map(function (i) { return i.name.split(",")[0].replace("Public Service Broadcasting Trust", "PSBT").replace("Films Division of India", "Films Division") + " (" + i.city.split(" (")[0] + ")"; }).join("; ")) + "</span>");
        if (S.screenings) r.push('<span><i class="dot" style="background:rgba(31,122,122,.35);border:2px solid #1f7a7a"></i>Screenings (size = events)</span>' + (beyondScr.length ? '<span class="sm-meta sm-legend-wide">Screenings beyond the frame: ' + esc(beyondScr.map(function (s) { return s.district.replace(" district", "") + " (" + s.events + ")"; }).join("; ")) + "</span>" : ""));
        if (S.schedule) r.push(scheduleLegend());
        if (S.mining) r.push('<span><i style="background:rgba(38,36,34,.32)"></i>Mining reported (IBM 2022)</span>');
        if (S.companies) r.push('<span><i class="sm-lg-co"></i>Companies (number in the district)</span>');
        if (S.movements) r.push('<span><i class="dia" style="background:#8a2f2f"></i>Movement the films witness</span>');
        if (S.overlap) r.push('<span><i style="background:none;border:3px solid #d4552b"></i>Scheduled, mined, and witnessed</span>');
        legend.innerHTML = r.join("");
      }
      function apply() {
        base.setStyle(base.options.style);
        [[sched, S.schedule], [mining, S.mining], [overlapLayer, S.overlap], [scrLayer, S.screenings], [companies, S.companies], [movements, S.movements], [instLayer, S.institutions], [filmLayer, S.films]].forEach(function (p) { if (p[1]) p[0].addTo(map); else map.removeLayer(p[0]); });
        marks.forEach(function (k) { var on = visible(k.f); k.m.setStyle({ opacity: on ? 1 : 0, fillOpacity: on ? 1 : 0 }); if (on) k.m.bringToFront(); k.m.options.interactive = on; });
        layout(); layoutInst(); drawLegend();
        section.querySelectorAll("[data-base]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-base") === S.base)); });
        section.querySelectorAll("[data-layer]").forEach(function (b) { b.setAttribute("aria-pressed", String(!!S[b.getAttribute("data-layer")])); });
        if (fbox) { fbox.querySelectorAll("[data-maker]").forEach(function (b) { b.setAttribute("aria-pressed", String(!!(S.makers && S.makers.indexOf(b.getAttribute("data-maker")) >= 0))); });
          fbox.querySelectorAll("[data-unit]").forEach(function (b) { b.setAttribute("aria-pressed", String(!!(S.units && S.units.indexOf(b.getAttribute("data-unit")) >= 0))); }); }
      }
      section.querySelectorAll("[data-base]").forEach(function (b) { b.addEventListener("click", function () { S.base = b.getAttribute("data-base"); apply(); }); });
      section.querySelectorAll("[data-layer]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-layer"); S[k] = !S[k]; apply(); }); });
      var fbox = section.querySelector('[data-filters="witnessed"]');
      if (fbox) {
        fbox.innerHTML = '<span class="sm-verb">Maker</span>' + Object.keys(fa.maker_types).map(function (k) { return '<button type="button" class="sm-btn" data-maker="' + k + '" aria-pressed="false">' + esc(fa.maker_types[k].label.split(" (")[0]) + "</button>"; }).join("") +
          '<span class="sm-verb">What the film addresses</span>' + Object.keys(fa.units).map(function (k) { return '<button type="button" class="sm-btn" data-unit="' + k + '" aria-pressed="false">' + esc(k) + "</button>"; }).join("") +
          '<span class="sm-verb"></span><button type="button" class="sm-btn" data-reset>Show every film</button>';
        fbox.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return;
          function tog(arr, v) { arr = arr || []; var i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); return arr.length ? arr : null; }
          if (b.hasAttribute("data-maker")) S.makers = tog(S.makers, b.getAttribute("data-maker"));
          if (b.hasAttribute("data-unit")) S.units = tog(S.units, b.getAttribute("data-unit"));
          if (b.hasAttribute("data-reset")) { S.makers = null; S.units = null; }
          apply(); });
      }
      wireChrome(media, map); apply();
      var STEPS = {
        all: { base: "none", schedule: false, mining: false, companies: false, movements: false, films: true, institutions: true, screenings: false, overlap: false, makers: null, units: null },
        place: { base: "none", schedule: false, mining: true, companies: false, movements: false, films: true, institutions: false, screenings: false, overlap: false, makers: null, units: ["place or event"] },
        ways: { base: "none", schedule: false, mining: false, companies: false, movements: false, films: true, institutions: true, screenings: false, overlap: false, makers: null, units: null },
        screenings: { base: "none", schedule: false, mining: false, companies: true, movements: false, films: false, institutions: true, screenings: true, overlap: false, makers: null, units: null },
        overlap: { base: "none", schedule: true, mining: true, companies: false, movements: true, films: true, institutions: false, screenings: false, overlap: true, makers: null, units: null },
        explore: { base: "none", schedule: false, mining: false, companies: false, movements: false, films: true, institutions: true, screenings: false, overlap: false, makers: null, units: null }
      };
      return { map: map, step: function (n) { info.hide(); if (STEPS[n]) { L.extend(S, STEPS[n]); apply(); } move(map, JH, { padding: [10, 10] }); } };
    });
  }

  /* full film list under Map 3, grouped by maker */
  function filmList(fa) {
    var box = document.getElementById("sm-films-all"); if (!box) return;
    var films = fa.films.filter(function (f) { return !f.series; });
    var html = "<h3>Every film in this collection</h3><p class=\"sm-small\">" + films.length + " films. Rows marked provisional are still being confirmed. Sources: the Ways of Seeing catalog; PRADAN&rsquo;s repository; the Tribal Research Institute&rsquo;s audio-video collection; SAMVAD, Ranchi; Gram Sabha ki Kahani (Azim Premji University); Tata Steel Foundation&rsquo;s Samvaad and Samuday Ke Saath records.</p>";
    Object.keys(fa.maker_types).forEach(function (k) {
      var fs = films.filter(function (f) { return f.maker_type === k; }); if (!fs.length) return;
      html += "<details><summary>" + esc(fa.maker_types[k].label) + " (" + fs.length + ")</summary>" + fs.map(function (f) {
        var links = []; if (f.url) links.push('<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.urlLabel || "Watch") + "</a>"); if (f.catalog) links.push('<a href="' + esc(f.catalog) + '">Catalog record</a>');
        return '<div class="sm-filmrow">' + (f.thumb ? '<img src="' + esc(f.thumb) + '" alt="" loading="lazy">' : '<span class="sm-noimg"></span>') + "<div><b>" + esc(f.title) + "</b>" + (f.year ? " (" + esc(f.year) + ")" : "") +
          '<span class="sm-meta">' + esc(f.maker || "Maker to identify") + (f.unit ? " &middot; addresses " + esc(f.unit) : "") + (f.districts.length ? " &middot; " + esc(f.districts.map(short).join(", ")) : "") + (f.provisional ? ' &middot; <span class="sm-prov">provisional</span>' : "") + "</span>" +
          (f.description ? "<p>" + esc(f.description) + "</p>" : "") + (links.length ? '<div class="sm-links">' + links.join("") + "</div>" : "") + "</div></div>";
      }).join("") + "</details>";
    });
    box.innerHTML = html;
  }

  /* ---------- page wiring ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    var links = [].slice.call(document.querySelectorAll(".sm-chapters a")), secs = links.map(function (a) { return document.querySelector(a.getAttribute("href")); }).filter(Boolean);
    if ("IntersectionObserver" in window) {
      var spy = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; links.forEach(function (a) { var on = a.getAttribute("href") === "#" + e.target.id; a.classList.toggle("active", on); if (on && narrow() && a.scrollIntoView) a.scrollIntoView({ block: "nearest", inline: "center" }); }); }); }, { rootMargin: "-35% 0px -60% 0px" });
      secs.forEach(function (s) { spy.observe(s); });
    }
    var strip = document.querySelector(".cm-strip"), sb = document.querySelector("[data-strip-pause]");
    if (strip && sb) { var paused = reduce; var ap = function () { strip.classList.toggle("is-paused", paused); sb.textContent = paused ? "Play" : "Pause"; sb.setAttribute("aria-pressed", String(paused)); }; sb.addEventListener("click", function () { paused = !paused; ap(); }); ap(); }
    getJSON("assets/data/films-all.json").then(function (fa) {
      var films = fa.films.filter(function (f) { return !f.series; });
      var n = { total: films.length, placed: films.filter(function (f) { return f.districts.length; }).length };
      document.querySelectorAll("[data-sm-count]").forEach(function (s) { var v = n[s.getAttribute("data-sm-count")]; if (v == null) return; var w = words(v); s.textContent = s.textContent.charAt(0) === s.textContent.charAt(0).toUpperCase() ? cap(w) : w; });
      filmList(fa);
    });
    var B = { counted: buildCounted, extracted: buildExtracted, witnessed: buildWitnessed };
    document.querySelectorAll(".sm-sidecar[data-story]").forEach(function (sec) { var b = B[sec.getAttribute("data-story")]; if (b) story(sec, b); });
  });
})();
