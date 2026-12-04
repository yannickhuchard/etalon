# ETALON Formal Core — Migration Functor, M&A Calculus & 5-Vertical Pushout

**Document ID:** `AMASE-ETALON-0.2-FORMAL-CALCULUS`  
**Normative Parent:** [`ETALON-FORMAL-SPECIFICATION.md`](ETALON-FORMAL-SPECIFICATION.md)  

This companion document provides three concrete mathematical derivations:
1. **Part 1:** Exhaustive schema morphism $F_{0.1 \to \mathrm{Formal}} : \mathcal{S}_{0.1} \to \mathcal{S}_{\mathrm{Formal}}$ covering all 9 branches and 325 types of ETALON `0.1`.
2. **Part 2:** Worked M&A, Corporate Division (+ TSA), and Counterfactual `EvolutionTrajectory` calculations grounded on ETALON `0.1`'s `Example Insurance` claims twins (`claims-2026-11` / `claims-2026-12`).
3. **Part 3:** End-to-end 5-vertical pushout assembly combining `automotive`, `insurance`, `banking`, `power`, and `space`.

---

## Part 1 — Exhaustive ETALON `0.1` $\to$ `0.2-formal` Functor ($F_{0.1 \to \mathrm{Formal}}$)

Let $\tau_{0.1} \in \mathbf{Twin}(\mathcal{S}_{0.1})$. Forward migration $\Sigma_F(\tau_{0.1})$ applies **five deterministic lifting rules**:
1. **Canonical ID Lifting:** $\iota(x) := \mathsf{UUIDv5}(\text{NS}_{\mathrm{ETALON}}, \mathsf{twin.id} + \text{"\#"} + x.\mathsf{id})$ formatted as `urn:etalon:id:<uuid>`; original URI preserved in `aliases.etalon01Uri`.
2. **Branch & Role Splitting:** Every `0.1` concrete type maps either to a rigid L2/L3 Kind or to a `(RigidKind, Role/Trait, Relator)` triple.
3. **Catalog Relocation:** High-cardinality product nouns (23 `Feature` subtypes, 17 `Channel` subtypes, 22 `Device` subtypes, 20 `QualityAttribute` subtypes) move cleanly from Core into L3 extension packs (`etalon-features`, `etalon-channels`, `etalon-devices`, `etalon-qualities`) via Theorem 2.1 pushout.
4. **Property Lifting:** `owner` $\mapsto$ `Ownership` relator; `partOf` $\mapsto$ strict acyclic `partOf`; `sizeGb`/`memoryGb` $\mapsto$ `Qty[bit]` (`GiB`); asserted values lift into $\mathcal{E}(T)$ with `mode: Declared, confidence: 1.0`.
5. **Backward Projection $\Delta_F$:** Restricting any `0.2-formal` twin to $F(\mathcal{S}_{0.1})$ recovers valid `0.1` JSON.

### Branch-by-Branch Mapping of All 325 ETALON `0.1` Types

