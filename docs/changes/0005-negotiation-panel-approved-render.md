# 0005 — Negotiation panel corrected to the approved render

Date: December 21, 2026

Completed step: the owner reported that the negotiation panel shown in
the repository was a simple drawing, not the approved render presented
to him. The panel file was corrected so the README displays the
approved render itself: the buyer assistant in gold and the store
assistant in red facing each other, the sealed agreement in the shield
at the center, the escrow lock and the 20% guarantee seal.

- `docs/brand/negotiation-panel.svg` — now carries the approved final
  render embedded as PNG, pixel-identical to the approved source
  render. PNG is used instead of WebP because WebP embedded inside an
  SVG does not render in every browser, which can leave the panel
  blank or fall back to a placeholder.
- `README.md`, `README.pt-BR.md` — unchanged references; both already
  point to `docs/brand/negotiation-panel.svg`, so both now display
  the approved render.

Verified by extracting the embedded image from the published file and
confirming it is pixel-identical to the approved render, and by
reading the published README back from GitHub after the commit.
