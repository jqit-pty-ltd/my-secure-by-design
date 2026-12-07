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
- AI components: message writer (a language model).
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
| In | Notifier web service, Locker controller, Resident phone, Message writer | Named in design.md sections 2 and 6. |
| Out | Courier system internals | Owned by the courier; not described in the inputs. |

- Use cases: UC-01 a resident gets a text and opens a locker with the code (design.md section 3).

## 3. Data Classification
- Classification of the solution and its data: not stated in the inputs. Owner of the answer: Platform lead.
- Data categories: parcel number and unit number (source: design.md section 3).
- One-time code (source: design.md section 3).
- Delivery event text placed in a prompt (source: design.md section 6).

## 4. Architecture
Logical diagram (component ids from the table below):

```
C-04 Courier system --F-01--> C-01 Notifier web service --F-02--> C-03 Resident phone
C-03 Resident phone --F-03--> C-02 Locker controller --F-04--> C-01 Notifier web service
C-01 Notifier web service --F-05--> C-05 Message writer --F-06--> C-01 Notifier web service
```

| ID | Name | Role | Trust zone | Own data classification | Encryption at rest | Data location | Other attributes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C-01 | Notifier web service | Receives delivery events, creates one-time codes | Internet-facing | not stated in the inputs | not stated in the inputs | not stated in the inputs | Logs every delivery event and door opening (design.md section 5) |
| C-02 | Locker controller | Opens a door when the code is valid | Lobby network | not stated in the inputs | not stated in the inputs | Lobby device | Small device |
| C-03 | Resident phone | Shows the text and the code | Outside the solution | not stated in the inputs | not stated in the inputs | Resident's own | None stated |
| C-04 | Courier system | Sends delivery events | External party | not stated in the inputs | not stated in the inputs | not stated in the inputs | None stated |
| C-05 | Message writer | A language model that writes the text from the delivery event | not stated in the inputs | not stated in the inputs | not stated in the inputs | not stated in the inputs | AI component |

| ID | From | To | Flow classification | Protocols | Encryption in transit | Authn and authz | Other attributes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-01 | C-04 | C-01 | not stated in the inputs | not stated in the inputs | not stated in the inputs | None stated | Parcel number and unit number |
| F-02 | C-01 | C-03 | not stated in the inputs | Text message | not stated in the inputs | None stated | One-time code |
| F-03 | C-03 | C-02 | not stated in the inputs | Keypad entry | Not applicable | None stated | The resident types the code |
| F-04 | C-02 | C-01 | not stated in the inputs | not stated in the inputs | not stated in the inputs | None stated | Asks if the code is valid |
| F-05 | C-01 | C-05 | not stated in the inputs | not stated in the inputs | not stated in the inputs | None stated | The delivery event is placed in a prompt |
| F-06 | C-05 | C-01 | not stated in the inputs | not stated in the inputs | not stated in the inputs | None stated | Model output becomes the text |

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
| R-01 | A caller pretends to be the courier system and creates codes | STRIDE-S Spoofing | TS-A1 Individual outsider | C-04 to C-01 over F-01 | High, High, High | PR.AA Identity Management, Authentication, and Access Control | | design.md section 3 |
| R-02 | A delivery event is altered in flight so a code goes to the wrong unit | STRIDE-T Tampering | TS-A2 Individual insider | C-04 to C-01 over F-01 | Moderate, High, Moderate | PR.DS Data Security | | design.md section 3 |
| R-03 | Parcel and unit numbers are read by someone who should not see them | STRIDE-I Information disclosure | TS-A1 Individual outsider | C-01 to C-03 over F-02 | Moderate, Moderate, Moderate | PR.DS Data Security | | design.md section 3 |
| R-04 | A door opening cannot be traced to a person | STRIDE-R Repudiation | TS-A3 Individual trusted insider | C-02 to C-01 over F-04 | Low, Moderate, Low | DE.CM Continuous Monitoring | | design.md section 5 |

## 7. Threat Model - AI
| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes | AI assets and data (with source) | Human oversight |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-05 | A delivery event carries text that steers the message writer | LLM01 Prompt Injection | TS-A1 Individual outsider | C-04 to C-05 over F-01 and F-05 | High, Moderate, Moderate | PR.DS Data Security | | design.md section 6 | Prompt built from the delivery event (design.md section 6) | not stated in the inputs. Owner of the answer: Platform lead. |

## 8. Security Controls
- NIST SP 800-53 Rev. 5: in scope, 3 recommendations (AU, IA, SC), no constraint, outcome: gaps raised in section 9.

| Control ID | Control name | How it applies to this solution | Threat IDs answered | Standard referred to (its name) | Implementation status | Comments |
| --- | --- | --- | --- | --- | --- | --- |
| DE.CM | Continuous Monitoring | Monitor door openings and delivery events for misuse | R-04 | NIST SP 800-53 Rev. 5 AU | | |
| PR.AA | Identity Management, Authentication, and Access Control | Authenticate the courier system on every event | R-01 | NIST SP 800-53 Rev. 5 IA | | |
| PR.DS | Data Security | Protect the delivery event and the text message content | R-02, R-03, R-05 | NIST SP 800-53 Rev. 5 SC | | |

## 9. Deviations
Security standard deviations:

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D-01 | No authentication of the courier system stated | PR.AA | New | The design states none (design.md section 3) | Forged delivery events can create codes | None | Authenticate every event | Ask whether the courier system signs its events. Supports R-01. | Platform lead (proposed) | |

- Architecture debt: none found.
- Architecture pattern deviations: none found.
- Proposed outcome: Non-compliant, with the deviation above.

## 10. Residual Risks
| ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts |
| --- | --- | --- | --- | --- | --- |
| RR-01 | A forged courier event creates a code | D-01 | Low, High, Moderate | Highest because the courier interface faces the internet and the design states no authentication for it. | Platform lead (proposed) |
| RR-02 | A delivery event is altered or read in flight | R-02, R-03 | Low, Moderate, Low | Depends on the same missing protection of the delivery event. | Platform lead (proposed) |
| RR-03 | A delivery event steers the message writer | R-05 | Low, Moderate, Low | The same missing protection of the delivery event applies. | Platform lead (proposed) |
| RR-04 | A door opening cannot be traced | R-04 | Very Low, Moderate, Low | The web service logs every door opening (design.md section 5). | Platform lead (proposed) |

## 11. Assurance
- Sign-off: who, approval date and next review due are left empty for a person.
- Triggers for an earlier review: a change to the courier interface, a new external party, or a change to the message writer.
- Earlier endorsed versions: none.

## 12. References
- Threat model: STRIDE, classic six-class form, 2026-12-02
- AI threat model: OWASP Top 10 for LLM Applications 2025, 2025, 2024-11-17
- Threat actors: NIST SP 800-30 Rev. 1, Rev. 1, 2012-09
- Controls library: NIST Cybersecurity Framework 2.0, 2024-02-26

- Risk framework: five-level likelihood and impact matrix after NIST SP 800-30, Rev. 1, 2026-12-02. Assumption: a residual risk of Low or below is acceptable.

- Security standards: NIST SP 800-53 Rev. 5, Rev. 5, 2020-09
- Evidence cited: design.md sections 2, 3, 4, 5 and 6.
- Related documents: none.
- This is a draft for a person to review and not a certification.
