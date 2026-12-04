# ETALON Formal Core — Complete Ontology Catalog (L1–L3)

**Document ID:** `AMASE-ETALON-0.2-FORMAL-CATALOG`  
**Normative Parent:** [`ETALON-FORMAL-SPECIFICATION.md`](ETALON-FORMAL-SPECIFICATION.md)  

This catalog specifies the exact algebraic signature $\mathcal{S}_{\mathrm{Core}} = (K, R, \mathsf{Allows}, L, E, \mathcal{A}, \Phi)$ for L1 Upper Ontology, L2 Complete Enterprise Core, and the five L3 Vertical Extensions (`insurance`, `power`, `space`, `banking`, `automotive`).

---

## Section A — L1 & L2 Rigid Kind Tree $(K, \le_K, \top_K)$

Every entity instance carries **exactly one** concrete kind $k \in K_{\mathrm{con}}$ and immutable `urn:etalon:id:<uuidv7>`. Abstract kinds (`abs`) provide monotonic inheritance only.

### A.1 Root & L1 Partition

| Kind | Parent | Abs/Con | Key Properties (`Type` / `Qty[d]` / `E(T)`) | Core Axioms |
| :--- | :--- | :--- | :--- | :--- |
| `Thing` | — | `abs` | `id: UUIDv7!`, `summary: Str`, `aliases: Map(Str,Str)`, `links: Set(URI)`, `tags: Set(Str)` | Root of $K$; unique global `id` across all 6 dimensions |
| `Continuant` | `Thing` | `abs` | `lifespan: Interval`, `owner: ref(Party)?`, `partOf: ref(Continuant)?` | Acyclic `partOf`; wholly present at $t \in \mathsf{lifespan}$ |
| `Occurrent` | `Thing` | `abs` | `validInterval: Interval!`, `recordedAt: Instant!`, `participants: Set(ref(Thing))` | $t_{\mathrm{start}} \le t_{\mathrm{end}}$; temporal parts |
| `Relator` | `Thing` | `abs` | `effectiveInterval: Interval!`, `status: Enum(active\|suspended\|expired)` | $|\mathsf{participants}(\rho)| \ge 2$ |
| `Normative` | `Thing` | `abs` | `modality: Enum(O\|P\|F\|T)`, `status: Enum(proposed\|accepted\|superseded\|retired)`, `appliesTo: Set(ref(Thing))` | Deontic or teleological constraint |
| `EpistemicConstruct` | `Thing` | `abs` | `world: Str!`, `asOfValid: Instant`, `asOfTx: Instant` | Disjoint from enterprise reality |

### A.2 `Continuant` Subtree (L2 Enterprise Core)

#### A.2.1 `Agentive` (`Party`)
| Kind | Parent | Abs/Con | Key Properties | Core Axioms |
| :--- | :--- | :--- | :--- | :--- |
| `Party` | `Continuant` | `abs` | `jurisdiction: ref(LegalJurisdiction)?` | Capable of accountability & relators |
| `NaturalAgent` | `Party` | `con` | `legalName: Str?`, `skills: Set(ref(Skill))` | Biological person; base principal for `Delegation` |
| `CollectiveAgent` | `Party` | `abs` | `members: Set(ref(Party))` | Acyclic membership hierarchy |
| `EnterpriseGroup` | `CollectiveAgent` | `con` | `ultimateParent: ref(LegalEntity)!`, `consolidationPolicy: Str` | Aggregates controlled `LegalEntity` twins |
| `LegalEntity` | `CollectiveAgent` | `con` | `registrationId: Str!`, `country: Str!`, `legalForm: Str`, `incorporationDate: Date` | Primary legal & regulatory accountability unit |
| `BusinessUnit` | `CollectiveAgent` | `con` | `parentEntity: ref(LegalEntity)!`, `costCenter: ref(CostCenter)?` | Organizational subdivision |
| `Team` | `CollectiveAgent` | `con` | `lead: ref(NaturalAgent)?` | Operational collective |
| `GovernanceBoard` | `CollectiveAgent` | `con` | `charter: ref(Document)?` | Approves `Decision`s and `Waiver`s |
| `Consortium` | `CollectiveAgent` | `con` | `charter: ref(Document)?` | Multi-enterprise alliance or standards body |

