# Secure by Design assessment: Made-up Parcel Gate (shapes fixture)

## 0. Summary

- Proposed outcome: Non-compliant with 5 deviations (D1 to D5): the made-up design is sound in intent but its audit trail is not yet stated.
- Top residual risks: R-01 (a made-up path around the gate) and T2 (made-up content is shared further), each rated Moderate.
- Decision asked: approve the made-up design once D1 is answered by the owner.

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

```
 [G1 Made-up gate] --F1--> [G2 Made-up cloud]
        |                        |
        |F2                      |F3
        v                        v
 [G3 Made-up lamp]        [G4 Made-up log]
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
   a made-up diagram line
```

Component table:

| ID | Name | Role | Trust zone | Own data classification | Encryption at rest | Data location | Other attributes |
|---|---|---|---|---|---|---|---|
| G1 | Made-up gate | Opens for a code | Made-up zone A | Internal (CL-2) | Not stated in the inputs (owner: the owner) | Made-up site | None |
| G2 | Made-up cloud | Checks the code | Made-up zone B | Internal (CL-2) | Not stated in the inputs (owner: the owner) | Made-up region | None |

Flows table:

| ID | From | To | Flow classification | Protocols | Encryption in transit | Authn and authz | Other attributes |
|---|---|---|---|---|---|---|---|
| F1 | G1 | G2 | Internal | Made-up protocol | Not stated in the inputs (owner: the owner) | Made-up token | None |

## 6. Threat model - standard

| ID | Risk summary | Threat (library ID and name) | Threat actor | Attack path (component and flow ids) | Inherent risk (likelihood, impact, rating) | Recommended controls (ID and name) | Agreed controls | Notes |
|---|---|---|---|---|---|---|---|---|
| T2 | Made-up content is published off the made-up gate | STRIDE-I Information disclosure | TS-A1 Individual outsider | G1, F1 | Moderate, High, Moderate | PR.DS Data Security | - | Made-up note. |
| T8 | A made-up editor exposes made-up data to made-up sessions | STRIDE-I Information disclosure | TS-A2 Individual insider | G2, F1 | Low, Moderate, Low | PR.DS Data Security | - | Made-up note. |
| R-01 | A made-up caller pretends to be the made-up courier | STRIDE-S Spoofing | TS-A1 Individual outsider | G1, F1 | High, High, High | PR.AA Identity Management, Authentication, and Access Control | - | Made-up note. |

## 9. Deviations

Architecture debt:

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
|---|---|---|---|---|---|---|---|---|---|---|
| D1 | Made-up deviation one | Made-up pattern one | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-01 |
| D2 | Made-up deviation two | Made-up pattern two | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-02 |
| D3 | Made-up deviation three | Made-up pattern three | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-03 |

Architecture pattern deviations:

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
|---|---|---|---|---|---|---|---|---|---|---|
| D4 | Made-up deviation four | Made-up pattern four | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-04 |

Security standard deviations:

| ID | Summary | Departs from | New or existing | Reason | Implications | Compensating controls | Mitigation plan | Actions | Owner | Exception or risk reference |
|---|---|---|---|---|---|---|---|---|---|---|
| D5 | Made-up deviation five | Made-up pattern five | New | Made-up reason | Made-up effect | None stated | Made-up plan | Made-up action | Owner | RR-05 |

## 10. Residual risks

| ID | Risk | Source | Residual risk (likelihood, impact, rating) | Why rated so | Who accepts |
|---|---|---|---|---|---|
| RR-01 | A made-up risk one | T2, D1 | Low, High, Moderate | Made-up reason | Owner (to confirm) |
| RR-02 | A made-up risk two | R-01, D2 | Moderate, Moderate, Moderate | Made-up reason | Owner (to confirm) |
| RR-03 | A made-up risk three | T8, D3 | Low, Low, Low | Made-up reason | Owner (to confirm) |
| RR-04 | A made-up risk four | D4 | Low, Moderate, Low | Made-up reason | Owner (to confirm) |
| RR-05 | A made-up risk five | D5 | Low, Low, Low | Made-up reason | Owner (to confirm) |
