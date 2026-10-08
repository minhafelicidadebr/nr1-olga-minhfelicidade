# Architecture Rules

- Keep the TanStack Router plugin pinned to the version required by the installed TanStack Start release, because mixed router internals can break the server publication bundle.
- Keep service-page pricing simulations separate from billing, deriving base prices and limits from the canonical plan catalog; this prevents marketing proposals from changing entitlements or charges.