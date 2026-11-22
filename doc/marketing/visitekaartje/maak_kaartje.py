"""Bouwt het MusicBrain-visitekaartje (naam in Big Shoulders via Google Fonts: online draaien) (85 x 55 mm + 3 mm afloop) als HTML en PDF.

Huisstijl: doc/styleguide.md ("open brain"). Logo: patch-brain uit het ontwerp
in Images/Graphical design/.

    pip install segno pymupdf  # QR-code en voorvertoning
    python doc/marketing/visitekaartje/maak_kaartje.py

Uitvoer naast dit script:
    visitekaartje.html   twee pagina's (voor, achter), 91 x 61 mm incl. afloop
    visitekaartje.pdf    drukbestand via Edge/Chrome headless
    voorkant.png, achterkant.png   voorvertoning (zonder afloop)

Contactgegevens aanpassen: zie KAART hieronder.
"""
from __future__ import annotations

import pathlib
import shutil
import subprocess
import sys
import tempfile
import time

import segno

HIER = pathlib.Path(__file__).resolve().parent

KAART = {
    "naam": "Mark Westbroek",
    "rol": "Maker",
    "regels": [  # (label, waarde) in mono; leeg label = alleen waarde
        ("web", "musicbrain.nl"),
        ("editor", "editor.musicbrain.nl"),
        # ("mail", "..."),
        # ("tel", "..."),
    ],
    "qr": "https://editor.musicbrain.nl",
    "qr_bijschrift": "Try the editor",
    # De drie machines (namen: doc/marketing/brand-positioning-plan.md).
    "producten": [
        ("cortex", "Cortex", "Modular synth brain"),
        ("reflex", "Reflex", "Pedal switcher"),
        ("relay", "Relay", "Amp &amp; cab matrix"),
    ],
}

LOGO = """
<svg class="mark" viewBox="0 0 70 60" aria-label="MusicBrain">
  <g fill="none" stroke="#F5A623" stroke-width="3" stroke-linecap="round">
    <path d="M14 42 Q 12 18 33 13"/><path d="M33 13 Q 58 12 57 33"/>
    <path d="M14 42 Q 20 54 38 51"/><path d="M38 51 Q 54 48 57 33"/>
    <path d="M25 32 Q 35 24 46 33"/>
  </g>
  <g fill="#0E1116" stroke="#F5A623" stroke-width="3">
    <circle cx="14" cy="42" r="5.5"/><circle cx="33" cy="13" r="5.5"/>
    <circle cx="57" cy="33" r="5.5"/><circle cx="38" cy="51" r="5.5"/>
  </g>
  <circle cx="35.5" cy="31" r="4" fill="#F5A623"/>
</svg>"""

# Scope-trace (gate/CV-staplijn), de signatuur-divider uit de stijlgids.
SCOPE = """
<svg class="scope" viewBox="0 0 910 46" preserveAspectRatio="none" aria-hidden="true">
  <line x1="0" y1="23" x2="910" y2="23" stroke="#232b36" stroke-width="1"/>
  <path d="M0 36 H120 V10 H240 V36 H360 V10 H430 V36 H590 V18 H690 V36 H780 V10 H850 V36 H910"
        fill="none" stroke="#3ec9d8" stroke-width="2.2" opacity="0.9"/>
</svg>"""


# Lijniconen per machine, viewBox 32x20, amber lijn (cyaan = signaal, alleen de kabels).
ICOON = {
    # Cortex: patchpaneel, 2x3 jacks, kabels die patchen.
    "cortex": """
      <g fill="#0e1116" stroke="#F5A623" stroke-width="1.3">
        <circle cx="7" cy="6" r="2.2"/><circle cx="16" cy="6" r="2.2"/><circle cx="25" cy="6" r="2.2"/>
        <circle cx="7" cy="15" r="2.2"/><circle cx="16" cy="15" r="2.2"/><circle cx="25" cy="15" r="2.2"/>
      </g>
      <g fill="none" stroke="#3ec9d8" stroke-width="1.2" stroke-linecap="round">
        <path d="M7 15 Q 11 9 16 6"/><path d="M16 15 Q 21 21 25 6"/>
      </g>""",
    # Reflex: drie pedalen met voetschakelaar, één actief (amber gevuld).
    "reflex": """
      <g fill="none" stroke="#F5A623" stroke-width="1.3" stroke-linejoin="round">
        <rect x="2" y="3" width="8" height="14" rx="1"/><rect x="12" y="3" width="8" height="14" rx="1"/>
        <rect x="22" y="3" width="8" height="14" rx="1"/>
      </g>
      <circle cx="6" cy="13" r="1.7" fill="none" stroke="#F5A623" stroke-width="1.2"/>
      <circle cx="16" cy="13" r="1.7" fill="#F5A623"/>
      <circle cx="26" cy="13" r="1.7" fill="none" stroke="#F5A623" stroke-width="1.2"/>
      <circle cx="16" cy="6.5" r="0.9" fill="#3ec9d8"/>""",
    # Relay: versterkerkop op een speakerkast.
    "relay": """
      <g fill="none" stroke="#F5A623" stroke-width="1.3" stroke-linejoin="round">
        <rect x="6" y="2" width="20" height="5" rx="1"/>
        <rect x="6" y="8.5" width="20" height="10" rx="1"/>
        <circle cx="12" cy="13.5" r="3"/><circle cx="20" cy="13.5" r="3"/>
      </g>
      <g fill="#F5A623"><circle cx="10" cy="4.5" r="0.8"/><circle cx="13" cy="4.5" r="0.8"/><circle cx="16" cy="4.5" r="0.8"/></g>
      <circle cx="23" cy="4.5" r="0.9" fill="#3ec9d8"/>""",
}


