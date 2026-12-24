"""Build the small fonts in apps/web/src/assets/fonts/ (imported by apps/web/src/latin-marks.css).

Cinzel and Libre Caslon Text have no y with a macron or breve and no combining breve, and Cinzel has
no breve on e, i, o, or u. A browser draws those letters from some other font, often with the mark
beside the letter. These companion fonts hold only such letters, put together from each font's own
letters and marks: every vowel, y included, with a macron, a breve, or both (a vowel Lewis & Short
gives either length).

Run from the repo root after `npm install`, only when the letters or the source fonts change:
  pip install fonttools brotli
  python apps/web/scripts/build-latin-marks-fonts.py
"""

from pathlib import Path

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

SOURCES = Path("node_modules/@fontsource")
OUT = Path("apps/web/src/assets/fonts")
FACES = [
    ("cinzel", "400-normal", "Cinzel Marks"),
    ("cinzel", "700-normal", "Cinzel Marks"),
    ("libre-caslon-text", "400-normal", "Libre Caslon Marks"),
    ("libre-caslon-text", "400-italic", "Libre Caslon Marks"),
    ("libre-caslon-text", "700-normal", "Libre Caslon Marks"),
]
VOWELS = {"ā": "ă", "ē": "ĕ", "ī": "ĭ", "ō": "ŏ", "ū": "ŭ", "Ā": "Ă", "Ē": "Ĕ", "Ī": "Ĭ", "Ō": "Ŏ", "Ū": "Ŭ"}
MARK_GAP = 50  # between a macron and the breve above it


class Source:
    """One face, which @fontsource splits into a latin and a latin-ext file."""

    def __init__(self, family, style):
        self.fonts = [
            TTFont(SOURCES / family / "files" / f"{family}-{part}-{style}.woff2") for part in ("latin", "latin-ext")
        ]
        self.main = self.fonts[0]

    def find(self, char):
        for font in self.fonts:
            name = font.getBestCmap().get(ord(char))
            if name:
                return font, name
        raise KeyError(char)

    def width(self, char):
        font, name = self.find(char)
        return font["hmtx"][name][0]

    def outline(self, char):
        font, name = self.find(char)
        return record(font, name)

    def letter(self, char):
        """The letter under the accent of a precomposed letter (for ī, a dotless i)."""
        font, name = self.find(char)
        base = font["glyf"][name].components[0]
        return moved(record(font, base.glyphName), base.x, base.y)

    def mark(self, char):
        """The accent of a precomposed letter, already moved to its place over that letter."""
        font, name = self.find(char)
        accent = font["glyf"][name].components[-1]
        return moved(record(font, accent.glyphName), accent.x, accent.y)


def record(font, name):
    pen = DecomposingRecordingPen(font.getGlyphSet())
    font.getGlyphSet()[name].draw(pen)
    return pen


def moved(outline, dx, dy):
    pen = DecomposingRecordingPen({})
    outline.replay(TransformPen(pen, (1, 0, 0, 1, dx, dy)))
    return pen


def points(outline):
    return [p for _, args in outline.value for p in args if p]


def middle(outline, above=float("-inf")):
    xs = [x for x, y in points(outline) if y >= above]
    return (min(xs) + max(xs)) / 2


def over_y(source, y, model, macron):
    """The macron of ū or Ū, placed the same way over the arms of y or Y."""
    arms = 0.75 * max(p[1] for p in points(source.outline(model)))
    shift = middle(source.outline(y), arms) - middle(source.outline(model), arms)
    return moved(source.mark(macron), round(shift), 0)


def centered(mark, macron):
    """A breve, at its own height, where a letter has its macron."""
    return moved(mark, round(middle(macron) - middle(mark)), 0)


def above(mark, macron):
    """Center a breve over a macron."""
    dy = max(y for _, y in points(macron)) + MARK_GAP - min(y for _, y in points(mark))
    return moved(mark, round(middle(macron) - middle(mark)), round(dy))


def glyph(*outlines):
    pen = TTGlyphPen(None)
    for outline in outlines:
        outline.replay(pen)
    return pen.glyph()


