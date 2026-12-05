<!-- language-ok: the title wording is fixed by the skill -->
# Secure by Design assessment: Parcel Locker Notifier

## References Used
- Threat model: STRIDE, classic six-class form, 2026-12-02
- AI threat model: OWASP Top 10 for LLM Applications 2025, 2025, 2024-11-17
- Threat actors: NIST SP 800-30 Rev. 1, Rev. 1, 2012-09
- Controls library: NIST Cybersecurity Framework 2.0, 2024-02-26

- Risk framework: five-level likelihood and impact matrix after NIST SP 800-30, Rev. 1, 2026-12-02. Assumption: a residual risk of Low or below is acceptable.
- Security standards: NIST SP 800-53 Rev. 5, Rev. 5, 2020-09

## Assessment Overview
- Solution: Parcel Locker Notifier
- Design documents read: design.md
- Assessor: the assistant
- Reviewer: (empty)
- Status: draft
- Proposed outcome: Non-compliant, see deviations
- Date: 2026-12-02

## Solution Overview
- Purpose: tell a resident that a parcel is waiting and unlock a locker with a one-time code.
- Components: notifier web service, locker controller, resident phone, courier system.
- Data flows: courier to web service, web service to phone, phone to controller, controller to web service.
- Trust boundaries: internet to web service, web service to locker controller.
- External parties: courier system.
- AI components: message writer (a language model).

## Threat Model
| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (from -> to) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Residual risk (likelihood, impact, rating) | Notes |
|---|---|---|---|---|---|---|---|---|---|
| R-01 | A caller pretends to be the courier system and creates codes | STRIDE-S Spoofing | TS-A1 Individual outsider | Internet -> Notifier web service | High, High, High | PR.AA Identity Management, Authentication, and Access Control | | Low, High, Moderate | design.md section 3 |
| R-02 | A delivery event is altered in flight so a code goes to the wrong unit | STRIDE-T Tampering | TS-A2 Individual insider | Courier system -> Notifier web service | Moderate, High, Moderate | PR.DS Data Security | | Low, Moderate, Low | design.md section 3 |
| R-03 | Parcel and unit numbers are read by someone who should not see them | STRIDE-I Information disclosure | TS-A1 Individual outsider | Notifier web service -> Resident phone | Moderate, Moderate, Moderate | PR.DS Data Security | | Low, Moderate, Low | design.md section 3 |
| R-05 | A delivery event carries text that steers the message writer | LLM01 Prompt Injection | TS-A1 Individual outsider | Courier system -> Message writer | High, Moderate, Moderate | PR.DS Data Security | | Low, Moderate, Low | design.md section 6 |
| R-04 | A door opening cannot be traced to a person | STRIDE-R Repudiation | TS-A3 Individual trusted insider | Locker controller -> Notifier web service | Low, Moderate, Low | DE.CM Continuous Monitoring | | Very Low, Moderate, Low | design.md section 5 |

## Risk Justification
- R-01 is the highest because the courier interface faces the internet and the design states no authentication for it.
- R-02 and R-03 depend on the same missing protection of the delivery event.

## Controls Table
| Control ID | Control name | How it applies to this solution | Standard referred to (its name) | Implementation status | Comments |
|---|---|---|---|---|---|
| DE.CM | Continuous Monitoring | Monitor door openings and delivery events for misuse | NIST SP 800-53 Rev. 5 AU | | |
| PR.AA | Identity Management, Authentication, and Access Control | Authenticate the courier system on every event | NIST SP 800-53 Rev. 5 IA | | |
| PR.DS | Data Security | Protect the delivery event and the text message content | NIST SP 800-53 Rev. 5 SC | | |

## Deviations and Risks to Raise
- Deviation: no authentication of the courier system stated. Proposed owner: Platform lead.
- Proposed outcome: Non-compliant, with the deviation above.

## Open Questions for Stakeholders
- Does the courier system sign its events? Supports R-01. Owner: Courier integration lead.

## Evidence
- design.md sections 2, 3, 4 and 5.