def qr_svg(data: str) -> str:
    qr = segno.make(data, error="m")
    n = qr.symbol_size(border=0)[0]
    d = []
    for y, row in enumerate(qr.matrix):
        for x, v in enumerate(row):
            if v:
                d.append(f"M{x} {y}h1v1h-1z")
    return (f'<svg class="qr" viewBox="0 0 {n} {n}" shape-rendering="crispEdges">'
            f'<path d="{"".join(d)}" fill="#0e1116"/></svg>')


def html() -> str:
    regels = "\n".join(
        f'<div class="regel"><span class="lbl">{lbl}</span>{val}</div>'
        for lbl, val in KAART["regels"])
    machines = "\n".join(
        f'<div class="machine"><svg viewBox="0 0 32 20">{ICOON[k]}</svg>'
        f'<div class="mnaam">{naam}</div><div class="mwat">{wat}</div></div>'
        for k, naam, wat in KAART["producten"])
    return f"""<!DOCTYPE html>
<html lang="nl"><head><meta charset="utf-8"><title>MusicBrain visitekaartje</title>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders:wght@800&amp;display=block" rel="stylesheet">
<style>
  /* 85 x 55 mm netto, 3 mm afloop rondom; tekst 5 mm binnen de snijlijn. */
  @page {{ size: 91mm 61mm; margin: 0; }}
  :root {{
    --bg:#0e1116; --surface:#151b23; --border:#232b36; --fg:#f2f4f8;
    --muted:#8c96a5; --accent:#f5a623; --accent-strong:#b87f1f; --cyan:#3ec9d8;
    --sans:"Segoe UI","Helvetica Neue",Arial,sans-serif;
    --mono:"Cascadia Code","JetBrains Mono",Consolas,monospace;
  }}
  * {{ box-sizing:border-box; margin:0; padding:0; }}
  html,body {{ background:var(--bg); -webkit-print-color-adjust:exact; print-color-adjust:exact; }}
  .kaart {{
    width:91mm; height:61mm; position:relative; overflow:hidden;
    page-break-after:always; color:var(--fg); font-family:var(--sans);
    background:
      radial-gradient(ellipse 90% 55% at 50% -10%, rgba(245,166,35,.10), transparent 70%),
      radial-gradient(circle .18mm at .18mm .18mm, rgba(140,150,165,.16) .18mm, transparent .19mm) 0 0 / 4mm 4mm,
      var(--bg);
  }}
  .kaart:last-child {{ page-break-after:auto; }}
  .veilig {{ position:absolute; inset:8mm; }}  /* 3 mm afloop + 5 mm marge (drukkerseis) */

  /* Voorkant */
  .voor .merk {{ position:absolute; left:0; right:0; top:6.3mm; display:flex; flex-direction:column; align-items:center; }}
  .voor .mark {{ width:19mm; height:16.3mm; }}
  .voor .wordmark {{ margin-top:2.4mm; font-size:23pt; font-weight:700; letter-spacing:.01em; line-height:1; }}
  .voor .wordmark span, .achter .wordmark span {{ color:var(--accent); }}
  .voor .motto {{ margin-top:2.1mm; font-family:var(--mono); font-size:6.75pt; letter-spacing:.16em;
                  text-transform:uppercase; color:var(--muted); }}
  .scope {{ position:absolute; left:0; right:0; bottom:6.2mm; width:91mm; height:5mm; }}

  /* Achterkant */
  .achter .eyebrow {{ font-family:var(--mono); font-size:5.2pt; letter-spacing:.22em;
                      text-transform:uppercase; color:var(--accent); }}
  .achter .naam {{ margin-top:.8mm; font-family:"Big Shoulders","Big Shoulders Display",var(--sans); font-size:15.75pt;
                   font-weight:800; letter-spacing:.02em; text-transform:uppercase; line-height:.95; }}
  .achter .regels {{ margin-top:1.6mm; font-family:var(--mono); font-size:5.8pt; line-height:1.6; }}
  .achter .lbl {{ display:inline-block; width:10mm; color:var(--muted); font-size:5.1pt;
                  letter-spacing:.14em; text-transform:uppercase; }}
  .achter .qrblok {{ position:absolute; right:0; top:0; display:flex; flex-direction:column; align-items:center; }}
  .achter .qrtegel {{ background:var(--fg); padding:1mm; border-radius:.6mm; }}
  .achter .qr {{ display:block; width:12.5mm; height:12.5mm; }}
  .achter .qrtekst {{ margin-top:1mm; font-family:var(--mono); font-size:4.9pt; letter-spacing:.1em;
                      text-transform:uppercase; color:var(--muted); }}
  .achter .platform {{ position:absolute; left:0; right:0; bottom:16.7mm; font-family:var(--mono); font-size:6pt; font-weight:600;
                       letter-spacing:.14em; text-transform:uppercase; color:var(--accent); }}
  .achter .machines {{ position:absolute; left:0; right:0; bottom:0; display:grid;
                       grid-template-columns:repeat(3,1fr); gap:1.6mm; }}
  .achter .machine {{ background:var(--surface); border:.2mm solid var(--border); border-radius:.8mm;
                      padding:1.3mm 1mm 1.3mm; text-align:center; }}
  .achter .machine svg {{ display:block; width:9mm; height:5.6mm; margin:0 auto 1.1mm; }}
  .achter .mnaam {{ font-family:var(--mono); font-size:6pt; font-weight:600; letter-spacing:.16em;
                    text-transform:uppercase; color:var(--fg); }}
  .achter .mwat {{ margin-top:.5mm; font-size:5.85pt; color:var(--muted); line-height:1.15; white-space:nowrap; }}
</style></head><body>

<section class="kaart voor">
  <div class="merk">
    {LOGO}
    <div class="wordmark">Music<span>Brain</span></div>
    <div class="motto">The open brain for your analog rig</div>
  </div>
  {SCOPE}
</section>

<section class="kaart achter">
  <div class="veilig">
    <div class="eyebrow">{KAART["rol"]}</div>
    <div class="naam">{KAART["naam"]}</div>
    <div class="regels">{regels}</div>
    <div class="qrblok">
      <div class="qrtegel">{qr_svg(KAART["qr"])}</div>
      <div class="qrtekst">{KAART["qr_bijschrift"]}</div>
    </div>
    <div class="platform">One open platform &middot; three machines</div>
    <div class="machines">{machines}</div>
  </div>
</section>
</body></html>
"""


