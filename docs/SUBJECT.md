# AREA

> [!CAUTION]
> Never modify this file. It is not project documentation: it is the official subject (the project instructions) from my.epitech, converted to markdown. Write our own documentation in other files.

> Area of a circle

## Quick brief

This is an umbrella project: everything you experimented before comes together inside a single product that needs to work as a coherent whole.

### Your role

As a Software Architect, your main goal is neither to reinvent the wheel nor to write numerous lines of code, but rather to understand a need, explore alternatives, make technical decisions, integrate existing components, verify those decisions in practice, and defend their consequences. The code you write focuses on the business logic: the glue connecting the selected components into a complete solution.

Two practices should guide the project:

- **State of the art:** Explore various options and choose the right one based on the requirements.
- **Proof of Concept:** Build a quick demo to verify that a component or algorithm works as expected.

> [!WARNING]
> Interconnecting two APIs is not what makes this project difficult. Assembling many parts into one product that runs on its own, survives its own failures, and can be handed to someone else is.

### Your objectives

Build a software suite, inspired by IFTTT and Zapier, composed of:

- An application server to implement all the features of the project.
- A web client to use the application from your browser by querying the application server.
- A mobile client to use the application from your phone by querying the application server.

> [!WARNING]
> Any piece of software must answer real, practical needs of its end users: do not write code for the sake of writing code.

The expected work has two parts:

- a **common base** which every group delivers;
- a **selection of additional requirements**, chosen from a catalogue.

> [!WARNING]
> Additional requirements are deliberately expressed as client needs. Reformulating the need, choosing a solution and defending the trade-offs are part of your job.

### Your timeline

This project is divided into three milestones.

- **Plan**: investigate, experiment, decide and organize;
- **Minimum Viable Product**: deploy a coherent end-to-end product and confront the plan with reality;
- **Final Product**: deliver, prove and defend the finished product.

A milestone is evidence of progress, not a contract forbidding change. A decision may change when evidence invalidates it, provided the change, its reason and its consequences are documented.

## Functional requirements

Users must be able to create and confirm an account, authenticate, subscribe to third-party **Services**, and create workflows that execute automatically.

Each **Service** offers at least two components:

- an **Action** is an event detected by the product;
- a **REAction** is a task performed by the product in response.

Authenticated user can compose:

- **AREA** interconnecting an Action to a REAction.
- workflows containing a single Action, several REActions and a condition.

### Authentication and delegated access

The product supports:

- local authentication with a username and password;
- authentication through an external identity provider using **OpenID Connect (OIDC)**.

When a Service must act later on behalf of a user, the application uses the authorization mechanism provided by that Service, commonly **OAuth 2.0**, and stores the delegated credentials required for unattended hooks.

> [!NOTE]
> OIDC answers **who the user is**. OAuth 2.0 answers **what the application is authorized to do on the user's behalf**. A provider may participate in both flows, but they solve different problems.

The way external identities are linked to local users, and the lifecycle of delegated credentials, belong to your data and security design and must be documented.

### Services, Actions and REActions

The application interconnects services with one another, so the authenticated user first selects the services they hold an account on and subscribes to them.

An Action is an event occurring inside the service that your product has to detect: a message posted, a file added, a deadline coming up. Detecting it is the job of a **hook**.

A REAction is a task your product performs inside the service when a hook has detected something.

The available Services, Actions and REActions are declared by the application server and exposed to the clients.

Examples include receiving a mail, detecting a new file, observing an issue, sending a message, storing a document or updating another service.

> [!NOTE]
> These examples are illustrative: nothing restricts you to the services used as examples in this subject.
> A **service** you use yourself is a **service** you will test more often, and a demonstration built on something you care about is a better demonstration.

> [!WARNING]
> The value of a connector is the **real use case** it enables, not its presence in a count.

### Workflows

The application allows to build and run workflow: a chain of nodes that the application server walks in order, once the Action has been detected.

Three kinds of node exist:

- A **trigger** node, representing the Action.
- A **reaction** node, representing REActions.
- An optional **condition** node sending the execution into one of two branches.

> [!NOTE]
> An AREA is the smallest workflow possible.

The common base deliberately bounds the problem without prescribing the implementation:

- the normal chain is linear;
- a condition has two successors;
- there is at most one condition and conditions are not nested;
- branches terminate the workflow and do not merge;
- workflows without a condition and workflows with a single reaction remain valid;
- the engine must demonstrate a meaningful workflow containing at least four reaction nodes, while the data model must not encode four as a structural maximum.

Structural validity is checked when the workflow is saved.

Decisions that are not specified here (for example whether an empty branch is valid) belong to the group and must be documented and applied consistently.

> [!WARNING]
> Each workflow you offer should save its user **real time or effort**. Chaining services together just because it is possible brings no value.

The part of the interface where users assemble their workflows is the **builder**. Its form is free, but justified: a canvas, a list of steps, a form-based wizard, etc. are all acceptable.

The builder is **web only**: the nodes and the mapping of data between them are edited from the web client alone. The mobile client consumes and monitors workflows: it lists them, enables and disables them, and shows what they did. Building workflows from the mobile client is out of scope.

### Data between nodes

Data travels from one node to the next. Every node publishes a declared set of values. Later nodes may reference earlier results through key paths such as `{{ trigger.subject }}` or `{{ node_2.file_id }}`.

We requires the following properties, not a particular implementation:

- each node type declares the keys it may publish;
- references outside that declaration are rejected when the workflow is saved;
- missing values at runtime are handled deterministically according to the group's documented model;
- substitution replaces data only and never evaluates user-supplied code.

### Hooks

This essential element detects Actions and start the corresponding workflow without a client being open.

Hooks must avoid treating the same occurrence as a new event indefinitely. How events are identified, scheduled and persisted is an architectural decision to document and defend.

## Technical requirements

### Clients & Server

Mobile and web clients handle presentation and interaction. Business logic and rules belong to the application server which serves an _OpenAPI_ description of its **HTTP API**, together with a browsable interface.

Clients and server are built in parallel by different members: this description is the contract between them. It covers every endpoint the clients call, error responses included. A test fails when the implementation and the description disagree.

> [!WARNING]
> **Full-stack frameworks are strongly discouraged**, because a single codebase blurs the boundary this project requires between clients and server, and makes splitting the work between members much harder.

The web client supports common browsers. The mobile client targets Android, and allows users to configure the application server's network address.

> [!NOTE]
> Targeting iOS as well is allowed, but should be considered as a bonus side quest.

Both clients meet the AA level of the _WCAG_ standard. An **accessibility audit report** is committed, stating what was measured, with which tool, on which screens, what was fixed, and what was left unfixed and why.

Both clients are usable in at least two languages, on the whole main flow from registration to the creation of an **AREA**.

### Reproducible construction

The complete product must be reproducibly buildable and runnable with **Docker Compose**. The exact internal decomposition of containers is a group decision; the subject does not require the architecture to mirror an historical three-container layout.

The delivered stack must make the server and web client reachable locally and must produce an installable Android application. The project documentation states the commands and resulting endpoints/artifacts.

### Service discovery

While the stack is running, the application server exposes a machine-readable description of the Services, Actions and REActions available to clients. The endpoint must provide enough information for clients to discover their identifiers, descriptions and parameters without hard-coding the catalogue.

The exact schema is part of the group's modelling work. It must be documented, versionable and consistent with what the clients actually offer.

## Additional features

The previous common base is not the whole project. Each group has to select additional features from a catalogue provided below.

This catalogue is built from a collection of quotes from our customers describing what they want to achieve, along with additional criteria that each feature must meet to be considered complete.

> [!NOTE]
> Customers verbatim may be imprecise. **Part of your job is to identify the real needs before any implementation.**

For the sake of clarity, each feature has been assigned:

- A unique identifier indicating its specialization domain: software engineering, systems, security or artificial intelligence.
- A category based on its estimated difficulty, including testing and documentation, not just coding. 1 = Small, 2 = Medium, 3 = Large.

Your selection is decided **and justified** at the first milestone, but can be revised once at the second milestone, and is then frozen and evaluated during the third milestone. Choose against your group's weaknesses rather than for comfort, and/or across several domains when possible: you will learn more and broaden your skills in the process.

If a feature turns out to be significantly more difficult than estimated, inform your local manager as soon as possible, while your selection can still be changed, and mention it again in your post-mortem, explaining what made it more complex and demanding than expected.

A feature is considered **delivered** only when all of its acceptance criteria can be observed. An ambitious feature that is not fully delivered may still produce useful engineering evidence for the project and individual defense, but it does not contribute its catalogue points.

