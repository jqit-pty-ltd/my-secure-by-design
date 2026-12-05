Source: STRIDE threat classification (Microsoft; Shostack, Threat Modeling: Designing for Security) <!-- language-ok -->
Edition: classic six-class form
Date: 2026-12-02
Name: STRIDE
Kind: threats
Verified: the six class names and the property each one violates are stated in the sources above. Apply each class to every component and flow that crosses a trust boundary.

| ID | Threat | The attacker | Property violated |
|---|---|---|---|
| STRIDE-S | Spoofing | pretends to be another user, service or origin | Authentication |
| STRIDE-T | Tampering | modifies data, code or a request in flight or at rest | Integrity |
| STRIDE-R | Repudiation | performs an action that cannot be proven or traced later | Non-repudiation |
| STRIDE-I | Information disclosure | reads data they should not | Confidentiality |
| STRIDE-D | Denial of service | degrades or denies availability | Availability |
| STRIDE-E | Elevation of privilege | gains capabilities they were not granted | Authorisation |
