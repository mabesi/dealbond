# 0018 — Shield favicon and Open Graph image on the demo

Date: 2026-12-21

The public demo still served the Start Kit template favicon (skull) and had
no meta description or Open Graph tags, so shared links showed no DealBond
identity. Owner approved publishing the prepared set on 2026-12-21.

- `start-kit/src/app.html`: meta description, Open Graph and Twitter card
  tags (OG image 1200x630 with the approved negotiation panel), favicon and
  touch icon links.
- Favicon set (16/32/48, ico, 180/192/512) from the approved red/gold shield
  and the OG image are embedded as base64 in
  `start-kit/src/lib/server/brand-assets.ts` and served by matching
  `+server.ts` routes, keeping the repository text-only for the GitHub
  connector and surviving rebuilds.
- Removed the template `start-kit/static/favicon.png`.