#### A.2.2 `Artifact` (`SoftwareArtifact`, `DataCarrier`, `PhysicalArtifact`, `VirtualResource`)
| Kind | Parent | Abs/Con | Key Properties | Core Axioms |
| :--- | :--- | :--- | :--- | :--- |
| `Artifact` | `Continuant` | `abs` | `lifecycle: Enum(planned\|building\|live\|retiring\|retired)`, `criticality: Enum(low\|medium\|high\|vital)` | Engineered resource |
| `SoftwareArtifact` | `Artifact` | `abs` | `repository: URI?`, `version: Str?`, `personalData: Bool`, `sbom: ref(Document)?` | Executable logic |
| `Application` | `SoftwareArtifact` | `con` | `hosting: Enum(saas\|cloud\|on-prem\|hybrid\|edge\|embedded)`, `activeUsers: Qty[1]` | User/enterprise software system |
| `Service` | `SoftwareArtifact` | `con` | `runtimeClass: Enum(stateless\|stateful\|daemon)` | Modular runtime service |
| `Api` | `SoftwareArtifact` | `con` | `protocol: Enum(REST\|GraphQL\|gRPC\|SOAP\|WebSocket\|Async\|other)`, `exposure: Enum(internal\|partner\|public)`, `spec: ref(ApiSpec)?` | Network-addressable interface |
| `McpServer` | `SoftwareArtifact` | `con` | `tools: Set(Str)`, `transport: Enum(stdio\|http)` | Model Context Protocol server |
| `AiAgent` | `SoftwareArtifact` | `con` | `goal: Str!`, `model: ref(ModelRuntime)!`, `tools: Set(ref(SoftwareArtifact))`, `autonomy: Enum(informational\|suggests\|acts-with-approval\|acts-alone)` | Requires finite `Delegation` chain (Thm 4.1) |
| `Orchestrator` | `SoftwareArtifact` | `con` | `engineType: Str` | Workflow / pipeline coordinator |
| `ModelRuntime` | `SoftwareArtifact` | `con` | `weights: ref(ModelWeights)!`, `contextTokens: Qty[tok]`, `hosting: Enum(api\|cloud\|self-hosted\|on-device)` | Serving engine for AI/ML models |
| `Pipeline` | `SoftwareArtifact` | `con` | `mode: Enum(batch\|stream\|on-demand\|ci-cd)`, `schedule: Str?` | ETL, CDC, ML training, or CI/CD pipeline |
| `UserInterface` | `SoftwareArtifact` | `con` | `modality: Enum(web\|mobile\|desktop\|voice\|cli\|chat\|xr)`, `languages: Set(Str)` | Human-facing UI surface |
| `Sdk` | `SoftwareArtifact` | `con` | `targetLanguage: Str` | Embeddable library / toolkit |
| `EmbeddedFirmware` | `SoftwareArtifact` | `con` | `rtos: Str?`, `silLevel: Enum(QM\|A\|B\|C\|D\|SIL1\|SIL2\|SIL3\|SIL4)` | Deterministic safety-critical firmware |
| `DataCarrier` | `Artifact` | `abs` | `capacity: Qty[bit]?`, `encryptionAtRest: Bool`, `retention: Duration?` | Physical/logical storage or transport medium |
| `Database` | `DataCarrier` | `con` | `engine: Str!`, `model: Enum(relational\|document\|graph\|vector\|timeseries)` | Persistent structured store |
| `ObjectStorage` | `DataCarrier` | `con` | `immutableLock: Bool` | Blob/object store |
| `Stream` | `DataCarrier` | `con` | `delivery: Enum(at-most-once\|at-least-once\|exactly-once)`, `ordered: Bool` | Event bus, queue, or telemetry stream |
| `Cache` | `DataCarrier` | `con` | `evictionPolicy: Str` | Ephemeral low-latency store |
| `Memory` | `DataCarrier` | `con` | `scope: Enum(session\|person\|team\|enterprise)` | Agent/session state memory |
| `KnowledgeBase` | `DataCarrier` | `con` | `retrievalMode: Enum(lexical\|vector\|hybrid\|graph)` | Curated retrieval store |
| `PhysicalArtifact` | `Artifact` | `abs` | `serialNumber: Str?`, `location: ref(SpatialFrame)?`, `mass: Qty[kg]?`, `powerDraw: Qty[W]?` | Matter/energy-bearing physical asset |
| `Facility` | `PhysicalArtifact` | `con` | `facilityKind: Enum(datacentre\|factory\|substation\|plant\|ground-station\|launch-site\|office)` | Physical site |
| `ComputeNode` | `PhysicalArtifact` | `con` | `cpuCores: Qty[1]`, `memory: Qty[bit]`, `accelerator: Str?` | Server, GPU cluster, ECU, flight computer |
| `NetworkNode` | `PhysicalArtifact` | `con` | `throughput: Qty[bit/s]` | Router, switch, firewall, transceiver |
| `Sensor` | `PhysicalArtifact` | `con` | `modality: Str!`, `sampleRate: Qty[Hz]`, `accuracySpec: Str` | Physical measurement transducer |
| `Actuator` | `PhysicalArtifact` | `con` | `actuationDomain: Enum(mechanical\|electrical\|hydraulic\|propulsive)` | Physical control effector |
| `VehicleOrCraft` | `PhysicalArtifact` | `con` | `domain: Enum(road\|rail\|marine\|air\|space)`, `mass: Qty[kg]` | Mobile cyber-physical platform |
| `EnergyAsset` | `PhysicalArtifact` | `con` | `ratedPower: Qty[W]`, `energyCapacity: Qty[J]?` | Generator, transformer, BESS, line |
| `Equipment` | `PhysicalArtifact` | `con` | `equipmentClass: Str` | Industrial machinery, IoT/edge device |
| `VirtualResource` | `Artifact` | `abs` | `host: ref(Artifact)?` | Software-defined compute/network/security |
| `Container` | `VirtualResource` | `con` | `image: Str!`, `replicas: Qty[1]`, `cpuLimit: Qty[1]`, `memoryLimit: Qty[bit]` | Containerized workload |
| `VirtualMachine` | `VirtualResource` | `con` | `os: Str`, `vcpu: Qty[1]`, `memory: Qty[bit]` | Hypervisor guest |
| `Platform` | `VirtualResource` | `con` | `platformKind: Enum(k8s\|paas\|serverless\|mainframe)` | Runtime orchestration substrate |
| `Network` | `VirtualResource` | `con` | `cidr: Str?`, `isolation: Enum(public\|private\|air-gapped)` | Virtual network / VLAN / bus |
| `Zone` | `VirtualResource` | `con` | `trustLevel: Enum(untrusted\|restricted\|trusted\|safety-isolated)`, `realData: Bool` | Security / SDLC / OT environment zone |

