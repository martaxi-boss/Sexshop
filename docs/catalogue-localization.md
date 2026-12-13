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

## Universal language routing

Consume the immutable Core-sites JavaScript adapter at d4c86fda565360ae6592b4b7f4fb5716b4700d4f,
Git blob 5db2eef6dcf4bc0c5f2f4d826cccbf86a6943211. The source is copied byte
for byte into the application and mirrored to the overlay, so the build and
runtime need no cross-repository network access. The CI verifies the blob
hash and the local consumer configuration. Preserve the existing strict route
checks, internal language header trust, SEO canonical/indexability policy,
paths and independent category. The local translation overlay is separate
from the universal country/language resolver. No runtime database or network
lookup is added by adopting the adapter.

## Bounded local-model evaluation

The separate draft-PR pilot downloads model versions listed by the official
Argos package index, records archive hashes and checks archive identity and
limits. It uses a disposable CPU runner and a bounded sample of the already
public catalogue (one longest description per category); it does not fetch the
private supplier feed or open merchant links. Inference and model installation
are inside a separate network namespace. The pilot prints only provenance,
coverage, runtime and memory measurements and deletes its local inputs. This
is not an approved production installation: individual model licence terms,
repeatable dependency/model hashes, real text review, VPS resource budget,
complete coverage and a safe synchronization workflow remain release gates.

## Pilot failure diagnosis and scoped fix

Run 49170946109 installed all four pinned archives but stopped with
`local_model_direction_missing`. Argos v1.11.0 settings.py marks NONE as
unsupported; PackageTranslation raises NotImplementedError and the language
loader silently skips the models. The builder now uses that exact release's
apply_packaged_translation, package tokenizer, explicit bounded sentence/word
segments and deterministic direct/English-pivot model routes. No remote
sentence boundary model, monkey patch, library upgrade or model change.
The archive hashes and byte counts observed in that isolated run are pinned
for subsequent evaluation (not proof of upstream authenticity or licensing).
The next pilot reports aggregate rejection categories without revealing text.
Structural, editorial, license and resource gates remain unchanged.

## Numeric integrity recovery

Run 49171384313 translated the nine-product sample in all four languages;
32 of 36 pairs passed and four were rejected for number mismatches. Keep
all model versions/hashes and final validation. At every direct or pivot
translation segment, require the ordered numeric sequence to match the
source. First accept the top valid hypothesis, then consider alternatives
from the same model. If needed, use reversible per-segment numeric markers,
accepting only the exact marker identities in original order, with no added
numbers or leftover markers. Reject unresolved cases rather than guess or
relax the release gate. The pilot records aggregate recovery counts.
This is structural protection, not proof of correct units, warnings,
negation, phrasing or semantic associations; human review remains required.

## Remaining French numeric rejection

Run 49174442592 passed 35/36 product-language pairs; three prior failures
were recovered by alternate model hypotheses. The remaining French case
was rejected by per-segment numeric integrity. Add bounded clause recovery
and, only after the existing model/marker paths fail, reconstruct from exact
source numeric tokens and recognized technical units, translating surrounding
prose separately. No guessed values, no relaxation of the ordered numeric
check, no missing or invented numbers. Record any such reconstruction as
requiring semantic review; a green pilot is not authorization to publish.
Regression tests also verify that price/link updates reuse translations,
new products receive translations, and removed products disappear from the
overlay. Production source, VPS and the existing iOS validation are unchanged.

## Operational audit and incremental worker candidate

The production timer currently refreshes the Portuguese feed daily at 08:40
Europe/Madrid. The published release does not install a translation worker.
Run 49176065430 passed 36/36 structural checks on nine sampled products, but
one French pair needed literal-anchored recovery and was explicitly marked
for semantic review. A full catalogue and resource assessment remain open.
The candidate worker watches the source file with a separate retry timer,
reuses valid unchanged pairs, prunes removed/changed source IDs, caps work
per batch, rotates failed keys fairly, uses one writer lock and atomic sidecar
replacement. An unreviewed literal-anchored pair remains absent, so the
application continues to render the original Portuguese for that pair.
A changed catalogue snapshot is re-evaluated, and the renderer always checks
per-product source hashes. A price-only refresh need not rerun inference.
The source file and the existing supplier service are untouched. Candidate
units and memory/CPU caps require validation against actual VPS capacity and
approved local runtime and model provenance. They are NOT installed or enabled.

Model licensing evidence: upstream maintainer statement 2026-11-21 at
https://community.libretranslate.com/t/model-licenses-for-argos-translate/2442
identifies pt_en 1.9 and en_fr 1.9 as OPUS-MT CC-BY 4.0, while pt_es 1.0 and
en_de 1.3 are community contributed. The latter still need specific licence
and provenance confirmation. The German port thread gives OPUS-MT provenance
but does not by itself resolve all package obligations. No automatic production
approval is inferred from the Argos source-code licence. Review attribution and
third-party obligations before deployment. No installation or paid service.
