# Prompts

The place where the prompts of your agents live, with their history. A prompt belongs to the organization and is associated with one or more agents, so you can filter by agent and share one prompt between several of them.

## The list: what is live

One white table with a row per prompt and fragment: the **name** with an icon and its type (*Prompt* or *Fragment*), the **latest** version and, for `dev`, `pre` and `pro`, the version each tag points to, with a dot: teal when it is in sync, orange when it is behind the latest version (*3 behind*). A dash means that environment has no tag yet. Hover a row to see **Open →**.

Narrow the list with the **All / Prompts / Fragments** switch and the status chips (*Behind in PRO*, *Not released*, *In sync*; click a chip again to clear it); both are kept in the link. The table assumes the usual `dev`, `pre` and `pro` environments; any other tag is listed next to the name. **Show archived** is in the **⋯** menu. **+ New prompt** and **+ New fragment** are at the top.

## Versions

Every save creates a new, **immutable version**, identified by a short **hash of its text** (like `7f3a9c2`, as in git): the text, the variables it uses, who saved it, when and a message about what changed. Versions are never edited or deleted, so you can always see exactly what ran at any moment. Saving a text identical to the latest version is rejected: there is nothing to version. Two versions with the same text share the same hash. The version number (`v1`, `v2`…) still exists: hover a hash to see it, and use it in links and in the SDK.

Variables are written `{{city}}`; MemTrace detects them when you save and lists them on the version.

A prompt page has two columns. On the left, the environments and, below them, the list of versions. On the right, the version you picked.

**Environments** (top left): one card per environment (`dev`, `pre`, `pro`) with the version it runs, whether it is *up to date* or *N versions behind*, and what the agents report (*agent on v9*, or *no agent has reported it yet*). Inside a card that is behind, **Promote vN** moves that environment to the latest version (or **Request approval** when the step needs one). The **⋯** button of a card opens its options: the agent's state, a reason, **Point to…** any version and **remove the tag**. **Versions** (below): a timeline you can search by hash (`7f3a`), number (`12`) or a word of the message, grouped by month, with its tags, who created it and where it runs.

**On the right**, the version you picked, with **Edit as new version**, your **custom tags** as chips with a tag icon (**New tag** adds one) and four tabs:

- **Prompt**: the text at full width, with numbered lines and highlighted `{{variables}}`. A thin bar under it lists the variables and the fragments the version includes, and a folded **Dependencies** map shows the rest.
- **Changes**: the text diff against any other version.
- **Performance**: how the version you picked behaves on real traces (last 24 hours, 7 or 30 days) against another one, by default the version it came from. You get errors, p95 latency, cost per trace, 👍 rate and your evaluators, each saying whether it got better or worse. For errors it also says whether the difference is reliable (the 95 % ranges of the two versions do not overlap). Below, the errors day by day and what failed in this version. **Open the traces in Conversations** takes you to the traces behind the numbers.
- **Test**: run the real agent with **A message**, or start from **A failed trace**.

Everything that is not about one version opens in a single side panel, **Release rules**, from the top (it shows how many requests are pending): the promotion policy, the approvals and the history of every tag move, newest first. Old links with `?tab=` still open the right view.

To change a prompt, open a version and press **Edit as new version**. The new version remembers the one it started from, which is what **Changes** uses by default.

**Changes** shows two versions side by side, line by line, with line numbers and a summary (*2 lines rewritten, 1 added*): red is what was removed, green what was added. You can compare the selected version with any other.

## Tags: which version runs where

A tag is a label that points to one version. The tags `dev`, `pre` and `pro` (the environments of your organization) say which version each environment uses; you can also create **custom tags** such as `canary` or `test`.

