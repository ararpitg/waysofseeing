#!/usr/bin/env python3
"""Upload a finished film to Bunny Stream and wire it into the Ways of Seeing site.

The site streams films from Bunny Stream library 766686. A film's Bunny ID lives in
assets/js/wos-data.js (the catalog record, which also renders catalog.html), in the
screening page's thumbnail link, and in the two map datasets built from the catalog.
This script does the whole round trip:

    python3 _tools/bunny-publish.py publish <file.mp4> --id WOS-004 [--title "..."]
        create the Bunny video, upload the file, wait for encoding, then patch the site

    python3 _tools/bunny-publish.py upload <file.mp4> --title "..." [--no-wait]
        upload only; prints the video GUID

    python3 _tools/bunny-publish.py patch --id WOS-004 --guid <guid>
        patch only, for a video already in the library

    python3 _tools/bunny-publish.py list [--search text]
        list the library's videos with status

    python3 _tools/bunny-publish.py status <guid>
        one video's encoding status

Any command takes --dry-run: nothing is sent to Bunny and no file is written.
Nothing is committed or pushed. Review the diff with git, then commit.

Key: the Bunny Stream library API key is read from the environment variable
BUNNY_STREAM_KEY, else from ~/.config/bunny/stream.env, a file of KEY=VALUE lines:
    BUNNY_STREAM_KEY=...
    BUNNY_STREAM_LIBRARY=766686   (optional; default 766686)
The key is never printed.
"""
import argparse, html, json, os, pathlib, re, subprocess, sys, time, warnings
warnings.filterwarnings("ignore")  # urllib3's LibreSSL notice on the system Python

ROOT = pathlib.Path(__file__).resolve().parent.parent
WOS_DATA = ROOT / "assets/js/wos-data.js"
SCREENING = ROOT / "screening.html"
FILMS_ALL = ROOT / "assets/data/films-all.json"
BUILD_MAP = ROOT / "_tools/build-films-map.py"
API = "https://video.bunnycdn.com/library/{lib}/videos"
DEFAULT_LIBRARY = "766686"
STATUS = {0: "created", 1: "uploaded", 2: "processing", 3: "transcoding", 4: "finished",
          5: "error", 6: "upload failed", 7: "jit segmenting", 8: "jit playlists created"}
ENV_FILE = pathlib.Path.home() / ".config/bunny/stream.env"


# ---------------------------------------------------------------- credentials
def load_env():
    env = {}
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    env.update({k: v for k, v in os.environ.items() if k.startswith("BUNNY_")})
    return env


def credentials(need_key):
    env = load_env()
    lib = env.get("BUNNY_STREAM_LIBRARY", DEFAULT_LIBRARY)
    key = env.get("BUNNY_STREAM_KEY")
    if not key and need_key:
        sys.exit(f"No Bunny Stream key. Put BUNNY_STREAM_KEY=... in {ENV_FILE} "
                 "(library > API in the Bunny dashboard) or export it in the shell.")
    return lib, key


