# Annotations & review

Human labels on traces: rubrics (score configs) that define what can be scored, the **Annotate** panel where people label a trace, review queues that distribute traces to a team, and promoting a reviewed trace into a dataset.

## The whole flow in one page

From a slow or failing trace to a regression test, who does what:

| # | Who | Where | What happens |
|---|---|---|---|
| 1 | Technical | Conversations / Traces | Spot traces that are slow, fail or look wrong. |
| 2 | Technical | **Review → New queue** | Create a queue: rubric (score configs), who can annotate, reviews needed per trace. Add the traces (**Add to queue**, or a filter in **Add traces**). |
| 3 | Business (and technical, if listed) | **Review** (Assigned to me) | Label each trace **independently** against the rubric. Nobody sees the others' answers. |
| 4 | Technical | **Review → View results** | See the queue as a board. Conversations where reviewers disagree wait in **You decide**. |
| 5 | Technical | **You decide** (open a card) | Pick the **final value** and, optionally, type what the agent should have said. Reviewers' labels are never changed. |
| 6 | Technical | **Ready** column | Tick the cards, choose a dataset and the source of the **expected output**, press **Add to dataset**. |
| 7 | Technical | SDK / **Evaluations** | Run `run_experiment` against the dataset on every change of the agent and compare runs in **Evaluations → Offline evals**. |

A card can only be ticked when it has all its reviews and no open disagreement. Business profiles label; they never see the board, other reviewers' answers or the dataset.

## Score configs

A score config fixes what can be scored and how. Without one, two people who both type `tone` may mean a 1-5 scale and a `formal`/`casual` choice, and their labels can't be compared.

Each config has:

- a `name`,
- a type that matches the scores you already produce: `numeric` (with a min and max range), `boolean`, or `categorical` (at least two labels, each optionally carrying a number for ordinal scales such as `bad=0, ok=1, good=2`),
- an optional guideline for whoever annotates,

Technical profiles manage them in **Admin → experiment → Score configs**, or with **New score config** in a trace's Annotate panel. Everyone with access to the experiment can read them.

Human labels are long-lived, so a config cannot silently reinterpret old labels:

- The type is fixed.
- A numeric range can only widen.
- Categories can only be added.
- "Deleting" archives the config. It stays readable but takes no new annotations.

To start over, archive it and create a new one. The old name is free to reuse.

Give a config the same `name` and type as one of your evaluators (say `correctness`) to line human and judge scores up. If the types differ, they are reported as not comparable instead of being mixed.

## Annotating a trace

Open any trace and press **Annotate**; in a conversation's **Table** view every turn has its own **Annotate** button, so you can label a turn without leaving the conversation. Every score config of the experiment appears with its guideline and the right control: buttons for yes/no and categories, a short numeric scale, or a number field for wide ranges. Pick a value, add an optional comment and press **Save**. You can score the whole trace or, with **Selected span**, the span highlighted in the tree, for example one wrong tool call.

The conversation panel also has a **Labels, evaluations and review queues** section (collapsed by default, in the Technical and Business views): the **Human labels** (value, who gave it, span and comment, or "Not annotated yet"), the automatic **Evaluations** (code or LLM judge scores, with their source; only shown for traces that were evaluated in a dataset run) and the **Review queues** that contain the trace with the status of its item.

- Your label is yours. Saving again edits it, and **Retract** removes it.
- Other people's labels are listed with their author. Several people can label the same trace and config.
- Technical profiles can retract anyone's label (moderation).
- **Automatic scores** from evaluation runs that reference the trace are shown below the human labels, tagged with their source (`code` or `llm_judge`). Machine and human judgments appear in one place.
- If the trace belongs to a review queue, the panel lists the queues it is in and the state of its item there ("Weekly QA · completed").
- Labels are kept even if trace retention removes the trace. Archiving a config never hides the labels already made with it.

## Review queues

Annotating one trace at a time doesn't scale into a review process. A **review queue** is a batch of traces for your team to work through with a rubric, so nothing is reviewed twice or forgotten. Open **Review** in the sidebar.