#### A.2.3 `SpatialFrame`, `EconomicResource`, `IntrinsicDisposition`, `InformationEntity`
| Kind | Parent | Abs/Con | Key Properties | Core Axioms |
| :--- | :--- | :--- | :--- | :--- |
| `SpatialFrame` | `Continuant` | `abs` | `frameStandard: Str!` | Coordinate / legal space reference |
| `TerrestrialLocation` | `SpatialFrame` | `con` | `lat: Qty[deg]`, `lon: Qty[deg]`, `alt: Qty[m]?` | WGS84 geodetic frame |
| `OrbitalFrame` | `SpatialFrame` | `con` | `regime: Enum(LEO\|MEO\|GEO\|HEO\|Lagrange\|Cislunar)`, `referenceFrame: Enum(ECI-J2000\|ECEF)`, `elements: Record` | Celestial mechanics frame |
| `TopologicalFrame` | `SpatialFrame` | `con` | `graphKind: Enum(grid\|road\|network\|rail)` | Abstract graph coordinate space |
| `LegalJurisdiction` | `SpatialFrame` | `con` | `isoCode: Str!`, `authority: ref(CollectiveAgent)?` | Regulatory boundary |
| `EconomicResource` | `Continuant` | `abs` | `currency: Str`, `bookValue: Qty[CCY]?` | Accountable economic object |
| `FinancialAccount` | `EconomicResource` | `con` | `accountNumber: Str`, `balance: Qty[CCY]!` | Monetary account |
| `Ledger` | `EconomicResource` | `con` | `ledgerKind: Enum(accounting\|actuarial\|energy\|carbon)` | Subject to `ConservationInvariant` |
| `Budget` | `EconomicResource` | `con` | `cap: Qty[CCY]!`, `period: Interval!` | Spending envelope |
| `CostCenter` | `EconomicResource` | `con` | `code: Str!` | Financial attribution bucket |
| `IntellectualProperty` | `EconomicResource` | `con` | `ipKind: Enum(patent\|copyright\|trademark\|trade-secret)` | Protected intangible asset |
| `Offering` | `EconomicResource` | `con` | `offeringKind: Enum(product\|business-service)`, `features: Set(ref(Capability))` | Market-facing product or service |
| `IntrinsicDisposition` | `Continuant` | `abs` | `bearer: ref(Continuant)!` | Capabilities, ports, loops, debt |
| `Capability` | `IntrinsicDisposition` | `con` | `maturity: Enum(initial\|repeatable\|defined\|managed\|optimised)` | Organizational or system capability |
| `Skill` | `IntrinsicDisposition` | `con` | `level: Enum(basic\|working\|expert)`, `sourcing: Enum(internal\|external\|scarce)` | Human/agent skill |
| `Vulnerability` | `IntrinsicDisposition` | `con` | `cveId: Str?`, `cvss: Qty[1]?` | Exploitable weakness |
| `SystemicDebt` | `IntrinsicDisposition` | `con` | `debtKind: Enum(technical\|architectural\|data\|regulatory)`, `interestRate: Str` | Accumulated remediation obligation |
| `Port` | `IntrinsicDisposition` | `con` | `direction: Enum(in\|out\|inout)`, `portKind: Enum(api\|event\|power\|rf\|mechanical\|telemetry)`, `contract: ref(Schema)?` | Compositional cospan boundary port |
| `ControlLoop` | `IntrinsicDisposition` | `con` | `sensors: Set(ref(Sensor))`, `controller: ref(SoftwareArtifact)`, `actuators: Set(ref(Actuator))`, `cycleTime: Qty[s]` | Closed cyber-physical loop |
| `InformationEntity` | `Continuant` | `abs` | `classification: Enum(public\|internal\|confidential\|secret)`, `personalData: Bool`, `allowedJurisdictions: Set(ref(LegalJurisdiction))` | Content strictly separate from `DataCarrier` |
| `DomainConcept` | `InformationEntity` | `con` | `canonicalDefinition: Str!` | Business data concept |
| `Schema` | `InformationEntity` | `con` | `format: Enum(json-schema\|openapi\|asyncapi\|protobuf\|sql\|shacl)`, `specUri: URI?` | Formal interface/data contract |
| `Prompt` | `InformationEntity` | `con` | `templateHash: Str!`, `version: Str` | Governed LLM prompt |
| `ModelWeights` | `InformationEntity` | `con` | `parameterCount: Qty[1]`, `digest: Str!`, `license: Str` | Immutable ML model artifact |
| `SourceCode` | `InformationEntity` | `con` | `commitHash: Str`, `language: Str` | Software source artifact |
| `ProcessSpec` | `InformationEntity` | `con` | `trigger: Str`, `outcome: Str`, `steps: List(Str)` | Abstract process/journey specification |
| `KnowledgeArtifact` | `InformationEntity` | `con` | `docKind: Enum(document\|runbook\|pattern\|glossary\|architecture-desc)`, `url: URI?` | Human/AI documentation |