Documents are evidence only when their claims can be defended or reproduced. The evaluator may select a claim and ask the group to demonstrate it live.

### The catalogue

Each entry is an index. Detailed information about each feature is provided in a separate document (see [Appendix A](#appendix-a-additional-features)).

| Id            | Topic                         | Category |
| ------------- | ----------------------------- | -------- |
| AI-EVAL       | Model evaluation              | 2        |
| AI-GUARD      | Prompt injection defense      | 2        |
| AI-MULTIMODAL | Multimodal inputs             | 2        |
| AI-NODE       | Autonomous AI node            | 3        |
| AI-PROMPT     | Prompt versioning             | 1        |
| AI-REVIEW     | Human validation              | 2        |
| ENG-ADMIN     | Administration area           | 2        |
| ENG-ADR       | Architecture decision records | 1        |
| ENG-ASYNC     | Asynchronous execution        | 3        |
| ENG-EXT       | Extensible connectors         | 2        |
| ENG-RETRY     | Retries and idempotency       | 2        |
| ENG-TEMPLATES | Shareable templates           | 3        |
| SEC-AUTH      | Authentication hardening      | 2        |
| SEC-CRYPTO    | Encryption at rest            | 2        |
| SEC-DEPS      | Dependency scanning           | 1        |
| SEC-GDPR      | Personal data compliance      | 2        |
| SEC-SSRF      | SSRF protection               | 2        |
| SEC-THREAT    | Threat modeling               | 3        |
| SYS-BACKUP    | Backup and restore            | 2        |
| SYS-HEALTH    | Health checks                 | 1        |
| SYS-K8S       | Container orchestration       | 3        |
| SYS-OBS       | Observability                 | 3        |
| SYS-RELEASE   | Release automation            | 2        |
| SYS-SECRETS   | Secrets management            | 1        |

> [!WARNING]
> Most of these features are independent from one another, and can be taken on their own.

## Deliverables and expectations

We will take into account not only the quality of your work but also its quantity, measured by the number of functional features you implement in:

- the common base that every group has to deliver,
- the selection of additional features that each group chooses freely.

Let's consider the following quantities:

- **M**: The number of **members** in your group.
- **S**: The total number of server **services** available to both clients.
- **A**: The total number of **Actions** supported across all services.
- **R**: The total number of **REActions** supported across all services.
- **D**: The total estimated **difficulty** of additional features selected by your group.

Your delivery must satisfy the following conditions:

- S ≥ 1 + M, at least half of them requiring the user to grant access through OAuth2
- A + R ≥ 2 × M + 2
- D ≥ 2 × M

> [!WARNING]
> **Quality » quantity:** Services, Actions and REActions picked only to reach the count, with no concrete use behind them, will not be valued.
>
> **Calculations are based on the less complete client:** if one of the two clients (web or mobile) offers fewer features than the other.
>
> **Unfinished feature counts for nothing**, but what it taught you is material for your post mortem and your defense.
>
> **Distribute features fairly:** concentrating most of the effort on a few members puts both those people and the project at risk.

### Documentation

The repository contains a `README.md` explaining setup, operation and the public API, plus a `HOWTOCONTRIBUTE.md` explaining how to extend Services, Actions, REActions and workflow nodes.

The technical documentation also covers:

- the workflow model and failure semantics;
- the persistence model and important data structures;
- the selected additional requirements and where each acceptance criterion can be observed;
- important architectural decisions, including alternatives considered, consequences and later revisions.

> [!NOTE]
> Each member must leave evidence supporting an individual architecture defense. At Plan, each member identifies at least one significant technical question to investigate or contribute to. By Final, each member must explain one architectural decision they materially contributed to, including the need, alternatives, evidence, decision, trade-offs, and observed result.
>
> Repository history is supporting evidence; understanding and defending the decisions is what matters.

### Milestone 1 - Plan

The objective is to turn uncertainty into investigated decisions, not to predict everything perfectly. Prove that your team knows what it will build, how, when and who. Experiment with several technology stacks and discuss different project management methods. Then, choose the ones that best fit your team.

**One week after the start of the project**, you must deliver:

- Three **technology selection documents** for the front-end, back-end, and persistence. Each report considers several technologies and evaluates them against relevant criteria (including security!), documents the comparison performed, and concludes with a concise, justified final choice, supported with **practical evidence**, such as exploratory code.
- The **selection of additional requirements**, with its learning rationale and ownership.
- The **significant architectural question** identified by each team member.
- A **task breakdown** of the whole project, where every task is actionable, scheduled, assigned and has its dependencies identified.
- The **project management method** and the various **tools** your team has chosen.

We expect that:

- The main lines of the project are understood.
- Every member has participated in exploration.
- Your selections (stack, methods, tools, features) are professionally justified.
- Your plan includes the common base, selected requirements, documentation, verification and the MVP deadline.

### Milestone 2 - Minimum Viable Product

Build and deploy a **functional minimum viable product**. Keep the scope minimal, but make sure what you build is **usable end to end**. It does not have to be pretty.

**Four weeks after the start of the project**, you must deliver:

- A **reproducibly deployable product**.
- A **workflow running end to end**, containing a trigger, at least two reactions, and one condition.
- A first **technical documentation** of the core architecture.
- An **updated plan** and a written analysis of meaningful changes.
- **Observable progress** on at least one third of the selected catalogue points.
- Optionally, an updated **selection of additional requirements**: this is the last milestone at which it can change.

We expect that:

- Some tests cover important behaviors.
- On every contribution, automations run the linter, the tests and the build, and a failure is visible on that contribution.
- The _OpenAPI_ description is served and covers the endpoints of your MVP.
- Every member explains their own contribution. The repository history supports that explanation, it does not replace it.
- Plan changes are expected: if anything changed, you explain the evidence that caused the change and the cost of the decision. An unchanged plan is not inherently better than a revised one.
- Meaningful progress has been made on several of your selected additional features: they are sufficiently advanced to be observed and demonstrated, rather than merely started.

### Milestone 3 - Final Product

This last milestone closes the project: a finished product, the documentation that lets someone else take it over, and an honest look back at your own work.

Eventually, you must deliver:

- A **complete working product**, including **all the selected additional requirements**.
- Up-to-date **documentation**, including at least `README.md` and `HOWTOCONTRIBUTE.md`.
- An honest **accessibility audit report** for both clients, stating your method, tools, and findings.
- The **final planning artifacts** reflecting what actually happened.
- A **post-mortem** explaining what succeeded, what failed, what changed, what evidence changed your mind, and what you would do differently, including lessons from failed experiments.
- A **presentation** with a live **demonstration** and **technical defense**.

We expect that:

- Following your documentation allows anyone to build and run the project.
- You justify your choices regarding architecture, persistence, and data structures.
- Hooks run autonomously, and business logic is isolated behind abstractions.
- Both clients are responsive, visually consistent, and intuitive to navigate.
- Both clients meet _WCAG AA_ standards and internationalization requirements.
- Every acceptance criterion of your additional features can be observed.
- Evidence for the additional security features follows the provided template.
- Some tests prove that the _OpenAPI_ description matches the implementation.
- Unit and functional tests cover important success and failure paths.
- Automations run the linter, the tests and the build on every contribution, and deploy the product without manual steps.
- The presentation clearly communicates the product and its context.
- You demonstrate and explain a meaningful workflow with at least four reaction nodes.
- Visual polish supports communication but does not replace technical evidence.
- Your defense focuses on architectural decisions, trade-offs, evidence, limits, and individual understanding.

> [!WARNING]
> Evaluators must be able to verify any of your claims live, and can ask you to demonstrate any feature of your product.

> [!TIP]
> Keep a fallback recording for demonstrations relying on unreliable third parties.

---

## Appendix A: Additional features

This document holds the detail of the feature catalogue indexed in the subject.

> [!NOTE]
> Security work must be demonstrated, not only described. For each selected **SEC** feature, keep a short evidence note covering the attack scenario, how to reproduce it, what you observed, the protection and where it lives, the protected result, and its limitations. A suggested structure is provided (see [Appendix B](#appendix-b-security-evidence)).

> [!WARNING]
> Some acceptance criteria are satisfied by a document rather than by a running program. In such cases, the document must contain claims that can be demonstrated live.
>
> A claim that cannot be demonstrated does not satisfy the criterion, and a document that nobody in the group can defend is not a deliverable.

### AI-EVAL - Model evaluation

In our customer's words:

> "Measure the behavior you claim instead of calling it intelligent."

What your boss defined as done:

- A committed labelled set contains at least fifteen examples and documents how, and by whom, labels were produced.
- A reproducible command computes a metric appropriate to the evaluated use case, and the evaluator runs it.
- The measurement runs against the deterministic implementation as a stable control.
- At least two dated measurements make a change visible and identify the evaluated model.
- The documentation connects the client need, the implementation, the metric and its limitations, including weaknesses of the labelled set.

> [!WARNING]
> AI-EVAL requires AI-NODE; both count toward the selection.

### AI-GUARD - Prompt injection defense

In our customer's words:

> "Text written outside my company must not steer your robot, and my employees' names must not reach the model provider."

What your boss defined as done:

- A committed corpus of at least twenty attack payloads states the effect each one attempts. One command runs it through the node and reports, per payload, that the declared keys are unchanged and that the effect did not happen.
- Third party content is never treated as an instruction. The evaluator follows one payload to the side of the boundary it lands on.
- The personal data categories the node removes are a fixed, documented list held in the node configuration.
- Three planted identifiers of those categories are absent from the outbound request, which the evaluator reads before it leaves.
- The node output restores the three identifiers byte for byte.
- Blocked attempts are recorded with their date and originating **AREA**.
- Everything is demonstrated on an implementation returning its input unchanged, with no model called. AI-NODE is not required, and a deterministic implementation shared with it counts once.

### AI-MULTIMODAL - Multimodal inputs

In our customer's words:

> "Turn my field team's voice notes and photos into something the automation can read."

What your boss defined as done:

- A node turns a sound recording or an image produced by an earlier node into text published through the ordinary key path mechanism, and a later node consumes it.
- The documented representation of payloads that are not text matches the data model.
- A deterministic implementation returns the same text twice for the same input, with no model called. AI-NODE is not required, and a deterministic implementation shared with it counts once.
- Stated size and duration limits refuse an oversized payload with a reason naming the limit.
- An unsupported format is refused at the node and ends the run in the documented state, without bringing the chain down.
- Payload retention and location are stated, and verifiable when the payload is kept.

### AI-NODE - Autonomous AI node

In our customer's words:

> "Use a language model as a workflow capability without making the whole engine depend on one provider."

What your boss defined as done:

- An AI node participates in the ordinary workflow and key path mechanism.
- Model access sits behind an abstraction with a real implementation and a deterministic one, and switching between them is configuration.
- Deterministic runs are reproducible with nothing leaving the machine. The evaluator runs the same workflow twice and compares.
- Cost is bounded by documented controls such as quota, timeout and size limits, each demonstrated with what the user sees when it is reached.
- Repeated identical work is served without a second outbound call.
- A dry run exposes what would be requested without sending it.
- At least two use cases have declared input and output shapes and credible user stories.
- Published keys are declared per instance, and a key path to an undeclared key is refused when the workflow is saved.

### AI-PROMPT - Prompt versioning

In our customer's words:

> "When a prompt change breaks the sorting, I want the old one back tonight and the two compared."

What your boss defined as done:

- Every instruction sent to a model lives in a versioned artifact outside the source code, with a version identifier and a date.
- The version a node uses is configuration, and a rollback takes effect on the next run without touching the source code.
- One command runs two versions over a committed set of at least ten inputs and prints the same named measure for each, side by side.
- The command runs with no model available, on a deterministic implementation this requirement carries. Neither AI-NODE nor AI-EVAL is required, and a deterministic implementation shared with them counts once.
- At least two dated comparisons are committed with the version identifiers they compared.

### AI-REVIEW - Human validation

In our customer's words:

> "Your product may draft the answer, but one of my people approves it, and I want to know what happens when nobody does."

What your boss defined as done:

- A review node suspends the run, and nothing placed after it executes.
- A suspended run survives a restart of the application server.
- The web client lists pending reviews with the value produced before them, and an approval resumes the chain.
- A value edited before approval is what the following nodes receive through the ordinary key path mechanism.
- A rejected review ends the run as rejected, distinguishable from failed.
- An unanswered review reaches the configured terminal state after the configured delay, which the evaluator sets to one minute.
- The mobile client lists pending reviews, and acting on them is web only.
- The node makes no model call and is demonstrated on a chain producing a constant value. AI-NODE is not required.

### ENG-ADMIN - Administration area

In our customer's words:

> "Support must administer the product without opening the database or stealing user credentials."

What your boss defined as done:

- An administrator role protects an administration area, and a normal user is refused.
- Administrators can inspect and disable users and services: a disabled user can no longer authenticate, and **AREA** depending on a disabled **service** stop triggering.
- Administrators can inspect user **AREA** without learning third party tokens.
- State changing administrative actions are audited with actor and time.
- The administration area links to execution records rather than duplicating them when SYS-OBS is also selected.

### ENG-ADR - Architecture decision records

In our customer's words:

> "Leave the reasons behind important architecture choices, not a novel."

What your boss defined as done:

- At least three significant **architecture decision records** are committed, one of them about the workflow engine, each saying why it deserved a record.
- Each gives context, real alternatives, decision and accepted consequences.
- Rejected alternatives are rejected for this project, not declared universally bad.
- Records are dated and carry a status, and superseded decisions point to their replacement.
- Any group member can say what the product would look like under a rejected option the evaluator picks.

### ENG-ASYNC - Asynchronous execution

In our customer's words:

> "A slow partner must not hold the whole product hostage or lose work."

What your boss defined as done:

- Workflow execution continues outside the request that triggered it, which answers before the work is finished.
- An existing broker or job queue carries pending work, and the choice is justified.
- A worker separate from the application server can be stopped, work queued, then restarted without losing that work.
- Third party waits are bounded by documented timeouts.
- Worker capacity can be changed through configuration rather than source modification.

### ENG-EXT - Extensible connectors

In our customer's words:

> "A new integration should not require rewriting the engine."

What your boss defined as done:

- Node implementations respect a common, documented interface covering validation and execution.
- Node types register at start up, isolated from workflow execution logic, with no dynamic loading of third party code.
- Adding the last node type did not change the engine: its commit touches only the new node and its registration.
- `HOWTOCONTRIBUTE.md` contains a reproducible procedure, and a trivial node type is added from it during the defense.
- A new **Action** or **REAction** appears in `about.json` without a second hard coded catalogue nor a change to the payload shape.

### ENG-RETRY - Retries and idempotency

In our customer's words:

> "Transient errors should recover without performing the same side effect four times."

What your boss defined as done:

- Failed nodes are retried automatically a bounded number of times with growing delays, stated before the evaluator provokes a failure.
- Retries do not require a broker, and this requirement never requires ENG-ASYNC.
- A side effecting **REAction** is protected against duplicate effects during retry, and the mechanism is explained.
- Exhausted work is retained in a dead letter store from which it can be inspected and replayed.
- The evaluator removes the cause of failure and replays a dead lettered run successfully.
- The retry policy, attempts and delays are configuration.
- The group explains how retry, persistence and idempotence depend on each other in its architecture.

### ENG-TEMPLATES - Shareable templates

In our customer's words:

> "I want to share an automation without sharing my credentials."

What your boss defined as done:

- A user exports an **AREA** from the web client as a single portable file containing no credentials or tokens.
- Another user imports it and binds it to their own **service** subscriptions.
- A missing **service** subscription is reported by name, and nothing is created.
- A tampered or structurally invalid definition is rejected at import, and nothing is created.
- The format is documented and versioned, including the policy for older versions.

### SEC-AUTH - Authentication hardening

The common base asks authentication and delegated authorization to work. This requirement asks the group to demonstrate abuse resistance.

In our customer's words:

> "Nobody must abuse our login callback, and a bot must not try passwords all night without resistance or evidence."

What your boss defined as done:

- Accepted redirect targets follow an exact allow list, documented with who controls it, and a close but invalid target is rejected.
- An unsolicited or replayed callback is rejected, and the group explains what distinguishes the second attempt.
- Authorization code interception is mitigated, and the group explains the mechanism and its limits rather than naming it.
- The same protections are demonstrated on the mobile login, not only in the browser.
- Registration and authentication are rate limited with documented limits.
- Exceeding a limit returns the dedicated HTTP status and a retry signal, observed by replaying the attack loop used before the limit existed.
- A legitimate user is never locked out permanently, and the recovery behavior is stated.
- Limited attempts are recorded with address and time but never with passwords, and at least two indicators of such an attack are documented.

### SEC-CRYPTO - Encryption at rest

In our customer's words:

> "Assume an attacker obtains the database. Limit what the dump reveals."

What your boss defined as done:

- The group shows what a database dump exposed before encryption and identifies the sensitive data.
- Third party tokens are encrypted at rest with an authenticated cipher, and the evaluator reads ciphertext in the database.
- The key lives outside the source, the repository and the database, and its provisioning is documented.
- No token, in clear or encrypted, appears in the logs of a full **AREA** run.
- Key rotation is documented, including what happens to data encrypted with the previous key.
- A tampered token is detected and refused when the evaluator alters one byte.

### SEC-DEPS - Dependency scanning

In our customer's words:

> "Show that vulnerable dependencies become visible and actionable."

What your boss defined as done:

- Dependency vulnerability scanning runs automatically on every contribution across the server and both clients, through a pipeline, a commit hook or a scheduled job.
- A stated severity threshold blocks contributions, shown in the automation history or provoked live with a known vulnerable dependency.
- The current report is reachable, and the group explains its most severe open finding.
- Accepted findings record rationale and compensating measures.
- The group explains how a newly disclosed vulnerability reaches its attention.

### SEC-GDPR - Personal data compliance

In our customer's words:

> "A user must be able to know what personal data we hold, export it and have it deleted without a developer."

What your boss defined as done:

- A committed data inventory maps personal data to purpose, storage location and retention.
- An authenticated user exports their data from the web client in a machine readable file.
- Account deletion leaves no personal data in the database beyond what is documented as deliberately kept, with its justification.
- Account deletion revokes or destroys delegated third party tokens.
- Retention of execution records is stated and technically enforced.
- What deletion means for backups is documented: rewritten, expired within a stated delay, or replayed on restore.

### SEC-SSRF - SSRF protection

In our customer's words:

> "User controlled outbound requests must not reach internal targets."

What your boss defined as done:

- Before the protection exists, the group demonstrates the attack against a target it controls and states the potential impact.
- User supplied addresses in private, loopback and reserved ranges are rejected, and the evaluator tries at least three.
- A target resolving differently at check time and at connection time is blocked, and the mechanism and its limits are documented.
- Redirects are not followed, or are revalidated with the same rules, and the choice is documented.
- Accepted schemes follow a documented allow list.
- A blocked call leaves a record an operator can inspect.
- Outbound calls are bounded by a stated timeout and maximum response size, and the evaluator sees a slow or oversized target stopped.

### SEC-THREAT - Threat modeling

In our customer's words:

> "Explain a credible attack chain, what we would observe, and what stops it."

What your boss defined as done:

- A threat model covers workflow execution and outbound calls, not only login, with a stated method naming assets, entry points and trust boundaries.
- One plausible attack chain is documented step by step, from initial access to impact, in the vocabulary of a recognized attack framework.
- Each step states its mitigation and whether it is implemented today.
- Each step identifies at least one detection opportunity: what an operator sees, and where.
- The group plays the whole chain against its controlled environment and keeps evidence of each step.
- At least two detection indicators are implemented, and replaying the chain raises them where documented.

### SYS-BACKUP - Backup and restore

In our customer's words:

> "Do not tell me you have backups; restore one."

What your boss defined as done:

- Timestamped database backups run on a schedule and are stored outside the database container.
- A single documented command or script restores a backup.
- The evaluator destroys data and sees a successful restore, with the product working on the previous data.
- The worst case data loss is stated and follows from the schedule.
- Third party tokens in backups are encrypted, or the documentation states what protects them.

### SYS-HEALTH - Health checks

In our customer's words:

> "Tell me which dependency is failing."

What your boss defined as done:

- A machine readable HTTP health endpoint reports each dependency separately: at least the database, the third party authentication providers and whatever runs the hooks.
- A required dependency failure turns the answer into a failing status.
- The evaluator stops the database container and sees it identified.
- Checks are bounded, so the endpoint answers within one second even when a dependency is unreachable.
- No secret, connection string or stack trace is exposed.

### SYS-K8S - Container orchestration

In our customer's words:

> "Run the product on an orchestrated cluster and survive the loss of one application instance."

What your boss defined as done:

- The Kubernetes manifests for the whole product are versioned in a dedicated directory, covering deployments, services, entry point, configuration and secrets.
- The product runs on a local or managed cluster during the defense, and the evaluator reaches the web client through its entry point.
- The server runs with multiple replicas and keeps answering when the evaluator deletes one.
- Configuration and secrets come from cluster objects, not from images or container files. This requirement carries its own minimal probes and secret wiring, and never requires SYS-HEALTH or SYS-SECRETS.
- The group diagnoses a deliberately broken component with the cluster command line.

### SYS-OBS - Observability

In our customer's words:

> "I need to understand a workflow execution after it happened and see the product's behavior over time."

What your boss defined as done:

- Every workflow run writes a persisted record: **AREA**, user, timing, nodes run with their inputs and outputs, and outcome.
- Finished runs are never rewritten, and the enforcement is explained.
- Run count, failure rate and duration are exposed over HTTP in a documented format that a monitoring tool of the market reads without adaptation.
- A provisioned dashboard comes up with the stack, populated after a few runs, with no manual setup.
- From the web client alone, the evaluator learns how much the product ran over a period and which **AREA** fails most.
- The history, the metrics and the web views read one single store of execution records.

### SYS-RELEASE - Release automation

The common base requires automated checks and deployment. This requirement extends it to versioned, traceable and reversible releases.

In our customer's words:

> "I want to know exactly which version is running, and get yesterday's back in minutes when today's breaks."

What your boss defined as done:

- Every integration into the main branch builds the server and web client images once, tags them with the commit they come from, and publishes them to a registry, and the evaluator pulls one by its tag.
- Pushing a version tag produces a release by automation, referencing its published images, carrying the installable Android application, and listing a changelog generated from the history since the previous release.
- The deployment runs the published images and never builds on its target, and the evaluator matches the version reported by the running product to a release and its commit.
- A deployment whose post-deployment check fails is stopped and the previous release is put back without human action, shown in the automation history or provoked live with a deliberately broken release. This check never requires SYS-HEALTH.
- A single documented command or action redeploys any earlier release, and the evaluator does it.
- A live status badge in the `README.md` shows the state of the main branch and leads to its latest run.

### SYS-SECRETS - Secrets management

In our customer's words:

> "Prove secrets do not leak through source, images or logs."

What your boss defined as done:

- Secret scanning over current content and history is clean, or every historical secret is documented as revoked, with the proof.
- A complete `.env.example` documents every required variable with a description and a harmless placeholder.
- A fresh clone configured from the example file starts a running product, and the evaluator does it.
- Secrets reach containers through the environment or an orchestrator secret mechanism, never through committed files or baked images.
- No secret appears in any service log, and the evaluator greps a full run.

---

## Appendix B: Security evidence

Security work must be demonstrated, not only described. When a selected SEC feature makes a security claim, your group must be able to reproduce the relevant scenario and show the evidence that supports the claim.

This document is intentionally lightweight. It is a suggested structure for the evidence attached to your selected SEC features, not a request for a long audit report.

### Evidence entry

For each selected SEC feature, record the following information.

#### Feature

- Identifier of the feature: `SEC-...`
- Security claim being demonstrated:

#### Attack scenario

Describe the concrete scenario being tested:

- what the attacker can do, and where they start from;
- the target or asset at risk;
- the action performed;
- the expected impact if the protection did not exist.

The scenario must be reproducible by an evaluator without relying on an undocumented manual setup.

#### Reproduction

Provide the shortest reproducible procedure: a command, a request, a script, a test case or a sequence of actions.

Do not include real credentials, tokens or personal data in the evidence.

#### Observed evidence

Record what proves that the scenario was exercised: the relevant response, a test result, a sanitized log entry, a screenshot, a trace or any other observable artifact.

An assertion such as "the application is protected against SSRF" is not evidence by itself.

#### Protection

Explain which mechanism prevents, limits or detects the attack, and where it is implemented.

#### Verification

Run the attack scenario again against the protected product and record the observable result. The evidence must make it possible to distinguish the attempted attack from a scenario that was never executed.

#### Limits

State what the demonstrated protection does not cover, including its assumptions and the known residual risks.

### Defense principle

The evaluator may select one security claim from this evidence and ask your group to reproduce it live. A claim that cannot be reproduced is not considered demonstrated.

The reasoning expected is the one you exercised in your security projects: attack scenario, observation, protection, verification. Not a checklist claiming that protections exist.
