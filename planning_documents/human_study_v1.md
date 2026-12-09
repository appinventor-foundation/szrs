# Human study of zoom quality: protocol (v1)

Status: written 2026-12-06 and revised the same day after the user's review, before any item, page or run exists. The design decisions in section 3 are the user's. Everything marked **(proposed)** is mine and waits for the user; everything marked **(to verify)** was not checked against code. Where this document and the code disagree, the code is right.

Related: `prompt_evaluation_and_improvements_v3.md` (the phase 1 plan; its section 7, step 8 names this study) and `prompt_evaluation_and_improvements_v2.md` sections 7.4 and 9.7 (the original design, which this one cuts down) and its failure catalogue F1 to F14 (section 9). Neither is edited.

## 1. Purpose

**One question: are the zooms any good at all?** Every measure so far (validity, value leaks, concept count in range, anchors that resolve, D24a) was taken without a human, so none of them says whether a zoom is a _good_ abstraction of its program. The phase 1 plan says phase 2 (the hierarchy) should not start before a human study has shown what a good Concept level looks like. This is the smallest study that can say that. It guides the design; it is not meant for publication.

It answers:

1. What share of zooms do experienced block-language users judge acceptable, by size tier?
2. Is the number of concepts at the Concept level right, too few or too many, and does that change with program size? This is the main input to phase 2, where each level's compression is the central design choice.
3. What goes wrong, in reviewers' own words, coded into the failure catalogue afterwards.
4. Do reviewers notice wrong colours without being asked?

It does not answer: which prompt or model is better (one candidate per item, no comparison); whether novices find zooms easier to read (the reviewers are experts); anything about App Inventor blocks or whole-project scale (section 13).

**A second round** with real App Inventor programs, or excerpts of them, is planned after phase 2, once the plugin's toolbox understands App Inventor blocks (event handlers and the rest). This protocol is written so that only the corpus changes for that round.

## 2. Terms