### A.3 `Occurrent`, `Normative`, and `EpistemicConstruct` Subtrees

| L1 Branch | Kind | Parent | Abs/Con | Key Properties |
| :--- | :--- | :--- | :--- | :--- |
| `Occurrent` | `Execution` | `Occurrent` | `con` | `spec: ref(ProcessSpec)?`, `executor: ref(Continuant)!`, `outcome: Enum(succeeded\|failed\|aborted)` |
| `Occurrent` | `Interaction` | `Occurrent` | `con` | `initiator: ref(Continuant)!`, `responder: ref(Continuant)!`, `payload: ref(InformationEntity)?` |
| `Occurrent` | `Incident` | `Occurrent` | `con` | `severity: Enum(sev1\|sev2\|sev3\|sev4)`, `affected: Set(ref(Continuant))` |
| `Occurrent` | `CorporateEvolutionEvent` | `Occurrent` | `abs` | `eventKind: Enum(merger\|acquisition\|division\|joint-venture\|restructuring)`, `entitiesIn: Set(ref(LegalEntity))!`, `entitiesOut: Set(ref(LegalEntity))!` |
| `Occurrent` | `MergerEvent` | `CorporateEvolutionEvent` | `con` | `dedupMap: Set(ref(IdentityEquivalence))` |
| `Occurrent` | `AcquisitionEvent` | `CorporateEvolutionEvent` | `con` | `controlRelator: ref(CorporateControlRelator)!` |
| `Occurrent` | `DivisionEvent` | `CorporateEvolutionEvent` | `con` | `divisionMode: Enum(spin-off\|carve-out\|split-up)`, `tsas: Set(ref(TransitionServiceAgreement))` |
| `Occurrent` | `JointVentureEvent` | `CorporateEvolutionEvent` | `con` | `parentShares: Map(ref(LegalEntity), Qty[1])` |
| `Occurrent` | `ChangeEndeavor` | `Occurrent` | `con` | `endeavorKind: Enum(project\|program)`, `budget: ref(Budget)?` |
| `Normative` | `TeleologicalGoal` | `Normative` | `con` | `goalKind: Enum(purpose\|strategy\|objective\|business-case\|roadmap)`, `measure: Str?`, `target: Qty[any]?`, `by: Date?` |
| `Normative` | `Rule` | `Normative` | `con` | `ruleKind: Enum(principle\|policy\|requirement\|quality\|standard\|regulation)`, `predicate: Str?` ($\mathcal{L}_{\mathrm{ETALON}}$) |
| `Normative` | `OperationalEnvelope` | `Normative` | `con` | `dimensions: Map(Str, Interval)!`, `fallbackAction: ref(MinimalRiskCondition)?` |
| `Normative` | `ConservationInvariant` | `Normative` | `con` | `ledger: ref(Ledger)!`, `equation: Str!`, `tolerance: Qty[any]` |
| `Normative` | `SafetyCase` | `Normative` | `con` | `hazards: Set(ref(Hazard))`, `evidence: Set(ref(AssuranceEvidence))`, `silLevel: Str?` |
| `Normative` | `Hazard` | `Normative` | `con` | `severity: Enum(catastrophic\|critical\|marginal\|negligible)`, `likelihood: Qty[1/s]?` |
| `Normative` | `MinimalRiskCondition` | `Normative` | `con` | `targetState: Str!`, `maxTransitionTime: Qty[s]!` |
| `Normative` | `AssuranceEvidence` | `Normative` | `con` | `artifact: ref(KnowledgeArtifact)!`, `verifiedAt: Instant!` |
| `Normative` | `Risk` | `Normative` | `con` | `likelihood: Qty[1]?`, `impact: Qty[CCY]?`, `treatment: Enum(accept\|reduce\|transfer\|avoid)` |
| `Normative` | `Decision` | `Normative` | `con` | `context: Str!`, `options: List(Str)`, `consequences: Str`, `decidedOn: Date!`, `supersedes: ref(Decision)?` |
| `Normative` | `Waiver` | `Normative` | `con` | `waivedRule: ref(Normative)!`, `until: Instant!`, `approvedBy: ref(GovernanceBoard)!`, `acceptedRisk: ref(Risk)!` |
| `EpistemicConstruct` | `Architecture` | `EpistemicConstruct` | `con` | `archKind: Enum(reference\|solution\|current\|target\|transition\|viewpoint)`, `inPorts: Set(ref(Port))`, `outPorts: Set(ref(Port))`, `elements: Set(ref(Thing))` |
| `EpistemicConstruct` | `EvolutionTrajectory` | `EpistemicConstruct` | `con` | `branches: Set(Str)!`, `forkCommit: Str?` |
| `EpistemicConstruct` | `Observation` | `EpistemicConstruct` | `con` | `metric: Str!`, `value: Qty[any]!`, `source: ref(Continuant)` |
| `EpistemicConstruct` | `Change` | `EpistemicConstruct` | `con` | `commitHash: Str!`, `parents: Set(Str)`, `patches: List(Record)!`, `by: ref(Party)!`, `via: Str!`, `because: ref(Thing)?` |
| `EpistemicConstruct` | `Signal` | `EpistemicConstruct` | `con` | `severity: Enum(info\|warning\|critical)`, `kind: Enum(rule-violation\|sheaf-obstruction\|conservation-breach\|tsa-expiry\|conflict)`, `drawnFrom: Set(ref(Thing))` |
| `EpistemicConstruct` | `Improvement` | `EpistemicConstruct` | `con` | `proposal: Str!`, `resolves: Set(ref(Signal))!`, `status: Enum(proposed\|accepted\|rejected\|done)` |

