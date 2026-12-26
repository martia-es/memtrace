# Reports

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

## Charts in a report

Charts are created from a report (**+ Add block → Chart** or **KPI → Create new**), with a builder for charts over what your assistant does — model calls, tool calls and your own [custom steps](/library/tracing#custom-step-trees-fine-grained-non-llm-steps). It never requires writing a query, and it uses plain names (for example "Model calls" or "Tool calls") instead of technical ones.

**Start from a question.** The first thing you see is a list of questions such as "Which tools fail the most?" or "How many model calls do I make each day?", each one showing how much data it is based on. Picking one fills the chart in for you. They only appear when your traces contain the data they need, and each custom step you instrumented gets its own "how often does it happen / fail" questions. Once you start building, the questions shrink to a row of pills so you can switch at any time.

Or build one from the panel on the left, with the result on the right. The four controls are closed rows that show their current value (for example **Measured as… How many times**); click a row to change it. The chart stays in view while you scroll.

1. **I want to see…** — pick what happened (found in your traces for the selected time range, with how many times it happened). Pick several to compare them in one chart, for example your input guardrail and your tool calls: you get one line or bar per step, all measured the same way. Splitting by a detail and **Only when…** conditions apply to a single step, so they are available again when you pick just one. **Measured as…** how many times, how long it takes (average or in the slowest 5%), the % that fail or, when the step carries numbers, the **total**, **average**, **lowest** or **highest** of one of them (see [Measuring a number](#measuring-a-number)). Optionally **split by** a detail such as the tool or the model; the list offers the details that make sense to group by and hides the rest (see [Which details are offered](#which-details-are-offered)), which **Show more details** brings back. Add **Only when…** conditions to restrict it to certain values of a detail.
2. **See it** — the chart updates as you go. Choose over time, bars, pie, area, a single number or a table from the selector above the chart; one is suggested for you, and a sentence under the name describes exactly what the chart shows.
3. **Save it** — the name is suggested for you; edit it at the top of the chart and click **Save and add**. The chart goes into the section and is kept under **Saved**, so any report can use it.

**Delete a saved chart** with the bin next to it under **Saved**. After you confirm, it disappears from every report that uses it and alerts on it stop measuring. This cannot be undone.

**Rename things.** The names come from your agent's code, so a step called `input_guardrail` shows as "Input guardrail". If your team calls it something else you can change it in three places, all editing the same names:

- **Right on the step.** Each step in **I want to see…** has a small pencil. Click it, type the name and press Enter (Esc cancels, empty goes back to the automatic name). A step with your own name has a dashed outline.
- **Customize names**, the button below the four controls: a window with every step and detail, so you can rename several without leaving the builder.
- **Alerts & budget**: the agent's alerts, monthly cost budget and what has fired; the bell at the top right counts what is firing now. See [Alerts and cost budgets](/platform/alerts).
- **Analytics › Data catalog** (in the sidebar): the same names as a full page. Pick a step or a detail from the list on the left (**Steps** and **Attributes** tabs, with a search box) and edit it on the right, where you also see how often it was seen, which saved charts use it and, for details, some example values. Press **Save** to keep a change; an unsaved one is marked **Not saved** in the list, and **Discard** drops it. Without the `catalog:manage` permission you can look but not change anything.

In the list, type the name you want for each step and each detail (the hidden ones stay out until you tick **Show hidden details**). The field shows the automatic name until you write your own; empty it, or press **Reset**, to go back. A new name applies everywhere at once: the builder, its questions, the sentence under the chart, the saved charts and the [reports](#reports), including charts you saved before renaming, because they remember the technical key and not the name. Two steps (or two details) cannot share a name. The names belong to the experiment, so everyone who opens it sees them. You need the `catalog:manage` permission, which the `technical` and `business` roles have.

### Measuring a number

If your agent records a number on a step — an order total, a rating, the items in a basket, the tokens of a model call — you can add it up or average it without writing a query. Pick a single step; when it has numbers, **Measured as…** also offers **Total of a number**, **Average of a number**, **Lowest value of a number** and **Highest value of a number**. Choose one, then **Of which number?** (the first is proposed). The chart reads "Total of order total in tool calls", you can still split by a detail or add **Only when…** conditions, and the numbers appear as they are, with up to two decimals and no unit.

- Only the steps' **numbers** are offered. An identifier that happens to be numeric (`customer_id`) is not: adding up ids means nothing. Token counts are offered even though they are technical details, and so is a rating from 1 to 5.
- Only the spans that carry a real number take part: an empty value, a text or a span without that detail is ignored. "How many times" still counts every span.
- A number belongs to one step, so picking a second step goes back to counting.
- When a figure like a total goes up, the chart does not mark it as good or bad: only times and failures are judged.
- A saved chart remembers the number it measures, and names you gave in the catalog apply to it. Charts saved before this existed keep working unchanged.
- In the report email, a KPI is one figure for the period: counts and totals are added, the lowest and highest take the lowest and highest, and averages, times and failure rates are averaged.

### Which details are offered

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