# ---------------------------------------------------------------- Bunny API
def api(method, lib, key, path="", params=None, body=None, data=None, timeout=60):
    import requests
    url = API.format(lib=lib) + path
    headers = {"AccessKey": key, "Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    r = requests.request(method, url, params=params, json=body, data=data, headers=headers, timeout=timeout)
    if r.status_code >= 400:
        sys.exit(f"Bunny API {method} {path or '/'} failed: HTTP {r.status_code} {r.text[:300]}")
    return r.json() if r.content else {}


class Progress:
    """Wraps a file so the PUT upload reports progress to stderr."""
    def __init__(self, fh, total):
        self.fh, self.total, self.sent, self.t0, self.last = fh, total, 0, time.time(), 0

    def __len__(self):
        return self.total

    def read(self, n=-1):
        chunk = self.fh.read(n)
        self.sent += len(chunk)
        now = time.time()
        if now - self.last > 2 or self.sent == self.total:
            self.last = now
            mb = self.sent / 1e6
            rate = mb / max(now - self.t0, 0.01)
            sys.stderr.write(f"\r  uploading {mb:,.0f} / {self.total/1e6:,.0f} MB  ({rate:,.1f} MB/s)   ")
            sys.stderr.flush()
        if self.sent == self.total:
            sys.stderr.write("\n")
        return chunk


def upload(path, title, lib, key, thumbnail_time=None, wait=True, dry_run=False):
    path = pathlib.Path(path)
    if not path.is_file():
        sys.exit(f"Not a file: {path}")
    size = path.stat().st_size
    print(f"Upload {path.name} ({size/1e6:,.0f} MB) to library {lib} as \"{title}\"")
    if dry_run:
        print("  dry run: not sent")
        return "00000000-dry-run-0000-000000000000"
    body = {"title": title}
    if thumbnail_time is not None:
        body["thumbnailTime"] = int(thumbnail_time * 1000)
    guid = api("POST", lib, key, body=body)["guid"]
    print(f"  created video {guid}")
    with open(path, "rb") as fh:
        import requests
        r = requests.put(API.format(lib=lib) + f"/{guid}", data=Progress(fh, size),
                         headers={"AccessKey": key, "Content-Type": "application/octet-stream"},
                         timeout=(30, 600))
    if r.status_code >= 400:
        sys.exit(f"Upload failed: HTTP {r.status_code} {r.text[:300]}. The empty entry {guid} is in the library; delete it there or retry.")
    print("  upload accepted")
    if wait:
        wait_for(guid, lib, key)
    return guid


def wait_for(guid, lib, key):
    print("  waiting for encoding", end="", flush=True)
    while True:
        v = api("GET", lib, key, f"/{guid}")
        st = v.get("status", -1)
        if st == 4:
            mins, secs = divmod(int(v.get("length") or 0), 60)
            print(f"\n  finished: {mins}:{secs:02d}, {v.get('width')}x{v.get('height')}, "
                  f"resolutions {v.get('availableResolutions')}")
            return v
        if st in (5, 6):
            sys.exit(f"\n  Bunny reports {STATUS[st]} for {guid}")
        print(f".{v.get('encodeProgress', 0)}%" if st in (2, 3) else ".", end="", flush=True)
        time.sleep(10)


def list_videos(lib, key, search=None):
    page, items = 1, []
    while True:
        res = api("GET", lib, key, params={"page": page, "itemsPerPage": 100, "orderBy": "date", **({"search": search} if search else {})})
        items += res.get("items", [])
        if page * 100 >= res.get("totalItems", 0):
            break
        page += 1
    for v in items:
        mins, secs = divmod(int(v.get("length") or 0), 60)
        print(f"{v['guid']}  {STATUS.get(v.get('status'), v.get('status')):<10} {mins:>3}:{secs:02d}  {v.get('title')}")
    print(f"{len(items)} videos in library {lib}")


# ---------------------------------------------------------------- site patching
def node_records():
    """Evaluate wos-data.js and return the WOS_RECORDS list (same trick as build-films-map.py)."""
    out = subprocess.check_output(["node", "-e", """
const fs=require('fs'); const window={}; eval(fs.readFileSync(process.argv[1],'utf8').replace(/^export\\s+/mg,''));
process.stdout.write(JSON.stringify(window.WOS_RECORDS));
""", str(WOS_DATA)])
    return json.loads(out)


def record_block(text, wos_id):
    """Return (start, end) offsets of the record object whose id is wos_id, or None."""
    m = re.search(r'\bid:\s*"%s"' % re.escape(wos_id), text)
    if not m:
        return None
    start = text.rfind("\n  {", 0, m.start())
    end = text.find("\n  }", m.end())
    if start < 0 or end < 0:
        sys.exit(f"Could not find the object braces around {wos_id} in wos-data.js")
    end = text.find("\n", end + 1)  # include the closing-brace line
    return start, end


FIELD_RE = re.compile(r'[ \t]*\b(url|urlLabel|bunny):\s*"(?:[^"\\]|\\.)*"[ \t]*,?[ \t]*')


def patch_wos_data(wos_id, play_url, bunny_ref, dry_run):
    text = WOS_DATA.read_text()
    span = record_block(text, wos_id)
    if not span:
        return False
    block = text[span[0]:span[1]]
    before = block
    block = FIELD_RE.sub("", block)
    block = re.sub(r"\n[ \t]*\n", "\n", block)  # lines emptied by the removal
    block = re.sub(r",[ \t]*\n(\s*\})", r"\n\1", block)  # dangling comma before the closing brace
    new_fields = f'access: "open", url: "{play_url}", urlLabel: "Watch", bunny: "{bunny_ref}"'
    if re.search(r'\baccess:\s*"[^"]*"', block):
        block = re.sub(r'\baccess:\s*"[^"]*"', new_fields, block, count=1)
    else:
        block = re.sub(r'(\n(\s*)thumb:)', lambda m: f"\n{m.group(2)}{new_fields},{m.group(1)}", block, count=1)
    if block == before:
        print(f"  wos-data.js: {wos_id} already points at {bunny_ref}")
        return True
    new_text = text[:span[0]] + block + text[span[1]:]
    if dry_run:
        print(f"  wos-data.js: would rewrite {wos_id}:")
        for line in block.strip("\n").splitlines():
            if "url:" in line or "bunny:" in line:
                print("    " + line.strip())
        return True
    backup = WOS_DATA.read_bytes()
    WOS_DATA.write_text(new_text)
    try:
        recs = {r["id"]: r for r in node_records()}
        rec = recs[wos_id]
        assert rec.get("url") == play_url and rec.get("bunny") == bunny_ref and rec.get("access") == "open", rec
    except Exception as e:  # restore the file rather than leave the catalog broken
        WOS_DATA.write_bytes(backup)
        sys.exit(f"  wos-data.js patch did not validate, file restored: {e}")
    print(f"  wos-data.js: {wos_id} now plays from Bunny")
    return True


def patch_screening(title, play_url, bunny_ref, dry_run):
    text = SCREENING.read_text()
    esc = re.escape(html.escape(title, quote=False))
    # the thumbnail link whose aria-label names the film
    m = re.search(r'<a class="film-thumb"[^>]*aria-label="(?:Play|Watch) %s(?:[ :(][^"]*)?"[^>]*>' % esc, text)
    if not m:
        m = re.search(r'<a class="film-thumb"[^>]*aria-label="(?:Play|Watch) %s[^"]*"[^>]*>' % esc, text, re.I)
    if not m:
        print(f"  screening.html: no thumbnail link for \"{title}\". Add one, modelled on the Ayangraji block, with:")
        print(f'    href="{play_url}" data-bunny="{bunny_ref}" aria-label="Play {html.escape(title, quote=False)}"')
        print('    and "Plays here" at the end of its <div class="meta"> line.')
        return False
    tag = m.group(0)
    new_tag = re.sub(r'href="[^"]*"', f'href="{play_url}"', tag)
    new_tag = re.sub(r'\s*data-bunny="[^"]*"', "", new_tag)
    new_tag = new_tag.replace(f'href="{play_url}"', f'href="{play_url}" data-bunny="{bunny_ref}"', 1)
    new_tag = re.sub(r'aria-label="(?:Play|Watch) ([^"]*?)(?: on YouTube| on Vimeo)?(?: \(opens in a new tab\))?"',
                     r'aria-label="Play \1"', new_tag)
    # the meta line that follows: swap the hosting note for "Plays here"
    tail_start = m.end()
    meta_m = re.compile(r'<div class="meta">(.*?)</div>', re.S).search(text, tail_start, tail_start + 1500)
    new_text = text[:m.start()] + new_tag + text[m.end():]
    if meta_m:
        meta = meta_m.group(1)
        new_meta = re.sub(r'(YouTube|Vimeo|Online)[^<]*$', "Plays here", meta.rstrip()) if not meta.rstrip().endswith("Plays here") else meta
        if new_meta == meta.rstrip() and not meta.rstrip().endswith("Plays here"):
            new_meta = meta.rstrip() + " &middot; Plays here"
        shift = len(new_tag) - len(tag)
        new_text = new_text[:meta_m.start(1) + shift] + new_meta + new_text[meta_m.end(1) + shift:]
    if new_text == text:
        print(f"  screening.html: \"{title}\" already points at {bunny_ref}")
        return True
    if dry_run:
        print(f"  screening.html: would set the \"{title}\" thumbnail to {play_url}")
        return True
    SCREENING.write_text(new_text)
    print(f"  screening.html: \"{title}\" now plays here")
    return True


def patch_films_all(wos_id, play_url, dry_run):
    data = json.loads(FILMS_ALL.read_text())
    hits = [f for f in data["films"] if f.get("id") == wos_id]
    if not hits:
        print(f"  films-all.json: {wos_id} is not on the Counter-Mapping page (fine if it is not placed)")
        return
    for f in hits:
        f["url"], f["urlLabel"] = play_url, "Watch"
    if dry_run:
        print(f"  films-all.json: would set {wos_id} url")
        return
    FILMS_ALL.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
    print(f"  films-all.json: {wos_id} url updated")


def rebuild_map(dry_run):
    if dry_run:
        print("  films-map.json: would rebuild from wos-data.js")
        return
    out = subprocess.run([sys.executable, str(BUILD_MAP)], capture_output=True, text=True)
    if out.returncode:
        print("  films-map.json rebuild failed:\n" + out.stderr)
    else:
        print("  films-map.json rebuilt: " + out.stdout.strip())


def patch_site(wos_id, guid, lib, dry_run, title=None):
    bunny_ref = f"{lib}/{guid}"
    play_url = f"https://player.mediadelivery.net/play/{bunny_ref}"
    print(f"Patch site for {wos_id} -> {bunny_ref}")
    recs = {r["id"]: r for r in node_records()}
    rec = recs.get(wos_id)
    if not rec:
        print(f"  {wos_id} is not in wos-data.js. Add a record first; its access fields should read:")
        print(f'    access: "open", url: "{play_url}", urlLabel: "Watch", bunny: "{bunny_ref}",')
        return
    title = title or rec["title"]
    patch_wos_data(wos_id, play_url, bunny_ref, dry_run)
    patch_screening(title, play_url, bunny_ref, dry_run)
    patch_films_all(wos_id, play_url, dry_run)
    rebuild_map(dry_run)
    if not dry_run:
        print("Done. Review:  git -C \"%s\" diff --stat   then commit." % ROOT)


# ---------------------------------------------------------------- CLI
def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dry-run", action="store_true", help="send nothing to Bunny, write nothing")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("publish", help="upload a file and patch the site")
    s.add_argument("file"); s.add_argument("--id", required=True, help="catalog id, e.g. WOS-004")
    s.add_argument("--title", help="Bunny video title (default: the catalog record's title)")
    s.add_argument("--thumbnail-time", type=float, help="seconds into the film for Bunny's own thumbnail")
    s.add_argument("--no-wait", action="store_true", help="do not wait for encoding before patching")

    s = sub.add_parser("upload", help="upload a file only")
    s.add_argument("file"); s.add_argument("--title", required=True)
    s.add_argument("--thumbnail-time", type=float); s.add_argument("--no-wait", action="store_true")

    s = sub.add_parser("patch", help="patch the site for a video already in the library")
    s.add_argument("--id", required=True); s.add_argument("--guid", required=True)
    s.add_argument("--title", help="title as it appears on screening.html, if it differs from the catalog record")

    s = sub.add_parser("list", help="list library videos"); s.add_argument("--search")
    s = sub.add_parser("status", help="encoding status of one video"); s.add_argument("guid")

    a = p.parse_args()
    lib, key = credentials(need_key=a.cmd != "patch" and not a.dry_run)

    if a.cmd == "list":
        list_videos(lib, key, a.search)
    elif a.cmd == "status":
        v = api("GET", lib, key, f"/{a.guid}")
        print(json.dumps({k: v.get(k) for k in ("guid", "title", "status", "encodeProgress", "length", "width", "height",
                                                "availableResolutions", "dateUploaded", "views")}, indent=1))
        print("status:", STATUS.get(v.get("status")))
    elif a.cmd == "upload":
        guid = upload(a.file, a.title, lib, key, a.thumbnail_time, wait=not a.no_wait, dry_run=a.dry_run)
        print(f"GUID {guid}\nplayer  https://player.mediadelivery.net/play/{lib}/{guid}")
    elif a.cmd == "patch":
        patch_site(a.id, a.guid, lib, a.dry_run, a.title)
    elif a.cmd == "publish":
        recs = {r["id"]: r for r in node_records()}
        if a.id not in recs:
            sys.exit(f"{a.id} is not in wos-data.js. Add the catalog record first, then run publish.")
        bunny_title = a.title or recs[a.id]["title"]  # the library label; the site is matched by catalog title
        guid = upload(a.file, bunny_title, lib, key, a.thumbnail_time, wait=not a.no_wait, dry_run=a.dry_run)
        patch_site(a.id, guid, lib, a.dry_run)


if __name__ == "__main__":
    main()
