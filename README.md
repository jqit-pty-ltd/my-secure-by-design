<p align="center"> <!-- language-ok: HTML attribute or badge token, not prose -->
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/brand/flame-for-dark.svg"> <!-- language-ok: HTML attribute or badge token, not prose -->
    <img src="diagrams/brand/flame-for-light.svg" height="128" alt="The JQiT flame, the My Secure by Design logo">
  </picture>
</p>

<h1 align="center">My Secure by Design</h1> <!-- language-ok: HTML attribute or badge token, not prose -->

<p align="center"> <!-- language-ok: HTML attribute or badge token, not prose -->
  <a href="https://github.com/jqit-pty-ltd/my-secure-by-design"><img alt="GitHub stars" src="https://img.shields.io/github/stars/jqit-pty-ltd/my-secure-by-design?style=flat&label=stars&labelColor=0B0B14&color=7C3AED"></a> <!-- language-ok: HTML attribute or badge token, not prose -->
  <a href="https://github.com/jqit-pty-ltd/my-secure-by-design/releases/latest"><img src="https://img.shields.io/github/v/release/jqit-pty-ltd/my-secure-by-design?label=release&amp;labelColor=0B0B14&amp;color=D9361A" alt="Latest release"></a> <!-- language-ok: HTML attribute or badge token, not prose -->
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-5B21B6?labelColor=0B0B14" alt="Licence: MIT"></a> <!-- language-ok: HTML attribute or badge token, not prose -->
  <a href="#its-own-assessment"><img src="https://img.shields.io/badge/classification-Public-2DD4BF?labelColor=0B0B14" alt="Classification: Public"></a>
  <a href="https://github.com/jqit-pty-ltd/my-agentic-fleet"><img src="https://img.shields.io/badge/Part%20of%20My%20Agentic%20Fleet-1A1412" alt="Part of My Agentic Fleet"></a>
  <a href="#installation"><img src="https://img.shields.io/badge/Claude%20Code%20%7C%20Codex%20%7C%20Browser-B3261E" alt="Runs in Claude Code, Codex and the browser"></a>
</p>

<p align="center"><b>Secure by Design made easy.</b></p> <!-- language-ok: HTML attribute or badge token, not prose -->

<p align="center"> <!-- language-ok: HTML attribute or badge token, not prose -->
  <a href="https://jqit-pty-ltd.github.io/my-secure-by-design/mysbd-online.html"><b>Try Public (Online) Version</b></a> ·
  <a href="#installation"><b>Install Skill - Private (Offline)</b></a> ·
  <a href="#how-it-works">See How It Works</a> ·
  <a href="https://jqit.com.au/products/secure-by-design/">Product Page</a>
</p>

---

**Secure by Design, drafted by AI, with a human in the loop.**

Details:

- **Live:** My Secure by Design is an open-source AI skill. It turns your solution architecture into a draft Secure by Design assessment.
- It writes an industry-standard threat model, maps controls to recognised frameworks and rates inherent and residual risk.
- Every draft is ready for human-in-the-loop review. JQiT built it and released it under the MIT licence.
- **Your design documents are the input:** threat modelling, control selection and risk rating come straight from them.
- **Human in the loop by design:** every draft is ready for your architect's review.
- **Privacy by design:** it is built to retain nothing you provide.
- **Free and open source, with no vendor lock-in:** bring your own AI provider.

