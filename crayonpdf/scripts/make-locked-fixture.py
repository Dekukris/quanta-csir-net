"""Writes tests/fixtures/locked.pdf (password: crayon). Needs `pip install pypdf`."""
from pathlib import Path
from pypdf import PdfReader, PdfWriter

fixtures = Path(__file__).parent.parent / "tests" / "fixtures"
writer = PdfWriter(clone_from=PdfReader(fixtures / "letter.pdf"))
writer.encrypt(user_password="crayon", algorithm="RC4-128")
writer.write(fixtures / "locked.pdf")
