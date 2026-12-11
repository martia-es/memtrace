# Review notes — *From OpenTelemetry Traces to Failure Rules*

## Overall assessment

This is a strong working paper. It is concrete, reproducible, unusually candid about limitations, and tells a credible engineering story—especially the robustness defect found after expanding the seed set. The main work remaining is methodological framing: the current evidence supports deterministic discovery of **associations with estimated failures** on one synthetic generator, but not causal explanation or fully valid statistical significance after adaptive rule search.

## Highest-priority issues

1. **The statistical-significance claim needs a stronger treatment.**
   The CART tree proposes and selects candidate rules using the same outcome labels subsequently used for Fisher's exact test. Bonferroni alone does not fully account for this adaptive, label-driven hypothesis search. In addition, correcting with the number of candidates observed *so far* is not necessarily a family-wise correction over the whole search.

   Recommended remedy: discover rules on one split/window and calculate their support, lift, and significance on an independent validation split/window; alternatively, characterize p-values as exploratory ranking/filtering scores rather than confirmatory significance tests. If retaining an online correction, provide a precise error-control argument or use a sequential multiple-testing procedure designed for that setting.

2. **The stored, generalised rule does not have the reported statistics.**
   Section 5.5 says that the reported lift and p-value belong to the rule found by the tree, while the recorded rule is a generalisation of it. This means the claimed significance is not necessarily true for the final, user-visible rule.

   Recommended remedy: recompute lift, contingency table, p-value, and multiplicity correction for the final generalised rule, preferably on a held-out validation set. Report whether the rule passed before and after generalisation.

3. **Avoid causal language.**
   “Cause split,” “what fails repeatedly, under which conditions,” and especially “why” can suggest causal identification. The method finds subgroups correlated with an outcome estimate; it does not establish that a tool order, language, or model setting caused the failure.

   Recommended remedy: rename “cause” to something like *failure signature* or *failure stratum*, and use wording such as “conditions associated with recurrent estimated failures.”

4. **The narrative overstates the contribution of the exact test.**
   The abstract and conclusion position exact testing with correction as a mechanism behind the result, but Section 6.4 says it has no measurable effect on held-out seeds. That is an important and welcome negative result, but it conflicts with the headline framing.

   Recommended remedy: present the test as a theoretically motivated safeguard whose empirical benefit is not established in this evaluation. Attribute the measured gains principally to sequential coverage, rule generalisation, and request-level features.

5. **Occurrence by prompt version does not establish that a failure was fixed.**
   A lower occurrence rate after a prompt change can result from traffic mix, language, model, task distribution, or other concurrent changes.

   Recommended remedy: describe this as observational post-change monitoring. A claim that a change fixed a finding needs a controlled comparison, matched traffic, or another explicit causal design.

## Evaluation improvements

- Publish per-seed results or confidence intervals for the central metrics. Five held-out seeds make means such as `0.86 ± 0.17` informative but fragile.
- Make the chronology of method selection unambiguous: state exactly when discovery version 3, all thresholds, and the ablation suite were frozen relative to every held-out run.
- Specify how the single-tree baseline produces findings comparable to the sequential method's several rules.
- Add a standard subgroup/rule-mining baseline, and ideally a clustering-based baseline, evaluated on the same data.
- The baselines and features are all close to the proposed system and share the synthetic generator; make this comparability limitation explicit.
- Add operational measurements: runtime per 5,000 traces, memory, and scaling with the number of tools and attributes. These matter for a batch observability system.

## Editorial and presentation notes

- Complete the reference list before external circulation; the placeholder reference entry is not submission-ready.
- Verify related-work claims against primary papers rather than abstracts and design notes.
- State prominently in the abstract that the evaluation is on one synthetic, author-designed generator—not merely “synthetic traces.”
- Consider moving detailed filtering heuristics and full pseudocode to an appendix if a page limit applies.
- Add one overview figure: `spans → episode → features → candidate rules → reviewed finding`. It would make the pipeline faster to understand than prose alone.

## Suggested positioning

The paper is persuasive as an applied systems/observability working paper: it presents a deterministic, auditable pipeline and documents meaningful failure analysis. It should not yet claim broad evidence for production failure discovery, causal diagnosis, or statistically confirmatory rules. Addressing the adaptive-search and post-generalisation validation issues would make the core claim substantially more defensible.
