# /// script
# dependencies = ["fonttools", "skia-pathops"]
# ///
"""Run uv run scripts/build-icons.py after editing the 24-unit SVG paths."""
import json
from pathlib import Path

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

root = Path(__file__).resolve().parents[1]
paths = json.loads((root / 'scripts/tahak-icons.json').read_text())
glyphs = {'.notdef': TTGlyphPen(None).glyph()}
codes = {}
for index, (name, data) in enumerate(paths.items()):
    path = pathops.Path()
    parse_path(data, path.getPen())
    path.stroke(1.85, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    path.convertConicsToQuads(0.01)
    path.simplify()
    pen = TTGlyphPen(None)
    path.draw(TransformPen(Cu2QuPen(pen, 0.5), (50, 0, 0, -50, 0, 1000)))
    glyphs[name] = pen.glyph()
    codes[name] = 0xE000 + index

font = FontBuilder(1200, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap({code: name for name, code in codes.items()})
font.setupGlyf(glyphs)
font.setupHorizontalMetrics({n: (1200, getattr(g, 'xMin', 0)) for n, g in glyphs.items()})
font.setupHorizontalHeader(ascent=1000, descent=-200)
font.setupNameTable(dict(familyName='TahakIcons', styleName='Regular',
                         fullName='TahakIcons', psName='TahakIcons'))
font.setupOS2(sTypoAscender=1000, sTypoDescender=-200, usWinAscent=1000, usWinDescent=200)
font.setupPost()
font.font['head'].created = font.font['head'].modified = 3800000000
font.save(root / 'assets/TahakIcons.ttf')
(root / 'assets/TahakIcons.json').write_text(json.dumps(codes, indent=2) + '\n')