---

## Section B — Anti-Rigid Role, Phase & Trait Semilattice $(R, \le_R, \bot_R)$

| Category | Role / Phase / Trait | Allowed Rigid Kinds ($\mathsf{Allows}$) | Grounding Relator / Condition |
| :--- | :--- | :--- | :--- |
| `Role` | `Employee` | `NaturalAgent` | `Employment` with `CollectiveAgent` |
| `Role` | `Customer` | `NaturalAgent`, `LegalEntity`, `EnterpriseGroup` | `Contract` (`role: buyer`) |
| `Role` | `Supplier` | `LegalEntity`, `NaturalAgent` | `Contract` (`role: vendor`) |
| `Role` | `Partner` | `LegalEntity`, `Consortium` | `Contract` / `JointVentureEvent` |
| `Role` | `Regulator` | `LegalEntity` | `GovernanceMandate` over `LegalJurisdiction` |
| `Role` | `HumanInTheLoop` | `NaturalAgent` | `Delegation` (`supervises` `AiAgent` / `AutonomousVehicle`) |
| `Role` | `Insured` / `Policyholder` / `Beneficiary` | `NaturalAgent`, `LegalEntity`, `VehicleOrCraft`, `Facility` | `InsurancePolicy` (`RiskTransfer`) |
| `Role` | `GridOperator` / `Prosumer` | `LegalEntity`, `NaturalAgent`, `Facility` | `GridConnection` / `PowerPurchaseAgreement` |
| `Role` | `MissionOperator` / `LaunchProvider` | `LegalEntity`, `NaturalAgent` | `GovernanceMandate` / `LaunchLicense` |
| `Phase` | `LifecyclePhase` (`Planned\|Building\|Live\|Retiring\|Retired`) | `Artifact`, `LegalEntity`, `Offering` | Valid-time interval partition (mutually exclusive) |
| `Phase` | `VehicleMode` (`Manual\|Automated\|TransitionToMRC\|MinimalRiskCondition`) | `VehicleOrCraft` | Mutually exclusive at any instant $t$ |
| `Trait` | `SecurityBoundary` | `SoftwareArtifact`, `NetworkNode`, `Zone` | Attaches via `ProtectionBinding` (e.g., `ApiGateway`, `WAF`, `Firewall`) |
| `Trait` | `SafetyCritical` | `SoftwareArtifact`, `ComputeNode`, `Sensor`, `Actuator` | Attaches via `SafetyCase` |
| `Trait` | `ExportControlled` | `InformationEntity`, `SoftwareArtifact`, `PhysicalArtifact` | Attaches via `Regulation` (e.g., ITAR/EAR) |