| ETALON `0.1` Branch (`core.json` count) | ETALON `0.1` Types | Exact Target in `0.2-formal` (`L1/L2` or `L3 Pack`) | Structural / Semantic Upgrade |
| :--- | :--- | :--- | :--- |
| **1. `Thing`** (1) | `etalon:Thing` | `Thing` (L1 Root) | Split into MECE 5-way partition; `owner` becomes `Ownership` relator |
| **2. `Party`** (21) | `Party`, `Person`, `Persona`, `UserGroup` | `Party`, `NaturalAgent`, `Persona` (L3 `etalon-product`), `CollectiveAgent` | — |
| | `Employee`, `Customer`, `IndependentProfessional` | `NaturalAgent` + Role (`Employee`, `Customer`, `Contractor`) | Grounded by `Employment` / `Contract` relators (allows dual roles) |
| | `Role`, `HumanInTheLoop` | `Role` in $R_{\mathrm{role}}$ (`HumanInTheLoop`) | Relator-grounded via `Delegation` |
| | `Organisation`, `Enterprise`, `Company`, `Team`, `GovernanceBoard` | `LegalEntity`, `EnterpriseGroup`, `Team`, `GovernanceBoard` | `EnterpriseGroup` models holding hierarchies explicitly |
| | `Partner`, `Supplier`, `GovernmentAgency`, `Regulator`, `NonProfit`, `IndustryConsortium`, `ResellerNetwork` | `LegalEntity` / `Consortium` + Role (`Partner`, `Supplier`, `Regulator`) | Eliminates disjoint rigid partition conflict |
| **3. `Skill`** (1) | `Skill` | `Skill` (`Continuant` $\to$ `IntrinsicDisposition`) | Preserved directly |
| **4. `Element.Business`** (56) | `Capability`, `BusinessFunction`, `BusinessService`, `Product` | `Capability`, `Offering` (`product\|business-service`) | `Offering` links to `Capabilities` & `Port`s |
| | `BusinessProcess`, `ValueStream`, `Journey`, `Scenario`, `Step` | `ProcessSpec`, `JourneySpec` (`InformationEntity`) vs. `Execution` (`Occurrent`) | Separates static spec from actual runtime executions |
| | `Project`, `Program` | `ChangeEndeavor` (`Occurrent`) | Enforces `[start, end]` temporal interval |
| | `Contract` | `Contract` (`Relator`) | Elevates from passive element to $\ge 2$-party truthmaker |
| | `Channel` (+ 17 subtypes), `Feature` (+ 23 subtypes) | `Offering`/`UserInterface` + L3 `etalon-channels`, `etalon-features` | Keeps L2 Core lean while preserving 100% of Archipelego palette |
| **4. `Element.Software`** (88) | `Application`, `Service`, `Api`, `McpServer`, `AiAgent`, `Orchestrator`, `Pipeline`, `UserInterface`, `Sdk`, `LanguageModel` | `SoftwareArtifact` subtypes (`LanguageModel` $\to$ `ModelRuntime` + `ModelWeights`) | Enforces Thm 4.1 (`AiAgent` $\leftarrow$ `Delegation`) & weight/runtime separation |
| | `ExternalSystem`, `SaasOffer`, `PartnerSystem`, `RegulatorySystem`, `IndustryPlatform` | `Application`/`Service` owned by external `LegalEntity` (Role `Supplier`/`Partner`/`Regulator`) | Ownership & legal boundary replaces rigid "external" split |
| | `InformationFlow` (`Etl`, `ChangeDataCapture`, `FileExchange`, `InterProcessCommunication`) | `Pipeline` + `DataFlowBinding` (`Relator`) | Distinguishes flow *execution engine* from *data binding* |
| | `Evaluation`, `Monitoring` (+6 subtypes), `Registry` (+7 subtypes) | `Service`/`DataCarrier`/`AuditRun` + L3 `etalon-engineering` | Classified by runtime role rather than product category |
| | 14 `Application` subtypes, 21 `Service` subtypes, 11 `UserInterface` subtypes | L2 `Application`/`Service`/`UserInterface` + L3 `etalon-software-catalog` | Maps 1-to-1 with `0.1/mappings/archipelego.json` (184 blocks) |
| **4. `Element.Data`** (15) | `Dataset`, `Database` (+4), `ObjectStorage`, `Cache`, `Memory`, `KnowledgeBase`, `Topic` (+3) | `DomainConcept`/`Schema` (`InformationEntity`) + `DataCarrier` subtypes (`Database`, `ObjectStorage`, `Stream`, `Cache`, `Memory`, `KnowledgeBase`) | Enforces Thm 4.2 (Carrier–Content separation) + `Qty[bit]` |
| **4. `Element.Infra`** (38) | `Platform`, `Container`, `VirtualMachine`, `PhysicalServer`, `GpuCluster`, `NetworkNode`, `DataCentre`, `Network` (+2) | `VirtualResource` & `PhysicalArtifact` subtypes | Replaces `memoryGb`/`diskGb` with `Qty[bit]` |
| | `Device` (+ 22 subtypes: `Robot`, `Vehicle`, `Sensor`, `Controller`, `MedicalDevice`, etc.) | `VehicleOrCraft`, `Sensor`, `Actuator`, `Equipment` + L3 `etalon-devices` | Elevates `Sensor`/`Actuator`/`VehicleOrCraft` to first-class L2 CPS kinds |
| **4. `Element.Security`** (23) | `Zone`, `Environment` (+ 8 SDLC envs) | `Zone` (`trustLevel`, `realData`) | — |
| | `Firewall`, `WAF`, `ApiGateway`, `AiGateway`, `IdentityProvider`, `SecretsVault`, `Guardrail`, `Siem`, `Dlp`, `TlsCertificate` | `SoftwareArtifact` / `NetworkNode` / `InformationEntity` carrying Trait `SecurityBoundary` + `ProtectionBinding` | Resolves `ApiGateway` dual Software/Security identity |
| **5. `Intent`** (39) | `Strategy`, `Objective`, `BusinessCase`, `Roadmap` | `TeleologicalGoal` (`Normative`) | — |
| | `Principle`, `Policy`, `Requirement`, `Standard`, `Regulation`, `QualityAttribute` (+ 20 `*Quality`) | `Rule` (`Normative`) + L3 `etalon-qualities` | Adds formal $\mathcal{L}_{\mathrm{ETALON}}$ predicate + $\mathbf{O}/\mathbf{P}/\mathbf{F}$ |
| | `Decision`, `Risk`, `Control` (+3), `SystemicDebt` | `Decision`, `Risk`, `SafetyCase`/`AssuranceEvidence`, `SystemicDebt` | Adds `Waiver` for time-bounded exceptions |
| **6. `Document`** (11) | `Document` + 10 subtypes (`Runbook`, `Glossary`, etc.) | `KnowledgeArtifact` (`InformationEntity`) | Unifies carrier-independent documentation |
| **7. `Architecture`** (12) | `Architecture` + 11 subtypes | `Architecture` (`EpistemicConstruct`) + `inPorts`/`outPorts` | Upgrades induced subgraph to open cospans + sheaf views |
| **8. `Relation`** (11) | `Calls`, `SendsTo`, `FlowsTo`, `Uses`, `RunsOn`, `Realises`, `Protects`, `Governs`, `DependsOn`, `Replaces` | `Relator` instances (`ServiceBinding`, `DataFlowBinding`, `DeploymentBinding`, `ProtectionBinding`, `RealisationBinding`) + binary edges | Eliminates `Thing -> Thing` wildcards; makes `dependsOn` derived transitive closure |
| **9. `Record`** (8) | `Observation`, `Change` (`Added`, `Updated`, `Removed`), `Signal`, `Improvement` | `EpistemicConstruct` 4-order records + causal `Commit` DAG | Upgrades timestamp grouping to invertible patch groupoid + bitemporal coords |
| **`insurance.json`** (3) | `insurance:Claim`, `insurance:ClaimApi`, `insurance:ClaimsHandler` | `ins:InsuranceClaim` (`Occurrent`) / `DomainConcept`, `Api` (`ins:` product port), `NaturalAgent` + Role `ClaimsHandler` | Seamless pushout into L3 `insurance` module |