[See How It Works](#how-it-works) · [Try Public (Online) Version](https://jqit-pty-ltd.github.io/my-secure-by-design/mysbd-online.html) · [Install Skill - Private (Offline)](#installation)

<p align="center"> <!-- language-ok: HTML attribute or badge token, not prose -->
  <img src="diagrams/readme-run.svg" width="720" alt="A drawing of a run. The command /mysbd -AI reads the solution design, picks the references, models the threats plus AI threats, maps the controls and rates the residual risk. The draft then waits for your review.">
</p>

<p align="center"><sub>Our own drawing of a run. Real output may differ.</sub></p> <!-- language-ok: HTML attribute or badge token, not prose -->

## Features

| Public (Online) Version | Skill - Private (Offline) |
|---|---|
| A zero-install Secure by Design prompt generator in your browser. It writes one expert assessment prompt and sends nothing. | The local page in the skill package runs on your own machine. Type `/mysbd -html` to open it. |
| Paste the prompt into the AI assistant your organisation already uses, such as ChatGPT, Claude, Copilot or Gemini. | Bring your own AI provider: Anthropic, OpenAI or Google, with your own key. |
| **[Open the Public (Online) Version](https://jqit-pty-ltd.github.io/my-secure-by-design/mysbd-online.html)** | **Outputs:** HTML, Markdown, Word and PowerPoint. |

## Also in the Box

| The Diagram Skill (Coming) | The PowerPoint Skill (Coming) |
|---|---|
| It turns your design into one clear logical architecture diagram. Every component, trust boundary and data flow sits on one page. | It turns the assessment into an executive deck for the board. The risks, the decisions needed and the actions fit on a few slides. |

## Installation

### 1. Get the Skill

Pick the route for the assistant product you use. Each route marked as proven was run on a clean user folder with no earlier install.

<details open>
<summary><b>Claude Code</b>, by marketplace (proven)</summary>

Run these two commands inside Claude Code:

```
/plugin marketplace add jqit-pty-ltd/my-secure-by-design
/plugin install mysbd@my-secure-by-design
```

</details>

<details>
<summary><b>Codex</b>, by marketplace</summary>

Run these two commands in a terminal:

```
codex plugin marketplace add jqit-pty-ltd/my-secure-by-design
codex plugin add mysbd@my-secure-by-design
```

</details>

<details>
<summary><b>Claude Code and Codex</b>, by the one-step installer</summary>

Windows (PowerShell):

```
irm https://github.com/jqit-pty-ltd/my-secure-by-design/releases/latest/download/install.ps1 | iex
```

macOS and Linux:

```
curl -fsSL https://github.com/jqit-pty-ltd/my-secure-by-design/releases/latest/download/install.sh | sh
```

To check the script before you run it, download it from the [latest release](https://github.com/jqit-pty-ltd/my-secure-by-design/releases/latest). Compare its SHA-256 with the SHA256SUMS list on that page, then run it.

</details>

<details>
<summary><b>Claude Code or Codex</b>, by hand</summary>

**Claude Code.** Copy this repository into the `skills` folder of your Claude Code configuration folder, so that `SKILL.md` sits at `skills/mysbd/SKILL.md`. On Windows the configuration folder is `%USERPROFILE%\.claude`, and on macOS and Linux it is `~/.claude`:

```
git clone https://github.com/jqit-pty-ltd/my-secure-by-design ~/.claude/skills/mysbd
```

**Codex.** Copy this repository into the `skills` folder of your Codex home folder, which is `~/.codex` unless you changed it:

```
git clone https://github.com/jqit-pty-ltd/my-secure-by-design ~/.codex/skills/mysbd
```

</details>

<details>
<summary><b>The Claude app</b></summary>

Download `mysbd-<version>.zip` from the [latest release](https://github.com/jqit-pty-ltd/my-secure-by-design/releases/latest). Upload it on the app's skill upload screen. It is one folder, `mysbd`, with `SKILL.md` at its top.

</details>

**Gemini CLI.** Not yet proven on a clean user folder. This repository holds no Gemini extension file yet.

### 2. Run `/mysbd`

Start a new session, type `/mysbd`, and give it the design documents for one solution. It writes one draft assessment, to the place you name, and keeps nothing else.

### 3. You're Ready

## Executive Summary

The skill turns a solution design into a draft security assessment that a person reviews and approves.

| 3 | 6 | 0 |
|---|---|---|
| **Steps.** You give a design, it drafts, you approve. Nothing changes until you say yes. | **Named public baselines.** It uses them where you have no library, so a team with no standards of its own can still start. | **Documents kept.** It is built to store nothing you give it, so your design stays with you. |

> **Note:** It runs in an AI assistant today. The [Public (Online) Version](https://jqit-pty-ltd.github.io/my-secure-by-design/mysbd-online.html) serves people who use a chat tool rather than an agent. It is a page in your browser that writes a prompt for your chat.

**The ask:** run it on one design and tell us what it found. [Install the skill](#installation), or [open an issue](https://github.com/jqit-pty-ltd/my-secure-by-design/issues/new/choose) with your feedback.

## Who It Is For

| Chat User | IDE User | Architecture Team |
|---|---|---|
| Executives, compliance officers and risk owners with a browser and a chat tool. Their way in is a browser page that writes a prompt for their chat. **Available now:** [try it](https://jqit-pty-ltd.github.io/my-secure-by-design/mysbd-online.html). | Security architects, solution architects and engineers with an IDE and an AI assistant. Their way in is the skill and its options. **Available now:** [install it](#installation). | Security architects first, then solution and enterprise architects, sharing one team library. **On the roadmap,** growing to the enterprise architecture team. |

## How It Works

1. **You give it your design.** A solution architecture or design document. Add your own standards and libraries if you have them.

2. **It drafts the assessment.** It splits the design into components, flows and trust boundaries. It selects threats and controls, rates the risk and fills in the assessment.

3. **You approve.** It shows you the draft and waits. It makes no change until you say yes.

**The command and its options**

| Command | What it does | State |
|---|---|---|
| `/mysbd` | Drafts an assessment from your solution design. | Available |
| `-AI` | Adds threats to models, retrieval stores, agents and tool calls (OWASP Top 10 for LLM Applications). | Available |
| `-latest` | Checks for a newer edition of each standard. Off unless you ask. | Available |
| `-vendor` | Runs a first vendor risk check from the vendor's own reports. | Available |
| `-diagram` | Turns a picture of your design into a logical diagram, by the diagram skill. | Coming |
| `-format` | Picks the output: html, md, word, pdf or ppt. Markdown works now. | Coming |
| `-sources` | Reads ServiceNow, Confluence, SharePoint and Jira through your own MCP connection, read only. | Coming |
| `-publish` | Publishes the assessment to Confluence or SharePoint, after you confirm. | Coming |

MCP is the open standard an AI assistant uses to connect to a system. Your own connection carries your access, and JQiT holds no credential.

### Sample Output

A made-up example of the threat table in a draft:

| Threat | Actor | Inherent | Residual |
|---|---|---|---|
| Prompt injection (LLM01) | Outsider | High | Medium |
| Spoofed service identity (S) | Outsider | Medium | Low |
| Tampered retrieval data (T) | Insider | Medium | Low |

**What it shows:** each threat names its actor and its rating before and after the controls. References used: STRIDE, the OWASP Top 10 for LLM Applications and NIST SP 800-53. Our own example. Real output may differ.

### Your Data

| Question | Answer | Why |
|---|---|---|
| Does anything reach JQiT? | **No.** | JQiT runs no server for the skill, so JQiT receives nothing. |
| Does the AI you choose see what you send? | **Yes.** | Your assistant product may keep its own history. Check its settings. |
| Does the skill store anything? | **No.** | It is built to keep no copy, no log and no memory of your documents. |
| Is it free? | **Yes.** | It is open source under the MIT licence. |

## What this skill stores <!-- language-ok: the owner's own heading words, kept in sentence case -->

Nothing, as the skill is built to do it. The skill reads the documents you give it and writes one assessment to the place you choose. It is told to keep no copy, no log and no memory of your documents, and never to write into its own folder. The checker has a mode that tests that folder rule when you run it, but nothing stops a run on its own. The only thing it ever learns is how to assess better, in general words with made-up examples, and only when you approve it. Every test case in this repository is made up.

Every change is scanned for secrets before it can merge. The checker is built to scan for names and identifiers too, but that scan is not yet run on every change. One limit: the assistant product you run the skill in may keep its own history. Check that product's settings.

## Vision, Strategy and Roadmap

**Vision:** Secure by Design made easy. **Strategy:** from Secure by Design to Secure by Default.

| Stage | What it brings | State |
|---|---|---|
| Technical users | The skill runs in an AI assistant. | Released |
| Executives and compliance officers | A page in your browser. You describe the solution in plain words and get a report to read. | Next |
| One structure | One structure for every output, with Word and PDF. | Planned |
| The toolkit | The diagram skill and the ppt skill join it. | Planned |
| It learns | A public baseline of rules ships with it. Your own rules sit on top. | Planned |
| Enterprise sources | It reads your systems of record through your own connection, read only. | Planned |
| Enterprise publish | It writes to your wiki and your document library, after you confirm each one. | Planned |
| Stable | An enterprise installs a pinned release from its own mirror. | Planned |
| Architecture team | A team shares its rules, and each architect keeps their own on top. | Planned |
| Solution architecture | A design gate joins the toolkit. It gives a pass or a fix list. | Future |
| Enterprise architecture | One review answers two questions: is the design right, and is it secure. | Future |

## Its Own Assessment

The sections below are the skill's assessment of itself, in the order of the assessment template. It was drafted with the skill itself, from public inputs only. It is a draft assessment for review, not a certification. Each section is folded. Open the one you need.

<details>
<summary><b>0 · Summary</b></summary>

- **Proposed outcome:** Compliant, with no deviations (section 9). <!-- language-ok: the assessment template's own outcome value -->
- **Top residual risk:** RR-01 (Moderate). The assistant product you run the skill in may keep its own history.
- **Decision asked:** accept RR-01 and tell the user plainly, as section 10 proposes.

</details>

<details>
<summary><b>1 · Solution overview</b></summary>

| Item | Entry |
|---|---|
| Purpose | The skill runs in the user's AI assistant, reads the documents the user gives it, and writes one assessment to the folder the user names. |
| Boundary and how it is run | The skill folder in this repository (`SKILL.md`, its references, packs, scripts and checker), as a user installs it. The user runs it on their own machine. |
| External parties | The assistant product the skill runs in, and the AI model it calls. Each is the user's own choice and the vendor's responsibility. The skill calls no outside service of its own, so third-party assurance does not apply. |
| AI components | Yes. The model the user chooses (C7) does the reasoning. It sits outside the skill's boundary, so section 7 covers it. |
| Design documents read | This repository's public files only. |
| Assessor | JQiT. |
| Reviewer | Left empty for a person. |
| Status | Draft for review. |
| Earlier endorsed version | None. |
| Date | Set when the section is published. |

</details>

<details>
<summary><b>2 · Scope</b></summary>

| In or out | Item | Reason |
|---|---|---|
| In | The skill folder in this repository (`SKILL.md`, its references, packs, scripts and checker) as a user installs it | It is the product. |
| Out | The assistant product the skill runs in, and the AI model it calls | Each is the user's own choice and the vendor's responsibility. |

- **Assumptions:** the user runs the skill on their own machine, in an assistant product they trust. They may share their documents with that product.
- **Use cases:** UC-01 a user gives the skill a solution design and gets one draft assessment to review.

</details>

<details>
<summary><b>3 · Data classification</b></summary>

- **This repository:** Public.
- **What a user gives the skill:** the user's own class. The skill keeps none of it, so it adds no stored data of any class.
- **Data categories:** the user's solution design and their own libraries (source: the user), and the draft assessment (source: the skill).

</details>

<details>
<summary><b>4 · Architecture</b></summary>

The skill runs inside the user's AI assistant, reads the documents the user gives it, and writes one assessment to the folder the user names.

**Current view.** Every box and flow works today.

![Current view. On your computer, the solution design and your own libraries go to the skill in your AI assistant. The model you choose answers it over HTTPS. The skill writes only the assessment, in Markdown, to the folder you name.](diagrams/architecture-current.svg)

**Target view.** Orange boxes and flows are new. The blue frame has changed.

![Target view. You give a solution design, a plain description, or your own systems read through MCP. The toolkit holds the skill, the diagram skill and the ppt skill. A browser page writes a prompt for your chat. You get Markdown, a web report, Word, PDF or a deck, and you can publish to Confluence or SharePoint after you confirm.](diagrams/architecture-target.svg)

| Id | Component | Role | Zone | Data |
|---|---|---|---|---|
| C1 | Solution design | The input the assessment is drawn from | Your computer | The user's class |
| C2 | Your own libraries | Optional standards and controls that always win | Your computer | The user's class |
| C3 | My SbD skill | Splits the design, selects threats and controls, rates the risk | Your AI assistant | None stored |
| C5 | Assessment | The one file the skill writes | The folder you name | The user's class |
| C7 | The model you choose | Does the reasoning for the assistant | AI vendor | Per the vendor's terms |

| Id | From | To | Carries | Protocol |
|---|---|---|---|---|
| F-01 | C1 | C3 | The design documents | Local file read |
| F-02 | C2 | C3 | The user's libraries | Local file read |
| F-03 | C7 | C3 | The model's replies to the assistant's requests | HTTPS |
| F-04 | C3 | C5 | The draft assessment, and nothing else | Local file write |

- **Trust boundaries:** your computer to your AI assistant, and your AI assistant to the AI vendor (F-03).
- **External dependencies:** the assistant product and the AI model (C7).

The architecture drawings and their sources are in [`diagrams/`](diagrams/). They are drawn with the jqit diagram engine.

</details>

<details>
<summary><b>5 · Architecture alignment</b></summary>

| Pattern | State |
|---|---|
| Store nothing the user gives it | Aligned. A rule in the skill's text, and a checker mode that tests the folder. |
| Cite a source for every statement | Aligned. The checker refuses a draft that cites an ID the libraries do not hold. |
| A person approves before any change | Aligned. The skill drafts and waits. |
| No internet by default | Aligned. The latest-edition check runs only when asked, and never sends the user's documents. |

</details>

<details>
<summary><b>6 · Threat model - standard</b></summary>

**Method:** STRIDE, the default, applied to each component and flow. MITRE ATT&CK is not offered in this release. It is next.

**Rating method:** no enterprise risk framework applies to a public open-source skill, so the ratings use a named public fallback. It is the five-level likelihood and impact scale of NIST SP 800-30 Rev. 1. Every rating here is **indicative**. Inherent risk is the risk before any control. Residual risk, in section 10, is the risk that remains after the controls in place.

| Id | Threat | Way in (component or flow) | Inherent | Controls that answer it (section 8) |
|---|---|---|---|---|
| T3 | STRIDE-I Information disclosure: the assistant product keeps the user's documents in its own history | F-03 | Moderate | K-01 |
| T4 | STRIDE-T Tampering: a change to the public skill brings in a secret or a tampered file | This repository | Moderate | K-04, K-05, K-06 |
| T5 | STRIDE-T Tampering: a run writes outside the folder the user names | F-04 | Low | K-02 |

</details>

<details>
<summary><b>7 · Threat model - AI</b></summary>

**Method:** it follows the choice in section 6: STRIDE applied to the AI parts, with the OWASP Top 10 for LLM Applications as its catalogue. MITRE ATLAS is not offered in this release. It is next.

| Id | Threat | Way in (component or flow) | AI assets and data (with source) | Human oversight | Inherent | Controls that answer it (section 8) |
|---|---|---|---|---|---|---|
| T1 | LLM01 Prompt Injection: a design document carries hidden instructions that steer the draft | F-01 | The design documents (source: the user) | The draft waits for a person to approve | Moderate | K-03 |
| T2 | LLM09 Misinformation: the draft cites a threat or control that does not exist | C3 | The model's replies (source: the user's model, F-03) | The draft waits for a person to approve | Moderate | K-03 |

</details>

<details>
<summary><b>8 · Security controls</b></summary>

- **NIST SP 800-53 Rev. 5 and NIST Cybersecurity Framework 2.0:** named as the references for the controls below. The skill states no further constraint on the user's own standards.

| Control id | Control | How it applies | Threats answered | In place | Coverage |
|---|---|---|---|---|---|
| K-01 | Store nothing | A rule in the skill's own text | T3 | Yes | Covered |
| K-02 | Folder check | A checker mode that a person runs | T5 | Yes | Partially covered (not automatic on every run) |
| K-03 | Source on every line | The checker refuses an unknown ID | T1, T2 | Yes | Covered |
| K-04 | Secret scan | Runs on every change before it can merge | T4 | Yes | Covered |
| K-05 | Name and identifier scan | Built into the checker | T4 | Not on every change yet | Partially covered |
| K-06 | Made-up test cases | Every case in the repository | T4 | Yes | Covered |

Gaps raised:

- Run the name and identifier scan on every change (supports T4).
- Make the folder check run by itself after every run (supports T5).

</details>

<details>
<summary><b>9 · Deviations</b></summary>

- **Architecture debt:** none found.
- **Architecture pattern deviations:** none found.
- **Security standard deviations:** none found.
- **Proposed outcome:** Compliant. It stands on the named public baselines, with one accepted residual risk (RR-01). <!-- language-ok: the assessment template's own outcome value -->

</details>

<details>
<summary><b>10 · Residual risks</b></summary>

| Id | Risk | Source | Residual | Why rated so | Who accepts |
|---|---|---|---|---|---|
| RR-01 | The assistant product keeps the user's documents in its own history | T3 | Moderate | The history is outside the skill's control. Treatment: accept, and tell the user plainly. | A person at JQiT (proposed) |
| RR-02 | A design document steers the draft | T1 | Low | The draft waits for a person, and every statement must cite a source the checker can find. | A person at JQiT (proposed) |
| RR-03 | The draft cites a threat or control that does not exist | T2 | Low | The checker refuses an ID the libraries do not hold, and unverified items are marked. | A person at JQiT (proposed) |
| RR-04 | A secret or a tampered file reaches the public skill | T4 | Low | Every change is scanned for secrets, and the skill is copied in only by a promotion command, never by hand. | A person at JQiT (proposed) |
| RR-05 | A run writes outside the folder the user names | T5 | Low | A rule in the skill's text, and a checker mode that tests the folder. | A person at JQiT (proposed) |

</details>

<details>
<summary><b>11 · Assurance</b></summary>

- **Sign-off:** who approved, the approval date and the next review due are left empty for a person.
- **Triggers for an earlier review:** a change to what the skill reads, writes or calls, or a new outside party.
- **Earlier endorsed versions:** none.

</details>

<details>
<summary><b>12 · References</b></summary>

| Item | Entry |
|---|---|
| Threat model | STRIDE. |
| Threat actors | The threat source types of NIST SP 800-30 Rev. 1. |
| AI threat model | The OWASP Top 10 for LLM Applications. |
| Controls library | NIST Cybersecurity Framework 2.0. |
| Risk framework | The five-level likelihood and impact scale of NIST SP 800-30 Rev. 1. Assumption: a residual risk of Low or below is acceptable. |
| Security standards | NIST SP 800-53 Rev. 5. |
| Evidence cited | This repository's public files. |
| Related documents | None. |
| Limitations | This self-assessment reads public inputs only. Its ratings are indicative. It is a draft for review, not a certification. |

</details>

## Take Part

- **Have an idea?** [Ask for a feature](https://github.com/jqit-pty-ltd/my-secure-by-design/issues/new/choose).
- **Found a problem?** [Open an issue](https://github.com/jqit-pty-ltd/my-secure-by-design/issues/new/choose).
- **Security issue?** Read the [security policy](SECURITY.md).
- **Want to follow along?** Press **Watch**.

<img align="right" width="120" src="diagrams/qr.svg" alt="QR code for this repository">

**Licence.** [MIT](LICENSE). **Names.** The names JQiT and My Secure by Design belong to JQIT Pty Ltd. The licence does not cover them.

**Links both ways.** Product page: [jqit.com.au/products/secure-by-design](https://jqit.com.au/products/secure-by-design/) · Part of [My Agentic Fleet](https://github.com/jqit-pty-ltd/my-agentic-fleet) · Made by [JQiT](https://jqit.com.au/).

Secure by Design. AI to Scale. Enterprise Ready.
