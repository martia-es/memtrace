# Dashboard

The dashboard organizes what your agents did as a hierarchy: **conversations → traces → spans**. It is built so that someone from the business side can see how an assistant is doing at a glance, and an engineer can open the same screen and go down to the exact span.

## Navigation

The sidebar groups its entries by what you want to do, under three small headings, plus **Workspace** and **Settings** at the bottom:

| Heading | Entry | What it is for |
|---|---|---|
| **Observe** | **Overview** | How the assistant is doing right now, and what needs attention |
| | **Conversations** | Browse and read what your assistants did |
| | **Analytics** | Dig deeper: **Breakdown**, **Compare agents**, **Charts** and **Reports** |
| **Watch** | **Alerts & budget** | Rules that warn you, the monthly cost budget and what has fired |
| **Improve** | **Review** | Your inbox of conversations waiting for a human review |
| | **Prompts** | Versions of your prompts and where each one runs |
| | **Evaluations** | **Datasets**, their **Runs** and the **Quality trends** |
| **Workspace** | **Assistants**, **Model pricing** | Catalog of assistants and price and quality score per model, see [Model pricing and quality](/platform/model-pricing) |

The **experiment** selector at the top of the sidebar switches between the agents you have access to. The badge next to **Review** is the number of items waiting for review.

**Settings** replaces the sidebar with the sections of your organization instead of opening tabs: **Experiments** and **Members** (Workspace), **Approvals** and **Data protection** (Governance), and **Partners**, **Identity** and **Appearance** (Organization). Only an `org_admin` sees all of them; everyone else sees **Experiments**. The sidebar slides in with an **Organization settings** label above the organization name so you can tell you've left the normal menu; **Back to app** at the top returns you to it.

## Conversations

By default the list shows one row per conversation: traces that share the same conversation id (see [Conversations](/library/conversations)) are grouped together. Switch to **Traces** to see every run of your agent as its own row. Use the search box to find conversations (or traces) by text in the captured input or output; it needs message content capture enabled. Under each conversation, a one-line sentence says what happened in plain language: *The answer failed: the tool get_coordinates returned an error*, *A guardrail stopped the message before the agent answered*, *Used get_weather to answer*, *Answered directly, without tools*. It is red when the answer failed and amber when something went wrong but the agent still answered. It comes from fixed rules over the conversation's steps, with no AI involved, and every column stays as it was. When nothing shows up, the page tells you why: if filters are hiding everything it offers **Clear filters**; if the range is simply empty it suggests wider ranges, and a collapsed **Connect your agent** guide (open by default from 7 days) walks you through sending your first traces.

