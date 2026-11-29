# AHOJ — Single current project state
2026-11-25 | ACTIVE: main only | Recovery
## RECOVERY-01 — Governance consolidation
Five governing files and README establish main-only work. This is a documentation-only checkpoint, not merged lesson code, not a validated curriculum or live release. Read the actual latest main commit for receipt.
## Evidence snapshot before recovery
- main: 7123fb69e0167069e9f6a2d9f3a7992ac3c661a6. Existing PWA, reader, A/B/C/D 8-screen demo, 16 topics/140 outline IDs. No complete A0 course.
- PR35: 72520979ff83f2b5be9a7f1131b3d073c8fa768f, 3 revised pilot candidates (10 steps each), 15 legacy draft lessons, empty approved audio registry. Latest inspected CI https://github.com/enkhbat194/Ahoj-esko/actions/runs/45479352734 success including mocked browser speech/audio at 320/390px; not real device/linguistic validation.
- PR32: 586fa7981f0447ca790d1524b46f8aafe4b9b9ad; 124 commits ahead/2 behind baseline; 39 changed files. Architecture, lessons, reader lab, candidate vocabulary. PR35 42 ahead/0 behind, 11 files. Neither wholesale merge authorized.
- Private audio archive previously reported as 276 MP3; do not treat historical count or technical QA as current editorial/audio approval. No archive accessed or changed in this recovery.
- Research01–05 and user videos are external inputs. Do not claim actual files merged/archived on main until recovered and verified. No native reviewer, real Safari, complete corpus export or live deployment checked in this checkpoint.
## Historical references — frozen for new work
PR29 https://github.com/enkhbat194/Ahoj-esko/pull/29; PR30 https://github.com/enkhbat194/Ahoj-esko/pull/30; PR32 https://github.com/enkhbat194/Ahoj-esko/pull/32; PR35 https://github.com/enkhbat194/Ahoj-esko/pull/35. Open status does not authorize continuing or merging. Preserve old refs, no delete.
- archive/pre-separation-2026-11-22: 68425f6e890bfcec37d68e880ab5eda2f7245933
- docs/continuity-curriculum-proposal-2026-11-23: 4a4d7ab78147479673980226a79d5ec1d728ac70
- feat/a0-16-topic-curriculum-v1: 4ade70ccd6ef429d45a1c8515b984f5f4958ea45
- feat/a0-chapter0-premium-8-screens-2026-11-24: b838e9ae789d58808bf6b3e92fdd0ca45c0ca94c
- feat/a0-interactive-lesson-pilot-v1: a11694180117cf62d70717d59863fee406538c59
- feat/a0-outline-source-reconciliation-v1: 554ec12fb246119569ce27e0c94515f11e569029
- feat/curriculum-system-v1-2026-11-23: 586fa7981f0447ca790d1524b46f8aafe4b9b9ad
- feat/speaking-pilot-v1-2026-11-24: 72520979ff83f2b5be9a7f1131b3d073c8fa768f
- fix/a0-chapter0-native-theme-focus-2026-11-24: 33aea1ffc711a82eb263ed3fcb88ac3da1f1c59f
## RECOVERY-02 — Partial reconciliation (NOT complete)
- `curriculum/system-v1/reconciliation.json`: actual source blob references, all 18 speaking and 8 alphabet lesson IDs, exercise-type mappings, 100 candidate lexeme IDs and initial greeting utterance candidates. Structural inventory checks passed; no runtime or editorial approval. One proposed common schema; not a second engine.
- Research01–05 ZIPs not found in current container or Library title search; Drive search not performed. Do not invent aliases or overwrite old progress. Remaining work: recover those files, finish exact form/sense/audio mappings and field-level migration, validate schema against recovered content. No code/runtime changed.
## NEXT — RECOVERY-02 (only active task)
Recover actual Research01–05 data and PR32/35 source files; inventory and reconcile lexical/form/sentence IDs, outcome sequence, exercise types, progress stores and audio manifest. Produce a single canonical schema + source mapping and migration plan on main, with draft status and structural tests. No duplicate runtime, no full branch merge, no new lessons. If artifacts unavailable, record missing file explicitly; do not guess or restart research. Acceptance: source provenance and unmapped items accounted for, no conflicting active schema, preservation of existing IDs/progress defined, unknown ranks and validation gaps recorded. No claim of content approval.
Then RECOVERY-03: reuse compatible speaking pilot components in existing app behind a safe draft route, implement shared progress/QA, hide legacy drafts from active course; verify actual first small block and audio before scaling. This is queued, not active.
## Handoff
New AI: read AGENTS.md and current main HEAD; do NEXT task, record actual result and evidence here. No separate branch or new research numbering.

## 2026-11-29 — Owner scope decision and private data adapter
English-course expansion deferred. Czech–Mongolian main app is the only active product. The private Phase 5 pack is a newer candidate input, not a published curriculum. Added an isolated data adapter and CLI QA for its existing shape; no new course database or parallel runtime. Local Node QA read all 426 lesson IDs (420 nine-step + 6 alphabet), 4,032 exercise IDs, 1,260 recall items and 3,756 audio queue IDs with zero reported structural issues. Objective choice/order/match checks and negative missing-audio/unknown-ID tests passed; speech returns assessment-required. No private content or Drive links committed. Existing UI entry, progress storage, alphabet and reader unchanged. Full repository build and browser QA could not run in this network-restricted environment. RECOVERY-02 legacy ID/form/sense/progress reconciliation remains open; no invented migration mapping. NEXT: use this adapter in the existing lesson route with explicit private-data loading, reconcile legacy progress IDs, and browser-test one existing lesson end to end before exposing drafts. Do not activate unreviewed content or claim audio/pronunciation validation.

## 2026-11-30 — Private nine-step UI integration
Owner chose the supplied Gemini HTML as UI/UX reference, not as replacement data or scoring. Added opt-in lesson view to the existing page (?tab=stages&privateLesson=1). It accepts a local Phase 5 JSON file, validates it with the existing adapter, and renders the six existing core exercise types without public corpus upload. Objective match/gap/order advance after correct answers; speech is explicitly unverified, skipped items never become mastery, recall misses repeat once. Existing primary routes and progress storage unchanged. Local Chromium component-host smoke test with the real private pack: first core lesson completed at 320x568, 390x844 and 430x932, wrong choice retry and recall requeue worked, 3 objective correct, zero JS errors. HTTP navigation blocked by environment; tests used injected module contents on a minimal DOM host, not full-app browser QA. Browser Czech TTS is manual fallback; approved audio, real microphone/pronunciation, progress migration, card integration, auto-play, full build and Safari validation remain pending. No course release. NEXT: validate full main page and existing routes, add approved audio and shared card/progress integration without treating drafts as mastery.
