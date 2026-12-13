# Local catalogue text translation — staged proposal (13/12/2026)

One existing Portuguese ViveLaVita catalogue, no additional feed or product
inventory. The current locale resolver remains authoritative. A private optional
file alongside the catalogue, `<catalogue>.translations.json`, contains only
names/descriptions in ES, EN, FR and DE, keyed by product ID and the SHA-256 of
the original name, description and brand. Portuguese is unchanged. Changed
source text invalidates its old translation; absent or invalid translations fall
back to Portuguese with the correct language annotation. The catalogue API,
search, sort, cards, product metadata and product detail use the same local
language view. No new URLs, sitemap entries, prices, brands, inventory, supplier
links or affiliate parameters. Explicit product locale URLs keep the current
canonical/noindex policy; editorial indexing changes are a separate decision.

The optional builder is not called by a web request. It reuses translations of
unchanged text, rejects numeric and brand drift, requires full coverage before
atomic publication, and never overwrites the original catalogue. It can use
locally installed Argos Translate models, with no translation API or secret.
Do not install model packages on the shared VPS or enable a scheduled task
until model provenance/licences/checksums, resource consumption, actual
Portuguese-to-ES/EN/FR/DE quality, warnings, negation, units and commercial facts
have been reviewed. The automatic structural checks are not a semantic review.
Pilot using a private staging copy of the active catalogue, without transmitting
the feed, affiliate links, customer traffic or credentials to a translation
service; evaluate direct PT→ES and PT→EN, and quality of any EN-pivot for FR/DE.
Model package downloads and dependencies need their own reviewed lock and
offline inference check. No runtime network access is required for cached reads.

CI uses synthetic translations and exercises locale resolution, the same IDs and
offers, localized search, detail, the catalogue API, malformed/stale translation
fallback and the existing sitemap/affiliate checks. Passing fixtures alone does
not certify real translation quality. Before production, run a real-model pilot,
approve representative text and verify coverage, then deploy immutable reviewed
SHA with existing release/rollback and project isolation. Keep translation data
outside GitHub and retain the original catalogue; synchronize only when a new
source snapshot is available. The final operational automation and its resource
limits are intentionally not activated in this proposal.