---

## Section C — Relators $L$ & Binary Projection Morphisms

| Relator Kind | Participant Slots (`dom -> cod`) | Cardinality / Axioms | Binary Edge Projection |
| :--- | :--- | :--- | :--- |
| `Employment` | `employer: CollectiveAgent`, `employee: NaturalAgent`, `roleDesc: Str` | Grants `Employee` role | `Uses` |
| `Ownership` | `owner: Party`, `asset: Continuant`, `share: Qty[1]` | $\sum \mathsf{share} = 1.0$ per asset | `Owns` |
| `CorporateControlRelator` | `parent: CollectiveAgent`, `subsidiary: LegalEntity`, `equity: Qty[1]`, `voting: Qty[1]`, `consolidation: Enum` | Acyclic control DAG | `Controls` |
| `SuccessionRelator` | `predecessor: LegalEntity`, `successor: LegalEntity`, `event: CorporateEvolutionEvent` | Acyclic corporate genealogy | `Precedes` |
| `IdentityEquivalence` | `canonical: Thing`, `aliases: Set(ref(Thing))`, `event: MergerEvent` | Coequalizer congruence for $t \ge t_{\mathrm{merge}}$ | `EquivalentTo` |
| `ClonedFrom` | `clone: Continuant`, `source: Continuant`, `event: DivisionEvent` | Requires $\iota_{\mathrm{clone}} \neq \iota_{\mathrm{source}}$ | `ClonedFrom` |
| `TransitionServiceAgreement` | `provider: LegalEntity`, `consumer: LegalEntity`, `services: Set(ref(Service))`, `until: Instant!` | Auto-emits `Signal` if active past `until` | `Serves` |
| `Delegation` | `principal: Party`, `delegate: NaturalAgent \| AiAgent`, `scope: Str!`, `until: Instant`, `budgetCap: Qty[CCY]?` | Acyclic; terminates at `NaturalAgent` or `LegalEntity` | `DelegatesTo` |
| `Contract` | `parties: Set(ref(Party))` ($\ge 2$), `subject: Set(ref(Continuant))`, `until: Date?` | Grounds `Customer`/`Supplier` roles | `BoundBy` |
| `ServiceBinding` | `caller: SoftwareArtifact \| Port`, `callee: Api \| Service \| McpServer \| Port`, `protocol: Str`, `sla: ref(Sla)?` | Endpoints must match protocol/schema | `Calls` / `SendsTo` |
| `DataFlowBinding` | `source: Continuant`, `target: Continuant`, `payload: Set(ref(InformationEntity))`, `mode: Enum` | Residency propagates from `payload` | `FlowsTo` |
| `DeploymentBinding` | `workload: SoftwareArtifact \| DataCarrier \| VirtualResource`, `host: VirtualResource \| PhysicalArtifact` | Acyclic `RunsOn` strict partial order | `RunsOn` |
| `ProtectionBinding` | `guard: Continuant[SecurityBoundary]`, `protected: Continuant`, `controls: Set(ref(Rule))` | Enforces boundary invariants | `Protects` |
| `RealisationBinding` | `realiser: Continuant`, `realised: Capability \| Offering \| Requirement` | Cross-layer refinement morphism | `Realises` |
| `PhysicalLink` | `endA: PhysicalArtifact \| Port`, `endB: PhysicalArtifact \| Port`, `medium: Enum(fiber\|rf\|copper\|hv-ac\|v2x)`, `margin: Qty[any]?` | Physical link budget & topology | `ConnectedTo` |