- **Quick views.** **All**, **With errors** and, in the Traces view, **Slow (≥ 5 s)** are shortcuts to the filters you use most. The time range, live refresh and the summary figures sit above the list.
- **Readable rows.** Each conversation is named after the user's first message (the id stays underneath) and shows its cost. If the agent did not capture content, the id is the name and the cost shows only when the model has a known price.
- **Traces per conversation.** Next to each name, a label such as **3 traces** says how many runs the row groups. Rows that group more than one look like a stack of sheets.
- **Preview.** Click a row to read it in a panel on the right without leaving the list: the messages of a conversation (requires [content capture](/library/configuration#privacy-and-content-capture)) or the input and output of a trace, with its main figures. Double-click a row, press Enter, or choose **Open full view** to open it.
- **Resizable preview.** Drag the left edge of the panel to make it wider (or focus it and use the left/right arrow keys); double-click the edge to go back to the default width. The width is remembered in your browser.
- **Timeline under each reply.** Below every assistant reply, a thin line shows where the time of that turn went, as sequential steps: guardrails, model calls, tools. Each step is as wide as its duration, with its name and time underneath; hover a step for details. Click the line (or the **Timeline** header) to expand it into the steps with what ran inside each one — for example the checks of a guardrail — a time axis, and the slowest step highlighted. **Open in trace** jumps to the full trace. Wrapper spans such as the agent run are looked through, and a guardrail counts as one step when its name or `step_type` contains `guardrail` (see [Tracing steps](/library/tracing)).

Open a conversation to see its turns in order, as a table or as a unified span tree.

## Traces

One trace is one run of your agent. The Traces list shows the root span, input and output preview, start time, duration, tokens, status and the conversation it belongs to. If the run failed before the agent produced an answer (for example, the model call returned a quota error after a tool had already run), the Output column shows the error message in red instead of the tool's result.

A trace has two tabs:

- **Conversation** reads the messages like a chat: what the user asked and what the assistant answered, without ids or raw JSON. Between the two, **How the answer was built** lists the steps behind the reply: the guardrails it passed, the passages it retrieved from the knowledge base (with their source and score, and a *Low match* flag under 0.5), the tools it called (what it asked and what it returned, or what went wrong) and the reply it wrote. Retrievals, tools and failed steps start open; **Expand all** opens the rest. If you can see the technical trace, each step links to its span with **Open in technical trace**. Passage text and tool data appear only when [content capture](/library/configuration#privacy-and-content-capture) is on.
- **Technical trace** is the span tree with timings and, next to it, the selected span's input, output and metadata. This is the default. A strip on top sums up the trace (spans, model calls with tokens and cost, tools, guardrails, errors) and points to the **slowest step**. The chips filter the tree to one kind of step (model calls, tools, retrieval, guardrails or errors), and **Group guardrails** folds the checks of each guardrail into one row. A tool's arguments and result are shown as a table (a list of objects becomes a small table); switch the panel to **JSON** for the raw data.

**Annotate**, **Add to queue** and **Add to dataset** are available from the header.

If the people using your agent voted 👍/👎 on the answer (see [User feedback](/library/feedback)), a colored strip under the header shows the votes and their comments: green when 👍 win, red when 👎 win. A badge tells you whether the users agree with your reviewers; **Disagrees with the reviewers** is the most interesting case, because it can mean your review rubric misses what users care about. The Traces and Conversations lists have a **User feedback** column, and the Summary shows **User satisfaction** (% of 👍) with *Needs attention* items for 👎 and for those disagreements.

## Spans

Each span is a step: an LLM call, a tool, a retriever or an agent. Spans are color-coded by kind, and an LLM span shows model, provider, token counts, finish reason and, if captured, the messages. Errors show the status message.

## Overview

The sidebar groups its pages in submenus. **Overview** is the summary page; **Analytics** opens **Breakdown**, **Compare agents**, **Charts** and **Reports**; each one is its own page with its own link, so you can bookmark or share it. The time range applies to all of them: from 15 minutes to **1 year** (presets 15 min, 1 h, 6 h, 24 h, 7 d, 30 d, 90 d and 1 y, or a custom range of up to 365 days). The range you pick is kept while you move between pages, switch experiment or go to another section, until you change it or close the browser tab. Traces older than the [retention period](data-protection#how-long-traces-are-kept) of the agent no longer exist, so a longer range shows only what is kept. In **Errors**, the comparison with the previous period is hidden when that period is older than the retention.

### Summary

It starts with a plain statement of health ("Your assistant is healthy", "Some executions are failing" or "Your assistant needs attention") and one card per key figure, each with a small trend: conversations, success rate, response time p95, errors and cost. With fewer than 20 executions in the range, the banner says "Small sample" instead of passing a verdict and the trend lines are hidden, because a percentage over a handful of runs says little.

For ranges longer than about two and a half days, Overview and Errors are built from hourly totals kept ready in advance, so long ranges load fast. New data still shows up on the next refresh. In those ranges each chart point covers whole hours and the response time percentiles are close estimates (within about 2 %); counts, tokens and cost are exact.

### Goals

A goal is a limit you choose for **errors**, **response time p95** or **cost**. The matching card shows a light next to its name: green **On track**, amber **Close** (90 % of the limit or more) or red **Over goal**, and a line with the limit, for example "Goal under 3 % · now 7 % (24 hours)". The light always looks at the last 24 hours, whatever time range you picked, so the number on the card and the number in the goal line can differ. Click the line to open [Alerts](/platform/alerts).

Goals are not a separate feature: the errors and response time goals are [alerts](/platform/alerts) on error rate and latency, and the cost goal is the monthly cost budget. Changing one changes the other.

The first time you open an agent that has no goals, the page offers **Turn on starter goals**: errors under 3 % and response time p95 under 5 s over the last 24 hours. Cost needs a monthly budget, which only you can choose. You need the `alert:manage` permission to turn goals on; without it you see the lights only when someone has set them.

Next to the **Activity** chart (conversations, errors and p95 latency over the range) sits **Needs attention**.

It lists what is worth a look, each with a direct action: executions that ended with errors, tools that fail in at least 2% of their calls, traces that a reviewer rated low (a "No" on a yes/no label, or a score below the middle of its range), and items waiting for review. When nothing needs attention it says so.

Once the agent has some spend this month, **Spend this month** shows below that: the cumulative spend of the calendar month, the budget line and a dotted projection to the end of the month, with the day the current pace would cross the budget. Hover a day to see what was spent that day and the running total; while the month has no spend, the card shows the figures only, without a chart. It always covers the whole month, whatever time range you picked, because the budget is monthly. The projection is the same one that sends the forecast email (it starts on the third day), and the card says whether you are **On track**, **Forecast over budget** or **Exceeded** (**No budget set** when there is none). Next to it, **Where it goes** splits that spend by user, prompt version or environment (the same split as [Breakdown](#breakdown)); users need [`memtrace.user(...)`](/library/users) in the agent. With a [monthly cost budget](/platform/alerts#monthly-cost-budget) the card also draws the budget line and says whether you are on track; without one it shows the spend and the forecast only, and offers **Set a budget →** to anyone with the `alert:manage` permission. The daily cost is kept up to date for every active agent, refreshed about every half hour.

At the bottom, three cards: **Models** (p95 latency and cost per model), **Human review quality** (average reviewer score per criterion, from completed review queues; visible to technical profiles) and **Latest evaluation runs** (most recent runs with their first evaluator's result).

Below, when anything failed, **What is going wrong** explains the failures by cause in plain language, without reading traces: *AI provider usage limit reached*, *A service took too long to respond*, *An external service was unavailable*, *Access or credentials problem*, *Conversation too long for the model*, *Answer blocked by safety filters*, and so on. Each cause shows how many conversations it affects (and what share of the total), when it last happened, which tools or models are involved, and whether it grew or shrank compared with the previous period of the same length. Click a cause to see what it means, what to do and who to ask, plus the technical detail for your technical colleagues. Failures that match no known cause appear as *A tool failed for an unrecognised reason*; the technical team can use the detail to add a rule for them. Only the deepest failing step of each execution is counted, so one broken tool is not counted again in the steps that contain it. No AI is involved: the causes come from a fixed set of rules.

### Compare agents

Puts two experiments side by side over the same time range. They are different agents that evolve on their own, not two versions of the same one, so the page always uses their names: the selected experiment (the one in the selector at the top left) and the one you choose in **Compare with**. Use the swap button to exchange them. It requires access to at least 2 experiments. To compare versions, environments or users of the same agent, use [Breakdown](#breakdown); to compare two versions of a prompt, see the **Changes** tab in [Prompts](/platform/prompts).

- **Verdict**: one sentence on how the second experiment differs from the first (for example "vueling_faqa is cheaper and faster, but failing more often than weather-assistant") and how many metrics are better, worse or neutral for it.
- **"second compared with first"**: one bar per metric (cost, tokens, latency p50/p95/p99, error rate, conversations, executions) showing the % change. Green is better, red is worse, grey is neutral. Lower cost, tokens, latency and error rate count as better; conversations and executions are volume, so they are never good or bad. Changes under 5% are shown as neutral to avoid highlighting noise.
- **Cost per execution** and **Input vs output tokens** (for each agent, what share of its tokens is the prompt and what share is the answer).
- Overlaid charts for executions, tokens and latency p95: A is a solid line, B a dashed one.

### Breakdown

The same figures as **Summary**, split by prompt version or environment: every version of your agent in one table, so you can decide what to promote without opening prompt after prompt. Choose how to group the rows with **Group by** at the top of the card:

- **Prompt version** (`weather-system v3`): one row per version that had traces in the range. The **Runs in** column lists the environments where it ran. Needs the agent to read its prompt with [`memtrace.prompts`](/library/prompts).
- **Environment** (`dev`, `pre`, `pro`): one row per environment, with the prompt versions each one runs. Needs the agent to set its environment in the SDK configuration. Environments run different versions on purpose, so you can see an improvement in `pre` before promoting it to `pro`.
- **User** (`user-7`): one row per end user, so you can see what each one costs. Needs the agent to wrap each request in [`memtrace.user(...)`](/library/users) with an opaque id. The **Runs in** column lists the environments where that user was served.

Each row shows its traces, error rate, p95 latency, cost per trace, total cost, a 7-day error trend and the 👍 rate from [user feedback](/library/feedback). The number after **±** is the 95 % margin of the error rate. When the margins of two rows overlap, the difference may be noise, so do not act on it. Rows with fewer than 20 traces are dimmed. Costs marked **≥** are a minimum, because some model has no price in the [price catalog](/platform/dashboard); the page says how many tokens are left without price. Traces from the prompt playground do not count.

Breakdown compares rows of **one agent**; for two different agents use [Compare agents](#compare-agents). It always compares **two at a time**: a baseline (**A**) against a candidate (**B**). Two slots above the table show what is still missing. Click a row to set it as A, then click another to set it as B; the dotted circle in each row shows the letter it would get. A is always turquoise and B always terracotta, the colors of the tool (also in dark mode): the slot, the circle, the highlighted row and the figures of the comparison, where the value on the left is A's and the one on the right is B's. Click a picked row again to clear it, or click a third row to replace B. As soon as both are set you get the change in errors, latency, cost and 👍 rate from A to B, each with a note on how far to trust it. With a single version there is nothing to compare, so the page says how to get a second one.

A banner appears only when the worst and best rows are far enough apart to be reliable; **Pick … as B** on it fills A and B for you. **Open in Charts** goes to the chart builder, and **Export CSV** downloads the table with the raw figures.

### Charts

A builder for charts over what your assistant does — model calls, tool calls and your own [custom steps](/library/tracing#custom-step-trees-fine-grained-non-llm-steps). It never requires writing a query, and it uses plain names (for example "Model calls" or "Tool calls") instead of technical ones.

**Start from a question.** The first thing you see is a list of questions such as "Which tools fail the most?" or "How many model calls do I make each day?", each one showing how much data it is based on. Picking one fills the chart in for you. They only appear when your traces contain the data they need, and each custom step you instrumented gets its own "how often does it happen / fail" questions. Once you start building, the questions shrink to a row of pills so you can switch at any time.

Or build one from the panel on the left, with the result on the right. The four controls are closed rows that show their current value (for example **Measured as… How many times**); click a row to change it. The chart stays in view while you scroll.

1. **I want to see…** — pick what happened (found in your traces for the selected time range, with how many times it happened). Pick several to compare them in one chart, for example your input guardrail and your tool calls: you get one line or bar per step, all measured the same way. Splitting by a detail and **Only when…** conditions apply to a single step, so they are available again when you pick just one. **Measured as…** how many times, how long it takes (average or in the slowest 5%), the % that fail or, when the step carries numbers, the **total**, **average**, **lowest** or **highest** of one of them (see [Measuring a number](#measuring-a-number)). Optionally **split by** a detail such as the tool or the model; the list offers the details that make sense to group by and hides the rest (see [Which details are offered](#which-details-are-offered)), which **Show more details** brings back. Add **Only when…** conditions to restrict it to certain values of a detail.
2. **See it** — the chart updates as you go. Choose over time, bars, pie, area, a single number or a table from the selector above the chart; one is suggested for you, and a sentence under the name describes exactly what the chart shows.
3. **Save it** — the name is suggested for you; edit it at the top of the chart and click **Save to Metrics**. The chart appears under **Saved charts** every time you open the page, and can be added to a report (below).

**Rename things.** The names come from your agent's code, so a step called `input_guardrail` shows as "Input guardrail". If your team calls it something else you can change it in three places, all editing the same names:

- **Right on the step.** Each step in **I want to see…** has a small pencil. Click it, type the name and press Enter (Esc cancels, empty goes back to the automatic name). A step with your own name has a dashed outline.
- **Customize names**, the button below the four controls: a window with every step and detail, so you can rename several without leaving the builder.
- **Alerts & budget**: the agent's alerts, monthly cost budget and what has fired; the bell at the top right counts what is firing now. See [Alerts and cost budgets](/platform/alerts).
- **Analytics › Charts › Data catalog** (the link above the builder): the same list as a full page with a search box. Edits there are held until you press **Save changes** (or **Discard** to drop them); rows with pending changes are marked on the left. Without the `catalog:manage` permission you can look at it but not change it.

In the list, type the name you want for each step and each detail (the hidden ones stay out until you tick **Show hidden details**). The field shows the automatic name until you write your own; empty it, or press **Reset**, to go back. A new name applies everywhere at once: the builder, its questions, the sentence under the chart, the **Saved charts** and the [reports](#reports), including charts you saved before renaming, because they remember the technical key and not the name. Two steps (or two details) cannot share a name. The names belong to the experiment, so everyone who opens it sees them. You need the `catalog:manage` permission, which the `technical` and `business` roles have.

#### Measuring a number

If your agent records a number on a step — an order total, a rating, the items in a basket, the tokens of a model call — you can add it up or average it without writing a query. Pick a single step; when it has numbers, **Measured as…** also offers **Total of a number**, **Average of a number**, **Lowest value of a number** and **Highest value of a number**. Choose one, then **Of which number?** (the first is proposed). The chart reads "Total of order total in tool calls", you can still split by a detail or add **Only when…** conditions, and the numbers appear as they are, with up to two decimals and no unit.

- Only the steps' **numbers** are offered. An identifier that happens to be numeric (`customer_id`) is not: adding up ids means nothing. Token counts are offered even though they are technical details, and so is a rating from 1 to 5.
- Only the spans that carry a real number take part: an empty value, a text or a span without that detail is ignored. "How many times" still counts every span.
- A number belongs to one step, so picking a second step goes back to counting.
- When a figure like a total goes up, the chart does not mark it as good or bad: only times and failures are judged.
- A saved chart remembers the number it measures, and names you gave in the catalog apply to it. Charts saved before this existed keep working unchanged.
- In the report email, a chart over time is summarized with one figure per series: counts and totals are added, the lowest and highest take the lowest and highest, and averages, times and failure rates are averaged over the period (previously these were added up, which gave figures like a 35 % failure rate for a 5 % daily one).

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

### Reports

A report groups several of your saved custom charts into one named view, laid out on a free grid — you choose where each chart sits and how big it is. Open **Analytics → Reports** and click **+ New report** to create one. The page lists every report, and each one opens on its own page that any teammate with access to this experiment also sees (same visibility as a saved chart).

Click **Edit layout** on a report's page to drag and resize its charts, or add more from your already-saved charts — nothing is duplicated, a report only arranges charts you saved in Charts, so editing a chart there updates it everywhere it's used. **Save layout** commits the arrangement; **Cancel** discards it.

**Send by email** sends everyone you list a text summary of the report — one table of values per chart, recomputed at send time — directly to their inbox. There's no PDF or image attachment yet; it's a quick way to share current numbers without opening the dashboard.

## Evaluations

**Evaluations** opens **Runs**, every run uploaded by the SDK; **Datasets**, the versioned sets of examples your agent is evaluated against; and **Quality trends**, how scores evolve across runs. To compare two runs, tick them in the Runs list (only completed runs can be compared) and choose **Compare runs**: it opens the comparison under **Evaluations → Quality trends**, with the first run you ticked as the baseline. See [Datasets & offline evals](/platform/evaluation).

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

- **Accent color** and **secondary color** (used for highlights).
- **Corner style**: **Default**, **Sharp**, **Soft** or **Round**.
- **Font**: **Default**, **System**, **Serif** or **Humanist** (system fonts, nothing is downloaded).
- **Assistant**: the name shown in the chat, which views are available and which one opens by default.

The MemTrace logo and the colors of charts and spans do not change. The chat with an assistant uses the same colors, corners and font.

### Assistant views

The chat with an assistant (the **Talk** button) can be shown in three ways: a floating **bubble**, a **side panel** that moves the page aside instead of covering it, or **full screen** in a new browser tab. Use the icons in the chat header to switch between the views your organization allows; your choice is remembered in this browser. Switching to full screen keeps the current conversation.

## Code version

Every trace shows the **commit** of the code that produced it: next to the status in the trace detail (a link to the commit when the assistant declares its repository), and under the trace id in the traces list. In **Conversations** the *All versions* dropdown lists the commits that produced traces in the selected range, with how many traces each one has, and keeps only the conversations and traces of the one you pick. Traces without a commit are still listed; they just have no version. See [Code version on every trace](../library/configuration#code-version-on-every-trace) to make your assistant send it.
