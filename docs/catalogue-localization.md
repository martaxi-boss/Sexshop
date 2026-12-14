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

## Full-catalogue and runtime audit — 13 Dec 2026

The worker candidate passed CI, browser and performance checks on
0c5c9ae56c5579294878e3ed136609d2c5e4b5bc; run 49178930329 again passed
36/36 structural checks, with one French pair requiring editorial review.
VPS read-only SSH check 49170628426 at 22:10 UTC observed 7.6 GiB total RAM,
6.0 GiB available, no swap, 27 GiB free disk and load 1.00/1.00/0.96.
This is a point-in-time measurement, not permission to install or proof of
capacity under concurrent load. The candidate service stays disabled.
The publisher currently copies only the four supplier sync/health scripts;
new translation runtime, worker, approved engine manifest and rollback need
an explicit reviewed installation path. Do not enable by source merge alone.

The upstream contributor thread for direct PT→ES 1.0 documents training
sources including NeuLab-TedTalks and has no explicit package licence in
its public repository. See:
https://community.libretranslate.com/t/odd-translation-behavior-repeating-words/827?page=2
https://github.com/bruno-viva/argos
https://opus.nlpl.eu/datasets/NeuLab-TedTalks
The OPUS dataset documentation refers to TED's usage policy; this is a reason
to verify rights, not proof that the trained weights themselves are unlawful.
German 1.3 contributor provenance is documented in
https://community.libretranslate.com/t/german-model/99 ; OPUS-MT originals are
CC-BY 4.0 (https://github.com/Helsinki-NLP/OPUS-MT-train/blob/master/models/README.md).
The official Locomotive converter puts model licence and attribution into
README rather than the metadata.json field. The pinned archive audit now
inspects bounded package documentation and records its hash and relevant
licence/provenance lines. Do not infer approval from a successful model run.

The isolated full-catalogue evaluation reads one current public snapshot,
checks every product/language pair, reports aggregate errors and separate
review-required counts, and deletes its evaluation data. It runs on a
standard public-repository runner, with no paid runner, external translation
API, supplier secret, product-text log or translation artifact. No runtime
or model change in this evaluation. Added end-to-end file tests with
synthetic 300-product snapshots: replacing 150 IDs, updating prices,
removing IDs, stale input, source changes mid-batch, and corrupt/symlinked
sidecars. Invalid optional JSON cache is rebuilt from the authoritative
source, never by changing the source. Semantic and commercial release gates
remain open. No production modification.

## Full-catalogue evidence and brand protection — 14 Dec 2026

Run 49179578147 completed all 297 products and 1,188 product-language pairs in 5,501.54 s of inference. 120 pairs rejected: 105 brand-mismatch classifications, 12 text-integrity and 3 numeric-segment failures. 59 additional pairs require numeric reconstruction review; 1,009 pairs passed structural checks without such a flag. No semantic approval or production release. The remaining numeric failure repeats on PT→EN for the three affected target routes. Archive documentation confirmed CC-BY 4.0 provenance for PT→EN and EN→FR; the PT→ES and EN→DE package README audit did not establish licensing. Retain all release gates.

The CTranslate2 documentation describes target_prefix as controlling the start of output, not arbitrary brand placement (https://opennmt.net/CTranslate2/decoding.html). Keep the same installed model versions. Check brand occurrences and original spelling in each model direction, including the pivot; prefer a genuine alternative hypothesis with valid numeric sequence and correct brand. Only restore an exact ordered marker round trip. If reconstruction from literal brand spans is needed, flag the pair for review and exclude it from automatic publication. No appended or guessed brands, no reduced numeric or text guard. The worker and pilot use the same protected field path. The default PR check now uses a bounded, deterministic brand-heavy diagnostic cohort plus non-brand controls, with baseline and protected runs on the same snapshot. It is not a replacement for full certification. The workflow retains an explicit full-scope dispatch option; do not repeat the expensive full run before resolving the targeted failure. No model or deployment changes.

## Targeted brand matching audit — 14 Dec 2026

Run 49206528355 compared the same 15-product snapshot (60 pairs): the
unprotected baseline rejected nine pairs, the protected path rejected two
(EN→FR and EN→DE). 52 pairs passed without reconstruction flags; six require
review. The aggregate log does not identify which marker/fragment checks
rejected the two remaining cases, so the exact real-data cause is not yet
established. Inspection found a reproducible defect in the literal guard:
casefolded substring counting treats an occurrence within an unrelated
word as another brand (e.g. brand X in "X example"). Use Unicode word
boundaries only when ALL original occurrences are complete terms. For an
embedded occurrence in the original, preserve the previous conservative
raw matching rule rather than drop a possible product identifier. Fix the
mode from the original field for every pivot direction and keep the
numeric, spelling, marker and review gates. Synthetic regressions verify
false extra occurrences, missing brands, genuine extra terms, ambiguous
embedded source occurrences and consistent pivot matching. The bounded
brand-detail pilot compares the previous protected matching policy and the
corrected policy on the same FR/DE cohort and records only fixed rejection
stage/reason categories, never product text or identifiers. Do not claim
these two actual failures are resolved until the comparison is complete.
No deployment, model or licence change. The full-catalogue gate remains.

## Evidence-led repeated-brand recovery — 14 Dec 2026

Run 49209280376 compared the same 30 FR/DE pairs. The previous raw
matching policy rejected two, with confirmed missing occurrences, failed
marker round trips and the sixteen-span fragment limit. The complete-term
experiment rejected nine; this is a regression, not a release candidate.
Restore raw matching in every direction and in final pair validation.
Retain complete-term classification only for aggregate diagnosis. The
confirmed remaining failure is on descriptions in EN→FR and EN→DE, where
the entire field exceeds the existing recovery span budget. Do not merely
increase the whole-field limit. After that specific previous failure,
partition the original description at safe word/sentence boundaries,
never within a brand occurrence; each segment holds at most eight
occurrences and fits the real tokenizer, including its masked form.
Use the existing per-direction guard on each presplit segment, recheck
numeric sequences, brand occurrences and original source order, then
revalidate the full reassembled field. Cap source length, total spans,
segments and model token lengths. Reassembly explicitly requires review
and never auto-publishes. Synthetic regressions reproduce the prior
span-limit failure, verify repeated multiword brands and reject numeric
damage. The real FR/DE cohort executes the previous raw guard first and
records the bounded recovery only for the confirmed failure class. No
duplicate baseline inference, model change, licence approval or deployment.
A green structural test is not semantic approval. Full catalogue, remaining
text/numeric errors, model licensing and the universal Core consumer
integration remain gates before release.

## Final literal-guard regression — 14 Dec 2026

Run 49226151651 passed all 30 FR/DE structural pairs, including both repeated-brand recoveries; seven pairs still require review. The companion CI 49226151725 failed one genuine regression: a standalone X could disappear into an unrelated word containing x with the same raw count. Keep the successful raw recovery path, but require that the count of complete brand terms cannot decrease. Apply the same guard to hypotheses, spelling preservation and final pair validation. Unlike the failed term-only experiment, the raw count is still required. Also reject review-required recoveries in the strict CLI as well as incremental mode. Tests preserve the original failing assertion and cover the additional cases. Real-catalogue revalidation is required; this change does not constitute semantic or licence approval.

## Source-owned separators in literal recovery — 14 Dec 2026

Run 49272390003 rejected seven of 30 FR/DE pairs (2 FR, 5 DE). Every rejected pair recorded a failed marker round trip and loss of a complete brand term in both the plain and reconstructed description, despite preserved raw occurrence counts. Both original repeated-brand cases still recovered. The existing fragment recovery preserves whitespace but allows the model to remove punctuation next to a protected literal, e.g. a synthetic source 'Peca:Marca, medida 20 cm.' becomes 'ItemMarcasize 20 cm.' when isolated fragment outputs omit separators. A local deterministic reproduction confirmed raw count unchanged, complete-term count lost, and preservation of original punctuation restores the complete term with identical numeric sequence. This is a demonstrated failure mechanism, not proof that every rejected real record has that exact punctuation. After the specific existing raw-count/equal-number/complete-term-loss rejection, retry once with original nonword edge characters frozen. Revalidate the entire candidate under the unchanged guard; no lowering of counts, no guessed separators, and all anchored recoveries remain review-required. Synthetic tests cover punctuation on both sides, refusal of numeric damage, and the publication gate. Real-model cohort confirmation is still necessary. Fix scope-specific diagnostic code to retain underscores rather than report generic ValueError. No deployment, no change to model versions or licensing.

## Quality-first comparison — 14 Dec 2026

Run 49277826227 passed all 30 FR/DE structural pairs with 14 reconstruction-review flags (7 FR, 7 DE); 44 automated tests passed. This is not semantic approval. No originals or translated pairs were persisted by the public CI, so the exact historical 14 cannot be individually recovered. Reproduce the bounded cohort once on one current snapshot and compare only the flagged/rejected pairs. Preserve the existing successful Argos implementation and all brand/numeric checks. The evaluation-only alternative uses Meta's direct M2M100 418M model (official MIT-declared revision 55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636), converted using the documented CTranslate2 Transformers converter to CPU int8. Check complete context, exact brand/number preservation, no silent token truncation or arbitrary literal-fragment reconstruction, and all final field guards. The independent multilingual MiniLM sentence-similarity model has a declared Apache-2.0 licence (revision e8f8c211226b894fcb81acc59f3b34ba3efd5f42); compare full text in bounded chunks using symmetric coverage as a diagnostic only, never as proof of accurate negation, measurements or semantic equivalence. Both checkpoints are downloaded from their pinned official revisions; observed weight SHA256 and size are recorded. No catalog data enters download requests or online inference. Source, candidates and pending packet live only under the private disposable runner directory and are removed in the existing always-cleanup step. No public artifacts, no plaintext catalog in logs. For an explicitly authorized local review outside GitHub Actions only, an optional private review packet may be written to a mode-0700 directory by the compare command; its contents are never imported into Core-sites. All pairs remain editorial-review-required even if comparison succeeds. No automatic production authorization, model substitution, integration or deployment. Official references: https://huggingface.co/facebook/m2m100_418M ; https://opennmt.net/CTranslate2/guides/transformers ; https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 .

## Direct-model failure isolation — 14 Dec 2026

Run 49281272354 downloaded both pinned checkpoints and converted M2M100 successfully. The new current cohort had 12 flagged pairs (rather than the historical 14); all twelve direct candidates failed the aggregate quality_direct_integrity gate, before similarity could run. This does not establish whether the model itself, source tokenization, decoder filtering, or structural validation caused each failure. Stop repeating the expensive Argos baseline for this question. The default PR scope direct-diagnose uses the unchanged direct engine, pins the observed checkpoint hashes and sizes from that run, first checks neutral actual-model controls for FR/DE and aborts before catalogue inference if the basic greeting control fails. Then use the same bounded 15-product selection rule, independently diagnose both fields and distinguish input unknowns, missing prefix/EOS, no decoded hypotheses, marker restoration, numeric sequence, complete brand-term loss and other fixed rejection categories. Record a single projected snapshot digest and aggregate counts only. No raw fields or per-product IDs in logs or artifacts. The previous quality comparison remains available explicitly and now runs the cheap runtime smoke before the expensive baseline. No guard is weakened, no new model is selected, no release authorization or semantic approval. Official converter/decoding contract: https://opennmt.net/CTranslate2/guides/transformers ; https://opennmt.net/CTranslate2/python/ctranslate2.Translator.html .

## Native-reference runtime controls — 14 Dec 2026

Run 49293722032 completed model download/conversion and decoded all 24 neutral hypotheses. Five of six neutral controls passed; only the French greeting failed the fixed 'bonjour' regex. The actual greeting output was not logged, and this result does not establish a model or conversion defect. A single context-ambiguous greeting is not a sufficient language/meaning control. Retain its original literal-match status and explicitly report whether it needs language review. Compare the pinned native Transformers FP32 checkpoint (documented forced target-language BOS) with the CTranslate2 int8 checkpoint on three fixed synthetic sentences; print only these neutral fixture hypotheses, never catalogue content. Require reviewed phrase matches on the unambiguous closed-door and negation controls in both runtimes, and retain numeric/brand controls. A reversed negation, untranslated control, or missing basic hypotheses must still fail. If controls pass, the existing bounded real-data diagnosis can identify the actual field-level reasons without recomputing the Argos baseline. This is diagnostic work, not editorial or production approval; actual catalogue guards, review flags, source selection, supplier and VPS remain unchanged. The native reference uses the pinned official checkpoint locally without network or remote model code. Official documentation: https://huggingface.co/docs/transformers/v4.56.0/en/model_doc/m2m_100 ; https://opennmt.net/CTranslate2/guides/transformers .

## Sentence-trained model vs. catalogue paragraphs — 14 Dec 2026

Run 49295333851 isolated the real failure: native FP32 and optimized int8 runtimes agree on the synthetic French/German meaning and negation controls; all 416 hypotheses decoded; 30/30 title fields passed structural validation but 30/30 descriptions failed, primarily missing literal brand occurrences and altered numeric sequences. Placeholder round trips also failed. The supplier normalizer collapses HTML/whitespace to a continuous description; do not modify that production path. The current direct adapter packed complete paragraphs whenever they fit 512 input tokens, and even recombined sentences when over limit. OpenNMT's maintainer explicitly explains that M2M100 is sentence-trained and needs sentence splitting to avoid omitted text: https://forum.opennmt.net/t/m2m100-sentences-cut-off-during-translation/4865 . Therefore use sentence-first segmentation for descriptions in diagnosis and quality comparison; leave the passed title path unchanged. Preserve source text exactly under whitespace normalization, don't split within a protected brand or a decimal, conservatively retain common abbreviations, reject any single over-limit sentence, retain per-sentence and final whole-field number/brand checks, and keep the bounded input/output and placeholder guards. No fragment reconstruction or weakening of acceptance. Record aggregate context/token-bucket counts and rejected segment sizes to confirm or refute the hypothesis on the real sample. A unit regression reproduces paragraph omission and tests successful sentence-level translation plus numeric/brand rejection. A structural improvement would still require linguistic review and no deployment is authorized. The model revisions, Argos baseline, Core-sites and production remain unchanged.

## Source-conditioned lexical recovery, not post-hoc insertion — 14 Dec 2026

Run 49298244164 used the same projected snapshot SHA256 ff5173cc34b4eeed67795b34bb25a6d85793af8bacef4bcf70b38bb825bbb03e as the previous direct diagnosis. Sentence-first descriptions improved from 0/30 to 16/30, with all 30 titles and all 2724 decoder hypotheses structurally successful at their respective stages. Fourteen descriptions still fail: 12 on <=64-token segments and two on <=512-token segments. The exact guards identify missing/extra brand occurrences, lost complete brand terms, changed numeric sequence, and unsuccessful marker round trips. Splitting alone is therefore insufficient. Preserve the accepted direct and marker paths and attempt a single bounded native lexical search only after they fail on a description segment. Use the already pinned and tested FP32 checkpoint, locally, via the documented Transformers 4.56.2 force_words_ids interface (https://huggingface.co/docs/transformers/v4.56.2/en/main_classes/text_generation). Construct constraints solely from exact source brand terms and numeric literals, refuse ambiguous embedded brand matches, special/unknown tokens, non-round-tripping tokens and excess budgets. Force no guessed positions; a constraint only requests occurrence, never proves count, order, units or semantics. Retain all original literal/complete-term/numeric/whole-field guards. Bound retries to six rejected segments per field, six beams, output length and 60 seconds per native attempt; stop on time limit, invalid EOS/prefix or failed generation. Verify constrained generation on a fixed neutral sentence containing a brand, measurement and negation before any catalogue evaluation. Share the existing native reference instance; no new model, dependency or paid API. Distinguish constraint-recovered pairs and unresolved reasons; all pairs still require editorial assessment. No real catalogue content in logs, Core-sites, public artifacts or source control. No production authorization. The current assistant execution environment could not resolve the public catalogue hostname or run the actual model locally; real-model results require the isolated CI and individual linguistic review needs a private review channel. If this bounded documented recovery does not resolve the cases, do not continue speculative segmentation/model changes: inspect the actual private source/target sentences and determine whether the remaining guard failures are translation errors or an incorrect validation assumption.

## Private source/candidate review — 14 Dec 2026

Run 49301989962 confirmed the same projected snapshot ff5173cc34b4eeed67795b34bb25a6d85793af8bacef4bcf70b38bb825bbb03e. Constrained generation recovered only two further description pairs (18/30 structurally valid, 12 rejected: 6 FR, 6 DE); all 30 still lack semantic approval. Do not start another speculative model or guard change based solely on aggregate counts. No catalogue-bearing artifacts or plaintext logs were retained, and this conversation's execution container cannot resolve the public catalogue/model hosts. A local-only diagnostic entry point, scripts/translation-private-review.py, now reuses the already pinned direct/native runtimes and existing context_candidate and whole-field checks to capture the first rejected source sentence, neighboring context, raw hypotheses, exact marker restorations and fixed guard diagnostics. Shared per-field constraints remain bounded; accepted fields do not export a review trace. It refuses CI, symlinked/nonprivate directories and git working trees; checks the pinned original checkpoint; writes an exclusive mode-0600 private-review.json only under an explicitly supplied mode-0700 local directory. Only aggregate counts go to stdout. This is diagnosis, not automatic correction, approval or deployment. No catalogue is committed, no new model, no paid API or VPS changes. Use an authorized private compute environment, not this public Actions workflow: prepare the same approved pinned model and isolated dependencies using the existing pilot download-direct and convert commands, fetch the existing public catalogue into that private directory, run the review with inference isolated from the network and supply the resulting file through a private channel for actual bilingual assessment. Delete that disposable directory when the review is complete. The new review files are intentionally outside the expensive model workflow's path filter; ordinary CI tests the synthetic regressions. Do not merge this draft until actual quality and licensing gates are satisfied.

## MADLAD: candidato consolidado e bloqueio de publicação (14/12/2026)

- A execução privada 49340417546 confirmou 30/30 pares FR/DE estruturalmente válidos, 0 rejeições, 961 chamadas, 6410,28 s de inferência e pico RSS 3,61 GiB. Modelo Zoowr/madlad400-3b-mt-ct2-int8, revisão dc87a252892a42d835675f68543d574709d1d8f1, ficheiros verificados por SHA-256, licença declarada Apache-2.0. Não confundir licença declarada com aprovação do catálogo, nem estrutura com semântica.
- Revisão editorial inicial dos 30 títulos e de descrições identificou alterações de designações de modelos, tradução errada de termos e omissão de cabeçalhos. O relatório privado mantém-se como evidência; não importar conteúdo para Git, logs ou Core-sites. A revisão integral das descrições ainda não está concluída.
- `scripts/madlad-engine.py` conserva o núcleo de inferência e as guardas do candidato que passou. O novo `scripts/madlad-cache.py prepare` guarda pares estruturais numa cache privada separada (.madlad-candidates.json), com hash exato do original, identidade do motor, checkpoints por par e heartbeat agregado. Reutiliza entradas válidas, ignora alterações só de preço/stock e permite importar o relatório privado existente sem repetir inferência. O relatório continua a requerer revisão semântica. Não há rede durante inferência.
- `promote` é uma ação distinta, não automática: exige manifesto privado com autorização explícita, revisão de nome e descrição, hash do texto final e do original, termos de modelo protegidos e cobertura total de todos os pares atuais. Permite correções editoriais sem voltar a executar o modelo. A aplicação só aceita modo madlad-approved-v1 e production_authorized=true. Não gerar manifesto de aprovação automaticamente. A cache candidata nunca é servida.
- O modelo é carregado apenas se faltar conteúdo. O processo termina/liberta RAM; a aplicação Next.js lê apenas JSON. Os limites propostos 4/5 GiB e CPU de duas threads são candidatos para verificação de capacidade, não validação da VPS. A unidade permanece desativada e exige uma autorização local de capacidade inexistente nesta alteração. Não instalar, publicar, solicitar serviços pagos ou alterar Core-sites antes de aprovação linguística, cobertura integral, compatibilidade e capacidade.
- Pilotos históricos Argos/M2M100 ficam disponíveis apenas por ação manual explícita; não são a via de produção nem são repetidos automaticamente nos PR. Testes sintéticos permanecem na CI principal.
