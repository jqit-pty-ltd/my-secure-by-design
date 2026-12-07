<!-- language-ok: the title wording is fixed by the skill -->
# Secure by Design assessment: Parcel Locker Notifier

## 0. Summary
- Proposed outcome: Non-compliant, with 1 deviation (D-01).
- Top residual risks: RR-01 (Moderate), then RR-02 (Low).
- Decision asked: accept or fix the missing authentication of the courier system. Owner: Platform lead.

## 1. Solution Overview
- Purpose: tell a resident that a parcel is waiting and unlock a locker with a one-time code (design.md section 1).
- Boundary and how it is run: not stated in the inputs. Owner of the answer: Platform lead.
- External parties: courier system (design.md section 2).
- AI components: none.
- Design documents read: design.md

- Assessor: the assistant
- Reviewer: (empty)
- Status: draft
- Earlier endorsed version: none.
- Date: 2026-12-02
- Environment, region, outside providers and tracking references: not stated in the inputs. Owner of the answer: Platform lead.

## 2. Scope
| In or out | Item | Reason |
| --- | --- | --- |
| In | Notifier web service, Locker controller, Resident phone flow | Named in design.md section 2. |
| Out | Courier system internals | Owned by the courier; not described in the inputs. |

- Use cases: UC-01 a resident gets a text and opens a locker with the code (design.md section 3).

## 3. Data Classification
- Classification of the solution and its data: not stated in the inputs. Owner of the answer: Platform lead.
- Data categories: parcel number and unit number (source: design.md section 3).
- One-time code (source: design.md section 3).

## 4. Architecture
Logical diagram (component ids from the table below):

```
C-04 Courier system --F-01--> C-01 Notifier web service --F-02--> C-03 Resident phone
C-03 Resident phone --F-03--> C-02 Locker controller --F-04--> C-01 Notifier web service
```

| ID | Name | Role | Trust zone | Own data classification | Encryption at rest | Data location | Other attributes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C-01 | Notifier web service | Receives delivery events, creates one-time codes | Internet-facing | not stated in the inputs | not stated in the inputs | not stated in the inputs | Logs every delivery event and door opening (design.md section 5) |
| C-02 | Locker controller | Opens a door when the code is valid | Lobby network | not stated in the inputs | not stated in the inputs | Lobby device | Small device |
| C-03 | Resident phone | Shows the text and the code | Outside the solution | not stated in the inputs | not stated in the inputs | Resident's own | None stated |
| C-04 | Courier system | Sends delivery events | External party | not stated in the inputs | not stated in the inputs | not stated in the inputs | None stated |

| ID | From | To | Flow classification | Protocols | Encryption in transit | Authn and authz | Other attributes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-01 | C-04 | C-01 | not stated in the inputs | not stated in the inputs | not stated in the inputs | None stated | Parcel number and unit number |
| F-02 | C-01 | C-03 | not stated in the inputs | Text message | not stated in the inputs | None stated | One-time code |
| F-03 | C-03 | C-02 | not stated in the inputs | Keypad entry | Not applicable | None stated | The resident types the code |
| F-04 | C-02 | C-01 | not stated in the inputs | not stated in the inputs | not stated in the inputs | None stated | Asks if the code is valid |

- Trust boundaries: Internet to Notifier web service, and Notifier web service to Locker controller (lobby network) (design.md section 4).
- External dependencies: courier system (design.md section 2).

## 5. Architecture Alignment
| Pattern | Aligned | Comment |
| --- | --- | --- |
| No pattern supplied | not stated in the inputs | Owner of the answer: Platform lead. |

- Decisions taken instead of patterns: none stated in the inputs. Owner of the answer: Platform lead.

## 6. Threat Model - Standard
| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-01 | A caller pretends to be the courier system and creates codes | FW-T01 Forged courier event | TS-A1 Individual outsider | C-04 to C-01 over F-01 | High, High, High | FWC-01 Authenticate every caller | | design.md section 3 |
| R-02 | A delivery event is altered in flight so a code goes to the wrong unit | FW-T02 Altered delivery event | TS-A2 Individual insider | C-04 to C-01 over F-01 | Moderate, High, Moderate | FWC-02 Protect data in transit | | design.md section 3 |
| R-03 | Parcel and unit numbers are read by someone who should not see them | FW-T03 Exposed parcel details | TS-A1 Individual outsider | C-01 to C-03 over F-02 | Moderate, Moderate, Moderate | FWC-02 Protect data in transit | | design.md section 3 |
| R-04 | A door opening cannot be traced to a person | FW-T04 Untraceable door opening | TS-A3 Individual trusted insider | C-02 to C-01 over F-04 | Low, Moderate, Low | FWC-03 Log and review door events | | design.md section 5 |

## 8. Security Controls
- Maple Access Policy, Maple Data Policy and Maple Logging Policy: in scope, 3 recommendations, no constraint, outcome: gaps raised in section 9.

| Control ID | Control name | How it applies to this solution | Threat IDs answered | Standard referred to (its name) | Implementation status | Comments |
| --- | --- | --- | --- | --- | --- | --- |
| FWC-01 | Authenticate every caller | Authenticate the courier system on every event | R-01 | Maple Access Policy | | |
| FWC-02 | Protect data in transit | Protect the delivery event and the text message content | R-02, R-03 | Maple Data Policy | | |
| FWC-03 | Log and review door events | Monitor door openings and delivery events for misuse | R-04 | Maple Logging Policy | | |

## 9. Deviations
Security standard deviations:

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D-01 | No authentication of the courier system stated | FWC-01 | New | The design states none (design.md section 3) | Forged delivery events can create codes | None | Authenticate every event | Ask whether the courier system signs its events. Supports R-01. | Platform lead (proposed) | |

- Architecture debt: none found.
- Architecture pattern deviations: none found.
- Proposed outcome: Non-compliant, with the deviation above.

## 10. Residual Risks
| ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts |
| --- | --- | --- | --- | --- | --- |
| RR-01 | A forged courier event creates a code | D-01 | Low, High, Moderate | Highest because the courier interface faces the internet and the design states no authentication for it. | Platform lead (proposed) |
| RR-02 | A delivery event is altered or read in flight | R-02, R-03 | Low, Moderate, Low | Depends on the same missing protection of the delivery event. | Platform lead (proposed) |
| RR-03 | A door opening cannot be traced | R-04 | Very Low, Moderate, Low | The web service logs every door opening (design.md section 5). | Platform lead (proposed) |

## 11. Assurance
- Sign-off: who, approval date and next review due are left empty for a person.
- Triggers for an earlier review: a change to the courier interface, or any new external party.
- Earlier endorsed versions: none.

## 12. References
- Threat model: the user's own document threats.md
- Threat actors: NIST SP 800-30 Rev. 1, Rev. 1, 2012-09
- Controls library: the user's own document controls.md

- Risk framework: five-level likelihood and impact matrix after NIST SP 800-30, Rev. 1, 2026-12-02. Assumption: a residual risk of Low or below is acceptable.
- Security standards: the user's own document standards.md
- Evidence cited: design.md sections 2, 3, 4 and 5.
- Related documents: none.
- This is a draft for a person to review and not a certification.
