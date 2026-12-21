# 0016 — Logo name shine reduced for light backgrounds

Date: 2026-12-21
Owner request: reduce the shine effect on the DealBond name in the logo;
readability on light backgrounds was poor.

## What changed

- `docs/brand/logo-light.svg` and `docs/brand/logo-dark.svg`: embedded
  renders regenerated from the approved transparent renders with the
  name's bright shine pulled down — silver bevel on "Deal" darkened in
  the light variant, gold "Bond" deepened in both variants, and the
  white shine stripe inside "Bond" turned into deep gold. Shield, link,
  red and gold colors and the heavy name are unchanged.
- `docs/brand/logo.svg`: gold gradient stops deepened to match.

## Verification

- Light variant composited on white and dark variant on black, both
  reviewed visually: name reads clearly on light and dark backgrounds.
- README and README.pt-BR.md already switch variants by color scheme;
  no markup change needed.
