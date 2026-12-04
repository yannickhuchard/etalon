# ETALON: Enterprise Twin Architecture Living Ontology

**AMASE ETALON (`Draft 0.2-formal`, 4 December 2026)** is an open, mathematically formal **Enterprise Twin Architecture Living Ontology** (extending [ETALON 0.1](0.1/README.md) · **Licence** [MIT](LICENSE)). It provides a **formal architecture modeling language** and **compositional twin assembly** framework that turns disconnected diagrams, compliance spreadsheets, data catalogs, and M&A inventories into a single, cryptographically auditable, multi-vertical digital twin, designed to power visual collaboration in **[Archipelego](https://archipelego.app)**.

**Draft `0.2-formal`** · **`153`** Entity Kinds · **`24`** Relators · **`19`** Roles & Traits · **`36`** SI/UCUM Units · **`5`** Industry Verticals · **`9`** Live Controls · **`5`** Analytics Semirings · **W3C DCAT 3** & **FINOS CALM 1.3** · **`26/26`** Conformance Tests Passing

> **[Try visually in Archipelego](https://archipelego.app)** · **[Read the Full Specification](0.2/ETALON-FORMAL-SPECIFICATION.md)** · **[Explore the Ontology Catalog](0.2/ontology-catalog.md)** · **[Run the Live Demo](#quickstart--reproduce-locally)** · **[ETALON 0.1 Baseline](0.1/README.md)**

---

## Why ETALON?

Modern enterprises run on thousands of APIs, AI agents, regulatory controls, subsidiaries, and cross-border partner ecosystems. Yet enterprise architecture today is trapped between two broken extremes:

1. **Whiteboards & Diagramming Tools:** fast and engaging in a workshop, but drawings become stale the moment the meeting ends. Boxes have no formal identity, no compliance semantics, and no mathematical link between two boards.
2. **Legacy Enterprise Architecture Repositories:** bureaucratic, heavyweight, and slow. Engineers avoid them, while AI governance (EU AI Act, DORA), cross-border data sovereignty (GDPR), and M&A restructurings move faster than manual inventories can keep up.

**ETALON bridges both worlds.** It provides a lightweight, machine-checked mathematical kernel underneath collaborative architecture work, so every block, relationship, decision, and flow has exact meaning, verifiable compliance invariants, and tamper-evident history.

| Dimension | Traditional Diagrams & Legacy EA | ETALON `0.2-formal` |
| :--- | :--- | :--- |
| **Identity Across Boards** | String labels & per-file IDs that silently diverge across teams | **6-Dimensional Unique Identity** (`urn:etalon:id:<uuidv7>`) + **Multi-View Sheaf Gluing** catches contradictions across views automatically |
| **AI & Regulatory Compliance** | Unverified boxes labeled *"Guardrail"* or *"EU Zone"* | **9-Control Framework** mathematically checks AI Accountable Agency, GDPR Data Residency, and ODD-to-MRC safety invariants |
| **Time & Audit History** | Single overwriting file or plain unchained change logs | **Bitemporal Causal Patch Groupoid** (SHA-256 CloudEvents commits separating `validTime` vs. `txTime` with exact undo & `Decision` links) |
| **Multilingual Teams** | Duplicate translated copies that drift out of sync | **Multilingual Lexical Functor ($\Lambda$)** + **Explicit Canonical Naming** renders one canonical twin per viewer language with zero ambiguity |
| **M&A & Divestitures** | Manual copy-paste between slide decks & spreadsheets | **Formal M&A Pushout + Coequalizer** deduplication with lineage + **Carve-Out Partition Span** with `TSA` timer tracking |
| **Ecosystem Interop** | Proprietary vendor lock-in | Native **FINOS CALM 1.3** & **W3C DCAT 3 JSON-LD + SKOS + ODRL** Data Space export |

---

## What Is ETALON?

ETALON `0.2-formal` organizes an entire enterprise ecosystem across **four cleanly separated formal layers** (`L0`–`L3`):

* **L0 (Mathematical Kernel):** Formal modeling language and compositional twin assembly layer built on category-theoretic $\mathcal{C}$-sets and order-sorted logic, with OntoClean rigid **Kinds** vs. relator-grounded anti-rigid **Roles/Phases/Traits**, typed decorated-cospan **Ports** for subsystem wiring, epistemic certainty modes (`Observed`, `Declared`, `Inferred`, `Planned`, `Assumed`), and 36 dimensional SI/UCUM quantity units.
* **L1 (MECE 5-Way Upper Ontology):** Every entity partitions strictly into five mutually exclusive, collectively exhaustive super-kinds: **`Physical`** (`Phys`), **`Information`** (`Info`), **`Social & Institutional`** (`Soc`), **`Normative & Governance`** (`Norm`), and **`Temporal & Eventive`** (`Temp`), joined by first-class **`Relator`** objects.
* **L2 (Enterprise Core, Multilingual Lexicon & Explicit Naming):** Canonical architecture, AI governance (`core:AiAgent`, `core:Decision`, `core:AssuranceEvidence`, `core:ProtectionBinding`, `core:Waiver`), **SEDA** provenance/federation constructs (`core:DatasetSeries` plus engine-level `ReferenceSet` and `FederationBundle`), **Multilingual Lexicon ($\Lambda$)**, and self-disambiguating naming (`ins:InsuranceClaim` over bare `Claim`).
* **L3 (Composable Vertical Vocabularies):** Five domain vocabularies that compose cleanly via Schema Pushout: **Insurance** (incl. the explicit 8-entity SEDA-derived claims kernel & Embedded Insurance-as-a-Service), **Power & Utilities**, **Space**, **Banking**, and **Automotive & Autonomous Vehicles** (incl. `aut:RemoteTaxiDriver`).

```mermaid
flowchart TB
  subgraph Visual["Collaborative Canvas Layer"]
    ARCH["Archipelego (archipelego.app): Live Workshops, 3D, Features, @architect, MCP"]
  end

  subgraph Core["ETALON 0.2-formal Four-Layer Stack"]
    L0["L0 Mathematical Kernel: Rigid Kinds, OntoClean Roles, 6-D UUIDv7, Ports, Units"]
    L1["L1 MECE 5-Way Partition: Physical | Information | Social | Normative | Temporal + Relators"]
    L2["L2 Enterprise Core: Governance, Bitemporal Groupoid, Multilingual Lexicon Lambda, SEDA Core"]
    L3["L3 Vertical Modules: Insurance | Power & Utilities | Space | Banking | Automotive & AV"]
    L0 --> L1 --> L2 --> L3
  end

  subgraph Verify["Execution & Verification Engines"]
    GOV["9-Control Checker & Sheaf Gluing"]
    SEMI["5 Semiring Analytics: Cost, Carbon, Latency, Availability, Blast Radius"]
    SIM["Resilience Simulator & M&A / Carve-Out Calculus"]
  end

  subgraph Interop["Open Standards & Ecosystem"]
    EXP["FINOS CALM 1.3 · W3C DCAT 3 JSON-LD + SKOS + ODRL · CloudEvents 1.0"]
  end

  ARCH <--> Core
  Core --> Verify
  Verify --> Interop
```

---

## How ETALON Works

ETALON ships with **13 strict TypeScript engine modules** (`0.2/engine/`), **6 machine-readable JSON vocabularies** (`0.2/vocabularies/`), and **3 generated Draft 2020-12 JSON Schemas** (`0.2/schemas/`):

1. **Formal Modeling Language, Compositional Twin Assembly & 6-D Identity** ([`0.2/engine/validator.ts`](0.2/engine/validator.ts), [`0.2/engine/types.ts`](0.2/engine/types.ts), [`0.2/engine/schema-pushout.ts`](0.2/engine/schema-pushout.ts)): Defines a strict modeling language with typed decorated-cospan **Ports** to assemble subsystems, zones, and capabilities into full enterprise twins without losing type safety. Every object carries a globally unique `urn:etalon:id:<uuidv7>` indexed across six orthogonal dimensions: twin/namespace, controlling legal entity, bitemporal time (`validAt` × `txAt`), scenario world, spatial/jurisdictional/orbital frame, and stakeholder viewpoint/abstraction layer. Rigid Kinds never mutate, while one `LegalEntity` can simultaneously hold `Customer`, `Supplier`, or `Regulator` roles grounded by explicit `Relator` contracts.
2. **Explicit Canonical Naming & Multilingual Lexicon ($\Lambda$)** ([`0.2/engine/lexicon.ts`](0.2/engine/lexicon.ts)): Canonical kind names are globally self-disambiguating (`ins:InsuranceClaim`, `ins:InsuranceClaimNotice`, `ins:InsuranceLossEvent`) rather than relying on implicit industry context. The lexical functor maps canonical IDs to `en`, `fr`, `de`, `es`, and `ja` labels with explicit homonym protection (such as flagging French `"provision"` across accounting reserve vs. IT provisioning).
3. **Bitemporal Causal Patch Groupoid** ([`0.2/engine/patch-groupoid.ts`](0.2/engine/patch-groupoid.ts)): Changes are stored as SHA-256 content-addressed CloudEvents 1.0 commits distinguishing *valid time* (when an architecture state holds in reality) from *transaction time* (when it was recorded). Every commit has an exact algebraic inverse ($\delta^{-1} \circ \delta = \mathrm{id}$), supports counterfactual `EvolutionTrajectory` branching, and links directly to `core:Decision` records.
4. **Live Compliance & 5 Semiring Analytics** ([`0.2/engine/sheaf-and-semiring.ts`](0.2/engine/sheaf-and-semiring.ts), [`0.2/engine/validator.ts`](0.2/engine/validator.ts)): Evaluates a **9-Control Framework** (AI Accountable Agency, GDPR cross-border Data Sovereignty, ODD-to-MRC safety, conservation laws) alongside **Multi-View Sheaf Gluing** across overlapping boards and **5 compositional semiring rollups**: FinOps cost, Scope 1–3 carbon footprint, max-plus critical-path latency, end-to-end availability, and failure blast radius.
5. **Resilience Simulation, Grounded AI Staging & Sealed Federation** ([`0.2/engine/resilience-simulator.ts`](0.2/engine/resilience-simulator.ts), [`0.2/engine/extraction-staging.ts`](0.2/engine/extraction-staging.ts), [`0.2/engine/federation-bundle.ts`](0.2/engine/federation-bundle.ts), [`0.2/engine/reference-data.ts`](0.2/engine/reference-data.ts)): Runs seeded discrete-event fault/retry/failover simulations across 6 fault profiles scored against weighted target/constraint **Attractors** with double-run verifiable Proof Packages; stages AI-extracted artifacts with mandatory UTF-16 character-offset provenance and explicit **abstention** when evidence is missing; and packages cross-org components into SHA-256 sealed **Federation Bundles** governed by 3-policy `ReferenceSet`s (`closed`, `extensible`, `open`).
6. **Open Standards & Lossless Migration** ([`0.2/engine/export-dcat3.ts`](0.2/engine/export-dcat3.ts), [`0.2/engine/migrate-v01.ts`](0.2/engine/migrate-v01.ts), [`0.2/engine/schema-pushout.ts`](0.2/engine/schema-pushout.ts)): Exports data assets, dataset series, APIs, and access policies to **W3C DCAT 3 JSON-LD + SKOS + ODRL** Data Space catalogs, preserves **FINOS CALM 1.3** alignment, and losslessly upgrades existing [ETALON 0.1](0.1/README.md) twins into `0.2-formal`.

---

## Benefits of Using ETALON

| Audience | What You Gain |
| :--- | :--- |
| **Enterprise & Solution Architects** | Work at visual whiteboard speed without sacrificing strict type safety, cross-board consistency, or full architectural traceability. |
| **CISO, CRO & Compliance Teams** | Replace static screenshots with verifiable, auditor-ready **Decision + AssuranceEvidence** chains for EU AI Act, DORA, and GDPR data residency. |
| **AI & Platform Engineering** | Enforce accountable human/org ownership for every AI agent, run grounded AI extraction with zero unverified hallucinations, and generate higher-precision artifacts. |
| **C-Suite, FinOps & Corp Dev** | Quantify cost, Scope 1–3 carbon, critical-path latency, and failure blast radius per scenario, and execute M&A integrations or carve-outs mathematically. |
| **Cross-Border Groups & Consortia** | Give French, German, English, Spanish, and Japanese stakeholders a live shared twin rendered in their exact business terms with zero ambiguity. |

---

## Distinctive Real-World Use Cases

Every use case below is backed by runnable fixtures and automated checks in this repository:

### 1. Embedded Insurance-as-a-Service for an Autonomous & Remote-Driven Fleet
**Scenario ([`0.2/examples/embedded-iaas-robotaxi-demo.json`](0.2/examples/embedded-iaas-robotaxi-demo.json), [`0.2/tools/run-embedded-iaas-demo.ts`](0.2/tools/run-embedded-iaas-demo.ts)):**
A mobility operator discovers and embeds an Insurance-as-a-Service product for an autonomous robotaxi fleet supervised by remote taxi drivers (`aut:RemoteTaxiDriver`) and supported by third-party assistance providers on the platform.
* **End-to-end execution:** Traces 6 CloudEvents commits across 7 bitemporal snapshots: product discovery & underwriting → GNSS degradation & remote operator handoff → `core:MinimalRiskCondition` maneuver → third-party `AssistanceDispatch` → **explicit 8-entity SEDA-derived claims chain** (`InsuranceLossEvent` → `InsuranceClaimNotice` → `InsuranceClaim` → `InsuranceClaimItem` → `InsuranceCoverageAssessment` → `InsuranceClaimDecision` → `InsuranceSettlementAllocation` → `InsuranceClaimPayment`).
* **Distinctive ETALON proof:** Enforces all **9 controls (C1–C9)** live, blocks **4 adversarial probes** (unscoped French homonym `'provision'`, removing `core:ProtectionBinding` on an `acts-alone` `core:AiAgent`, keeping `vehiclePhase='Automated'` out of ODD, and a `-100 EUR` double-entry ledger imbalance), produces 4 `core:Decision` + 3 `core:AssuranceEvidence` objects, and emits a **W3C DCAT 3 JSON-LD** Data Space catalog (`0.2/examples/embedded-iaas-demo-dcat3.jsonld`).

### 2. Zero-Ambiguity Multilingual Global Group & Consortium
**Scenario ([`0.2/engine/lexicon.ts`](0.2/engine/lexicon.ts), [`0.2/ETALON-FORMAL-SPECIFICATION.md` §2.5–§2.6](0.2/ETALON-FORMAL-SPECIFICATION.md)):**
A European insurance and mobility consortium operates across Luxembourg, France, Germany, Spain, and Japan.
* **Distinctive ETALON proof:** Instead of maintaining fragile translated copies, ETALON binds every element to a globally unambiguous kind (`ins:InsuranceClaimNotice`, `ins:InsuranceLossEvent`) and projects viewer-specific labels (`fr`, `de`, `en`, `es`, `ja`) via Lexicon $\Lambda$, catching homonym collisions such as French `"provision"` (actuarial reserve vs. cloud provisioning) before they cause operational errors.

### 3. M&A Post-Merger IT Consolidation & Corporate Carve-Outs
**Scenario ([`0.2/examples/ma-evolution-scenario.json`](0.2/examples/ma-evolution-scenario.json), [`0.2/engine/ma-calculus.ts`](0.2/engine/ma-calculus.ts), [`0.2/migration-and-ma-calculus.md`](0.2/migration-and-ma-calculus.md)):**
An enterprise acquires a regional competitor (merging overlapping IAMs, ERPs, and claims systems) and subsequently spins out a subsidiary requiring temporary shared infrastructure.
* **Distinctive ETALON proof:** Uses categorical **Merger Pushout + Coequalizer** to unify duplicate entities while preserving historical `IdentityEquivalence` (`mergedAliasIds`), and executes a **Carve-Out Partition Span** that clones separated entities with `ClonedFrom` provenance and formal **180-day `TransitionServiceAgreement` (TSA)** dependencies.

### 4. Five-Vertical Digital Twin & Executable Resilience Proofs
**Scenario ([`0.2/examples/five-vertical-robotaxi.json`](0.2/examples/five-vertical-robotaxi.json), [`0.2/engine/resilience-simulator.ts`](0.2/engine/resilience-simulator.ts), [`0.2/engine/extraction-staging.ts`](0.2/engine/extraction-staging.ts)):**
Composes **Insurance + Automotive/AV + Banking + Power/Utilities + Space** (satellite GNSS/communications, EV charging substations, instant settlement rails, autonomous fleet, parametric policy) via Schema Pushout into a single validated enterprise twin.
* **Distinctive ETALON proof:** Computes FinOps cost, carbon footprint, critical-path latency, availability, and blast radius rollups in one pass, and simulates fault injection into deterministic Proof Packages alongside grounded AI extraction with abstention checks.

---

## Design Visually with Archipelego

**ETALON is the formal backbone designed for [Archipelego](https://archipelego.app)**, the real-time collaborative architecture drawing table built for wall touchscreens, laptops, tablets, and phones.

In **[Archipelego](https://archipelego.app)**, teams collaborate effortlessly on an infinite canvas with:
* **41 built-in block kinds + ready-made packs + user-forged `.toolbox.json` blocks** across layers and nested Capabilities / Security Zones
* **Interactive 3D exploration**, **Feature storytelling** step-by-step playback, and spectral **Architecture Complexity Index (`ACI`)** analysis
* **`@architect` AI assistant** with interactive A2UI cards and an OAuth 2.1 **MCP server** for IDE & AI agents
* **Architecture as Code** round-tripping with **FINOS CALM 1.3**, Structurizr C4, ArchiMate 3.1, and **ETALON** record streams

Together, **[Archipelego](https://archipelego.app)** delivers the fastest multiplayer workshop experience on the surface, while **ETALON `0.2-formal`** provides the mathematical rigor, bitemporal auditability, compliance controls, and cross-vertical ontology underneath.

---

## Repository Contents

### Draft `0.2-formal`: Specification, Ontology, Schemas & Reference Engine
| Path | Purpose |
| :--- | :--- |
| [`0.2/ETALON-FORMAL-SPECIFICATION.md`](0.2/ETALON-FORMAL-SPECIFICATION.md) | Normative mathematical monograph (§§1–12): L0 $\mathcal{C}$-set / order-sorted kernel, 6-D uniqueness theorem, L1 MECE 5-way upper ontology, L2 enterprise core, Multilingual Lexicon $\Lambda$ & Explicit Naming, M&A/division calculus, decorated-cospan assembly, multi-view sheaves, bitemporal patch groupoid, $\mathcal{L}_{\mathrm{ETALON}}$ governance logic, SEDA extensions, L3 vertical modules, W3C DCAT 3 alignment, and completeness proofs |
| [`0.2/ontology-catalog.md`](0.2/ontology-catalog.md) | Structured reference catalog: complete L1–L2 rigid Kind tree, anti-rigid Role/Phase/Trait semilattice, Relator signatures, dimensional quantity basis & semiring rollups, and all 5 L3 vertical cores (`insurance`, `power`, `space`, `banking`, `automotive`) |
| [`0.2/migration-and-ma-calculus.md`](0.2/migration-and-ma-calculus.md) | Worked mathematical companion: exhaustive $F_{0.1 \to \mathrm{Formal}}$ branch mapping (all 325 ETALON 0.1 types), Merger/Coequalizer, Division/Span + TSA, Counterfactual `EvolutionTrajectory`, and 5-vertical pushout derivations |
| [`0.2/vocabularies/`](0.2/vocabularies/) | Six machine-readable JSON vocabularies: `core.json`, `insurance.json`, `power.json`, `space.json`, `banking.json`, `automotive.json` |
| [`0.2/schemas/`](0.2/schemas/) | Generated JSON Schema Draft 2020-12 validators: `vocabulary.schema.json`, `twin.schema.json`, `commit.schema.json` |
| [`0.2/engine/`](0.2/engine/) | 13 strict TypeScript kernel modules: `types.ts`, `schema-pushout.ts`, `lexicon.ts`, `validator.ts`, `patch-groupoid.ts`, `sheaf-and-semiring.ts`, `ma-calculus.ts`, `migrate-v01.ts`, `export-dcat3.ts`, `reference-data.ts`, `federation-bundle.ts`, `extraction-staging.ts`, `resilience-simulator.ts` |
| [`0.2/examples/`](0.2/examples/) | Worked fixtures & generated traces: `etalon-0.1-claims-2026-12.json`, `ma-evolution-scenario.json`, `five-vertical-robotaxi.json`, `embedded-iaas-robotaxi-demo.json`, `embedded-iaas-demo-commits.jsonl`, `embedded-iaas-demo-trace.json`, `embedded-iaas-demo-dcat3.jsonld` |
| [`0.2/tools/`](0.2/tools/) | Schema generator (`generate-schemas.mjs`), Python Draft 2020-12 validator (`validate-jsonschema.py`), `node:test` conformance suite (`run-conformance.ts`), and end-to-end embedded IaaS + remote taxi driver + third-party assistance demo (`run-embedded-iaas-demo.ts`) |
| [`0.2/formal/EtalonKernel.lean`](0.2/formal/EtalonKernel.lean) | Static Lean 4 formalization source for `RigidKindTree`, `UniversalState`, `PatchOp` invertibility, and `DelegationReachable` |

### Draft `0.1`: Preserved Initial Specification
| Path | Purpose |
| :--- | :--- |
| [`0.1/README.md`](0.1/README.md) | Archived ETALON 0.1 draft specification |
| [`0.1/vocabularies/`](0.1/vocabularies/) | Original `core.json` and `insurance.json` vocabularies |
| [`0.1/schema/`](0.1/schema/) | Original `vocabulary.json`, `twin.json`, and `record.json` schemas |
| [`0.1/mappings/archipelego.json`](0.1/mappings/archipelego.json) | ETALON 0.1 mapping for Archipelego's palette, links, and packs |
| [`0.1/examples/`](0.1/examples/) | Initial `claims-2026-11.json`, `claims-2026-12.json`, and `claims.records.jsonl` examples |

---

## Quickstart & Reproduce Locally

From the repository root:

```powershell
# 1. Regenerate Draft 2020-12 JSON Schemas from all 6 vocabularies
node 0.2/tools/generate-schemas.mjs

# 2. Validate schemas, vocabularies, twin fixtures, and commit JSONL (requires Python jsonschema)
python 0.2/tools/validate-jsonschema.py

# 3. Run the full 26-test conformance suite
node --test 0.2/tools/run-conformance.ts

# 4. Execute the end-to-end Embedded IaaS + Remote Taxi Driver + Assistance demo
node 0.2/tools/run-embedded-iaas-demo.ts

# 5. Optional: typecheck the strict TypeScript kernel (after npm install)
npm run typecheck
```

## Scope, Verification & Licence

* **Verified by local tools:** Deterministic Draft 2020-12 schema generation across all 6 vocabularies (`153` concrete entity kinds, `24` concrete relator kinds, `19` roles/phases/traits, `36` dimensional units), Python `jsonschema 4.26.0` Draft 2020-12 validation on all schemas/vocabularies/twins/commits, zero-error strict TypeScript compilation, `26 / 26` passing tests in `0.2/tools/run-conformance.ts`, and end-to-end execution of `0.2/tools/run-embedded-iaas-demo.ts` (6 commits, 9 controls C1–C9, 4 adversarial probes, and DCAT 3 JSON-LD export).
* **Not compiled locally:** [`0.2/formal/EtalonKernel.lean`](0.2/formal/EtalonKernel.lean) is static Lean 4 source pending a local `lean` / `lake` toolchain and has not been compiled locally.
* **Governance & Licence:** Normative requirements follow RFC 2119 (`MUST`, `MUST NOT`, `SHOULD`, `MAY`). Licensed under [MIT](LICENSE), © 2026 Yannick Huchard.
