# Secure by Design assessment: Made-up Kiosk

## 0. Summary

- Proposed outcome: Partly compliant, with deviations D-01 and D-04 to close.
- Decisions requested: Approve the made-up kiosk plan for the lobby screens.
- The made-up kiosk shows a queue number to each visitor.

## 1. Solution overview

- Purpose: a made-up queue kiosk for a fictional clinic.
- Status: draft for review. Date: 2026-12-12.

## 2. Scope

- Use cases: UC-03 (a visitor takes a number) and UC-04 (staff reset the queue).

## 3. Data classification

- Classification of the solution and of its data: Internal, as stated in the inputs.

## 4. Architecture

Logical diagram (made up):

```
C-01 calls F-01
C-02 calls F-02
```

Component table:

| ID | Name | Role | Trust zone | Own data classification | Encryption at rest | Data location | Other attributes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C-01 | Kiosk screen | Shows the queue number (see CL-2 and R-01, D-01) | Zone A | Internal (CL-2) | Yes | Region 1 | Supports T-07 and AT-01 |
| C-02 | Queue service | Keeps the made-up queue, after C-05 and F-03 | Zone B | Internal | Yes | Region 1 | Reads R-01, D-04 |

Flows table:

| ID | From | To | Flow classification | Protocols | Encryption in transit | Authn and authz | Other attributes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-01 | C-01 | C-02 | Internal (CL-2) | HTTPS | Yes | Token | Carries T2 and C-06, C-07 |
| F-02 | C-02 | C-01 | Internal | HTTPS | Yes | Token | Retry, see F-03 |

## 5. Architecture alignment

| Pattern | Aligned | Comment |
| --- | --- | --- |
| Zero trust access | Partly | Token checks cover C-01 only; see Decision ID D-02 |
| Logging | Yes | Every call is logged |

Decisions for the made-up plan:

| Decision ID | Decision | Owner |
| --- | --- | --- |
| D-02 | Extend token checks to C-02 | Made-up owner |

## 6. Threat model - standard

| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T2 | A made-up spoofed queue number | STRIDE-S Spoofing | TS-A1 Individual outsider | C-02 over F-02 | Moderate, High, Moderate | PR.AA Access control | - | none |
| T6 | A made-up data leak | STRIDE-I Information disclosure | TS-A2 Insider | C-01 over F-01 | Low, Moderate, Low | PR.DS Data security | - | none |

## 7. Threat model - AI

| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AT-01 | A made-up prompt risk | AI-T Prompt injection | TS-A3 Outsider | C-01 over F-01 | Low, Low, Low | PR.DS Data security | - | none |

## 8. Security controls

NIST SP 800-53 Rev. 5 control families (made up) for this queue kiosk.

| Control ID | Control name | How it applies to this solution | Threat IDs answered | Standard referred to (its name) | Implementation status | Comments |
| --- | --- | --- | --- | --- | --- | --- |
| DE.AE-02 | Adverse Event Analysis | Review queue resets against the made-up staff log | T2, AT-01 | NIST SP 800-53 Rev. 5, family AU | Met | Checked each quarter |
| DE.CM-01 | Continuous Monitoring | Kiosk reports its state each hour | T6 | NIST SP 800-53 Rev. 5, family CA | Partly | none |
| PR.PS-03 | Platform Security | Patches are applied | - | NIST SP 800-53 Rev. 5, family CM | - | none |

## 9. Deviations

### Architecture debt

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D-01 | A made-up deviation | Pattern P1 | Existing | A made-up reason | Some effect | Logging | A plan | An action | Owner | RR-01 |

### Architecture pattern deviations

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D-04 | A made-up interim queue | Control holds at the kiosk | New | A made-up reason | Weaker queue (T2) | Logging | A plan | An action | Owner | RR-02 |

Proposed outcome: Partly compliant, with deviations D-01 and D-04.

## 10. Residual risks

| ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts |
| --- | --- | --- | --- | --- | --- |
| RR-01 | A made-up residual spoofing risk | T2, D-01 | Low, High, Moderate | A made-up reason | Made-up owner |
| RR-02 | A made-up residual leak risk | T6, D-04 | Very Low, Moderate, Low | A made-up reason | Made-up owner |

Assumption: a residual risk of Low or below is acceptable.

## 11. References

- Made-up reference one (see AT-01 and F-03).
- Made-up reference two.
