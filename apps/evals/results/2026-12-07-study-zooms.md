# The human study's zooms: `v3` on 41 programs, three models, 2026-12-07

123 runs (41 programs × 3 models × 1 sample): the study's 40 programs (the baseline corpus and the 20 fresh ones) and its warm-up `bus-fare` (`pnpm baseline:run --corpus study`), prompt `v3`, models `deepseek-v4.1-flash-1017` (DeepInfra), `gemini-3.5-flash-lite` (Google AI Studio) and `claude-haiku-5.5` (Anthropic), concurrency 6, code `c714823` (clean tree), the real LiteLLM with the local wildcard route. Raw results: [`2026-12-07-study-zooms.json`](2026-12-07-study-zooms.json). Pictures of every run, in colour at full size: [`2026-12-07-study-zoom-pictures.json`](2026-12-07-study-zoom-pictures.json). Protocol: `planning_documents/human_study_v1.md`, section 4.2.

**Cost and time.** $0.485 recorded over all attempts (estimate before the run: $0.45 to $0.70); about 7 minutes of wall time; mean time per run 5 s (Gemini) to 23 s (Haiku), longest 99 s.

| Model                    | Valid | Valid first attempt | Concept count in range | Cost   |
| ------------------------ | ----- | ------------------- | ---------------------- | ------ |
| deepseek-v4.1-flash-1017 | 41/41 | 41                  | 41                     | $0.054 |
| claude-haiku-5.5         | 41/41 | 39                  | 40                     | $0.145 |
| gemini-3.5-flash-lite    | 40/41 | 30                  | 39                     | $0.285 |

By tier: S 45/45, M 42/42, L 26/27, XL 9/9. Every valid zoom loads in headless Blockly, and every one drew both levels in the pictures with no overlapping blocks.

**The one failure:** `game-scoreboard` (L, fresh) by `gemini-3.5-flash-lite`, a validation error on all three attempts: a label references `{b54.VAR}`, a variable, where only numbers and text can be referenced. It is the `v2`-family failure already on the `v4` candidate list. Under the protocol's swap rule, `pnpm study:assign` gives this program the next model's zoom.

**Before the run.** Two launches stopped before any call: LiteLLM (`v1.101.0`, the same pinned image as in November) with a new OpenRouter key lists the `openrouter/*` wildcard expanded, as 21 provider models, none of the study's, and the runner's pre-run route check refused (once also because LiteLLM had been started without the benchmark override). Three test calls, one per model with the run's pins, all answered; the check was then relaxed (`c714823`: a route under the model's provider prefix also counts) and the run made.

**Pictures looked at** (3 of 246 levels): `restaurant-orders` Semantic by DeepSeek (36 blocks for 307, one stack per procedure; the procedures lose their names, so a stack starts with "start the position at 0" rather than saying it is the lookup), `grid-robot` Concept by Haiku (four sensible concepts, the grid size editable) and the warm-up `bus-fare` Semantic by Haiku (three clear blocks).

**Limits.** One sample per program and model. The fresh programs, including both new XL programs, were written by an LLM and may be easier to zoom than real ones (protocol section 13). Validity is not quality: that is what the study measures.
