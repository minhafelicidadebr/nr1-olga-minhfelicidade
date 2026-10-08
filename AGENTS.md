# Architecture Rules

- Keep the TanStack Router plugin pinned to the version required by the installed TanStack Start release, because mixed router internals can break the server publication bundle.
- Keep public-page pricing simulations separate from billing, deriving base prices and limits from the canonical plan catalog; this prevents marketing proposals from changing entitlements or charges.
- Keep homepage evidence and decision sections in a focused landing module, using the existing design system and plan catalog; this avoids duplicating commercial rules and keeps editorial changes isolated.
- Keep dashboard guidance in a reusable module and open the existing assistant through a scoped browser event; prepare questions without automatic AI calls to preserve user control and cost efficiency.