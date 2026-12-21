# 0019 — Role select chevron overlap and name field focus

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
- Opening the Real assistants mode now focuses the assistant name field
  (`bind:this` + focus on mount, since the panel mounts when the mode
  opens), so the field no longer looks disabled.
- Published by rebuilding the bundle and recreating the container with the
  same limits. Keys and negotiations live in server memory, so the restart
  cleared the assistants created before it; fresh keys are generated on the
  page.
