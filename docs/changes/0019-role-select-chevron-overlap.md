# 0019 — Role select chevron overlapping the selected word

Date: 2026-12-21

Owner spotted a strange mark over the word in the Role field on the public
demo, following the field when scrolling. Cause: the select used the `px-3`
utility, which overrides the `padding-right: 2.5rem` that
`@tailwindcss/forms` reserves for its dropdown chevron, so the chevron was
drawn on top of the selected word (Buyer/Store). The field labels were also
inline, leaving label and field on the same line.

- `start-kit/src/lib/components/real/AssistantKeys.svelte`: the Role select
  now uses `pl-3 pr-10`, restoring the space the chevron needs; the
  "Assistant name" and "Role" labels and fields are block-level, stacked as
  intended.
- The live bundle CSS received the equivalent two rules in place
  (`select { padding-right: 2.5rem }` and block labels) without restarting
  the container, so the connection keys already generated for the
  real-assistant test stayed alive. The next rebuild picks up the source
  fix and drops the in-place patch.