---

## Section D — Dimensional Basis & Semiring Summary

- **12-Generator Dimension Group $B_{\mathcal{D}}$:** $\{\mathsf{m}, \mathsf{kg}, \mathsf{s}, \mathsf{A}, \mathsf{K}, \mathsf{mol}, \mathsf{cd}, \mathsf{bit}, \mathsf{CCY}, \mathsf{CO_2e}, \mathsf{ops}, \mathsf{tok}\}$.
- **Derived Industry Units:** Power $\mathsf{W} = \mathsf{kg}\cdot\mathsf{m}^2\cdot\mathsf{s}^{-3}$, Voltage $\mathsf{V} = \mathsf{W}\cdot\mathsf{A}^{-1}$, Energy $\mathsf{J} = \mathsf{W}\cdot\mathsf{s}$, Frequency $\mathsf{Hz} = \mathsf{s}^{-1}$, Carbon Intensity $\mathsf{CO_2e}\cdot\mathsf{J}^{-1}$, Compute Throughput $\mathsf{ops}\cdot\mathsf{s}^{-1}$, Token Cost $\mathsf{CCY}\cdot\mathsf{tok}^{-1}$.
- **Canonical Rollup Semirings:** Cost $(\mathbb{R}_{\ge 0}\,\mathsf{CCY}, +, \cdot)$, Carbon $(\mathbb{R}_{\ge 0}\,\mathsf{kgCO_2e}, +, \cdot)$, Latency $(\mathbb{R}_{\ge 0} \cup \{-\infty\}, \max, +)$, Reliability $([0,1], \text{series-parallel}, \cdot)$, Blast Radius $(\mathcal{P}(\mathcal{I}), \cup, \circ)$.