---

## Part 2 — Worked Derivations for Corporate Evolution (M&A & Division)

We start from ETALON `0.1`'s reference twin `claims-2026-12.json` (**Example Insurance**), lifted via $\Sigma_F$:
- `le_ex`: `LegalEntity` (**Example Insurance P&C SA**, `urn:etalon:id:019c8e10-0001-...`)
- `api_ex`: `Api` (`claim-api`, `urn:etalon:id:019c8e10-0002-...`, REST, `Container` 3 replicas)
- `db_ex`: `Database` (`claims-db`, `urn:etalon:id:019c8e10-0003-...`, `500 GiB`)
- `ledger_ex`: `Ledger` (`ex-technical-ledger`, reserve balance `120,000,000 EUR`)
- `idp_ex`: `Service` (`ex-sso-idp`, Trait `SecurityBoundary`, owned by `le_ex`)

### Case A — Acquisition & Merger (Coequalizer Deduplication + Reserve Conservation)
Suppose at $t_1 = \text{2027-03-01T00:00:00Z}$, **Example Insurance** acquires **Helios Mobility Insure** (`le_he`, reserve balance `45,000,000 EUR`, `api_he`, shared external reinsurer `le_re` already referenced as `urn:etalon:id:019c8e00-9999-...` in both twins, and a duplicated claims intake gateway `gw_ex` / `gw_he` which are actually the same SaaS vendor tenant).

1. **Step 1 — Acquisition (`AcquisitionEvent` at $t_1$):**
   `CorporateControlRelator(le_ex -> le_he, equity: 1.0, voting: 1.0, consolidation: Full)` is created under `EnterpriseGroup(Example Group)`. Both `le_ex` and `le_he` retain distinct legal identities; Solvency II group capital aggregates via consolidation scope.
