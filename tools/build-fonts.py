#!/usr/bin/env python3
"""Cut the Noto fonts down to the characters used in index.html.

Run this after adding a phrase to PHRASES:
    pip install fonttools brotli
    python3 tools/build-fonts.py
Needs npm for the downloads. Fonts are SIL Open Font License, see fonts/OFL.txt.
"""
import glob, json, os, re, subprocess, sys, tarfile, tempfile, unicodedata
from concurrent.futures import ThreadPoolExecutor
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# First font that has a character wins.
FONTS = """noto-serif noto-serif-devanagari noto-serif-bengali noto-serif-gujarati noto-serif-gurmukhi
noto-serif-kannada noto-serif-malayalam noto-serif-tamil noto-serif-telugu noto-serif-sinhala noto-serif-oriya
noto-serif-thai noto-serif-lao noto-serif-khmer noto-serif-myanmar noto-serif-georgian noto-serif-armenian
noto-serif-hebrew noto-serif-ethiopic noto-serif-tibetan noto-naskh-arabic noto-serif-jp noto-serif-sc
noto-serif-kr noto-sans-thaana noto-sans-cherokee noto-sans-nko noto-sans-canadian-aboriginal noto-sans-javanese
noto-sans-ol-chiki noto-sans-meetei-mayek noto-sans-syriac noto-sans-tifinagh
noto-sans-syloti-nagri""".split()

html = open(f"{ROOT}/index.html", encoding="utf-8").read()
block = re.search(r"const PHRASES = (\[.*?\n\]);", html, re.S).group(1)
phrases = [p[1] for p in json.loads(re.sub(r",\s*\]$", "]", block))]
VOICE = "cormorant-garamond"   # the lines she reads
need = {ord(c) for p in phrases for c in p if not c.isspace()}
cache = os.environ.get("FONT_CACHE") or tempfile.mkdtemp()

for old in glob.glob(f"{ROOT}/fonts/*.woff2"):
    os.remove(old)
css = []

def download(name):
    folder = f"{cache}/{name}"
    if os.path.isdir(f"{folder}/package"):
        return
    os.makedirs(folder, exist_ok=True)
    r = subprocess.run(["npm", "pack", "--silent", f"@expo-google-fonts/{name}"], cwd=folder, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"could not download {name}: {r.stderr.strip()[-300:]}")
    with tarfile.open(glob.glob(f"{folder}/*.tgz")[0]) as t:
        t.extractall(folder, filter="data")

with ThreadPoolExecutor(4) as pool:
    list(pool.map(download, FONTS + [VOICE]))

def save(font, chars, name, family):
    opt = subset.Options(flavor="woff2", layout_features=["*"], notdef_outline=True, drop_tables=["meta"])
    s = subset.Subsetter(opt)
    s.populate(unicodes=chars | {0x20, 0x200C, 0x200D, 0x25CC})
    s.subset(font)
    subset.save_font(font, f"{ROOT}/fonts/{name}.woff2", opt)
    rng = ",".join(f"U+{c:X}" for c in sorted(chars | {0x20}))
    css.append(f"@font-face{{font-family:{family};src:url({name}.woff2) format('woff2');unicode-range:{rng}}}")

voice = next(f for f in glob.glob(f"{cache}/{VOICE}/package/**/*.ttf", recursive=True) if "500" in f and "Italic" in f)
save(TTFont(voice), set(range(0x20, 0x180)) | {0x2018, 0x2019, 0x201C, 0x201D, 0x2026}, VOICE, "Voice")
for name in FONTS:
    folder = f"{cache}/{name}"
    files = [f for f in glob.glob(f"{folder}/package/**/*.ttf", recursive=True) if "Italic" not in f]
    pick = next((f for w in ("600", "700", "400") for f in files if f"_{w}" in f or f"/{w}" in f), files[0])
    font = TTFont(pick)
    mine = need & set(font.getBestCmap())
    if not mine:
        continue
    need -= mine
    save(font, mine, name, "Love")
open(f"{ROOT}/fonts/fonts.css", "w").write("\n".join(css) + "\n")
if need:
    sys.exit("no font for: " + " ".join(f"{chr(c)} U+{c:04X} {unicodedata.name(chr(c), '?')}" for c in sorted(need)))
size = sum(os.path.getsize(f) for f in glob.glob(f"{ROOT}/fonts/*.woff2"))
print(f"{len(phrases)} phrases, {len(css)} fonts, {size // 1024} KB")
