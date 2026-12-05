<img align="right" width="88" src="logo.svg" alt="My Secure by Design">

# My Secure by Design

**Secure by Design. AI to Scale. Enterprise Ready.**

**SKILL - OPEN SOURCE** · tag **PILOT**

## What this skill stores <!-- language-ok: the owner's own heading words, kept in sentence case -->

Nothing, as the skill is built to do it. The skill reads the documents you give it and writes one assessment to the place you choose. It is told to keep no copy, no log and no memory of your documents, and never to write into its own folder. The checker has a mode that tests that folder rule when you run it, but nothing stops a run on its own. The only thing it ever learns is how to assess better, in general words with made-up examples, and only when you approve it. Every test case in this repository is made up.

Every change is scanned for secrets before it can merge. The checker is built to scan for names and identifiers too, but that scan is not yet run on every change. One limit: the assistant product you run the skill in may keep its own history. Check that product's settings.

## 1 · Project Overview

My Secure by Design is a skill for an AI assistant. <!-- language-ok: the project's own name -->
You give it the design documents for one solution, and it drafts a Secure by Design assessment of that solution. Your own documents always win. For each reference document you do not have, the skill uses a small public baseline and names that baseline in its output.

The skill's typed name is `mysbd`. Type `/mysbd` to draft an assessment, and `/mysbd -AI` to add AI threat modelling for a solution with an AI part. The only required input is the solution design.

The skill is in private trial, version 0.1. It is tried on the maintainer's own designs first.

### Install

Pick the route for the assistant product you use. Each route marked as proven was run on a clean user folder with no earlier install.

**Claude Code, by marketplace.** Run these two commands inside Claude Code:

```
/plugin marketplace add jqit-pty-ltd/my-secure-by-design
/plugin install mysbd@my-secure-by-design
```

**Claude Code, by hand.** Copy this repository into the `skills` folder of your Claude Code configuration folder, so that `SKILL.md` sits at `skills/mysbd/SKILL.md`. On Windows the configuration folder is `%USERPROFILE%\.claude`, and on macOS and Linux it is `~/.claude`:

```
git clone https://github.com/jqit-pty-ltd/my-secure-by-design ~/.claude/skills/mysbd
```

**Codex.** Copy this repository into the `skills` folder of your Codex home folder, which is `~/.codex` unless you changed it:

```
git clone https://github.com/jqit-pty-ltd/my-secure-by-design ~/.codex/skills/mysbd
```

**The Claude app.** Not yet supported. The Skills settings of the app take an app zip, and this repository does not publish one yet. A one-step installer and the app zip are planned.

**Gemini CLI.** Not yet supported. The extension route could not be proven on a clean user folder, because the Gemini CLI was not available to test it. This repository holds no Gemini extension file yet.

**First run.** Start a new session, type `/mysbd`, and give it the design documents for one solution. It writes one assessment, to the place you name, and keeps nothing else.

**Coming in 0.2:** a local page for the skill.

My Secure by Design is one of the projects of JQiT. Its sister project is My Agentic Fleet, JQiT's agent fleet project. The two are separate projects, and each one has its own home page. The link to the My Agentic Fleet home page is withheld for now. Its repository is not public yet, so there is no address to set.

Licence: MIT.

<sub>source: the skill's README and SKILL.md</sub>

## 2 · Information Classification

**SKILL - OPEN SOURCE**

<sub>source: the project's own classification label</sub>

## 3 · Delivery State

Version 0.1, a pilot in private trial. The generated delivery bars are not added yet.

<sub>source: the skill's CHANGELOG.md and changelog.d folder</sub>

## 4 · Architecture View

### Current Initiative: The Skill as It Is Built Today

![Current view. You give design documents to the skill in your assistant product. The skill writes one assessment file. The checker reads that file.](diagrams/architecture-current-light.svg)

The dark version is in `diagrams/architecture-current-dark.svg`.

### Target State (Roadmap)

![Target view. The same flow, plus two planned boxes shown in amber. The first is the public repository, after the owner's read. The second is the promotion command.](diagrams/architecture-target-light.svg)

The dark version is in `diagrams/architecture-target-dark.svg`.

**Legend:** amber means planned, not built yet. Grey means built today.

**Roadmap:** the pilot runs in private trial on the maintainer's own designs first. Then the owner reads this page. Then the owner decides, step by step, whether the repository is made public. The skill is copied into the public repository by a promotion command, never by hand.

<sub>source: the skill's design papers and the roadmap, drawn with the home page recipe of the sbd-github skill</sub>

## 5 · Architecture Alignment

The alignment rows for this project are kept in JQiT's own governance record. They are not printed on this public page.

<sub>source: JQiT's architecture-debt register, kept private</sub>

## 6 · Risks

The risk rows for this project are kept in JQiT's own risk register. They are not printed on this public page. The one limit the skill cannot control is stated under the heading above. The assistant product you run it in may keep its own history.

<sub>source: JQiT's risk register, kept private</sub>
