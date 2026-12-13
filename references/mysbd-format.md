# The Layout of a Secure by Design Assessment

This file gives the layout of each section in the default mode, the design assessment. SKILL.md lists the thirteen sections in order. The table columns for each section are here. The page build and its selftest read the layout from this file. The checker keeps the section names in its own code.

<!-- fixed-text-begin -->
FORMAT
Markdown, in this order:
Each section is a level-2 Markdown heading with its number and name, as listed.
The title comes first, as a level-1 heading: "Secure by Design assessment: <solution name>". Every section is present, except 7. Where the inputs are silent, write "not stated in the inputs" and name who owns the answer.
0. Summary: three to five lines: the proposed outcome (Compliant, or Non-compliant with the number of deviations), the top residual risks by ID, the one decision asked.
1. Solution overview: purpose, boundary and how it is run, external parties, AI components, design documents read, assessor, reviewer, status, date, earlier endorsed version, environment, region, outside providers, tracking references.
2. Scope: in and out of scope, each exclusion with its reason; use cases by code.
3. Data classification: High level only: the information classification of the solution and of the data it handles, and the categories of data it holds (for example personal or payment data), each with its source.
4. Architecture: the logical diagram (every box carries its component ID); the component table (ID | Name | Role | Trust zone | Own data classification | Encryption at rest | Data location | Other attributes); the flows table (ID | From | To | Flow classification | Protocols | Encryption in transit | Authn and authz | Other attributes), From and To being component IDs, and the flow's classification (where it has one); the trust boundaries and external dependencies.
5. Architecture alignment: Pattern | Aligned | Comment, one row for each pattern. Where the design takes a decision instead of an approved pattern: id, decision, alternatives, rationale, owner. Pattern deviations and architecture debt go to section 9.
6. Threat model - standard, ordered by inherent risk:
   ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes
7. Threat model - AI, only with an AI component: the table of section 6, plus "AI assets and data (with source)" and "Human oversight".
8. Security controls: one line for each security standard (in scope, recommendations, constraint, outcome), then the table, sorted by control ID:
   Control ID | Control name | How it applies to this solution | Threat IDs answered | Standard referred to (its name) | Implementation status | Comments
9. Deviations: every way the design departs from what it should meet, in three groups (architecture debt, architecture pattern deviations, security standard deviations), one table each. A deviation counts as accepted only with both a risk reference and an approved exception. For a design not yet in production, its limits (test data only, no customer traffic, pilot use) may be stated as a compensating control.
   ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference
   End with "Proposed outcome:", then "Compliant", or "Non-compliant" with the deviations listed.
10. Residual risks:
   ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts
   Source is a deviation or threat ID, or the label inherited or inherent.
11. Assurance: the sign-off (who approved, the approval date, when the next review is due); what triggers an earlier review (a design change, a new environment, a new supplier); the earlier endorsed versions with their dates.
12. References: one line for each library (the user's document, or the industry standard by name and edition), the evidence cited, related documents, and the line that this is a draft for a person to review and not a certification.

Two lines are read by the PowerPoint cover and its marking, so write them in these forms. In section 1, the status and the date share one line: "Status: <status>. Date: <yyyy-mm-dd>." In section 3, the first bullet states the classification: "Classification of the solution and of its data: <level>, as stated in the inputs."

A threat row ID (in sections 6 and 7) is a letter prefix of up to three letters, an optional hyphen and digits, for example R-01, T2 or AT-03. No ID repeats across the threat tables. The checker refuses an ID that does not have that shape, such as "undefined", and a repeated ID.
<!-- fixed-text-end -->
