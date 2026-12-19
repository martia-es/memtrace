# Datasets & offline evals

The platform stores the datasets you evaluate against, the runs your experiments upload, and the views that compare them. The SDK side (writing evaluators, running `run_experiment`) is in [Offline evaluation](/library/evaluation).

## Datasets

**Datasets** shows each dataset as a file card: name, version, number of items and runs, and when it was last edited, newest first. Switch to **List** for a table; the dashboard remembers your choice. Hover a card to rename it, duplicate it, move it to a folder, set its category or delete it.

Group datasets in **folders**: the strip under the toolbar lists them with how many datasets each has, and choosing one narrows the page to it (**No folder** shows the loose ones). Create a folder with **New folder**; with one chosen you can rename or delete it. Deleting a folder never deletes its datasets: they go back to **No folder**. Move a dataset with the folder button on its card. Folders are one level deep and visible to everyone who can see the experiment.

**Duplicate** makes a copy named `<name> (copy)` (or `(copy 2)`…) in the same folder and category, with the items of the latest version; runs and older versions are not copied. A dataset name can't repeat inside an experiment when you rename it (the API answers `409`).

Give each dataset a **category** (Functional, Security, Regression or Other) to tell them apart at a glance: it shows as a label on the card and in the list, you choose it when creating the dataset or later with the tag button, and the filter next to the view switch narrows the page to one category. A dataset without category shows no label.

To create a dataset, use **+ New dataset**, or drop a `.csv`, `.jsonl` or `.xlsx` file on the page (or click the dashed card to choose one). A window shows a preview before anything is saved:

- **Columns.** With a header row, the columns named `input`, `expected_output` and (optionally) `metadata` are used; without one, the first column is the input and the second the expected output. You can pick other columns from the window, and the sheet when an Excel file has several. In a `.jsonl` file each line is an object with `input`, `expected_output` and, if you want, `metadata`.
- **Where it goes.** A new dataset (named after the file) or an existing one: to add to an existing dataset, choose it in the window, or use **Import items** inside the dataset. Adding creates a new version.
- **Duplicates.** Rows whose input is identical to one you already have (ignoring case and extra spaces), or almost the same (a plain text similarity, no AI), are marked and skipped unless you choose to keep them. Repeats inside the file itself are marked too.
- **Limits.** Up to 5 MB and 5,000 rows per import; rows without an input are skipped.

Open a dataset to edit its items in the **Items** tab. It works like a spreadsheet: columns have letters (A Input, B Expected output, C Last edit) and rows have numbers, the selected cell is shown in the name box (for example `B3`) and its full text in the formula bar above the grid, and the status bar below counts items and changes since the current version. Enter moves down, Shift+Enter adds a line break, and you can paste rows copied from Excel or Sheets. The blank last row adds an item.

When an item holds a conversation (a list of messages, as when you promote a trace), the cell shows a `chat · N` chip and the last user message (the input) or the last assistant message (the expected output) as plain text instead of raw JSON. Click it, or press **Edit in details** in the formula bar, to read every message by role. The dataset still stores the messages exactly as they were captured; to change them, open the **JSON as saved** tab in the item details. Formats the dashboard does not recognise keep showing as editable JSON.

Nothing is saved until you press **Publish**. Everything changed in that session becomes **one** new version, with an automatic summary such as "Added 3 · Edited 2 · Removed 1". There is no manual "create version" step.

Versioning:

- Adding or removing items bumps the **major** number. Editing content only bumps the **minor** number.
- Every item records who added it or last changed it, and when.
- The **Versions** tab is a read-only history: one row per version, with how many items were added (`+`), modified (`~`) or removed (`−`) against the previous one.
- Click ⓘ on a row to see who changed what, with a side-by-side diff. Use **Compare with** to diff against any earlier version.