def build(family, style, name):
    source = Source(family, style)
    glyphs = {".notdef": (glyph(), 500), "space": (glyph(), source.width(" "))}
    cmap = {0x20: "space"}
    ligatures = []

    def add(glyph_name, width, *outlines, char=None):
        glyphs[glyph_name] = (glyph(*outlines), width)
        if char:
            cmap[ord(char)] = glyph_name

    breves = {False: source.mark("ă"), True: source.mark("Ă")}  # by whether the letter is a capital
    # Zero-width marks that hang back over the letter before them.
    macron = moved(source.mark("ū"), -source.width("u"), 0)
    add("macroncomb", 0, macron, char="\u0304")
    add("brevecomb", 0, centered(breves[False], macron), char="\u0306")

    for y, model, with_macron, char in (("y", "u", "ū", "ȳ"), ("Y", "U", "Ū", "Ȳ")):
        letter, width = source.outline(y), source.width(y)
        macron = over_y(source, y, model, with_macron)
        breve = centered(breves[y.isupper()], macron)
        add(y, width, letter, char=y)
        add(f"{y}macron", width, letter, macron, char=char)
        add(f"{y}breve", width, letter, breve)
        add(f"{y}macronbreve", width, letter, macron, above(breve, macron))
        ligatures += [
            f"sub {y} macroncomb brevecomb by {y}macronbreve;",
            f"sub {y} macroncomb by {y}macron;",
            f"sub {y} brevecomb by {y}breve;",
            f"sub {y}macron brevecomb by {y}macronbreve;",
        ]

    for long, short in VOWELS.items():
        name_long, name_short = f"uni{ord(long):04X}", f"uni{ord(short):04X}"
        letter, macron, width = source.letter(long), source.mark(long), source.width(long)
        breve = centered(breves[long.isupper()], macron)
        add(name_long, width, letter, macron, char=long)
        add(name_short, width, letter, breve, char=short)
        add(f"{name_long}breve", width, letter, macron, above(breve, macron))
        ligatures.append(f"sub {name_long} brevecomb by {name_long}breve;")

    main = source.main
    font = FontBuilder(main["head"].unitsPerEm, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap(cmap)
    font.setupGlyf({key: value[0] for key, value in glyphs.items()})
    font.setupHorizontalMetrics(
        {key: (value[1], getattr(value[0], "xMin", 0) or 0) for key, value in glyphs.items()}
    )
    # The same line metrics as the source, so a line with one of these letters is no taller.
    hhea, os2 = main["hhea"], main["OS/2"]
    font.setupHorizontalHeader(ascent=hhea.ascent, descent=hhea.descent, lineGap=hhea.lineGap)
    font.setupOS2(
        version=4,
        usWeightClass=os2.usWeightClass,
        fsSelection=os2.fsSelection,
        sTypoAscender=os2.sTypoAscender,
        sTypoDescender=os2.sTypoDescender,
        sTypoLineGap=os2.sTypoLineGap,
        usWinAscent=os2.usWinAscent,
        usWinDescent=os2.usWinDescent,
        sxHeight=os2.sxHeight,
        sCapHeight=os2.sCapHeight,
    )
    font.setupPost(italicAngle=main["post"].italicAngle)
    notice = (SOURCES / family / "LICENSE").read_text().splitlines()[0]
    font.setupNameTable(
        {
            "copyright": notice,
            "familyName": name,
            "styleName": style,
            "uniqueFontIdentifier": f"{name} {style}",
            "fullName": f"{name} {style}",
            "psName": f"{name.replace(' ', '')}-{style}",
            "version": "Version 1.0",
            "licenseDescription": "SIL Open Font License, Version 1.1. Derived from the font named in the copyright.",
            "licenseInfoURL": "https://openfontlicense.org",
        }
    )
    # ccmp, unlike liga, stays on when CSS sets letter-spacing.
    scripts = "languagesystem DFLT dflt; languagesystem latn dflt;"
    addOpenTypeFeaturesFromString(font.font, f"{scripts} feature ccmp {{ {' '.join(ligatures)} }} ccmp;")
    font.font["head"].macStyle = style.startswith("700") | (style.endswith("italic") << 1)
    font.font["head"].created = font.font["head"].modified = main["head"].modified
    font.font.recalcTimestamp = False
    font.font.flavor = "woff2"
    path = OUT / f"{name.lower().replace(' ', '-')}-{style}.woff2"
    font.font.save(path)
    print(path, path.stat().st_size, "bytes")


OUT.mkdir(parents=True, exist_ok=True)
for face in FACES:
    build(*face)
