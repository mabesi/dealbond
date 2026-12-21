# 0017 — GitHub link on the public demo

Date: 2026-12-21
Owner request: add a link to the project on GitHub, with the GitHub
icon, on the public demo page at dealbond.mabesi.com.br.

## What changed

- `start-kit/src/routes/+page.svelte`: header now shows a
  "View on GitHub" pill link with the GitHub mark, pointing to
  https://github.com/mabesi/dealbond, next to the tagline and above
  the tabs. Tabs, flow and copy are unchanged.
- `start-kit/static/dealbond-logo.svg`: brought in line with the
  reduced-shine logo already served on the demo (step 0016 had only
  updated `docs/brand/` and the deployed bundle), so a rebuild does
  not bring the old shine back.

## Verification

- Rebuilt bundle deployed to the VPS with the same container limits
  (user 1000:1000, 512 MB, 1 CPU, bind 127.0.0.1:3030, read-only
  volume, relayer key still empty).
- Page checked from outside over IPv4 and IPv6: HTTPS 200, GitHub
  link and icon present, tabs intact.