def browser() -> str:
    for p in (r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Google\Chrome\Application\chrome.exe"):
        if pathlib.Path(p).exists():
            return p
    for naam in ("msedge", "google-chrome", "chromium", "chrome"):
        if shutil.which(naam):
            return shutil.which(naam)
    sys.exit("Geen Edge/Chrome gevonden voor de PDF.")


def main() -> None:
    src = HIER / "visitekaartje.html"
    src.write_text(html(), encoding="utf-8")
    # Eigen profiel: anders geeft een draaiende Edge de opdracht door en schrijft niets.
    profiel = tempfile.mkdtemp(prefix="mb-kaart-")
    b = [browser(), f"--user-data-dir={profiel}"]
    url = src.as_uri()
    pdf_pad = HIER / "visitekaartje.pdf"
    pdf_pad.unlink(missing_ok=True)
    subprocess.run([*b, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                    f"--print-to-pdf={HIER / 'visitekaartje.pdf'}", url], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # Edge kan terugkeren voordat de PDF op schijf staat: wacht tot hij er is en stil staat.
    for _ in range(100):
        if pdf_pad.exists() and pdf_pad.stat().st_size > 0:
            grootte = pdf_pad.stat().st_size
            time.sleep(0.3)
            if pdf_pad.stat().st_size == grootte:
                break
        time.sleep(0.2)
    else:
        sys.exit("PDF niet geschreven.")
    # Voorvertoning uit de PDF zelf: netto formaat (afloop eraf), 12 px/mm.
    import fitz  # PyMuPDF
    mm = 72 / 25.4
    with fitz.open(HIER / "visitekaartje.pdf") as pdf:
        for kant, pagina in zip(("voorkant", "achterkant"), pdf):
            clip = fitz.Rect(3 * mm, 3 * mm, 88 * mm, 58 * mm)
            pagina.get_pixmap(dpi=round(12 * 25.4), clip=clip).save(HIER / f"{kant}.png")
    shutil.rmtree(profiel, ignore_errors=True)
    print("klaar:", HIER)


if __name__ == "__main__":
    main()
