# Dashboard

The dashboard organizes what your agents did as a hierarchy: **conversations → traces → spans**. It is built so that someone from the business side can see how an assistant is doing at a glance, and an engineer can open the same screen and go down to the exact span.

## Guided tour

The first time you open the dashboard, a short tour walks you through the menu, opening each screen and explaining what it is for. You only see the screens your role allows. If your agent has not sent any trace yet and you can create API keys, it starts by showing how to connect it. You can skip it at any time and replay it from **Show tutorial** in your user menu.

## Navigation

The sidebar groups its entries by what you want to do, under three small headings, plus **Workspace** and **Settings** at the bottom:

| Heading | Entry | What it is for |
|---|---|---|
| **Observe** | **Overview** | How the assistant is doing right now, and what needs attention |
| | **Conversations** | Browse and read what your assistants did |
| | **Analytics** | Dig deeper: [**Learning**](/library/mem#learning-in-the-dashboard) and **Reports** |
| **Watch** | **Alerts & budget** | Rules that warn you, the monthly cost budget and what has fired |
| **Improve** | **Review** | Your inbox of conversations waiting for a human review |
| | **Prompts** | Versions of your prompts and where each one runs |
| | **Evaluations** | **Datasets**, their **Runs** and the **Quality trends** |
| **Workspace** | **Assistants**, **Model pricing** | Catalog of assistants and price and quality score per model, see [Model pricing and quality](/platform/model-pricing) |

The **experiment** selector at the top of the sidebar switches between the agents you have access to. The badge next to **Review** is the number of items waiting for review.

**Settings** replaces the sidebar with the sections of your organization instead of opening tabs: **Experiments** and **Members** (Workspace), **Approvals** and **Data protection** (Governance), and **Partners**, **Identity** and **Appearance** (Organization). Only an `org_admin` sees all of them; everyone else sees **Experiments**. The sidebar slides in with an **Organization settings** label above the organization name so you can tell you've left the normal menu; **Back to app** at the top returns you to it.

## Conversations

By default the list shows one row per conversation: traces that share the same conversation id (see [Conversations](/library/conversations)) are grouped together. Switch to **Traces** to see every run of your agent as its own row. Use the search box to find conversations (or traces) by text in the captured input or output; it needs message content capture enabled. Each conversation takes one line, with its columns: **Turns** (how many traces it groups), **First input**, **Last output**, **Conversation** (its id), **Last error**, **Last activity**, **Latency**, **Tokens**, **Cost**, **Status**, **Prompt**, **Harness**, **Note** (annotations) and **Feedback**. The table is wider than the screen, so it scrolls sideways while Turns and First input stay in place. **Latency** turns red when a conversation takes 5 seconds or more of active time. **First input** is the first thing the user asked and **Last output** is the last answer the assistant gave, both cut to one line; they need message content capture enabled (a message stopped by a guardrail counts too: you see what the user wrote and the guardrail's reply), and show a dash when the agent did not record them or when the model call failed before answering. When something went wrong, **Last error** shows a one-line sentence in plain language: it is red when the answer failed (*The answer failed: the tool get_coordinates returned an error*) and amber when something went wrong but the agent still answered or a guardrail stopped the message. It comes from fixed rules over the conversation's steps, with no AI involved. The search box spans the page; its **in …** menu chooses where it looks: **Anywhere**, only the **Input**, only the **Output**, or only the **Errors**. Below it, the totals for the range (conversations, traces, p95 latency, error rate and tokens) sit in a **Stats** line, and a filter panel on the left (**Hide filters** closes it, and your choice is remembered in the browser) has **With errors**, a minimum and maximum for **Latency** (seconds), **Tokens**, **Cost** (USD) and **Turns**, the **Code version** and the **Harness**. Press Enter or leave a box to apply it. Filters combine with AND and live in the URL so you can share the view; **Reset** clears them all. A filter from a link that has no box in the panel shows as a chip you click to remove. Click the **Turns**, **Last activity**, **Latency**, **Tokens** or **Cost** header to sort by it (click again to reverse), and use **Columns** to hide the columns you do not need; the choice is remembered in your browser. When nothing shows up, the page tells you why: if filters are hiding everything it offers **Clear filters**; if the range is simply empty it suggests wider ranges, and a collapsed **Connect your agent** guide (open by default from 7 days) walks you through sending your first traces.

To **compare two traces**, switch to **Traces**, tick exactly two rows and press **Compare**. Both open side by side (A is the older one) with their step tree, input and output. B shows how latency, tokens and cost change against A, and steps that only one of them has are marked **Only in A** or **Only in B**. **Swap A / B** reverses the comparison, and the page address can be shared as it is. Comparing needs the technical role.

- **Traces filters.** In the Traces view the panel has **With errors** and **Slow (≥ 5 s)** instead of the minimum and maximum boxes. The time range and the **Live / Paused** button sit above the list.
- **Live / Paused.** The button next to the time range is **Live** by default: the server tells the page when new data arrives, so new traces and conversations appear within a couple of seconds and the figures above refresh at most every 5 s. Choose **Paused** to keep the view still while you read something, and **Refresh now** to load what is new. If the live connection is blocked or down, the button shows **Live · slow** and the page checks every 30 s until it reconnects. Your choice is remembered in that browser.
- **Readable rows.** Each conversation is named after the user's first message (the id stays underneath) and shows its cost. If the agent did not capture content, the id is the name and the cost shows only when the model has a known price.
- **Traces per conversation.** Next to each name, a label such as **3 traces** says how many runs the row groups. Rows that group more than one look like a stack of sheets.
- **Conversation panel.** Click a row to read it in a panel on the right without leaving the list; it covers the page and closes with ✕, Esc or a click outside. Everything you need is in it, so there is no separate full-screen page (old links to a conversation open the list with the panel already open, and the URL keeps what you were looking at). It works on a conversation or, in the Traces view, on a single trace. See [Reading a conversation](#reading-a-conversation).
- **Resizable panel.** Drag the left edge of the panel to make it wider (or focus it and use the left/right arrow keys); double-click the edge to go back to the default width. The width is remembered in your browser.
- **Timeline under each reply.** Below every assistant reply, a thin line shows where the time of that turn went, as sequential steps: guardrails, model calls, tools. Each step is as wide as its duration, with its name and time underneath; hover a step for details. Click the line (or the **Timeline** header) to expand it into the steps with what ran inside each one — for example the checks of a guardrail — a time axis, and the slowest step highlighted. **Open in trace** jumps to the full trace. Wrapper spans such as the agent run are looked through, and a guardrail counts as one step when its name or `step_type` contains `guardrail` (see [Tracing steps](/library/tracing)).

### Reading a conversation

A conversation is made of **threads**, one per run of your agent (a trace). The panel adapts to how many it has:

- **One thread.** A **View** selector at the top (**Technical** or **Business**). *Technical* shows the full span tree on the left and the span you pick on the right (input, output, attributes). *Business* reads like a chat titled with the first question, without ids, models, costs or raw data. Under each answer it says in plain words what was done (**See how it was made** opens the detail) and, if your role can annotate, asks **Was this a good answer?**: your 👍/👎 (with an optional reason) is saved as feedback on that answer.
- **Several threads.** You always see the whole conversation, thread after thread. You can still switch between **Technical** and **Business**; in Technical, a strip of bars (one per thread; height is its duration, amber is slow, red is a failure) sits above the open thread. Click a bar, use the ‹ › buttons or the arrow keys to change thread; the thread shows the question the user asked, its numbers and its span tree, and picking a span inspects it on the right. A thread counts as slow when it lasts longer than 90% of the conversation's threads (from 5 threads on). With many threads the strip scrolls sideways.
- **Only business access.** If your role cannot read the technical trace you only get the Business view.

The buttons at the top act on the last thread of the conversation: **Annotate**, **Add to queue** and, in the Technical view, **Add to dataset**. The compact header packs everything into two rows: the title bar with those buttons, and a row with the **View** selector, the prompts and commit the last thread used (Technical view, with **Try another prompt version** and **Fix with a prompt change** when it read its prompt from MemTrace), chips for its human labels, evaluations and review queues (**Show** opens the detail below) and the one-line summary (threads, latency, tokens, cost; failed spans, sandboxes and denied permissions only when there are any, failures in red; hover an icon for its name). The user's question is not repeated as a title: it is already in the thread. Drag the panel's left edge to make it as wide as the window; it remembers the width. In the Technical view, drag the bar between the left and right halves (or focus it and use ← →) to give more room to either side; double-click it to reset, and it remembers the split. A strip with the end users' 👍/👎 sits under the header. A trace still being exported refreshes by itself. Old links to a single trace (`/traces/<id>`) open the Traces list with that trace in the panel.

### Selecting several at once

Both the Conversations and the Traces lists have a checkbox on every row; the one in the header selects all the loaded rows (up to 100 in total). A bar appears with the count and three actions: **Add to dataset**, **Add to queue** and **Clear**. Ticking a row does not open the side panel.

- From Conversations, the dialog lists the threads of each selected conversation, all ticked, so you can untick the ones you do not want.
- **Add to queue** sends those traces to the queue you pick; the ones already in it are counted as duplicates.
- **Add to dataset** copies the input of each trace and leaves the expected output empty, unless you tick *Use the agent's answer as the expected output*. It creates one new dataset version and tells you how many traces were skipped (already in the dataset, or without saved content). Complete the expected outputs later in the dataset.

## Traces

One trace is one run of your agent. The Traces list shows the root span, input and output preview, start time, duration, tokens, status and the conversation it belongs to. If the run failed before the agent produced an answer (for example, the model call returned a quota error after a tool had already run), the Output column shows the error message in red instead of the tool's result.

A trace has two tabs:

- **Conversation** reads the messages like a chat: what the user asked and what the assistant answered, without ids or raw JSON. Between the two, **How the answer was built** lists the steps behind the reply: the guardrails it passed, the passages it retrieved from the knowledge base (with their source and score, and a *Low match* flag under 0.5), the tools it called (what it asked and what it returned, or what went wrong) and the reply it wrote. Retrievals, tools and failed steps start open; **Expand all** opens the rest. If you can see the technical trace, each step links to its span with **Open in technical trace**. Passage text and tool data appear only when [content capture](/library/configuration#privacy-and-content-capture) is on.
- **Technical trace** is the span tree with timings and, next to it, the selected span's input, output and metadata. This is the default. A strip on top sums up the trace (spans, model calls with tokens and cost, tools, guardrails, errors) and points to the **slowest step**. The chips filter the tree to one kind of step (model calls, tools, retrieval, guardrails or errors), and **Group guardrails** folds the checks of each guardrail into one row. A retrieval shows each returned document as its own card, with its name (the `title` or `name` in its metadata, else the source), content, score and metadata when the trace has them. A tool's arguments and result are shown as a table (a list of objects becomes a small table); switch the panel to **JSON** for the raw data.

**Annotate**, **Add to queue** and **Add to dataset** are available from the header.

If the people using your agent voted 👍/👎 on the answer (see [User feedback](/library/feedback)), a colored strip under the header shows the votes and their comments: green when 👍 win, red when 👎 win. A badge tells you whether the users agree with your reviewers; **Disagrees with the reviewers** is the most interesting case, because it can mean your review rubric misses what users care about. The Traces and Conversations lists have a **User feedback** column, and the Summary shows **User satisfaction** (% of 👍) with *Needs attention* items for 👎 and for those disagreements.

## Spans

Each span is a step: an LLM call, a tool, a retriever or an agent. Spans are color-coded by kind, and an LLM span shows model, provider, token counts, finish reason and, if captured, the messages. Errors show the status message.

## Overview

The sidebar groups its pages in submenus. **Overview** is the summary page; **Analytics** opens **Learning** and **Reports**; each one is its own page with its own link, so you can bookmark or share it. The time range applies to all of them: from 15 minutes to **1 year** (presets 15 min, 1 h, 6 h, 24 h, 7 d, 30 d, 90 d and 1 y, or a custom range of up to 365 days). The range you pick is kept while you move between pages, switch experiment or go to another section, until you change it or close the browser tab. Traces older than the [retention period](data-protection#how-long-traces-are-kept) of the agent no longer exist, so a longer range shows only what is kept. In **Errors**, the comparison with the previous period is hidden when that period is older than the retention.

### Summary

It starts with a plain statement of health ("Your assistant is healthy", "Some executions are failing" or "Your assistant needs attention") and one card per key figure, each with a small trend: conversations, success rate, response time p95, errors and cost. With fewer than 20 executions in the range, the banner says "Small sample" instead of passing a verdict and the trend lines are hidden, because a percentage over a handful of runs says little.

For ranges longer than about two and a half days, Overview and Errors are built from hourly totals kept ready in advance, so long ranges load fast. New data still shows up on the next refresh (the API shares recent results between people looking at the same project, so a figure can be a few seconds old). In those ranges each chart point covers whole hours and the response time percentiles are close estimates (within about 2 %); counts, tokens and cost are exact.

### Goals

A goal is a limit you choose for **errors**, **response time p95** or **cost**. The matching card shows a light next to its name: green **On track**, amber **Close** (90 % of the limit or more) or red **Over goal**, and a line with the limit, for example "Goal under 3 % · now 7 % (24 hours)". The light always looks at the last 24 hours, whatever time range you picked, so the number on the card and the number in the goal line can differ. Click the line to open [Alerts](/platform/alerts).

Goals are not a separate feature: the errors and response time goals are [alerts](/platform/alerts) on error rate and latency, and the cost goal is the monthly cost budget. Changing one changes the other.

The first time you open an agent that has no goals, the page offers **Turn on starter goals**: errors under 3 % and response time p95 under 5 s over the last 24 hours. Cost needs a monthly budget, which only you can choose. You need the `alert:manage` permission to turn goals on; without it you see the lights only when someone has set them.

Next to the **Activity** chart (conversations, errors and p95 latency over the range) sits **Needs attention**.

It lists what is worth a look, each with a direct action: executions that ended with errors, tools that fail in at least 2% of their calls, traces that a reviewer rated low (a "No" on a yes/no label, or a score below the middle of its range), and items waiting for review. When nothing needs attention it says so.

Once the agent has some spend this month, **Spend this month** shows below that: the cumulative spend of the calendar month, the budget line and a dotted projection to the end of the month, with the day the current pace would cross the budget. Hover a day to see what was spent that day and the running total; while the month has no spend, the card shows the figures only, without a chart. It always covers the whole month, whatever time range you picked, because the budget is monthly. The projection is the same one that sends the forecast email (it starts on the third day), and the card says whether you are **On track**, **Forecast over budget** or **Exceeded** (**No budget set** when there is none). Next to it, **Where it goes** splits that spend by user, prompt version or environment; users need [`memtrace.user(...)`](/library/users) in the agent. With a [monthly cost budget](/platform/alerts#monthly-cost-budget) the card also draws the budget line and says whether you are on track; without one it shows the spend and the forecast only, and offers **Set a budget →** to anyone with the `alert:manage` permission. The daily cost is kept up to date for every active agent, refreshed about every half hour.

At the bottom, three cards: **Models** (p95 latency and cost per model), **Human review quality** (average reviewer score per criterion, from completed review queues; visible to technical profiles) and **Latest evaluation runs** (most recent runs with their first evaluator's result).

Below, when anything failed, **What is going wrong** explains the failures by cause in plain language, without reading traces: *AI provider usage limit reached*, *A service took too long to respond*, *An external service was unavailable*, *Access or credentials problem*, *Conversation too long for the model*, *Answer blocked by safety filters*, and so on. Each cause shows how many conversations it affects (and what share of the total), when it last happened, which tools or models are involved, and whether it grew or shrank compared with the previous period of the same length. Click a cause to see what it means, what to do and who to ask, plus the technical detail for your technical colleagues. Failures that match no known cause appear as *A tool failed for an unrecognised reason*; the technical team can use the detail to add a rule for them. Only the deepest failing step of each execution is counted, so one broken tool is not counted again in the steps that contain it. No AI is involved: the causes come from a fixed set of rules.

### Reports

A report puts your charts, and your own notes, in one named view. Open **Analytics → Reports** and click **+ New report** to create one. Each report has its own page that any teammate with access to this experiment also sees (saved charts are shared the same way).

Click **Edit layout**. Each section is a box with its own **+ Add block** button:

| Block | What it shows |
|---|---|
| **Chart** | A new chart, or one you saved before |
| **KPI** | One big number: a new one, or a saved chart of type *number* |
| **Text** | Notes or conclusions, with basic Markdown: `# subtitles`, `**bold**`, `*italic*`, lists and links |

- **Chart** and **KPI** open a side panel. **Create new** goes in three steps (start from a question, adjust it, check and name it; see [Charts in a report](#charts-in-a-report)) and **Save and add** places it in the section; the chart stays saved, even if you then cancel the report changes. **Saved** picks an existing one. A KPI is a single figure, so it has no **Split by** and only offers questions answered with one number. Drag the left edge of the panel to make it wider or narrower.
- **+ Add section** at the bottom adds a section. Its title, edited in place, separates it from the rest of the report as a large heading.
- New blocks fill the first free space, so KPIs line up in a row and charts sit two by two. Drag and resize them freely; to send one to another section or tab, use its **Move to** button.
- **+ Tab** splits the report into several views; the pencil next to it (or a double click on a tab) renames it in place. The tab bar only shows when there is more than one tab or the only one has a name; the tab you are on is part of the page address, so you can share it.
- Deleting a saved chart removes its blocks from every report.

In the report, each KPI shows its trend over the selected period and how it changed against the previous one (on KPIs at least three rows tall). A donut shows the total in the middle and a table with each part; percentages appear only for counts and totals.

**Save layout** commits the changes; **Cancel** discards them.

To delete a report, open the **⋯** menu on its card in the list, or click **Delete** inside the report (also while editing). It asks for confirmation; your saved charts are kept.

**Send by email** sends the report to everyone you list, with its design, for the period selected on screen and recalculated at send time. An email has no clickable tabs, so every tab goes one under another; every block takes the full width (consecutive KPIs share a row), and empty tabs are left out. KPI figures, tables, text and bar charts are real text (a pie chart shows as bars with each share of the total); line and area charts travel inside the message as images. A button at the top opens the live report. It always uses the light theme and is written in Spanish. There is no PDF attachment.

### Charts in a report

Charts are created from a report (**+ Add block → Chart** or **KPI → Create new**), with a builder for charts over what your assistant does — model calls, tool calls and your own [custom steps](/library/tracing#custom-step-trees-fine-grained-non-llm-steps). It never requires writing a query, and it uses plain names (for example "Model calls" or "Tool calls") instead of technical ones.

**Start from a question.** The first thing you see is a list of questions such as "Which tools fail the most?" or "How many model calls do I make each day?", each one showing how much data it is based on. Picking one fills the chart in for you. They only appear when your traces contain the data they need, and each custom step you instrumented gets its own "how often does it happen / fail" questions. Once you start building, the questions shrink to a row of pills so you can switch at any time.

Or build one from the panel on the left, with the result on the right. The four controls are closed rows that show their current value (for example **Measured as… How many times**); click a row to change it. The chart stays in view while you scroll.

1. **I want to see…** — pick what happened (found in your traces for the selected time range, with how many times it happened). Pick several to compare them in one chart, for example your input guardrail and your tool calls: you get one line or bar per step, all measured the same way. Splitting by a detail and **Only when…** conditions apply to a single step, so they are available again when you pick just one. **Measured as…** how many times, how long it takes (average or in the slowest 5%), the % that fail or, when the step carries numbers, the **total**, **average**, **lowest** or **highest** of one of them (see [Measuring a number](#measuring-a-number)). Optionally **split by** a detail such as the tool or the model; the list offers the details that make sense to group by and hides the rest (see [Which details are offered](#which-details-are-offered)), which **Show more details** brings back. Add **Only when…** conditions to restrict it to certain values of a detail.
2. **See it** — the chart updates as you go. Choose over time, bars, pie, area, a single number or a table from the selector above the chart; one is suggested for you, and a sentence under the name describes exactly what the chart shows.
3. **Save it** — the name is suggested for you; edit it at the top of the chart and click **Save and add**. The chart goes into the section and is kept under **Saved**, so any report can use it.

**Card board.** At the top of the builder, switch from **Chart** to **Card board** to see individual runs instead of a figure. Choose what each card is (**Conversations**, **Steps** or **Sandboxes**), the field that makes the columns (status, model, user, service or any detail your agent reports) and what each card shows. Each column lists its 20 most recent cards with **Show more**; after 7 columns the remaining values are grouped under **Others**. Clicking a card opens it. In the report email a board shows the total of each column, and alerts cannot use it.

**Delete a saved chart** with the bin next to it under **Saved**. After you confirm, it disappears from every report that uses it and alerts on it stop measuring. This cannot be undone.

**Rename things.** The names come from your agent's code, so a step called `input_guardrail` shows as "Input guardrail". If your team calls it something else you can change it in three places, all editing the same names:

- **Right on the step.** Each step in **I want to see…** has a small pencil. Click it, type the name and press Enter (Esc cancels, empty goes back to the automatic name). A step with your own name has a dashed outline.
- **Customize names**, the button below the four controls: a window with every step and detail, so you can rename several without leaving the builder.
- **Alerts & budget**: the agent's alerts, monthly cost budget and what has fired; the bell at the top right counts what is firing now. See [Alerts and cost budgets](/platform/alerts).
- **Analytics › Data catalog** (in the sidebar): the same names as a full page. Pick a step or a detail from the list on the left (**Steps** and **Attributes** tabs, with a search box) and edit it on the right, where you also see how often it was seen, which saved charts use it and, for details, some example values. Press **Save** to keep a change; an unsaved one is marked **Not saved** in the list, and **Discard** drops it. Without the `catalog:manage` permission you can look but not change anything.

In the list, type the name you want for each step and each detail (the hidden ones stay out until you tick **Show hidden details**). The field shows the automatic name until you write your own; empty it, or press **Reset**, to go back. A new name applies everywhere at once: the builder, its questions, the sentence under the chart, the saved charts and the [reports](#reports), including charts you saved before renaming, because they remember the technical key and not the name. Two steps (or two details) cannot share a name. The names belong to the experiment, so everyone who opens it sees them. You need the `catalog:manage` permission, which the `technical` and `business` roles have.

#### Measuring a number

If your agent records a number on a step — an order total, a rating, the items in a basket, the tokens of a model call — you can add it up or average it without writing a query. Pick a single step; when it has numbers, **Measured as…** also offers **Total of a number**, **Average of a number**, **Lowest value of a number** and **Highest value of a number**. Choose one, then **Of which number?** (the first is proposed). The chart reads "Total of order total in tool calls", you can still split by a detail or add **Only when…** conditions, and the numbers appear as they are, with up to two decimals and no unit.

- Only the steps' **numbers** are offered. An identifier that happens to be numeric (`customer_id`) is not: adding up ids means nothing. Token counts are offered even though they are technical details, and so is a rating from 1 to 5.
- Only the spans that carry a real number take part: an empty value, a text or a span without that detail is ignored. "How many times" still counts every span.
- A number belongs to one step, so picking a second step goes back to counting.
- When a figure like a total goes up, the chart does not mark it as good or bad: only times and failures are judged.
- A saved chart remembers the number it measures, and names you gave in the catalog apply to it. Charts saved before this existed keep working unchanged.
- In the report email, a KPI is one figure for the period: counts and totals are added, the lowest and highest take the lowest and highest, and averages, times and failure rates are averaged.

#### Which details are offered

MemTrace looks at the values of each detail in the selected period and decides, with fixed rules and no AI, what to offer when you split or filter:

| It looks like… | Example | In the list |
|---|---|---|
| **A category**: a few different values | tool, city, model | Offered |
| **A number**: many different values that are numbers | order total, items | Offered |
| **An identifier**: different in almost every step, or named like an id | `customer_id`, uuid, hash | Hidden: a chart would get one bar per value |
| **Free text**: long values | a user message | Hidden |
| **Technical**: instrumentation detail | `memtrace.*`, token counts | Hidden |

**Show N more details** shows the hidden ones; a detail you already picked stays visible. To decide yourself, open **Customize names** or the **Data catalog** page: each detail shows what it looks like, how many different values it has and, if hidden, why. Its selector offers **Automatic**, **Always show** and **Always hide**. Your choice wins over the automatic one, applies to the whole experiment and needs the `catalog:manage` permission. A rating from 1 to 5 counts as a category even though its values are numbers. **Reset** on a name does not undo an **Always show** or **Always hide**.

While you build, the chart also shows the overall figure compared with the previous period of the same length (for example "4.9% ▲ +2.3 pts vs previous period"). When you split failure rates or times by a detail and one value stands out, a highlight tells you which one ("refund_lookup fails 2.3× more than the others").

## Evaluations

**Evaluations** opens **Runs**, every run uploaded by the SDK; **Datasets**, the versioned sets of examples your agent is evaluated against; and **Quality trends**, which answers whether your agent is getting better or worse: a verdict on top, a card per evaluator (latest pass rate, change and target), the pass rate over runs and the list of runs with each evaluator's score. The arrows compare the latest run with the previous one by default; **Compare with** switches the reference to the average of the other runs in the range or to a specific run. Click a run to open its detail. To compare two runs, tick them in the Runs list (only completed runs can be compared) and choose **Compare runs**: it opens **Evaluations → Quality trends → Compare runs**, with the first run you ticked as the baseline. See [Datasets & offline evals](/platform/evaluation).

## Review

**Review** is a single screen. It opens on the queues **Assigned to me**, with how many conversations are waiting for you and a **Continue reviewing** button that jumps into the first queue with pending work. Below it, each queue shows its progress. Two filters at the top switch between **Assigned to me** and **All queues**, and between **Active** and **Archived** (the ones that were put away). The filters are kept in the URL, so you can share or bookmark a view. Open one to review conversations one at a time. Labels can also be added to any trace from its **Annotate** panel. See [Annotations & review](/platform/annotations).

## Your photo

MemTrace shows your Google or Microsoft photo, refreshed each time you sign in. If there is none, it asks you to upload one every time you open it, until you do.

To upload, change or remove it, open your user menu (bottom left) › **My photo**. JPG, PNG or WebP; it is cropped to a square. A photo you upload takes priority over the Google or Microsoft one. Anyone signed in to your MemTrace can see it.

## Language

The dashboard is available in English and Spanish. It starts in your browser's language; change it any time from the user menu (**Language**) and your choice is remembered. The interface is fully available in both languages; dates and numbers follow the chosen language.

## Theme

The dashboard supports light and dark themes, switched from the user menu.

An `org_admin` can brand the dashboard for the whole organization in **Settings → Organization → Appearance**, with a live preview:

- **Preset themes** (**Mediterranean**, **Ocean**, **Forest**, **Graphite**) that fill in colors, corners and font; adjust them afterwards if you like.
- **Accent color** and **secondary color** (used for highlights).
- **Corner style**: **Default**, **Sharp**, **Soft** or **Round**.
- **Font**: **Default**, **System**, **Serif** or **Humanist** (system fonts, nothing is downloaded).
- **Assistant**: the name shown in the chat, which views are available and which one opens by default, plus its **avatar** (JPG, PNG or WebP; saved as soon as you upload it) and a **welcome message** of up to 200 characters shown when a chat is empty.
- **Chart palette**: **Mediterranean**, **Colour-blind safe** or **Sober**.

The MemTrace logo and the span and status colors do not change. The chat with an assistant uses the same colors, corners and font.

### Assistant views

The chat with an assistant (the **Talk** button) can be shown in three ways: a floating **bubble**, a **side panel** that moves the page aside instead of covering it, or **full screen** in a new browser tab. Use the icons in the chat header to switch between the views your organization allows; your choice is saved to your account, so it follows you to other browsers. You can also set it, or go back to your organization's default, from the user menu (**Preferences**). Switching to full screen keeps the current conversation.

## Harnesses

Coding agents and agent harnesses (Weldon, and others as they are connected) report more than model calls: tasks, approvals, sandboxes and changes. MemTrace treats one harness session as a conversation, so they appear in **Conversations** with nothing extra to set up. A conversation counts as a harness conversation when its spans come from a known harness (`service.name` is `claude-code`, `opencode`, `pi`, `codex` or `weldon`) or carry `weldon.*` attributes; the harness is the spans' `service.name`. Spans from other harnesses still appear as conversations, just without the Harness label. Which harness-specific details (permissions, sandboxes) you see depends on what each harness reports.

In the list, the **Harness** column shows which harness produced each conversation (a dash when none), and how many actions it stopped (*2 denied*: commands that were refused outside a sandbox and task results that were rejected). When at least one conversation has a harness, a **Harness** dropdown appears next to the code-version one and keeps only that harness's conversations; the choice is kept in the URL.

### Harness data in a conversation

When a conversation comes from a harness, its panel header also shows the harness name, how many sandboxes were used and how many permissions were denied. There is no separate view: in **Technical**, pick a span and, under its detail, **Reported by the harness** lists everything that span reports outside the common core (`gen_ai.*`), grouped by prefix (`container`, `vcs.ref`, `weldon.sandbox`, `weldon.task`...). The block starts closed, as one line with the number of groups and fields; open it and then each group to see its values. Values that are JSON (like the full message list some frameworks report) are shown indented, with a copy button. Each harness shows its own fields without MemTrace needing to know them in advance, and the block only appears when the span has any.

### Questions about a harness

When a harness sends the attributes MemTrace knows (refused commands, the container a command ran in, the network policy), the chart builder offers extra starting questions: *Which tasks had commands refused?*, *How many commands ran in each sandbox?* and *How open was the network for commands?*. They are ordinary charts: you can adjust, save them and place them in a report like any other, and group by any other attribute the harness reports.

### Sandboxes

**Sandboxes** (under *Observe*) lists the isolated containers where harnesses ran their work: which ones were created, which still exist and what was done in each. They are listed in one table, in pages of 50: tabs by state (each with how many there are), a search by sandbox or task, and **Filters** for the harness, **Denied only** and the order (last signal, commands or refused commands). Click a row to open its console right under it, showing in order what the harness did: commands, and the ones the person refused. You can search in its output, keep **Errors and denied only**, **Copy** what you see and open the conversation. Click the row again to close it.

MemTrace does not see the container; it only knows what the harness reports. The state is therefore the **last signal received**: *In use* (created, started or kept), *Stopped* (the harness stopped it) or *No signal* (the harness left it in use and has said nothing for more than 30 minutes, so it may still be alive, may have been deleted, or the harness may have closed). A sandbox removed outside a session is not reported as deleted: it goes quiet and ends up as *No signal*. While there are no sandboxes yet, the page shows a short guide instead (the three states and how to connect a harness) and hides the table. Opening a sandbox shows the arguments of its commands, so it needs the same permission as reading spans.

## Code version

Every trace shows the **commit** of the code that produced it: in the header of the conversation panel (Technical view) (a link to the commit when the assistant declares its repository), and under the trace id in the traces list. In **Conversations** the **Code version** filter lists the commits that produced traces in the selected range, with how many traces each one has, and keeps only the conversations and traces of the one you pick. When the assistant declares its repository, the ↗ next to each version opens that commit. Traces without a commit are still listed; they just have no version. Both OTel names are read for the commit: `vcs.ref.head.revision` (current) and `vcs.repository.ref.revision` (the one the MemTrace SDKs send). See [Code version on every trace](../library/configuration#code-version-on-every-trace) to make your assistant send it.