- **Detail, Semantic, Concept:** the three levels. Detail is the program as written; Semantic is a smaller set of zoom blocks, each standing for several Detail blocks; Concept is the most abstract level, a few named groups (concepts) of the program's behaviour.
- **Item:** one program and one stored zoom of it (both levels), shown to a reviewer.
- **Review:** one reviewer's answers on one item.
- **Reviewer list:** the fixed, ordered list of items assigned to one reviewer before the study starts.
- **Tier:** program size by Detail block count, as in `apps/evals/baseline/corpus/index.ts`: S under 20, M 20 to 59, L 60 to 199, XL 200 or more.
- **Anchor:** the Detail block a zoom block takes its colour from (the first block in the plan's `covers` for it).
- **D24a:** the automatic check that flags anchors that are plausibly wrong (`apps/evals/baseline/anchor-check.ts`). It is a candidate generator, not a measure: some flags are false positives.
- **Control:** an item whose quality we know in advance, mixed in unlabelled, reported separately (section 6).
- **Seen and fresh programs:** seen programs are the ones in today's corpus, which the prompts `v1` to `v3` were tuned against; fresh programs are written for this study and have never been zoomed.
- **Krippendorff's alpha:** an agreement measure between reviewers that handles ordinal ratings and missing reviews; 1 is perfect agreement, 0 is what chance gives.
- **Cohen's kappa:** agreement between two coders on categories, corrected for chance; 1 is perfect, 0 is chance.
- **Wilson interval:** a confidence interval for a proportion that behaves well at small samples.

## 3. Decisions (the user's, 2026-12-06)

| Decision               | Choice                                                                                                                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose                | Guide the design of phase 2; not for publication.                                                                                                                                                        |
| Question               | Absolute quality: one candidate per item, no A/B comparison.                                                                                                                                             |
| Reviewers              | Experienced users of block languages; the user can recruit 12 to 15.                                                                                                                                     |
| Sessions               | Reviewers can save progress and continue later.                                                                                                                                                          |
| Colour                 | No question about colour. Reviewers get a free-text "anything wrong" box only; colour mentions are counted afterwards.                                                                                   |
| XL                     | Kept: XL programs are the most abstracted and the most generalisable. Three XL programs: the corpus's `tic-tac-toe` and two fresh ones I write. The bias of LLM-written programs is accepted and stated. |
| Programs               | Standard Blockly only, up to about 400 blocks. No App Inventor excerpts in this round.                                                                                                                   |
| Concept-count question | Included on every item.                                                                                                                                                                                  |
| Controls               | All three kinds: a known-bad zoom, a reference zoom, seeded wrong-colour items. I write or choose them from the eval data; the user reviews them.                                                        |
| Models                 | `v3` on the two demo models, `deepseek-v4.1-flash-1017` (DeepInfra) and `gemini-3.5-flash-lite` (Google AI Studio), plus `claude-haiku-5.5` (Anthropic).                                                 |
| Invalid outputs        | When the assigned model's zoom is invalid or does not load, another model's output is shown instead, and the swap is reported.                                                                           |
| Rendering              | Pictures from `pnpm baseline:screenshots`; the plugin is not changed for the study.                                                                                                                      |
| Consent and experience | Consent is one short paragraph; experience is one quick question at most.                                                                                                                                |
| Section 9              | The guides for reading the results are accepted as written.                                                                                                                                              |
| Second coder           | The user codes a random 25% of the free text, with a tool I prepare (section 8.1).                                                                                                                       |

Why `claude-haiku-5.5`: the user asked for the model with the best overall scores. In the `v3` run (`apps/evals/results/2026-11-08-v3-baseline.json`) six models tie at 20 of 20 valid, and the top one by first-attempt validity, `deepseek-v4.1-flash-1017`, is already a demo model. `claude-haiku-5.5` is valid on the first attempt in 39 of 40 runs over the `v2` rerun and the `v3` run, has the lowest D24a flag rate among the fast models (5.0% of checked anchors), costs about $0.003 and 20 seconds a run, and adds a third vendor.

## 4. Items

### 4.1 Programs

40 programs, stratified by tier:

| Tier      | Main set | Seen (existing corpus) | Fresh (to write) | Time per item (estimate) | Measured in the pilot (2026-12-09) |
| --------- | -------- | ---------------------- | ---------------- | ------------------------ | ---------------------------------- |
| S         | 14       | 8                      | 6                | 3 min                    | 2.1 min (4 items)                  |
| M         | 14       | 7                      | 7                | 3.5 min                  | 4.3 min (7 items)                  |
| L         | 9        | 4                      | 5                | 5 min                    | 5.5 min (3 items)                  |
| XL        | 3        | 1 (`tic-tac-toe`)      | 2                | 10 to 15 min             | 7.3 min (1 item)                   |
| **Total** | **40**   | **20**                 | **20**           | about 4.3 min on average | about 4.1 min on average           |

- **Seen programs are reported separately from fresh ones.** The prompts were changed in response to failures on the seen programs, so they may flatter the zooms. If seen and fresh differ, the fresh number is the honest one. One of the three XL programs is seen, so the XL cell is partly tuned.
- **What fresh programs look like.** Realistic in shape for their tier: state kept in variables, loops and conditionals, procedures with arguments and returns, several stacks that do different jobs, and in L and XL several concerns in one program (input, rules, output, bookkeeping). Built only from the blocks the corpus already uses (`apps/evals/baseline/corpus/blocks.ts`), with names a person would choose. The two fresh XL programs have 200 to 400 blocks. Each program gets a provisional `expectedConcepts` range like the existing ones, so the concept-count answers can be set against it.
- **Who writes them:** I write all 20; the user reviews them before any zoom is generated. Like every corpus program, they contain no personal data.

### 4.2 Zoom outputs

- **Generate all three models on all 40 programs** (120 runs) with `apps/evals`' runner, one sample each, `v3`. Showing one model per program would need only 40 runs, but the other 80 cost about $0.30 more and give `v3`'s first validity measurement on fresh programs.
- **Assign one model per program,** balanced so each model gets about 13 programs and one of the three XL programs, spread evenly over tiers and over seen and fresh. Both reviewers of a program see the same output, so their agreement is measurable. The cost is that model and program are confounded and each model has about 13 items: per-model results are described, not compared (section 8).
- **Invalid or unloadable zooms are swapped.** A user whose zoom fails sees the Detail level again, so there is nothing to rate. If the assigned model's output for a program is invalid or does not load in Blockly, the program takes another model's output (the next model in a fixed order: `deepseek-v4.1-flash-1017`, `gemini-3.5-flash-lite`, `claude-haiku-5.5`), and every swap is reported. Validity on the 120 runs is reported from the run itself.
- **No editing of outputs.** What reviewers see is exactly what the plugin draws from the stored response, colours included (section 12).

## 5. What a reviewer does

### 5.1 The reviewer list and saving progress

Each reviewer gets a **fixed list** of items, made before the study and sized by estimated minutes, not by item count, so a reviewer with the XL item gets fewer other items. There is **no time cut-off**: answers are saved as each item is submitted, the reviewer can stop at any point and continue later from the next unanswered item, and the aim is that every reviewer finishes their list. The target length of a list is in section 7.

**Order.** Items that must be reviewed are placed early, so a reviewer who stops for good has still done them: the reviewer's control and their XL item (if they have one) are both in the first half of the list, at randomised positions there. Everything else is in a random order per reviewer. A list left unfinished for a week is reassigned: its unanswered items go to other reviewers (decided by the user, 2026-12-06).

### 5.2 The session

| Step         | Time (estimate)        | Content                                                                                                                                                                                                                                                                        |
| ------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Consent      | 30 s                   | Section 10. First visit only.                                                                                                                                                                                                                                                  |
| Experience   | 10 s                   | One optional question: "How long have you used block languages? Less than a year / 1 to 3 years / more than 3 years." First visit only.                                                                                                                                        |
| Instructions | 2 min                  | Section 5.3. Shown on the first visit, and available from every page afterwards.                                                                                                                                                                                               |
| Warm-up      | 3 min (pilot: about 9) | One S item with the questions, not scored, the same for every reviewer, so the scale and the page are familiar before scoring starts. First visit only. It is `bus-fare`, a program written for it and none of the 40, so no reviewer sees a program twice (added 2026-12-07). |
| Items        | the rest               | The reviewer list (section 5.1), with progress shown ("item 4 of 9").                                                                                                                                                                                                          |
| Close        | 1 min                  | Optional comment on the study itself, after the last item.                                                                                                                                                                                                                     |

Time per item is recorded, so the pilot can correct the estimates in section 4.1.

### 5.3 Instructions (draft)

> Semantic zoom shows a block program at higher levels of abstraction, written by an AI. The **Detail** level is the program itself. The **Semantic** level replaces groups of blocks with fewer blocks that say what they do. The **Concept** level groups the whole program into a few named parts.
>
> For each program, look at the Detail level first, then at the Semantic and Concept levels. You can switch between levels as often as you like, and zoom into the pictures. Then answer the questions. There are no right answers: we want your judgement as someone who reads and writes block programs. If something looks wrong, odd or confusing, please say so in the comment box, however small.
>
> Your answers are saved after each program. You can stop at any time and continue later where you left off.

The instructions do not mention colour, the models, the prompt, controls, or what we expect.

### 5.4 What a reviewer sees

Three pictures per item: the Detail program, the Semantic level and the Concept level, drawn by `pnpm baseline:screenshots` (section 12), with a switch between them (Detail, Semantic, Concept) and zoom and pan for large pictures. No model name, prompt id, attempt count or timing. The pictures are static: no tooltips and no editing, unlike the plugin.

### 5.5 Questions (exact wording)

Each rating is on a 5-point scale with labelled ends: 1 Strongly disagree, 2 Disagree, 3 Neither, 4 Agree, 5 Strongly agree.

For the **Semantic** level:

1. **Faithful.** "Everything the Semantic level says is true of the program."
2. **Complete.** "Nothing important the program does is missing from the Semantic level."

For the **Concept** level:

3. **Faithful.** "Everything the Concept level says is true of the program."
4. **Complete.** "Nothing important the program does is missing from the Concept level."
5. **Concept count.** "The Concept level splits this program into: too few groups / about the right number of groups / too many groups."
6. _(optional)_ "What would you group differently?"

For the **zoom as a whole**:

7. **Useful.** "This zoom would help someone understand this program faster than reading the Detail level."
8. _(optional)_ "Anything look wrong, odd or confusing? Anything else?"

Faithful (nothing false) and complete (nothing missing) are separate because they fail separately: a vague zoom is faithful and incomplete, a confident one can be complete and wrong. "Useful" is the primary outcome (section 8). The free-text boxes have no tag list, so nothing suggests colour or any other kind of fault.

## 6. Controls

Each reviewer gets **one control**, placed in the first half of their list (section 5.1). Across reviewers about half the controls are seeded wrong-colour items and a quarter each are the known-bad and the reference, so with 12 to 15 reviewers there are about 6 to 8 seeded reviews and 3 or 4 of each of the others. Controls are never in the main estimate. All of them are prepared by me and reviewed by the user before the pilot.

| Control                  | What it is                                                                                                                                                                                                                                  | What it tells us                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Known-bad                | A real valid zoom of an S or M program by `gemma-4-26b-a4b-it` from the `v3` run, chosen because it is poor on the stored measures (that model's valid zooms have 45% of anchors flagged by D24a and few exposed values) and on inspection. | The low end of the scale. If reviewers rate it 4 or 5, the scale or the reviewers are not discriminating, and the main estimate means little.    |
| Reference                | A zoom of one S or M program written by me as a stored response (plan, Semantic, Concept, bindings), as good as I can make it, reviewed by the user, and drawn by the same tool.                                                            | The high end of the scale. The main items can be read against it.                                                                                |
| Seeded wrong colour (×3) | Three real valid zooms, from any model, with at least one zoom block anchored on the wrong Detail block, so that its colour suggests the wrong kind of block. Chosen from D24a-flagged anchors that I confirm are wrong by looking at them. | The rate at which reviewers mention colour unprompted when it is known to be wrong. This is the denominator for reading their silence elsewhere. |

**Chosen 2026-12-06 (for the user's review).** Defined in `apps/evals/study/controls.ts`, assembled by `pnpm study:controls` into `apps/evals/results/2026-12-06-study-controls.json` and drawn in `2026-12-06-study-controls-pictures.json`:

- **Known-bad:** `calculator` by `gemma-4-26b-a4b-it`. Its Semantic level drops the calculate procedure (operator dispatch and divide-by-zero guard), its prints are drawn procedure purple, and its Concept level is "arithmetic engine" and "run calculation examples"; D24a flags 3 of 3 anchors.
- **Seeded wrong colour:** `shopping-receipt` by `qwen3-coder-next` (faithful labels; three blocks take their neighbour's colour and three are grey; D24a flags none of it), `fizzbuzz` by `qwen3-coder-next` (three parallel branches, one drawn print teal instead of logic blue), and `bank-account` by `gemma-4-26b-a4b-it` (deposit and withdraw procedures drawn variable pink; the zoom also drops both guards). Chosen after drawing 78 candidate runs (`2026-12-06-study-control-candidates*.json`) and opening 16 of their pictures; a heuristic comparing what a label says (print, if, set, loop) with its anchor's colour family found most candidates defensible.
- **Reference:** `parking-fee`, written by hand in `v3`'s output format (`apps/evals/study/reference/parking-fee.json`) and scored by the same code as a model's answer: valid with no warnings or repairs, 11 editable values (the 3-hour boundary is one value bound to both Detail blocks that hold it), 6 of 6 Semantic anchors resolved and none flagged by D24a, two concepts (in its range). Its second concept is drawn variable pink, because a concept takes the colour of the first block of its first stack (the known limit of the colour work); the reference cannot choose that colour, so it is left as the system draws it.

The seeded items are real outputs, not edited ones. The main set will also contain wrong colours wherever the models made them, and those count in the main estimate like anything else. With 6 to 8 seeded reviews, the detection rate is a rough indication (one reviewer more or less moves it by 12 to 17 points), not a measurement.

## 7. Reviews per item, list length and precision

**Two reviews per main item:** 40 items × 2 = 80 main reviews.

**From the pilot (2026-12-09; section 11).** With the measured times per tier (section 4.1), the 80 main reviews take about 325 minutes in all; each reviewer adds one control (about 4 minutes) and the first visit (consent, the experience question and the practice program, about 10 minutes: the practice program took about 9 minutes, not the 3 estimated, as it is where the instructions are read and the page learned). The two pilot reviewers' whole sessions took 42.7 and 40.7 minutes on 12-reviewer lists.

| Reviewers who finish | Main items each | Session, with the first visit |
| -------------------- | --------------- | ----------------------------- |
| 15                   | about 5.3       | about 36 minutes              |
| 12                   | about 6.7       | about 42 minutes              |
| 10                   | about 8         | about 47 minutes              |
| 8                    | about 10        | about 55 minutes              |

The pilot timed 17 items from two reviewers, with one XL item, so these are better estimates, not measurements of the study. The first estimates (before the pilot) were about 30 minutes for 15 reviewers and 38 for 12. Lists are made for the number of reviewers actually recruited. With resuming, a session is a total, not a sitting.

**Why two reviews and not three.** The precision of the main result, the share of acceptable items, depends mostly on the number of items, not the number of reviewers per item: with 40 items its 95% interval is about ±15 percentage points around 50% (narrower further from 50%), with two reviews or with three. That is enough to tell "mostly good" from "mostly not", which is what phase 2 needs. What a second reviewer instead of a third costs: each item's own rating is noisier, so some items are misclassified either way, which widens the interval somewhat; there is no majority to break a disagreement; and agreement rests on 80 pairs. Three reviews per item at the same item count would need about 1.5 times the reviewer time (about 45 to 57 minutes per list).

**Balancing.** Each reviewer gets a mix of tiers, of seen and fresh programs and of the three models; no reviewer sees the same program twice; at most one XL each (6 XL reviews); the two reviewers of each item are different people with, where possible, different other items, so that no pair of reviewers decides many items together. The assignment is generated and stored before the study, so it can be reported.

## 8. Analysis

Fixed now, before any data, so it cannot be fitted to the results.

**Primary outcome.** An item is **acceptable** when the mean of its two "Useful" ratings is 4 or more (4 and 4, 3 and 5, or higher). Reported: the share of acceptable main items, with a Wilson 95% interval, for all 40, by tier, and seen against fresh. If an item ends with only one review (a reviewer who never finished), that review decides it, and the number of such items is reported.

**Secondary outcomes.**

- Median and distribution of Faithful and Complete, for each level, by tier.
- **Concept count:** the share of "too few", "about right" and "too many", by tier, and set against each program's `expectedConcepts` range and the concept count the model produced. This answers whether the provisional ranges are right and how compression should change with size.
- **Free text, coded** (section 8.1): counts by code and tier, with quotes for the common codes.
- **Colour:** the share of seeded reviews that mention colour (F13), and the number of F13 comments on main items.
- **Controls:** ratings of the known-bad and the reference against the main items.
- **Agreement:** Krippendorff's alpha (ordinal) for each rating, and the share of items where the two reviewers differ by 2 points or more on "Useful".
- **By model:** the per-model share acceptable, described with intervals, not tested, since each model has about 13 items and its items are different programs.
- **By experience,** only if the answers to the experience question vary enough to say anything; otherwise not reported.
- **Validity on fresh programs:** valid share and first-attempt valid share of the 120 runs, by model and tier.

**Read with the data, not instead of it:** pictures of the five lowest-rated and five highest-rated items, and every item where the two reviewers differ by 3 or more points on "Useful".

### 8.1 Coding the free text

Every comment is coded into the failure catalogue (v2 section 9, F1 to F14; F13 is misleading colour), plus "other" and "praise"; a comment can have several codes. I code all of them, without seeing which model made the zoom. The user codes a random 25% independently, and Cohen's kappa is reported per code that occurs often enough.

**The tool for the user:** a self-contained HTML page made by a script in `apps/evals`, like `pnpm report`. For each comment in the sample it shows the comment, the item's three pictures, and a checkbox per code with the catalogue's one-line definitions beside them. It does not show my codes, the model or the ratings. It keeps the user's codes in the browser while they work and exports them as a JSON file, which the analysis reads.

## 9. Reading the results for phase 2 (accepted by the user, 2026-12-06)

These are guides for a decision the user makes, not automatic verdicts.

- **70% or more of main items acceptable, and Faithful (both levels) at 4 or more on 80% of items:** the zooms are good enough to build phase 2 on with `v3` as it is.
- **50% to 70%:** fix the most frequent coded failure kinds first (a `v4` candidate), then phase 2.
- **Under 50%:** rethink before phase 2; the coded failures and the concept-count answers say where.
- **Concept count:** if a tier has a majority of "too few" or of "too many", phase 2's levels must compress differently for programs of that size, and that tier's `expectedConcepts` ranges are revised.
- **Controls:** if the known-bad item is rated acceptable by most of its reviewers, or the reference is rated unacceptable by most, the main estimate is not interpreted until the cause is understood.

With two reviews per item, "Faithful at 4 or more" means the mean of the two ratings, as for "Useful".

## 10. Consent and data

The consent text, shown once:

> This study helps us design a tool that summarises block programs. It takes about half an hour to forty minutes, and you can stop and continue later, or stop for good, at any time. Your answers are stored under a code, not your name, and are used only to guide the design. By continuing you agree to take part.

Answers are stored under a reviewer code. Programs are written for the study or come from the existing corpus; none contains personal data. Raw answers, the assignment and the coded comments are kept with the results in `apps/evals/results/`, like every other measurement.

## 11. Pilot

Two reviewers do a full list before anyone else is invited. It checks:

- the real time per item by tier, which replaces the estimates and sets the list lengths;
- that the instructions and questions are understood as intended (a short conversation afterwards);
- that saving and resuming work, and that the page records everything in section 8;
- that the controls behave (the known-bad rated low, the reference high).

Pilot answers are not counted in the study if anything in the protocol changes after it. Changes made after the pilot are written into this document with the date.

**Outcome (2026-12-09).** A first pilot (`2026-12-zoom-quality-pilot`) was used by the user to test the page and found that answers carried over between programs; the page was fixed and that study holds test answers only. The second pilot (`2026-12-zoom-quality-pilot-2`, the same items and lists) was answered by two reviewers in full (a third consented and answered nothing). Data and write-up: `apps/evals/results/2026-12-09-pilot-answers.json` and `2026-12-09-pilot.md`. What changed: the times in sections 4.1, 5.2 and 7. Nothing reviewers see or do changed; by the rule above the pilot answers are kept apart under their own study id and not counted, unless the user decides otherwise.

## 12. Tooling

**Pictures.** All pictures are made by `pnpm baseline:screenshots --colour --full-size` (`apps/evals/screenshots/`), which draws the Detail program and each run's levels in a real browser through the plugin's own `ZoomLevelLoader` and colours zoom blocks by their anchors as the plugin does. **The plugin is not changed for the study.** The reference zoom, a stored response written by hand, is drawn by the same tool. **(to verify)** that the tool can draw a hand-written response without changes.

**Layout and size of the Detail pictures (2026-12-06).** Programmers arrange stacks on the screen, not in one column like text. A program can now say how its stacks are arranged (`columns` in `apps/evals/baseline/corpus/programs.ts`: columns left to right, stacks top to bottom), and the tool places them using their drawn sizes, so nothing overlaps; every program of the study, seen and fresh, with more than one stack has columns (added to the seen programs on 2026-12-06 by the user's decision, so all 40 are drawn in the same conditions; `columns` is not part of a program's hash, and the 20 seen programs' hashes still match the `v3` run). `--full-size` draws at Blockly's normal size instead of shrinking a large program to fit 1800 by 2600 pixels: the XL programs went from about 900 by 2600 pixels with text about 8 pixels high to 4034 by 2099 (`restaurant-orders`) and 2638 by 1842 (`grid-robot`), legible, so the rating page needs zoom and pan. The drawing of all 40 Detail programs, `apps/evals/results/2026-12-06-study-programs.json`, has no overlaps and no errors. The layout is only in the pictures: the proxy drops block positions before the model sees a program, so a zoom is the same whatever the layout.

**A rating page in `apps/dashboard`,** behind its sign-in, with answers stored in its Postgres (reviewer code, reviewer list, each answer, time per item), saving after each item and resuming at the next unanswered one, and a CSV and JSON export. It shows pictures only, so it needs no Blockly. It follows `apps/dashboard/AGENTS.md`, including e2e tests for the feature, and gets its own plan before it is built. **Reviewers get dashboard accounts made by an admin** (decided by the user, 2026-12-06), as for every dashboard user today (registration is closed). An ordinary signed-in account can open the whole `(protected)` area, including the eval reports served at `/evals/...`, which name the models and prompts and would unblind a reviewer. The rating page's plan must therefore give reviewers a role (or an equivalent rule) that limits them to the rating page.

**The coding page** (section 8.1) is made in `apps/evals` and needs no server.

## 13. Limits (to state in the write-up)

- **Experts.** The reviewers are experienced block-language users, not the learners a zoom is meant to help. "Acceptable" here means correct and sensible to an expert, not easy for a novice. Experts may also notice wrong colours more readily than learners, so the seeded detection rate is an upper bound.
- **Programs.** Standard Blockly only, up to about 400 blocks, with half of them written by me for the study, including two of the three XL programs. LLM-written programs are likely more regular than real ones, and so easier to zoom. Nothing here says how the zooms do on App Inventor blocks or on real projects, which are around a hundred times larger than the XL programs.
- **Two reviews per item.** Each item's classification is noisier than with three, and there is no majority to settle a disagreement.
- **Pictures, not the plugin.** Reviewers see static pictures: no tooltips, no editing of bound values, no switching inside one workspace.
- **Layout is invisible to the model.** Reviewers see the stacks arranged in columns, a cue to how they belong together; the model never sees positions (the proxy drops them). A zoom that groups differently from the layout is not wrong for that reason, but reviewers may read it so.
- **Same family.** `claude-haiku-5.5` is a Claude model, as is the author of the fresh programs, the reference zoom and the first coding of the free text. I rate nothing, but the shared family is stated.
- **One sample** per program and model; zooms vary between runs (stability is not measured here).
- **Model and program are confounded,** and each model has about 13 items.
- **Silence about colour is weak evidence.** A reviewer not mentioning colour does not mean colour was right, and with 6 to 8 seeded reviews the detection rate is rough.
- **Seen programs** were used to tune the prompts.
- **The time estimates** are guesses until the pilot.

## 14. Work plan

| Step | Work                                                                                                   | Who                                      | Cost                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------- | ----------------------------------------------------------------------- |
| 1    | Settle the open questions in section 15                                                                | User                                     |                                                                         |
| 2    | Write the 20 fresh programs into the corpus, with tests as for the existing ones                       | Me, user reviews                         | No model calls                                                          |
| 3    | Prepare the controls: choose the known-bad and seeded items from stored runs; write the reference zoom | Me, user reviews                         | No model calls                                                          |
| 4    | Plan, then build, the rating page                                                                      | Me, user reviews                         | No model calls                                                          |
| 5    | Generate the zooms: 120 runs, `v3`, three models, with a dry run first                                 | Me, after the user's go                  | About $0.50 at the `v3` run's rates; estimates have run low, so a floor |
| 6    | Draw the pictures of all 40 assigned zooms and the controls, and check every one loads and is legible  | Me                                       | No model calls                                                          |
| 7    | Pilot with two reviewers; update this document; make the reviewer lists                                | User recruits, me analyses               |                                                                         |
| 8    | The study; the coding page; analysis and write-up in `apps/evals/results/`                             | User recruits and codes 25%, me analyses |                                                                         |

## 15. Open questions

None at the protocol level as of 2026-12-06. The rating page's own plan decides how reviewer accounts are limited to it (section 12).
