"""Makes the Office test files. Needs: pip install python-docx python-pptx msoffcrypto-tool, and LibreOffice."""
import re, subprocess, tempfile, zipfile
from pathlib import Path

import docx
import msoffcrypto
import pptx
from docx.shared import Inches
from pptx.util import Inches as In

OUT = Path(__file__).parent.parent / "tests/fixtures"
photo = str(OUT / "photo.jpg")

d = docx.Document()
d.add_heading("Quarterly letter", 0)
d.add_paragraph("WORD-FIXTURE-TEXT with some ordinary words.")
d.add_picture(photo, width=Inches(5))
d.add_page_break()
d.add_paragraph("SECOND-PAGE")
d.save(OUT / "letter.docx")

p = pptx.Presentation()
for n in (1, 2, 3):
    s = p.slides.add_slide(p.slide_layouts[5])
    s.shapes.title.text = f"SLIDE-{n}"
p.slides[0].shapes.add_picture(photo, In(1), In(2), In(6))
p.save(OUT / "slides.pptx")

with open(OUT / "letter.docx", "rb") as f, open(OUT / "locked.docx", "wb") as out:
    msoffcrypto.OfficeFile(f).encrypt("crayon", out)

with tempfile.TemporaryDirectory() as profile:
    for source, target in (("letter.docx", "doc"), ("slides.pptx", "ppt")):
        subprocess.run(["soffice", f"-env:UserInstallation=file://{profile}", "--headless", "--convert-to", target,
                        "--outdir", str(OUT), str(OUT / source)], check=True)

# A Word file whose picture is a link, for checking that conversions never follow links. {{URL}} is filled in by the test.
with zipfile.ZipFile(OUT / "letter.docx") as z, zipfile.ZipFile(OUT / "linked-template.docx", "w", zipfile.ZIP_DEFLATED) as o:
    for n in z.namelist():
        data = z.read(n)
        if "media" in n:
            continue
        if n == "word/_rels/document.xml.rels":
            data = re.sub(rb'Target="media/[^"]+"', b'TargetMode="External" Target="{{URL}}"', data)
        if n == "word/document.xml":
            data = data.replace(b"r:embed=", b"r:link=")
        o.writestr(n, data)
