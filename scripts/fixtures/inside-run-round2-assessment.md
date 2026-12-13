# Secure by Design assessment: Made-up Round Gate (round two fixture)

## 0. Summary

- Proposed outcome: Non-compliant with 4 deviations (D-01 to D-04): the made-up design is sound in intent but its audit trail is not yet stated.
- Top residual risks: R-01 (a made-up path around the gate) and T2 (made-up content is shared further), each rated Moderate.
- Decision asked: approve the made-up design once D-01 is answered by the owner.

## 1. Solution overview

- Purpose: a made-up gate that opens for a made-up parcel code.
- Status: draft for review. Date: 2026-12-12.

## 2. Scope

- In scope: the made-up gate and its made-up app.
- Out of scope, with reasons: the made-up partner depot, which is not stated in the inputs.

## 3. Data classification

- Classification of the solution and of the design: Internal (CL-2), as stated in the design header.
- Categories of data held: made-up parcel codes.

## 4. Architecture

Logical diagram (made-up layout, drawn as text):

```
 [C-01 Made-up gate] --F-01--> [C-02 Made-up cloud]
        |                              |
        |F-02                          |F-03
        v                              v
 [C-03 Made-up lamp]          [C-05 Made-up log]
```

Made-up sequence, in order:

```
 C-01 asks C-02 for the code
 C-02 answers with yes or no
 C-01 opens or stays shut
```

Component table:

| ID | Name | Role | Trust zone | Own data classification | Encryption at rest | Data location | Other attributes |
|---|---|---|---|---|---|---|---|
| C-01 | Made-up gate | Opens for a code | Made-up zone A | Internal (CL-2) | Not stated in the inputs (owner: the owner) | Made-up site | None |
| C-02 | Made-up cloud | Checks the code | Made-up zone B | Internal (CL-2) | Not stated in the inputs (owner: the owner) | Made-up region | None |
| C-05 | Made-up log | Keeps a made-up record | Made-up zone B | Internal (CL-2) | Not stated in the inputs (owner: the owner) | Made-up region | None |

Flows table:

| ID | From | To | Flow classification | Protocols | Encryption in transit | Authn and authz | Other attributes |
|---|---|---|---|---|---|---|---|
| F-01 | C-01 | C-02 | Internal | Made-up protocol | Not stated in the inputs (owner: the owner) | Made-up token | None |
| F-03 | C-02 | C-05 | Internal | Made-up protocol | Not stated in the inputs (owner: the owner) | Made-up token | None |

## 6. Threat model - standard

| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes |
|---|---|---|---|---|---|---|---|---|
| T2 | Made-up content is published off the made-up gate | STRIDE-I Information disclosure | TS-A1 Individual outsider | C-01, F-01 | Moderate, High, Moderate | PR.DS Data Security | - | Made-up note. |
| T8 | A made-up editor exposes made-up data to made-up sessions | STRIDE-I Information disclosure | TS-A2 Individual insider | C-02, F-01 | Low, Moderate, Low | PR.DS Data Security | - | Made-up note. |
| R-01 | A made-up caller pretends to be the made-up courier | STRIDE-S Spoofing | TS-A1 Individual outsider | C-01, F-01 | High, High, High | PR.AA Identity Management, Authentication, and Access Control | - | Made-up note. |

## 7. Use cases

- Made-up use case: a courier opens the gate with a made-up code.

## 8. Security controls

| Control ID | Control name | How it applies to this solution | Implementation status | Comments |
|---|---|---|---|---|
| PR.AA-01 | Identity management | Made-up couriers sign in | Met | None |
| PR.DS-01 | Data at rest | Made-up parcel codes are stored | Partly met | Made-up note |

## 9. Deviations

Each deviation below names its risk reference in section 10.

Architecture debt:

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
|---|---|---|---|---|---|---|---|---|---|---|
| D-01 | Made-up deviation one | Made-up pattern one | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-01 |
| D-02 | Made-up deviation two | Made-up pattern two | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-02 |

Security standard deviations:

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
|---|---|---|---|---|---|---|---|---|---|---|
| D-03 | Made-up deviation three | Made-up pattern three | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-03 |
| D-04 | Made-up deviation four | Made-up pattern four | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-04 |

## 10. Residual risks

| ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts |
|---|---|---|---|---|---|
| RR-01 | A made-up risk one | T2, D-01 | Low, High, Moderate | Made-up reason | Owner (to confirm) |
| RR-02 | A made-up risk two | D-02 | Moderate, Moderate, Moderate | Made-up reason | Owner (to confirm) |
| RR-03 | A made-up risk three | T8, D-03 | Low, Low, Low | Made-up reason | Owner (to confirm) |
| RR-04 | A made-up risk four | R-01, D-04 | Low, Moderate, Low | Made-up reason | Owner (to confirm) |

## 11. Standards

- Controls are mapped to the NIST SP 800-53 Rev 5 families, as made up for this fixture.

## 12. Notes

None.