2. **Step 2 — Legal Merger (`MergerEvent` at $t_2 = \text{2027-09-01T00:00:00Z}$):**
   `le_ex` and `le_he` fuse into successor `le_merged` (`SuccessionRelator` links both predecessors to `le_merged`; `le_ex` and `le_he` transition to phase `Retired` for $t_{\mathrm{valid}} \ge t_2$).
   - **Shared Boundary (`tau_shared`):** External reinsurer `le_re` already shares the canonical `urn:etalon:id:019c8e00-9999-...` across both twins, gluing cleanly in the pushout $\tau_{\mathrm{ex}} +_{\tau_{\mathrm{shared}}} \tau_{\mathrm{he}}$.
   - **Coequalizer Deduplication:** The vendor tenant `gw_ex` (`urn:...101`) and `gw_he` (`urn:...202`) are linked by `IdentityEquivalence(canonical: gw_ex, aliases: [gw_ex, gw_he], event: merge_event)`. For $t_{\mathrm{valid}} \ge t_2$, queries return the single coequalizer representative `gw_ex`; for $t_{\mathrm{valid}} < t_2$, historical replay still resolves `gw_he` cleanly.
   - **Conservation Check:** Eliminating `5,000,000 EUR` intercompany reinsurance treaty between `le_ex` and `le_he` yields:
     $$\mathsf{Reserve}(\tau_{\mathrm{merged}}) = 120\,\mathrm{M\,EUR} + 45\,\mathrm{M\,EUR} - 5\,\mathrm{M\,EUR} = 160\,\mathrm{M\,EUR}$$
     `ConservationInvariant` verifies exact equality ($0\,\mathrm{EUR}$ residual).

### Case B — Enterprise Division / Carve-Out + 180-Day TSA + Cloned Database
At $t_3 = \text{2028-01-01T00:00:00Z}$, `le_merged` executes a `DivisionEvent` (`divisionMode: carve-out`), spinning off **Example LifeCo** (`le_life`) while retaining **Example P&C** (`le_pc`).

The Partition Span $\tau_{\mathrm{merged}} \xleftarrow{\pi} \tau_{\mathrm{shared}} \xrightarrow{\langle \iota_1, \iota_2 \rangle} \tau_{\mathrm{pc}} \sqcup \tau_{\mathrm{life}}$ assigns exact dispositions:
1. **Exclusive Transfer:** `api_ex` (`urn:etalon:id:019c8e10-0002-...`) transfers exclusively to `le_pc`. **Canonical $\iota$ is unchanged**; only `Ownership.owner` updates from `le_merged` to `le_pc`.
2. **Temporary Shared Service via TSA:** `idp_ex` (`ex-sso-idp`) remains owned by `le_pc`, while `le_life`'s new portal calls it under:
   $$\mathsf{TransitionServiceAgreement}(\mathsf{provider}: \mathsf{le\_pc},\; \mathsf{consumer}: \mathsf{le\_life},\; \mathsf{services}: \{\mathsf{idp\_ex}\},\; \mathsf{until}: \text{2028-06-29T23:59:59Z})$$
   At $t_{\mathrm{valid}} = \text{2028-06-30T00:00:00Z}$, if `ServiceBinding(life_portal -> idp_ex)` is still active, $\mathcal{L}_{\mathrm{ETALON}}$ §8.1(3) fires an automatic `critical` `Signal` (`kind: tsa-expiry`).
3. **Physical Database Clone:** `db_ex` (`urn:etalon:id:019c8e10-0003-...`) is split/copied so `le_life` receives a dedicated database instance. By Theorem 3.1, the copy receives a **fresh** canonical identifier `db_life` (`urn:etalon:id:019d4400-0008-...`) $\neq \iota_{\mathrm{db\_ex}}$, linked by `ClonedFrom(clone: db_life, source: db_ex, event: div_event)`.

### Case C — Branching Counterfactual Scenarios (`EvolutionTrajectory`)
Before executing Case A or Case B, architects model both options inside a single `EvolutionTrajectory`:
- World `w0 = "actual"`: baseline `le_ex` at `2026-12-04`.
- World `w1 = "scenario-acquire-helios"`: forks from commit $h_0$ with `Mode = Planned`, evaluating combined `160 M EUR` reserve and SCR ratio.
- World `w2 = "scenario-carveout-life"`: forks from $h_0$ with `Mode = Planned`, evaluating `TSA` exit cost and standalone latency via the max-plus semiring.