SDK runs read the latest version unless they pin one with `dataset_version`. See [Dataset versions](/library/evaluation#dataset-versions).

## Runs

Every run uploaded by the SDK appears under **Evaluations → Runs**, and under its dataset's Runs tab in **Datasets**. A run has a status:

- `running`: items are still arriving. Runs in this state are left out of the offline evals views, so a partial upload never looks like a regression.
- `completed`: all items were received.

Each run records the exact dataset version it read.

Every run also has a **type**, shown as a badge in the list: **Quality** (the default) or **Red team** (runs made with the library's `redteam` module). The **Type** filter next to **Dataset** shows only one of them. Filtered by *Red team*, Runs also shows the **attack success rate** of each run (see [Agent security](/platform/agent-security)).

## Offline evals

**Evaluations → Trends** has three views over completed runs. To open **Compare runs** with two runs already chosen, tick them in **Evaluations → Runs** and choose **Compare runs**.

- **Overview**: a health verdict at the top (Healthy when every pass/fail evaluator meets its target, Needs attention below target or when one regresses, Failing below 50%), then a **Needs attention** list with what is worth a look in the latest run (evaluators below 50% or under their target, evaluators that dropped since the previous run, and judges that changed), each with a direct action to inspect the run or compare it with the previous one, then one card per evaluator with its latest value, a bar against its target (80% by default; see [Evaluator targets](#evaluator-targets)), items passed out of items scored, change against the previous run, a sparkline, and a status (Improving, Regressing, Stable, Judge changed or Baseline). Below are a passed-vs-failed chart for the latest run, the pass-rate and average charts across runs (they appear from the second run on), and the run list. Filter by dataset and time range. Click a chart point or a run to open it.
- **Run detail**: one run, with its metrics, latency (p50 / p95 / max), and the items that errored or failed a boolean evaluator.
- **Compare runs**: pick a baseline (A) and a candidate (B). You get per-evaluator deltas, and which items regressed or improved. Items are matched by identical input. It also shows **what changed in the dataset** between their versions: added, modified and removed items, and which regressions touch a changed item. If both runs used the same dataset version, it says so, because the difference does not come from the data.

Click any item in a run's table to open a panel on the right with its input, expected and generated output, error, and every score with the evaluator's explanation (failed scores first), plus latency and tokens when it has a trace. Use the arrows to move between items and **Open trace** to jump to its trace. Evaluators explain a failure through the `comment` of their `Score`, so write a meaningful one (for example which rule failed).

Latency, tokens and cost come from the trace of each item, not from the run itself. A figure is absent when the item has no trace, or when the trace has expired.

### Evaluator targets

Each pass/fail evaluator is judged against a **target pass rate**, 80% by default. It is a property of the evaluator, not of a [score config](/platform/annotations#score-configs) (those are rubrics for human labels).

To change it, open **Evaluations → Quality trends** and click **Target … · Edit** on the evaluator's card (technical profiles only). Enter a percentage, or choose **Use default** to go back to 80%. The bar, the charts, the **Needs attention** list, the [deploy gate](/platform/assistants) and the [prompt gate](/platform/prompts) all use that target. Evaluators are matched by name, per experiment.

### Is the difference real? Noise and repeated runs

A +5 between two runs is not necessarily an improvement. An agent and an LLM judge are not deterministic, so running the **same** code twice can give 70 % and then 75 %. Compare runs tells you how much of a difference could be chance, **if** you measured it.

You measure it from your code, by running the experiment more than once in the same call (`repeats=3`, see [Measure the noise of an evaluation](/library/evaluation#measure-the-noise-of-an-evaluation)). The executions run under identical conditions, so any difference between them is noise.

A run with repetitions appears as **one row** in **Evaluations → Runs**, marked `× 3`, showing the mean of its executions. In **Compare runs**, each evaluator gets a verdict next to its difference:

| Verdict | What it means |
|---|---|
| **Above noise** | The difference is larger than twice the standard error of the measured noise (about 95 % sure it is not luck). It is coloured green or red by direction. |
| **Within noise** | The difference is smaller. Repeating the run could give the opposite sign, so it is not coloured. |
| **Not measured** | There is no noise to compare with. The difference is shown as before, with a hint. |

The small chart next to the verdict shows the same thing: the grey band is the noise and the dot is the difference. A dot outside the band is a real change.

The noise comes from whichever run was repeated (or from both, combined). It is only used when both runs share the **dataset and its version** and the **same judge** for that evaluator; otherwise the verdict is **Not measured**, because the noise of one setup says nothing about another.

Open a run and choose the **Variability** tab to see its executions side by side: each evaluator's result in every execution, the mean, the noise (±), and the **unstable items**, which are the items whose result is not the same in every execution. Fix or remove those first: they are the ones that make the evaluation unreliable. A run with a single execution shows how to measure its noise instead. With fewer than three executions the noise is a rough estimate, and the page says so.

### Judge changes

Each judge score stores the judge's model and prompt fingerprint (see [Which judge produced a score](/library/evaluation#which-judge-produced-a-score)). When an evaluator's judge differs from the previous run's:

- The affected points in the Trend chart become red diamonds, marking that the points are not directly comparable.
- An alert lists the change.
- The evaluator card shows "Judge changed" instead of an improvement or regression, because that difference measures the judge, not your agent.

Scores uploaded before judge identity was recorded have no judge information.

### Agreement with human labels

An LLM judge that says "92 % pass" is only useful if people would agree with it. Open a run and the **Agreement with human labels** card compares each judge evaluator with the human labels of the same items.

1. **Name your human rubric like your evaluator.** Create a [score config](/platform/annotations#score-configs) with the same name and type as the evaluator (for example `correctness`, boolean). Names are matched exactly. The card lists names that exist on only one side, so you can see why something is missing.
2. **Send a random sample to a review queue.** **Send items to a review queue** on the run page asks for a random sample of N items (50 by default). You can also send all of them if the run has 500 or fewer. The sample is drawn on the server, and its seed is shown in the confirmation so it can be reproduced. See [Review queues](/platform/annotations#review-queues).
3. **Read the card.** For each evaluator:
   - **Cohen's kappa** for yes/no and categorical scores: agreement beyond what chance would give. About 0.6 or more is solid; below 0.4 means the judge is not tracking human opinion. It is shown next to the plain **exact agreement**, because the plain number misleads on skewed data. If 95 % of items pass, a judge that always says "pass" agrees 95 % of the time and has a kappa of 0.
   - A **confusion matrix** (rows: human, columns: judge).
   - For numeric scores: mean absolute error, Spearman ρ, Pearson r and the share within ±1.
   - **Where they differ**: the items where judge and human disagree, each linked to its row. This is the most useful part: read those items and fix the judge's prompt.

Keep in mind:

- **Sample size.** With fewer than 20 compared items the card still shows numbers, but warns that they are noise.
- **Sampling.** If reviewers only label the items the judge failed, agreement says nothing about the rest. That is why a random sample is the default. A queue's card states how its items were chosen, and warns when the sample is not purely random.
- **Several reviewers on one item.** For yes/no and categories the majority label is used, and items with a tie are left out and counted. For numbers, the average is used.
- **Kappa "–"** means it is undefined: judge and humans gave a single label to every item.
- **Mixed judges.** If one run's scores for an evaluator come from different judge versions, no number is shown for it, since it would average two different instruments.

The API for these views is in the [Query API](/platform/api#agreement-adr-040).

## Retention

- Traces are kept for 30 days by default; an `org_admin` can [change that](/platform/data-protection#how-long-traces-are-kept). Latency, tokens and cost for an item disappear with its trace.
- The **text** of each run item (input, output, expected output, error) is dropped after 180 days. Older runs keep their scores, trends and summaries, but their items appear without text.