---

## Section E — L3 Vertical Core Extensions

| Vertical Module | Key L3 Rigid Kinds & Relators | Operational Envelope | Primary Conservation & Safety Invariants |
| :--- | :--- | :--- | :--- |
| **`insurance`** (`ins:`) | `UnderwritingProduct`, `InsurancePolicy` (`Relator`), `CoverageClause`, `ExclusionClause`, `RiskPool`, `ActuarialModel`, `InsuranceClaim` (`Occurrent`), `ReserveBucket`, `ReinsuranceTreaty`, `ParametricTrigger` | `UnderwritingAppetiteEnvelope` (PML caps, peril/geo limits, ODD-conditional telematics bounds) | Actuarial reserve conservation; active non-excluded coverage at $t_{\mathrm{loss}}$; Solvency II SCR $\ge 100\%$; IFRS 17 CSM |
| **`power`** (`pwr:`) | `GenerationUnit`, `PowerPlant`, `Substation`, `Transformer`, `Busbar`, `FeederLine`, `BatteryStorageSystem`, `SmartMeter`, `DerAggregator`, `ScadaController`, `PowerPurchaseAgreement`, `GridConnection`, `EnergyDispatch` | `GridStabilityEnvelope` (frequency $49.8\text{--}50.2\,\mathsf{Hz}$, voltage $0.95\text{--}1.05\,\text{p.u.}$, $N-1$ thermal margin) | Kirchhoff nodal balance $\sum P_{\mathrm{gen}} - \sum P_{\mathrm{load}} - \sum P_{\mathrm{loss}} = 0$; NERC CIP / IEC 62443 OT-IT DMZ isolation |
| **`space`** (`spc:`) | `LaunchVehicle`, `Spacecraft`, `SpacecraftBus`, `Payload`, `Subsystem[ADCS\|EPS\|Prop\|FlightSW]`, `GroundStation`, `MissionControlCenter`, `OrbitalSlot`, `Constellation`, `ContactWindow`, `OrbitalManeuver`, `ConjunctionAssessment`, `RfLinkBinding` | `FlightAndLinkEnvelope` (RF link margin $\ge 3\,\mathsf{dB}$, battery $\mathrm{DoD}$, pointing accuracy, miss distance) | Propellant $\Delta v$ & eclipse energy conservation; LEO EOL de-orbit reserve; ITU / ITAR-EAR / ECSS / FAA compliance |
| **`banking`** (`bnk:`) | `BankAccount`, `CoreBankingLedger`, `PaymentRail[SEPA\|ISO20022\|RTGS]`, `ClearingHouse`, `FinancialInstrument`, `CollateralPool`, `KycDossier`, `SanctionsScreeningService`, `PaymentInstruction`, `SettlementEvent`, `CreditFacility`, `CustodyMandate` | `RiskAppetiteAndLiquidityEnvelope` (Basel III/IV CET1, $\mathrm{LCR} \ge 100\%$, $\mathrm{NSFR} \ge 100\%$, counterparty caps) | Double-entry conservation $\sum \mathsf{Debit}_c = \sum \mathsf{Credit}_c$; mandatory KYC/Sanctions before cross-border settlement; DORA RTO/RPO |
| **`automotive`** (`aut:`) | `VehiclePlatform`, `AutonomousVehicle`, `VehicleFleet`, `EeArchitecture[ZoneController\|CentralCompute\|SafetyMcu\|CAN-FD\|Eth]`, `PerceptionSensor[Lidar\|Radar\|Camera\|Imu\|Gnss]`, `ByWireActuator`, `AutonomyStack`, `SafetyMonitor`, `HdMap`, `V2xChannel`, `OtaCampaign`, `TripExecution`, `DisengagementEvent` | `OperationalDesignDomain` (`ODD`: weather, road class, speed, map freshness, localization covariance, sensor/GNSS health) | Out-of-ODD $\implies$ immediate `TransitionToMRC` / `MinimalRiskCondition`; ASIL-D actuation gating; UNECE R155/R156 signed OTA |