- Moving a **custom tag** needs `prompt:write` and no approval.
- Moving an **environment tag** (`dev`, `pre`, `pro`) needs `prompt:promote`, which the `technical` role has by default.
- Each move is saved in the **history** of the prompt: from which version to which, who did it, when and the reason you wrote. The author is shown as their name (or email if they have no name).
- A version can be retrieved by number (`3`) or by tag (`pro`), also through the [API](./api#prompts).
- **A custom tag is a channel with your own name.** An agent follows it with `memtrace.prompts.get("weather-system", tag="canary")` and receives the version it points to, so moving the tag updates the agent without a redeploy. In the **Custom tags** row under the environment cards, each tag is a chip with the number of agents that follow it; click it to see them (environment, running version, last report) and to move or remove it, and use **+ New tag** to tag the version you are looking at. A tag no agent has reported says so, with the line to paste in the agent and a **Copy** button. Names use lowercase letters, digits, `-` and `_`, start with a letter and have up to 32 characters; `dev`, `pre` and `pro` are environments and cannot be created here. The agent chooses its tag in its code; choosing it from this page is not available yet.

## Archive instead of delete

**Archive** hides a prompt from the list (show it again with *Show archived*) and blocks new versions and tag moves. Nothing is lost: **Restore** brings it back with its whole history. A prompt name cannot be reused inside an organization, even if the old one is archived.

## Who can do what

| Permission | What it gives |
|---|---|
| `prompt:read` | See prompts, versions, compare them and read the tag history. Every role has it |
| `prompt:write` | Create prompts, save versions, move free tags, archive and restore |
| `prompt:promote` | Move the environment tags (`dev`, `pre`, `pro`) |
| `prompt:approve` | Approve or reject [approval requests](#approvals-a-second-opinion-before-a-change). `technical` and `business` have it |
| `approval:manage` | Define the approval rules of the organization and of its experiments. `org_admin` has it |

Permissions apply to the organization role or to the role in any agent the prompt belongs to. See [Roles & permissions](./roles-and-permissions).

## Use them from your agent

The [Python SDK](/library/prompts) reads the prompt of an environment with `memtrace.prompts.get("weather-system")` and keeps following its tag: you move `pro` here and the agent switches within seconds, without a redeploy. Each use is written on the trace, so you can filter the traces (and spans) of a version.

## What really runs

Each environment card says what the agents report for it, and its **⋯** options give the detail: the version each agent reports to be using. *Up to date* means it runs the version its tag points to; *Catching up* means the tag moved and the agent has not picked it up yet (it takes up to 30 seconds, or longer if some replica is stale); *Fixed version* is an agent that asked for a version number instead of a tag; *Not reporting* means it has not reported for 15 minutes. In the version list, a version running somewhere says **Running in pro**. Agents report only when they read their prompt with the SDK.

## Traces of a version

**Open the traces in Conversations**, in **Changes**, takes you to the traces that used the selected version, so you can open the conversation behind any number in Evidence.

The link also works the other way. A trace, a conversation and every item of an evaluation run show the **prompt and version** that produced them (`weather-system v2`), and clicking it opens that version here. In **Conversations**, `?prompt=weather-system&pv=2` filters the list to one version, and a *Prompt* column shows it on every row.

An agent only shows up when it reads the prompt with [`memtrace.prompts`](/library/prompts) and compiles it inside a traced step. To get one conversation per chat session, wrap each turn in [`memtrace.session(...)`](/library/conversations); otherwise every turn is an isolated trace.

## Evidence: what each version did

**All versions side by side**, in **Changes**, shows, for every version that had traffic in the last 24 hours, 7 or 30 days, what happened in the traces that used it:

| Column | Meaning |
|---|---|
| Traces | Traces where an agent used this version. A trace that used two versions counts for both |
| Errors | % of those traces where **any** step failed (an agent often answers after a tool fails) |
| Latency p95 | Duration of the whole answer; 95 % were faster than this |
| Cost / trace | Tokens × the model price. A **+** means some model has no known price, so the real cost is higher; a dash, that none has |
| User approval | % of thumbs-up from [user feedback](/library/feedback), and how many traces were rated |
| One column per evaluator | Results of your [offline evaluations](./evaluation) on traces that used the version: pass rate (yes/no), average (numeric) or number of items |
| Main failure | The most frequent cause in plain language, as in the Overview's failures |

Versions with fewer than 30 traces are marked **few traces**: their figures are only indicative. Below the table, **What failed most** adds up the main failure causes of all the versions.

Above the text diff, the **behaviour** cards put two versions side by side, one card per metric with a bar for each version, and say what got *better*, *worse* or has *no change* (less than 5 % of movement is noise). When either version has fewer than 30 traces it warns that the differences may be chance. Use it with a similar period and traffic for both: a version that ran in a quiet week is not comparable with one that ran in a busy one.

To see evaluator results per version, run `run_experiment` in the same process as the agent, reading the prompt with `memtrace.prompts`, so each item's trace carries the version it used. Seeing the evidence needs permission to read the agent's data (`prompt:read` and read access to the experiment).

## Promotion policy: evaluate before you promote

Moving `pro` changes what production says within seconds. A **promotion policy** makes that move depend on evidence: a version can reach a protected environment only if an offline evaluation of **that exact version** passes. It is optional, per prompt: without a policy, everything works as before.

Open **Tags & history → Promotion policy**, press **Add policy** and choose:

- **Evaluate against**: a dataset of the agent.
- **Passing runs in a row**: 1 to 10 (1 by default). With a non-deterministic model one pass is an indication, not proof; raise it for prompts that matter.

With a policy:

- **Protected environments** are all of them except the first (`dev` by default, where you iterate). They show a *protected* label. Free tags and removing a tag are never checked.
- When you pick a version for a protected environment and press **Move**, MemTrace first shows the verdict: *Evaluation passed*, *Not evaluated*, *Evaluation running*, *Evaluation failed* (with the evaluators below their target) or *More evaluations needed*. Only *passed* lets you promote.
- **A run counts for a version** when every item of the run that has a trace used that version. Runs that mix versions, or that used another dataset, are ignored. So run the evaluation with the agent reading the prompt through [`memtrace.prompts`](/library/prompts).
- A run passes when each yes/no evaluator reaches its target pass rate (80 % unless you set another [target for that evaluator](./evaluation#evaluator-targets)) and scored all the items. The newest runs count: a later failure blocks, a later pass unblocks.
- **Going back is instant.** Pointing a tag back to a version it already had is a rollback and needs no new evaluation, unless that version only got there by skipping the evaluation.
- **Emergencies.** Someone with the governance permission can tick **Promote anyway**, write why (5 to 500 characters) and move the tag. The history keeps *skipped the evaluation: "reason"*.
- If the policy's dataset is deleted, promotions are **blocked** until you choose another one: the gate never opens by itself.

Changing or removing the policy needs `prompt:promote`, and the history shows who moved what and which verdict they got.

## Approvals: a second opinion before a change

By default one person publishes a version and one person moves a tag. If your organization wants someone else to look first, it can turn on **approvals**. They are optional and are defined **per action and per stage**, so each organization writes its own process:

| Action | What it asks for |
|---|---|
| **Publish a version** | A version is born as a **draft** (like a pull request). It becomes a normal version only when it is approved. Only the `technical` profile can approve this |
| **Move an environment tag** | One rule **per environment**: `dev`, `pre`, `pro`… For example `dev` needs one technical person, while `pre` and `pro` need a technical **and** a business person |

### Writing the rules

An **org admin** opens **Admin → organization → Approvals** and, for each action and environment, chooses:

- **Profiles and how many**: "1 approval from `technical`", "1 from `business`"… A person counts for the profile they have.
- **Default approvers** (optional): specific people who **must always approve**, on top of the profiles.

The tab shows the path of a change from left to right: *Publish a version*, then one card per environment. Each card says how many approvals it needs and who has to give them: a profile (*1 × anyone with the Technical profile*) or a specific person who must always approve, shown with their profile photo (their initials if they have none). The big number is the real total: the sum of the profiles' minimums plus the people who must always approve. A step with no rule has a dashed card that reads **No approval**. **Edit rule** opens the rule right under the chart, with a plain-language summary of what you are about to save; **Remove rule** is in there too. The **Approvals** tab of each prompt shows the same chart for that prompt, with its requests below as the approval history. When a step has a request waiting, its card also says **what is missing**: each requirement shows *Approved* or *Missing*, and the top of the card counts how many approvals are still missing.

An environment with no rule works as before. Removing a rule turns approvals off for it.

Each experiment has its own **Approvals** tab (**Admin → experiment**). It starts from the organization's rules and can only make them **stricter**: ask for more people, add a profile or add a default approver. It cannot ask for less than the organization; what comes from the organization is drawn with a dashed outline in the chart. When a prompt belongs to several agents, the strictest rule among the organization and all of them applies.

**Exempting one agent.** A rule that one agent can never meet (for example *1 technical approves a publication* in an agent whose only technical member is the person asking, because your own approval never counts) would block it for good. In an agent's **Approvals** tab (**Admin → experiment**), an **org admin** chooses, for each step where the organization has a rule, what that agent does: **Follow the organization's rule** (and optionally ask for more), **Use its own rule instead** (the organization's rule no longer applies to this agent in that step), or **No approval**. Each card says which one it is in, and one **Save** applies it. The other agents keep the organization's rule and every other step is unchanged. If a prompt belongs to several agents and one of them follows the organization's rule, that rule still applies to the prompt. Every change is recorded in the audit log.

### Asking and approving

1. With a rule active, saving an edit creates a **draft**, and moving a protected tag shows **Request approval** instead of **Move**. Write a note for the reviewers. You can **add approvers** to that request on top of the rule's, and add more later.
2. The people who can decide see it, for the agent they have open, in **Waiting for your approval** at the top of **Overview** and of the Prompts list, as a counter next to **Prompts** in the menu, and as a **needs your approval** mark on the prompt's row. They decide in the prompt's **Approvals** page. Each one can **Approve** or **Reject** and comment.
3. When everything the rule asks for is in, the change **happens by itself**: the draft is published, or the tag moves. The history shows *Approved by …* and who asked.

What to know:

- **You cannot approve your own request.** Your approval never counts.
- **Every default approver has to approve**, even when the minimum is already met.
- **One rejection closes the request.**
- **The evaluation gate still applies.** If the prompt has a [promotion policy](#promotion-policy-evaluate-before-you-promote), you cannot even open a promotion request for a version that would not pass it, and the gate is checked again when the tag moves. If it stops the move, the request stays *approved* with the reason and you can **try again** later.
- **Going back is instant.** Pointing a tag back at a version it already served needs no approval.
- **Nobody could approve?** MemTrace tells you when you open the request (for example, "needs 2 approvals from `business` but only 1 other person has that profile"), instead of leaving it stuck.
- A request that nobody answers **expires after 7 days**. You can **cancel** your own request any time.
- If an organization makes a rule stricter after a request was opened, the request is judged with the new rule.

## Try it: test a version in the real agent

The **Try it** panel runs your real agent —with its tools and knowledge— using the version you choose for one message. Nothing is promoted and no tag moves.

1. **Where it runs**: pick the environment. Production is shown but cannot be chosen (there, you promote instead), and neither can an environment that needs credentials. The run button names the environment you picked.
2. **What to compare**: the **version to test** and, optionally, another one to **compare with**: both run at the same time, side by side.
3. Type the message, or paste a **trace id** to load the message of a real conversation. If the trace belongs to a conversation, the person's **earlier messages** appear above it; the agent receives them first, in the same conversation, and answers them again with the version you are testing (you can edit, remove or add some; it needs the agent's chat to have a session field). The original answer is shown as **Before**, next to the new ones.
4. **Run**. An answer is flagged only when it was *NOT applied*: the agent answered without using that version, so the answer is **not** from it. Check that the agent reads the prompt with [`memtrace.prompts`](/library/prompts#try-a-version-in-the-real-agent), has `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true` and the `PromptOverrideMiddleware`. The panel also warns beforehand, with **How to set it up**, when no agent has reported reading this prompt in that environment.

From a trace's page, **Try another prompt version** opens this panel with that trace loaded, so you can replay the same message with another version. It needs content capture on in the agent to know the message; otherwise type it. Each run is a new conversation with one message.

Running the agent has real effects (its tools run), so it needs `prompt:write` and read access to the agent. Tests are marked on the trace and are **not counted** as evidence of a version or toward the promotion policy.

## Drafts and fixing a failure

A **draft** is a version waiting for review. It has a number, so you can **test it in the real agent** ([Try it](#try-it-test-a-version-in-the-real-agent)) and **evaluate it** (an offline evaluation asks for it by number), but it gets **no tag**: no environment can use it. Only a person with `prompt:write` can **Publish** it (it becomes a normal version, which still has to pass the [promotion policy](#promotion-policy-evaluate-before-you-promote) to reach `pre` or `pro`) or **Discard** it. Drafts show a *draft* label in the version list and are not counted as "the latest version" or when measuring how far production is behind. A discarded draft's number is never reused, because its traces and evaluations carry it.

You can save any edit as a draft with **Save as draft** in the editor, but the main way to create one is from a failure:

1. On a **failed trace** that read its prompt from the registry, press **Fix with a prompt change**. Or press **Fix a failure** on the prompt: it lists the recent failures of that prompt (last 30 days) and you pick one. A failure is a trace with a **step that failed**, a **low evaluator score**, a **"no" from a reviewer** or a **👎 from the end user**; each row says which, and you can filter by reason. The list looks at the latest 300 traces of the prompt and shows ten at a time. Have a trace id from elsewhere? Use **Paste it** under the list.
2. MemTrace shows **what failed** (the deepest failing step, not the ones that only passed the error up), what the person said and what the agent answered. The editor starts from **the version that trace used**, and the reason is filled in with the failure.
3. Change the text and **Save as draft**. The draft remembers the failure: its page shows what it was for and links to the trace.
4. **Test it on this case** runs the real agent with the draft and with the version it came from, side by side, on that same message.
5. If it is better, **Publish** it; promote it as usual.

Prefer a model to write the proposal? The SDK can ask **your** LLM with **your** key and save the result here as a draft: [`prompts.propose_fix`](/library/prompts#propose-a-fix-with-your-own-model). MemTrace holds no provider keys.

## Fragments: text shared between prompts

A **fragment** is text several prompts need (tone, safety policy, output format). Create it with **+ New fragment**, in the *Fragments* section of the Prompts list (or from the empty state). The form shows the `{{variables}}` its text brings and how a prompt will use it; it has versions, tags and history like a prompt, but it is not deployed to an agent. A prompt uses it from the **Fragments** panel that sits next to the text, both when you create a prompt and when you edit one (pick the fragment, then *Follow tag pro* or *Pin to v5*, check the preview and the variables it adds, and press **Insert** to add it at the cursor), or by writing, anywhere in its text:

```text
{{> tone@pro}}     the version the tag "pro" of the fragment "tone" points to
{{> tone@3}}       version 3 of "tone"
```

The reference is **mandatory** (an include without `@tag` or `@number` is rejected). When you save, MemTrace **resolves the include and pins it to the exact version it found**. Your agent receives the final text, already joined, so nothing changes in how you read prompts and there is no extra latency. A version therefore always means the same text: editing a fragment later **never** changes a version that already exists, and its evidence and evaluations stay valid.

- The editor has two views: **Code** (the editable Markdown) and **Rendered** (the Markdown already formatted, with every fragment included as the agent will receive it; a fragment that does not exist or has no published version is flagged).
- A prompt shows what it wrote (**Source**) or what the agent receives (**Resolved**), and an **Includes** card with each fragment and the version it is pinned to.
- When a tag moved on, the card says *now v4* and offers **Rebuild with the current fragments**. That saves a **draft** to review, test and publish; it is never published for you. A reference by number never goes out of date.
- On a fragment, **Used by** lists the prompts that include it in their latest version and which are behind. A banner at the top warns when some are behind, and **Prepare drafts for N prompts** does it for all of them at once, skipping those you cannot write.

Limits: a fragment cannot include another fragment; only published versions can be included; at most 20 different fragments per version. The fragment's `{{variables}}` become variables of the prompt.

## Dependency map of the whole list

Below the table in **Prompts**, the **Dependency map** shows every fragment (left) and the prompts that include it (right). Each wire carries the reference and the version it is pinned to (`@pro · pinned to v1`); it turns amber with *now vN* when the fragment moved on, and a fragment no prompt includes is dashed and marked *Unused*. Hover a node to highlight its connections; click it to open it. It only appears once you have at least one fragment, and it reads each prompt's latest published version, like **Used by**.

## Dependencies and impact

The **Dependencies** map, folded in the **Prompt** tab, answers "what is connected to this prompt?":

- **Agents that read it**, and what each one *reports serving* in every environment (the tag it follows or the fixed version it asked for, and when it was last seen). An agent linked but not using [`memtrace.prompts`](/library/prompts) shows *has not reported reading it yet*.
- **Evaluated with**: the dataset and number of runs of its [promotion policy](#promotion-policy-evaluate-before-you-promote), or a note that it has none.
- **Fragments it includes**, pinned to which version (and *now vN* when the tag moved on); on a fragment, **the prompts that include it**.

When you promote, the confirmation shows **Who receives it** before you press the button: the agents that follow that tag with `v3 → v4`, how many use a fixed version and will not notice, and, for a fragment, which prompts include it through that tag (they keep their text and show as *behind* until rebuilt). It is information only: what can block a promotion is still the policy.

What agents report is as fresh as their last check (a few minutes); an agent that has not been seen for 7 days disappears from the list.