1. **Create a queue** (technical profiles): a name, optional instructions for reviewers, **who can annotate**, the score configs to use as the rubric (each one required or optional), how many independent reviews each trace needs (1–10, never more than the people you picked), and the **review order**: *Oldest first* (default) or *Most uncertain first*. With the second, the traces whose outcome is least clear reach reviewers first: those whose automatic analysis is ambiguous (neither clearly good nor clearly failed), or where signals contradict each other (the evaluator passes it but the user gave a 👎, or the evaluator fails it and the user gave a 👍). Traces the analysis has not processed yet come last. The order is fixed when a trace is added, so a trace added before its analysis finished keeps the "unknown" position. Only the people you pick can pull and label traces from that queue, so you can keep it to business profiles; being a member of the experiment is not enough, and admins who are not on the list cannot annotate either. Pick people who already have access to the experiment: its members and the organization's admins (so an org admin can assign themselves). In the queue's **Settings** you can change the list later; removing someone keeps what they already labelled.
2. **Add traces** (technical profiles): **Add traces** adds the traces that match a filter *right now*: time window, status, failed spans, minimum duration, up to 500. The queue keeps their ids; it does not follow new traffic. Tick **Pick them at random** to draw the traces at random from all matches (up to the 5,000 most recent) instead of taking the first ones. From any trace, **Add to queue** adds that one trace.
3. **Review**: the screen is built to go fast. It shows the last question of the conversation and the agent's reply highlighted as "Reply to review"; earlier messages are folded under "N earlier messages". Tool calls and their data are folded into one line ("Used Get weather (location: Almeria)", or "3 tool calls"); press **Show** to read them. System prompts are hidden. If the trace has no final reply, the page says so. Write scale anchors (what a 1 and a 5 mean) in the score config's description; they are shown under the criterion. With the keyboard: **1–9** pick an answer and move to the next criterion, **Enter** submits, **S** skips and **N** adds a note. An answered criterion folds into one line with your answer; press **Change** to edit it. **Add note** adds an optional note to a criterion. **Submit & next** saves your labels and brings the next one. **Instructions** (the queue's) are open on the first trace and folded afterwards. **Technical trace ↗**, for technical profiles, opens the full trace in a new tab. **Skip** hands the trace back to the others; you will see it again only once you have gone through every trace you have not seen yet. Nobody gets a trace you already labelled twice, and with several reviewers per trace each one labels it independently. Refreshing the page returns the trace you had open.
4. **Follow progress**: each queue in the table shows a notice with how many items still need review ("3 of 5 pending", or "All caught up" when none are left). Each row also shows the profile photos of the people who can annotate that queue (their initials if they have none); hover over one to see the name. Queues with pending items are listed first and marked, so you can see where to focus. **Review** only appears on queues where you are one of the people who can annotate, and only those count in the pending badge of the sidebar. Admins also get a banner, **Ready for you**, when reviewers have finished items that are not yet in any dataset; the queue row shows how many, and **Open results** opens the queue. **View results** and **Details** open the queue's own page. Technical profiles see it as a [board](#the-queue-board), with **Summary** (completed and pending counts, what each reviewer has done, how much they agree) and **Settings** (reviews per item, who can annotate, the rubric and every item) at the top. People who only review see the progress, the instructions, the rubric and a **Review** button.

Things to know:

- Your labels are ordinary annotations, so they appear in the trace's Annotate panel with your name.
- A trace you started but never submitted goes back to the pool after 15 minutes, so a closed tab never blocks the queue.
- If a trace is gone by the time you open it (retention), press **Skip**. An admin can mark it **unreviewable** in the queue's Settings so it stops being handed out.
- Changing "reviews required per item" on a running queue reopens items that no longer have enough reviews, and completes the ones that now do.
- A rubric can grow once the queue has items, but a score config can't be removed from it.
- Technical profiles can archive a queue. Archived queues stay readable but no longer hand out items.

The queue's **Summary** also shows how much its reviewers agree with each other (mean kappa, or Spearman for numbers). That is the ceiling for any judge: low agreement between people usually means the rubric is ambiguous.

Queues built from a run's items also show the judge-versus-human card. See [Agreement with human labels](/platform/evaluation#agreement-with-human-labels).

## Promoting a trace to a dataset

Found a trace where the agent got it wrong? Open it and press **Add to dataset**. Pick a dataset, check the **Input** (copied from the trace), type the **Expected output** (the correct answer), and add it. From then on the case runs with every experiment against that dataset.

- The item is a **copy**. It keeps working if retention later deletes the trace. Remove personal data from the input in the form before adding, because the item is long-lived.
- What the agent answered is stored in the item's metadata (`promotedFrom.observedOutput`), never as the expected output. A thumbs-down says what is wrong, not what is right, so you type the right answer. Without one, only evaluators that need no reference (such as LLM-as-judge) can score the item.
- Each add creates **one new major version** of the dataset. Adding the same trace twice is refused (`already_promoted`).
- The trace needs saved content (captured by default; not if the agent sets `MEMTRACE_CAPTURE_CONTENT=false`). Otherwise the input is empty and you have to type it.
- Editing the item's metadata later never removes `promotedFrom`, so the diff view still shows where each item came from.

To promote many at once, use the board of a queue.

## The queue board

Open a queue from **Review → View results**. Each conversation is a card with the user's question, in the column of its real state. When you add a trace, the queue keeps its own copy of what the user and the agent said (no system prompt or tool data), so you can still read it, review it and add it to a dataset after the trace is deleted by [retention](#conversations-kept-by-a-queue).  Cards are not dragged: they move by themselves when someone reviews, decides or adds them to a dataset.

| Column | What is in it | What to do |
|---|---|---|
| **To review** | Reviews are still missing ("1 of 2 reviews"). **Your turn** marks the ones you can review and have not yet. | Open a **Your turn** card to go to the review screen, which hands out the next conversation of the queue. |
| **You decide** | Reviewers disagree. | Open the card and settle it. |
| **Ready** | All its reviews and no open disagreement. | Tick it and add it to a dataset. |
| **In dataset** | Already in a dataset, with its name and version. | Nothing. |
| **Reviewed** | Results of a run, already reviewed. They cannot be added to a dataset from here. Only shown if there are any. | Nothing. |
| **Unreviewable** | A reviewer marked it as impossible to judge. Folded; only shown if there are any. | Nothing. |

**Only mine** leaves the cards that need something from you: to review, to decide or to add. Without captured content, a card shows the trace id instead of the question.

### Step 5: Settle a disagreement

### Conversations kept by a queue

The copy stays until you remove the conversation from the queue (open the card, **Remove from queue**; answers already given are kept). It is kept longer than your trace retention, so remove conversations you should not keep. A conversation that was deleted before the queue could copy it is removed from the queue automatically the next time the board is opened; the reviewers' scores are kept.

Open a card to see the conversation, what each reviewer answered and their comments. You can set two things:

| Field | What it is | Required | Used for |
|---|---|---|---|
| **Final value** | Your final label for the criterion, for example "Concise: No" or "Tone: 3". | Yes, to settle a disagreement | Moves the card to **Ready**. With "The label of…" below it becomes the expected output. |
| **What should the agent have said?** | The correct answer, in your words. | No | Becomes the dataset item's **expected output**, whatever you choose when adding it. |

**Save** stores them; **Clear decision** removes the final value. Reviewers' labels are never changed, so the agreement figures (kappa, Judge verdict) stay honest, and the record of who said what is kept. Conversations where everyone agrees need no decision, but you can open them to type the correct answer.

### Step 6: Add to dataset

Tick one or more cards in **Ready**. A bar appears at the bottom:

1. **Dataset**: where the items go. Create it first in **Evaluations → Datasets** if you have none.
2. **Expected output**: what each new item will treat as the right answer. A reviewer's label is a verdict ("Yes", "5"), not a sentence, so you decide where the answer comes from. **A correct answer you typed always wins**; the option only decides the conversations without one.

| Option in the list | Conversations without a typed answer get… | Use it when |
|---|---|---|
| **Only the answer I typed** (default) | No expected output. Only evaluators that need no reference (such as LLM-as-judge) can score them. | You judge by criteria (tone, conciseness) and have no single right answer. |
| **The reply that was reviewed** | The agent's reply that reviewers judged, copied as it was. | The reviewed replies are good and you want them as the reference. Type the correct answer on the ones that are not. |
| **The label of "&lt;criterion&gt;"** (one entry per categorical criterion) | The agreed or final label of that criterion, for example `Yes`. | The criterion is itself the answer, such as a classification. Numeric and boolean criteria are not offered: a score is not a reference answer. |

3. **Add to dataset**: creates the items. You get a notice with how many were added and why any were skipped.

What to expect afterwards:

- Items are **copies**, so they survive trace retention. Each time you add creates **one new dataset version** (one per 100 items), so tick all the ones you want and add them together.
- The cards move to **In dataset**, with the dataset and its version. The item remembers its queue (`promotedFrom.queueId`) and the agent's original reply (`promotedFrom.observedOutput`), even when the reply was not used as expected output.
- Skipped, with the reason in the notice: traces already in the dataset, and traces with no saved input (saved unless the agent sets `MEMTRACE_CAPTURE_CONTENT=false`).

### Step 7: Use the dataset

Open it in **Evaluations → Datasets** to check or edit the items. Run `run_experiment` against it from your code or CI (you can pin a version with `dataset_version="2.1"`); results appear in **Evaluations → Offline evals**. See [Evaluation](/library/evaluation).

- A row whose trace is already in a dataset shows a link ("→ Regression v3.0") to it. The new items remember which queue they came from (`promotedFrom.queueId`).

Once a judge's items have been labelled, **Judge verdict** in the **Summary** tab says in plain words whether the judge matches your reviewers: trust it, check its rubric, or do not use its score.

The API accepts several traces in one call, which creates one version for all of them. See the [Query API](/platform/api#evaluation-adr-028-adr-031-adr-032).

## Where the API is

Score configs, annotations and queues have their own endpoints. See [Query API](/platform/api#score-configs-adr-036), [Annotations](/platform/api#annotations-adr-037) and [Annotation queues](/platform/api#annotation-queues-adr-039).
