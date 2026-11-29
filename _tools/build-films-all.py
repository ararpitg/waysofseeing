#!/usr/bin/env python3
"""Build assets/data/films-all.json and assets/data/screenings.json for the Counter-Mapping page.

Usage: python3 _tools/build-films-all.py <Gaind_DH260_Film_Dataset_v2_*.xlsx>

Reads the merged film dataset (Films and Screenings sheets) and enriches catalog films with
blurbs, thumbnails, and outside-Jharkhand points from assets/data/films-map.json.
Public fields only. Screening venues and villages are never written: screenings are
aggregated to district and year. A film is placed only at a district its record names.
"""
import json, sys, re, pathlib, datetime
from collections import defaultdict
from openpyxl import load_workbook
ROOT = pathlib.Path(__file__).resolve().parent.parent
wb = load_workbook(sys.argv[1], data_only=True)
names = [f["properties"]["name"] for f in json.load(open(ROOT / "assets/data/jharkhand-districts.geojson"))["features"]]
fm = json.load(open(ROOT / "assets/data/films-map.json"))
cat = {f["id"]: f for f in fm["films"]}

ws = wb["Films"]; hdr = [c.value for c in ws[1]]
key = lambda h: h.lower().replace(" ", "_")
films = []
for row in ws.iter_rows(min_row=2, values_only=True):
    r = {key(h): (v if v is not None else "") for h, v in zip(hdr, row)}
    if not r["id"]: continue
    dists = [d.strip() for d in str(r["districts"]).split(";") if d.strip()]
    for d in dists: assert d in names, (r["id"], d)
    c = cat.get(r["id"], {})
    films.append({
        "id": r["id"], "title": r["title"], "year": str(r["year"]) if r["year"] else None,
        "maker": r["maker"] or None, "maker_type": r["maker_type"] or "unknown",
        "funder": r["funder"] or None, "funder_category": r["funder_category"] or None,
        "type": r["type"], "theme": r["theme"] or None, "unit": r["address_unit"] or None,
        "community": r["community"] or None, "districts": dists, "beyond": r["beyond"] or None,
        "language": r["language"] or None,
        "description": c.get("description") or (re.sub(r"\s*Not placed:.*$", "", str(r["notes"])).strip() or None),
        "thumb": c.get("thumb"), "points": c.get("points", []),
        "url": r["access_url"] or c.get("url") or None, "urlLabel": r["access_label"] or c.get("urlLabel") or None,
        "catalog": ("catalog.html#" + r["catalog_id"]) if r["catalog_id"] else None,
        "source": r["source"], "provisional": r["provisional"] == "yes",
        "series": str(r["type"]).startswith("series"),
    })

# screenings aggregated to district and year (no venues)
ws = wb["Screenings"]; hdr = [key(c.value) for c in ws[1]]
agg = defaultdict(lambda: {"events": 0, "audience": 0, "films": set()})
for row in ws.iter_rows(min_row=2, values_only=True):
    s = dict(zip(hdr, row))
    dist = s["district"] or ""
    m = re.search(r"(20\d\d)", str(s["date"] or "")); yr = m.group(1) if m else ""
    src = "Samvaad" if str(s["n"]).startswith("SV") else "Samuday Ke Saath 2022-23"
    k = (dist, yr, src)
    agg[k]["events"] += 1
    try: agg[k]["audience"] += int(str(s["participants"] or "0").strip() or 0)
    except ValueError: pass
    for i in str(s["film_ids"] or "").split(";"):
        if i.strip(): agg[k]["films"].add(i.strip())
screenings = [{"district": k[0], "in_jharkhand": k[0] in names, "year": k[1], "source": k[2], "events": v["events"],
               "audience": v["audience"] or None, "films": sorted(v["films"])} for k, v in agg.items()]
out = {"generated": datetime.date.today().isoformat(),
       "note": "District level only. Films are placed only where their own record names a district; films that address a tribe or a practice are listed, not placed.",
       "maker_types": {"collective": {"label": "Collectives (AKHRA, Kritika, Ektara, Adivasi makers)", "color": "#262422"},
                       "development": {"label": "Development organisations (PRADAN, SAMVAD and partners)", "color": "#4f7a2f"},
                       "state": {"label": "State (Tribal Research Institute, Films Division)", "color": "#8a3b1f"},
                       "broadcast": {"label": "Public broadcasting", "color": "#b07a1a"},
                       "independent": {"label": "Independent filmmakers", "color": "#2f5f8a"},
                       "unknown": {"label": "Maker still to identify", "color": "#8a857c"}},
       "units": {"place or event": "Addresses a place or an event", "tribe": "Addresses a tribe", "practice": "Addresses a practice",
                 "culture or person": "Addresses a culture or a person"},
       "institutions": fm["institutions"] + [
          {"key": "samvad", "name": "SAMVAD, Ranchi", "kind": "development", "city": "Ranchi", "lat": 23.3741, "lng": 85.3496, "catalog": None,
           "role": "A Ranchi trust (2001) working on Gram Sabha self-governance and community rights over resources; its documentaries on education, the employment guarantee, drought, and women farmers were made with CRY, Oxfam India, Judav, CWS, and Aaroh."},
          {"key": "akhra", "name": "AKHRA, Ranchi", "kind": "collective", "city": "Ranchi", "lat": 23.3141, "lng": 85.2796, "catalog": "WOS-010",
           "role": "The documentary collective Biju Toppo and Meghnath formed in 1994: struggle films made on its own, festival films for the Tribal Research Institute, and commissioned work for PRADAN, Azim Premji Foundation, and Films Division."},
          {"key": "kritika", "name": "Kritika, Ranchi", "kind": "collective", "city": "Ranchi", "lat": 23.3141, "lng": 85.3496, "catalog": "WOS-115",
           "role": "The culture and communication group coordinated by Shriprakash since 1990, whose films follow uranium mining at Jadugoda, dams, and Adivasi history."}],
       "films": films}
(ROOT / "assets/data/films-all.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
(ROOT / "assets/data/screenings.json").write_text(json.dumps({"generated": out["generated"], "screenings": screenings}, ensure_ascii=False, indent=1) + "\n")
print("films", len(films), "placed", sum(1 for f in films if f["districts"]), "screening groups", len(screenings))