Every shared entity keeps identical $\iota$ across `w0`, `w1`, and `w2`, indexed cleanly by $(w, t_{\mathrm{valid}}, t_{\mathrm{tx}})$ with zero cross-world contamination.

---

## Part 3 — 5-Vertical Cross-Industry Pushout Demonstration

Consider a single live enterprise ecosystem formed by the **5-way schema pushout** (Theorem 2.1):
$$\mathcal{S}_{\mathrm{5V}} = \mathcal{S}_{\mathrm{aut}} +_{\mathcal{S}_0} \mathcal{S}_{\mathrm{ins}} +_{\mathcal{S}_0} \mathcal{S}_{\mathrm{bnk}} +_{\mathcal{S}_0} \mathcal{S}_{\mathrm{pwr}} +_{\mathcal{S}_0} \mathcal{S}_{\mathrm{spc}}$$

### Scenario: Autonomous Robotaxi Fleet with V2G Grid Settlement & Satellite Fallback
1. **`automotive` (`aut:`):** `aut:AutonomousVehicle` (`taxi_407`) operates an `aut:AutonomyStack` over `aut:EeArchitecture` (`ZoneController`, `Lidar`, `ByWireActuator`) governed by `aut:OperationalDesignDomain` (`ODD`: urban road, rain $\le 15\,\mathsf{mm/h}$, GNSS/localization error $\le 0.15\,\mathsf{m}$).
2. **`space` (`spc:`):** `taxi_407`'s `aut:GnssReceiver` binds via `RfLinkBinding` to `spc:Constellation` (`Galileo/LEO-PNT`) in `OrbitalFrame(MEO/LEO)` with `spc:FlightAndLinkEnvelope` guaranteeing link margin $\ge 3\,\mathsf{dB}$ and ephemeris age $\le 30\,\mathsf{s}$. If a solar storm (`Incident`) degrades GNSS accuracy beyond $0.15\,\mathsf{m}$, `taxi_407` exits `ODD` and executes `MinimalRiskCondition` (safe pull-over) via the ASIL-D `SafetyMonitor`.
3. **`power` (`pwr:`):** Parked between shifts, `taxi_407` connects its `PowerPort` (`400 V DC`) via bidirectional V2G charger to `pwr:Substation` (`sub_west_12`, `pwr:GridStabilityEnvelope` $49.8\text{--}50.2\,\mathsf{Hz}$) under a `pwr:DerAggregator` dispatch (`pwr:EnergyDispatch`), feeding $35\,\mathsf{kW}$ back to stabilize grid frequency while satisfying Kirchhoff nodal conservation $\sum P = 0$ and IEC 62443 OT/IT isolation.
4. **`insurance` (`ins:`):** Every `aut:TripExecution` is covered by `ins:InsurancePolicy` (`RiskTransfer` relator) whose real-time premium and liability tier depend directly on observed `aut:ODD` compliance and `aut:DisengagementEvent` telemetry; an out-of-ODD collision triggers `ins:InsuranceClaim` (`Occurrent`) and updates `ins:ReserveBucket` (`RBNS`) within Solvency II SCR bounds.
5. **`banking` (`bnk:`):** Passenger ride fares, V2G energy micro-payouts, and instant parametric insurance deductibles settle across `bnk:PaymentRail` (`SEPA-Instant` / `ISO20022`) into `bnk:CoreBankingLedger` accounts, enforcing double-entry conservation ($\sum \mathsf{Debit}_{\mathrm{EUR}} = \sum \mathsf{Credit}_{\mathrm{EUR}}$) and `bnk:SanctionsScreeningService` checks.

### Pushout Verification Result
- **Zero Kind/Property Collisions:** Disjoint namespaces (`aut:`, `ins:`, `bnk:`, `pwr:`, `spc:`) share L2 primitives (`Port`, `SpatialFrame`, `OperationalEnvelope`, `Ledger`, `SafetyCase`, `LegalEntity`) without redefinition (Axiom I2).
- **Simultaneous Multi-Domain Rollups:** One `Observation` on solar RF interference propagates causally through **Space** (link margin drop) $\to$ **Automotive** (ODD exit $\to$ MRC) $\to$ **Insurance** (telematics risk adjustment) $\to$ **Power** (delayed V2G availability) $\to$ **Banking** (reserved liquidity adjustment) — all verified by a single $\mathcal{L}_{\mathrm{ETALON}}$ evaluation over one coherent twin graph.
