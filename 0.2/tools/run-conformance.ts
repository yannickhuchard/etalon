import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { exportToDcat3JsonLd, validateDcat3Export } from "../engine/export-dcat3.ts";
import { prepareVocabularyRefinement, stageAiExtraction } from "../engine/extraction-staging.ts";
import {
  compileFederationBundle,
  sealVocabularyModule,
  sealWorldSnapshot
} from "../engine/federation-bundle.ts";
import {
  areTermsEquivalent,
  buildLexiconIndex,
  registerConsortiumSynonym,
  resolveTerm,
  translateConcept
} from "../engine/lexicon.ts";
import { executeDivision, executeMerger, forkEvolutionBranch } from "../engine/ma-calculus.ts";
import { migrateFromEtalon01, projectToEtalon01, type Etalon01Twin } from "../engine/migrate-v01.ts";
import { resolveReferenceCode, sealReferenceSet } from "../engine/reference-data.ts";
import {
  buildProofPackage,
  runResilienceSimulation,
  verifyProofPackage,
  type AttractorSpec,
  type SimulationConfig
} from "../engine/resilience-simulator.ts";
import { runEmbeddedIaasDemo } from "./run-embedded-iaas-demo.ts";
import {
  applyPatches,
  createCommit,
  invertPatchSequence,
  mergeConcurrentPatches,
  verifyCommitChain
} from "../engine/patch-groupoid.ts";
import { composePushout, loadAllVocabularies } from "../engine/schema-pushout.ts";
import {
  checkSheafGluing,
  rollupAvailability,
  rollupBlastRadius,
  rollupCarbon,
  rollupCost,
  rollupCriticalPathLatency
} from "../engine/sheaf-and-semiring.ts";
import type { EvolutionTrajectory, PatchOp, TwinState, VocabularyModule } from "../engine/types.ts";
import { validateTwin, validateWorldlineRigidity } from "../engine/validator.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const vocabDir = join(rootDir, "vocabularies");
const examplesDir = join(rootDir, "examples");

const allVocabs = loadAllVocabularies(vocabDir);
const coreVocab = allVocabs.find((v) => v.namespace === "core")!;
const extVocabs = allVocabs.filter((v) => v.namespace !== "core");
const fullSchema = composePushout(coreVocab, extVocabs);

function loadExample<T>(name: string): T {
  return JSON.parse(readFileSync(join(examplesDir, name), "utf8")) as T;
}

test("1. Schema pushout composes core + 5 verticals with zero collisions or Axiom I2 violations", () => {
  assert.deepEqual(fullSchema.namespaces.sort(), ["aut", "bnk", "core", "ins", "pwr", "spc"]);
  assert.ok(fullSchema.kinds.has("core:AiAgent"));
  assert.ok(fullSchema.kinds.has("aut:AutonomousVehicle"));
  assert.ok(fullSchema.kinds.has("ins:InsurancePolicy"));
  assert.ok(fullSchema.kinds.has("pwr:Substation"));
  assert.ok(fullSchema.kinds.has("spc:Spacecraft"));
  assert.ok(fullSchema.kinds.has("bnk:CoreBankingLedger"));
});

test("2. Adversarial schema pushout rejects Axiom I2 property redefinition and kind tree cycles", () => {
  const badRedef: VocabularyModule = {
    etalonFormal: "0.2-formal",
    namespace: "bad1",
    version: "0.1.0",
    name: "Bad Redefinition",
    extendsVocabularies: ["core"],
    dimensions: { base: [], units: {} },
    kinds: {
      "bad1:SubApi": {
        parent: "core:Api",
        abstract: false,
        description: "Illegal redefinition of protocol",
        properties: {
          protocol: { type: "string", description: "Redefines core:Api.protocol" }
        }
      }
    },
    roles: {},
    invariants: []
  };
  assert.throws(() => composePushout(coreVocab, [badRedef]), /Axiom I2 violation/);

  const badCycle: VocabularyModule = {
    etalonFormal: "0.2-formal",
    namespace: "bad2",
    version: "0.1.0",
    name: "Bad Cycle",
    extendsVocabularies: ["core"],
    dimensions: { base: [], units: {} },
    kinds: {
      "bad2:A": { parent: "bad2:B", abstract: true, description: "A", properties: {} },
      "bad2:B": { parent: "bad2:A", abstract: true, description: "B", properties: {} }
    },
    roles: {},
    invariants: []
  };
  assert.throws(() => composePushout(coreVocab, [badCycle]), /Cycle in rigid kind tree/);
});

test("3. 5-vertical Autonomous Robotaxi twin passes full formal conformance", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const report = validateTwin(fullSchema, twin);
  assert.equal(report.valid, true, JSON.stringify(report.errors));
  assert.equal(report.signals.length, 0, JSON.stringify(report.signals));
});

test("4. Theorem 3.1 rejects duplicate canonical UUIDs and cross-world rigid kind mutation", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const dupTwin = structuredClone(twin);
  dupTwin.entities.push(structuredClone(dupTwin.entities[0]));
  const report = validateTwin(fullSchema, dupTwin);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.code === "E_ID_DUPLICATE"));

  const world2 = structuredClone(twin);
  world2.world = "target-2028";
  world2.entities[0].kind = "core:Team";
  const rigidityErrors = validateWorldlineRigidity([twin, world2]);
  assert.equal(rigidityErrors.length, 1);
  assert.equal(rigidityErrors[0].code, "E_WORLDLINE_KIND_MUTATION");
});

test("5. Axiom I3 rejects undeclared properties and abstract kind instantiation", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const badPropTwin = structuredClone(twin);
  badPropTwin.entities[0].properties.undeclaredField = 123;
  const r1 = validateTwin(fullSchema, badPropTwin);
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.some((e) => e.code === "E_CLOSED_WORLD"));

  const absTwin = structuredClone(twin);
  absTwin.entities.push({
    id: "urn:etalon:id:019ca000-0099-7000-8000-000000000099",
    kind: "core:Artifact",
    properties: {}
  });
  const r2 = validateTwin(fullSchema, absTwin);
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.some((e) => e.code === "E_ABSTRACT_KIND"));
});

test("6. OntoClean roles: dual Employee + HumanInTheLoop succeeds; ungrounded or disallowed role fails", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const baseReport = validateTwin(fullSchema, twin);
  assert.equal(baseReport.valid, true);

  const ungrounded = structuredClone(twin);
  ungrounded.roles!.push({
    entityId: "urn:etalon:id:019ca000-0004-7000-8000-000000000004",
    role: "core:Customer",
    groundedBy: "urn:etalon:id:019ca000-1008-7000-8000-000000001008" // Employment cannot ground Customer
  });
  const r1 = validateTwin(fullSchema, ungrounded);
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.some((e) => e.code === "E_UNGROUNDED_ROLE"));

  const disallowed = structuredClone(twin);
  disallowed.roles!.push({
    entityId: "urn:etalon:id:019ca000-0018-7000-8000-000000000018", // Database
    role: "core:Employee",
    groundedBy: "urn:etalon:id:019ca000-1008-7000-8000-000000001008"
  });
  const r2 = validateTwin(fullSchema, disallowed);
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.some((e) => e.code === "E_DISALLOWED_ROLE"));
});

test("7. Acyclicity DFS detects cycles in partOf and Delegation", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const cycTwin = structuredClone(twin);
  cycTwin.entities.push(
    {
      id: "urn:etalon:id:019ca000-0081-7000-8000-000000000081",
      kind: "core:Service",
      properties: { partOf: "urn:etalon:id:019ca000-0082-7000-8000-000000000082" }
    },
    {
      id: "urn:etalon:id:019ca000-0082-7000-8000-000000000082",
      kind: "core:Service",
      properties: { partOf: "urn:etalon:id:019ca000-0081-7000-8000-000000000081" }
    }
  );
  const report = validateTwin(fullSchema, cycTwin);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.code === "E_CYCLE_PARTOF"));
});

test("8. Theorem 4.1 AI Accountability, Theorem 4.2 Data Residency & Waiver expiry", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  // Remove ProtectionBinding from acts-alone AiAgent
  const unguarded = structuredClone(twin);
  unguarded.relators = unguarded.relators.filter((r) => r.kind !== "core:ProtectionBinding");
  const sigReport = validateTwin(fullSchema, unguarded);
  assert.ok(sigReport.signals.some((s) => s.ruleId === "ai-accountable-agency"));

  // Add valid unexpired Waiver -> suppresses signal
  const waived = structuredClone(unguarded);
  waived.waivers = [
    {
      id: "urn:etalon:id:019ca000-9001-7000-8000-000000009001",
      ruleId: "ai-accountable-agency",
      targetIds: ["urn:etalon:id:019ca000-0016-7000-8000-000000000016"],
      until: "2026-12-31T23:59:59Z",
      approvedBy: "urn:etalon:id:019ca000-0001-7000-8000-000000000001",
      riskId: "urn:etalon:id:019ca000-0012-7000-8000-000000000012"
    }
  ];
  assert.equal(validateTwin(fullSchema, waived).signals.length, 0);

  // Advance valid time past waiver.until -> signal re-fires automatically
  waived.asOfValid = "2027-01-02T00:00:00Z";
  assert.ok(
    validateTwin(fullSchema, waived).signals.some((s) => s.ruleId === "ai-accountable-agency")
  );

  // Data Residency violation: move Paris DC-1 out of EU-GDPR
  const residencyBad = structuredClone(twin);
  const dc = residencyBad.entities.find((e) => e.name === "Paris DC-1")!;
  delete dc.properties.spatialLocation;
  assert.ok(
    validateTwin(fullSchema, residencyBad).signals.some((s) => s.ruleId === "sovereign-data-residency")
  );
});

test("9. Solar storm GNSS degradation breaches Robotaxi ODD until MinimalRiskCondition", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const degraded = structuredClone(twin);
  const taxi = degraded.entities.find((e) => e.kind === "aut:AutonomousVehicle")!;
  taxi.properties.localizationErrorM = { value: 0.42, unit: "m", mode: "Observed", confidence: 0.99 };
  const r1 = validateTwin(fullSchema, degraded);
  assert.ok(r1.signals.some((s) => s.ruleId === "odd-to-mrc-safety-invariant"));

  // Enter MinimalRiskCondition -> invariant satisfied cleanly
  taxi.properties.vehiclePhase = "MinimalRiskCondition";
  const r2 = validateTwin(fullSchema, degraded);
  assert.equal(r2.signals.filter((s) => s.ruleId === "odd-to-mrc-safety-invariant").length, 0);
});

test("10. Banking double-entry and Power Kirchhoff conservation breaches emit critical Signals", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const badBank = structuredClone(twin);
  const ledger = badBank.entities.find((e) => e.kind === "bnk:CoreBankingLedger")!;
  ledger.properties.creditsTotal = { value: 249500, unit: "EUR", mode: "Observed", confidence: 1.0 };
  assert.ok(
    validateTwin(fullSchema, badBank).signals.some((s) => s.ruleId === "double-entry-ledger-conservation")
  );

  const badPower = structuredClone(twin);
  const sub = badPower.entities.find((e) => e.kind === "pwr:Substation")!;
  sub.properties.busGenPower = { value: 550000, unit: "W", mode: "Observed", confidence: 1.0 };
  assert.ok(
    validateTwin(fullSchema, badPower).signals.some((s) => s.ruleId === "kirchhoff-nodal-balance")
  );
});

test("11. Patch Groupoid invertibility, SHA-256 commit chain, and concurrent pushout merge", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const taxiId = "urn:etalon:id:019ca000-0009-7000-8000-000000000009";
  const ops: PatchOp[] = [
    {
      op: "SetAttr",
      target: taxiId,
      path: "currentSpeedMs",
      before: { value: 11.2, unit: "m/s", mode: "Observed", confidence: 0.99 },
      after: { value: 8.5, unit: "m/s", mode: "Observed", confidence: 0.99 }
    }
  ];

  const c1 = createCommit({
    commitId: "urn:etalon:commit:019ca000-2001-7000-8000-000000000001",
    source: twin.twinId,
    subject: taxiId,
    txAt: "2026-12-04T12:05:00Z",
    validAt: "2026-12-04T12:05:00Z",
    world: "actual",
    parents: [],
    by: "urn:etalon:id:019ca000-0004-7000-8000-000000000004",
    via: "test-harness",
    patches: ops
  });

  const forward = verifyCommitChain(twin, [c1]);
  const taxiFwd = forward.entities.find((e) => e.id === taxiId)!;
  assert.equal((taxiFwd.properties.currentSpeedMs as { value: number }).value, 8.5);

  const inverted = applyPatches(forward, invertPatchSequence(ops));
  assert.deepEqual(inverted.entities, twin.entities);

  // Disjoint concurrent merge succeeds
  const opsB: PatchOp[] = [
    {
      op: "SetAttr",
      target: "urn:etalon:id:019ca000-0016-7000-8000-000000000016",
      path: "monthlyCost",
      before: { value: 650, unit: "EUR", mode: "Declared", confidence: 1.0 },
      after: { value: 700, unit: "EUR", mode: "Observed", confidence: 1.0 }
    }
  ];
  const okMerge = mergeConcurrentPatches(twin, ops, opsB);
  assert.equal(okMerge.conflicts.length, 0);
  assert.ok(okMerge.merged !== null);

  // Conflicting write on same cell emits conflict Signal
  const opsConflict: PatchOp[] = [
    {
      op: "SetAttr",
      target: taxiId,
      path: "currentSpeedMs",
      before: { value: 11.2, unit: "m/s", mode: "Observed", confidence: 0.99 },
      after: { value: 12.0, unit: "m/s", mode: "Observed", confidence: 0.99 }
    }
  ];
  const badMerge = mergeConcurrentPatches(twin, ops, opsConflict);
  assert.equal(badMerge.merged, null);
  assert.equal(badMerge.conflicts[0].signalKind, "conflict");
});

test("12. Multi-View Sheaf Gluing succeeds on consistent overlaps and detects obstructions", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const secView: TwinState = {
    ...structuredClone(twin),
    entities: twin.entities.filter((e) =>
      ["urn:etalon:id:019ca000-0015-7000-8000-000000000015", "urn:etalon:id:019ca000-0016-7000-8000-000000000016"].includes(e.id)
    ),
    relators: twin.relators.filter((r) => r.kind === "core:ProtectionBinding")
  };
  const infraView: TwinState = {
    ...structuredClone(twin),
    entities: twin.entities.filter((e) =>
      ["urn:etalon:id:019ca000-0016-7000-8000-000000000016", "urn:etalon:id:019ca000-0018-7000-8000-000000000018"].includes(e.id)
    ),
    relators: twin.relators.filter((r) => r.kind === "core:DataFlowBinding")
  };

  const okGlue = checkSheafGluing([
    { viewpoint: "SecurityView", twin: secView },
    { viewpoint: "InfraView", twin: infraView }
  ]);
  assert.equal(okGlue.obstructions.length, 0);
  assert.equal(okGlue.glued?.entities.length, 3);

  // Introduce contradiction on overlapping AiAgent autonomy
  const badInfra = structuredClone(infraView);
  badInfra.entities[0].properties.autonomy = "suggests";
  const badGlue = checkSheafGluing([
    { viewpoint: "SecurityView", twin: secView },
    { viewpoint: "InfraView", twin: badInfra }
  ]);
  assert.equal(badGlue.glued, null);
  assert.equal(badGlue.obstructions[0].signalKind, "sheaf-obstruction");
});

test("13. All 5 Algebraic Semiring Rollups (Cost, Carbon, Max-Plus Latency, Availability, Blast Radius)", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const cost = rollupCost(twin, "EUR");
  assert.equal(cost.value, 2500);
  assert.equal(cost.mode, "Declared"); // min(Observed, Declared) = Declared
  assert.equal(cost.confidence, 0.95);

  const carbon = rollupCarbon(twin);
  assert.equal(carbon.value, 42);
  assert.equal(carbon.mode, "Inferred");

  const critLatency = rollupCriticalPathLatency(
    [
      { from: "A", to: "B", latencyMs: 12 },
      { from: "A", to: "C", latencyMs: 25 },
      { from: "B", to: "D", latencyMs: 8 },
      { from: "C", to: "D", latencyMs: 10 }
    ],
    "A",
    "D"
  );
  assert.equal(critLatency, 35); // max(12+8, 25+10)

  const avail = rollupAvailability({
    kind: "series",
    items: [
      { kind: "node", value: 0.99 },
      { kind: "parallel", items: [{ kind: "node", value: 0.9 }, { kind: "node", value: 0.9 }] }
    ]
  });
  assert.ok(Math.abs(avail - 0.9801) < 1e-6);

  // Blast radius if Paris DC-1 fails -> DB -> Robotaxi DataFlowBinding target
  const impacted = rollupBlastRadius(twin, "urn:etalon:id:019ca000-0019-7000-8000-000000000019");
  assert.ok(impacted.includes("urn:etalon:id:019ca000-0018-7000-8000-000000000018"));
});

test("14. M&A Merger Pushout + Coequalizer + 160M EUR Conservation, Division Span + TSA + ClonedFrom", () => {
  const ma = loadExample<{
    twinA_exampleInsurance: TwinState;
    twinB_heliosMobility: TwinState;
    mergerMetadata: Parameters<typeof executeMerger>[2];
  }>("ma-evolution-scenario.json");

  const mergedRes = executeMerger(ma.twinA_exampleInsurance, ma.twinB_heliosMobility, ma.mergerMetadata);
  assert.equal(mergedRes.signals.length, 0);
  assert.equal(
    mergedRes.coequalizerMap["urn:etalon:id:019c8e20-0202-7000-8000-000000000202"],
    "urn:etalon:id:019c8e10-0101-7000-8000-000000000101"
  );
  assert.equal(validateTwin(fullSchema, mergedRes.mergedTwin).valid, true);

  // Execute Division / Carve-Out of Example LifeCo with TSA & Cloned DB
  const remainCoId = "urn:etalon:id:019c9100-0001-7000-8000-000000000001";
  const spinCoId = "urn:etalon:id:019c9100-0002-7000-8000-000000000002";
  const divEventId = "urn:etalon:id:019c9100-0003-7000-8000-000000000003";

  const divRes = executeDivision(mergedRes.mergedTwin, {
    divisionEventId: divEventId,
    parentEntityId: ma.mergerMetadata.successorEntity.id,
    remainCoId,
    spinCoId,
    effectiveAt: "2028-01-01T00:00:00Z",
    recordedAt: "2028-01-01T00:00:00Z",
    dispositions: [
      {
        entityId: "urn:etalon:id:019c8e10-0002-7000-8000-000000000002", // claim-api
        mode: "transfer",
        targetLegalEntityId: remainCoId
      },
      {
        entityId: "urn:etalon:id:019c8e10-0004-7000-8000-000000000004", // ex-sso-idp
        mode: "share-via-tsa",
        targetLegalEntityId: remainCoId,
        tsaRelator: {
          id: "urn:etalon:id:019c9100-1001-7000-8000-000000001001",
          kind: "core:TransitionServiceAgreement",
          participants: {
            tsaProvider: remainCoId,
            tsaConsumer: spinCoId,
            services: ["urn:etalon:id:019c8e10-0004-7000-8000-000000000004"]
          },
          properties: {
            effectiveInterval: { start: "2028-01-01T00:00:00Z", end: "2028-06-29T23:59:59Z" },
            relatorStatus: "active",
            until: "2028-06-29T23:59:59Z"
          }
        }
      },
      {
        entityId: "urn:etalon:id:019c8e10-0003-7000-8000-000000000003", // claims-db
        mode: "clone",
        targetLegalEntityId: spinCoId,
        clonedFromRelatorId: "urn:etalon:id:019c9100-1002-7000-8000-000000001002",
        cloneEntity: {
          id: "urn:etalon:id:019c9100-0008-7000-8000-000000000008", // fresh UUID != source
          kind: "core:Database",
          name: "life-claims-db",
          properties: {
            dbEngine: "PostgreSQL",
            dataModel: "relational",
            storageCapacity: { value: 250, unit: "GiB", mode: "Declared", confidence: 1.0 }
          }
        }
      }
    ]
  });

  // Verify exclusive transfer keeps exact UUID
  assert.ok(divRes.remainTwin.entities.some((e) => e.id === "urn:etalon:id:019c8e10-0002-7000-8000-000000000002"));
  // Verify cloned DB has fresh UUID + ClonedFrom
  assert.ok(divRes.spinTwin.entities.some((e) => e.id === "urn:etalon:id:019c9100-0008-7000-8000-000000000008"));
  assert.ok(divRes.sharedSpanRelators.some((r) => r.kind === "core:ClonedFrom"));

  // Check TSA expiry Signal past 2028-06-29
  const expiredRemain = structuredClone(divRes.remainTwin);
  expiredRemain.entities.push(
    { id: remainCoId, kind: "core:LegalEntity", properties: { registrationId: "FR-1", country: "FR" } },
    { id: spinCoId, kind: "core:LegalEntity", properties: { registrationId: "FR-2", country: "FR" } },
    {
      id: divEventId,
      kind: "core:DivisionEvent",
      properties: {
        validInterval: { start: "2028-01-01T00:00:00Z", end: null },
        recordedAt: "2028-01-01T00:00:00Z",
        entitiesIn: [ma.mergerMetadata.successorEntity.id],
        entitiesOut: [remainCoId, spinCoId],
        divisionMode: "carve-out"
      }
    },
    {
      id: ma.mergerMetadata.successorEntity.id,
      kind: "core:LegalEntity",
      properties: { registrationId: "EU-SE-990123", country: "FR" }
    },
    {
      id: "urn:etalon:id:019c8e10-0003-7000-8000-000000000003",
      kind: "core:Database",
      properties: { dbEngine: "PostgreSQL" }
    },
    {
      id: "urn:etalon:id:019c9100-0008-7000-8000-000000000008",
      kind: "core:Database",
      properties: { dbEngine: "PostgreSQL" }
    }
  );
  expiredRemain.asOfValid = "2028-07-01T00:00:00Z";
  const tsaReport = validateTwin(fullSchema, expiredRemain);
  assert.ok(tsaReport.signals.some((s) => s.signalKind === "tsa-expiry"));

  // Adversarial: cloning with reused source UUID must throw Theorem 3.1 error
  assert.throws(
    () =>
      executeDivision(mergedRes.mergedTwin, {
        divisionEventId: divEventId,
        parentEntityId: ma.mergerMetadata.successorEntity.id,
        remainCoId,
        spinCoId,
        effectiveAt: "2028-01-01T00:00:00Z",
        recordedAt: "2028-01-01T00:00:00Z",
        dispositions: [
          {
            entityId: "urn:etalon:id:019c8e10-0003-7000-8000-000000000003",
            mode: "clone",
            targetLegalEntityId: spinCoId,
            clonedFromRelatorId: "urn:etalon:id:019c9100-1002-7000-8000-000000001002",
            cloneEntity: {
              id: "urn:etalon:id:019c8e10-0003-7000-8000-000000000003",
              kind: "core:Database",
              properties: { dbEngine: "PostgreSQL" }
            }
          }
        ]
      }),
    /Theorem 3\.1 violation/
  );
});

test("15. Counterfactual EvolutionTrajectory branches preserve worldline identity", () => {
  const twin = loadExample<TwinState>("five-vertical-robotaxi.json");
  const traj: EvolutionTrajectory = {
    id: "urn:etalon:id:019ca000-8000-7000-8000-000000008000",
    branches: {
      actual: { forkCommit: null, commits: [], latestTwin: twin }
    }
  };
  const forked = forkEvolutionBranch(traj, "actual", "scenario-v2g-expansion", null);
  assert.equal(forked.branches["scenario-v2g-expansion"].latestTwin.world, "scenario-v2g-expansion");
  assert.equal(
    validateWorldlineRigidity([forked.branches.actual.latestTwin, forked.branches["scenario-v2g-expansion"].latestTwin]).length,
    0
  );
});

test("16. ETALON 0.1 claims-2026-12 lossless forward migration Σ_F and backward Δ_F projection", () => {
  const twin01 = loadExample<Etalon01Twin>("etalon-0.1-claims-2026-12.json");
  const formal = migrateFromEtalon01(twin01, "2026-12-03T12:00:00Z");
  const report = validateTwin(fullSchema, formal);
  assert.equal(report.valid, true, JSON.stringify(report.errors));
  assert.ok(formal.roles?.some((r) => r.role === "ins:ClaimsHandler"));

  const projected = projectToEtalon01(formal);
  assert.equal(projected.etalon, "0.1");
  assert.ok(projected.entities.some((e) => e.id === "claim-api"));
  assert.ok(projected.relations.some((r) => r.type === "etalon:RunsOn" && r.from === "claim-api"));
});

test("17. Multilingual equivalence across FR/DE/EN/ES/JA and intra-language synonyms", () => {
  const lex = buildLexiconIndex(fullSchema);

  // Cross-lingual equivalence
  const eq1 = areTermsEquivalent(
    lex,
    { form: "assurance embarquée flotte autonome", lang: "fr" },
    { form: "Eingebettete Flottenversicherung", lang: "de" }
  );
  assert.equal(eq1.equivalent, true);
  assert.equal(eq1.canonicalConcept, "ins:UnderwritingProduct");

  // Diacritic-insensitive & case-insensitive resolution + BCP-47 fallback
  // Explicit separation: 'déclaration de sinistre' -> ins:InsuranceClaimNotice; 'sinistre' -> ins:InsuranceClaim
  const eqNotice = areTermsEquivalent(
    lex,
    { form: "declaration de sinistre", lang: "fr-CH" },
    { form: "事故通知", lang: "ja" }
  );
  assert.equal(eqNotice.equivalent, true);
  assert.equal(eqNotice.canonicalConcept, "ins:InsuranceClaimNotice");

  const eqClaim = areTermsEquivalent(
    lex,
    { form: "sinistre", lang: "fr-CH" },
    { form: "保険金請求", lang: "ja" }
  );
  assert.equal(eqClaim.equivalent, true);
  assert.equal(eqClaim.canonicalConcept, "ins:InsuranceClaim");

  // Intra-language synonym equivalence
  const eq3 = areTermsEquivalent(
    lex,
    { form: "télé-conducteur de taxi", lang: "fr" },
    { form: "télé-conducteur", lang: "fr" }
  );
  assert.equal(eq3.equivalent, true);
  assert.equal(eq3.canonicalConcept, "aut:RemoteTaxiDriver");

  // Canonical translation across languages
  const jaClaim = translateConcept(lex, "ins:InsuranceClaim", "ja");
  assert.equal(jaClaim.preferredLabel, "保険金請求");
});

test("18. Homonym disambiguation (fr:'provision') and synonym conflict detection emit lexical-ambiguity Signal", () => {
  const lex = buildLexiconIndex(fullSchema);

  // Unscoped homonym must NOT silently pick a branch: emits lexical-ambiguity Signal
  const ambig = resolveTerm(lex, "provision", "fr");
  assert.equal(ambig.status, "ambiguous");
  assert.equal(ambig.signal.signalKind, "lexical-ambiguity");
  assert.ok(ambig.candidateConcepts.includes("ins:ReserveBucket"));
  assert.ok(ambig.candidateConcepts.includes("core:DeploymentBinding"));

  // Scoped resolution resolves with 0 ambiguity
  const insRes = resolveTerm(lex, "provision", "fr", { vertical: "ins" });
  assert.equal(insRes.status, "resolved");
  assert.equal(insRes.canonicalConcept, "ins:ReserveBucket");

  const coreRes = resolveTerm(lex, "provision", "fr", { vertical: "core" });
  assert.equal(coreRes.status, "resolved");
  assert.equal(coreRes.canonicalConcept, "core:DeploymentBinding");

  // Registering a non-conflicting synonym succeeds cleanly
  const cleanReg = registerConsortiumSynonym(lex, {
    concept: "aut:RemoteTaxiDriver",
    lang: "fr",
    form: "opérateur taxi à distance",
    relation: "exactSynonym"
  });
  assert.equal(cleanReg.conflictSignal, null);

  // Registering a conflicting synonym across two different concepts emits lexical-ambiguity Signal
  const conflictReg = registerConsortiumSynonym(lex, {
    concept: "ins:AssistanceService",
    lang: "fr",
    form: "sinistre",
    relation: "altSynonym"
  });
  assert.ok(conflictReg.conflictSignal !== null);
  assert.equal(conflictReg.conflictSignal.signalKind, "lexical-ambiguity");
});

test("19. Embedded IaaS Robotaxi consortium baseline twin passes full formal conformance", () => {
  const baseline = loadExample<TwinState>("embedded-iaas-robotaxi-demo.json");
  const report = validateTwin(fullSchema, baseline);
  assert.equal(report.valid, true, JSON.stringify(report.errors));
  assert.equal(report.signals.length, 0, JSON.stringify(report.signals));
});

test("20. End-to-end Embedded IaaS + Remote Taxi Driver + Claim + Third-Party Assistance + 9-Control Framework", () => {
  const demo = runEmbeddedIaasDemo(false);
  assert.equal(demo.commits.length, 6);
  assert.equal(demo.snapshots.length, 7);
  assert.equal(demo.decisions.length, 4);
  assert.equal(demo.evidences.length, 3);
  assert.equal(demo.controls.length, 9);
  assert.ok(demo.controls.every((c) => c.status === "PASS"));
  const probes = demo.controls.filter((c) => c.adversarialProbe !== undefined);
  assert.equal(probes.length, 4);
  assert.ok(probes.every((p) => p.adversarialProbe?.passed === true));
  assert.equal(demo.disambiguations.unscopedStatus, "ambiguous");
  assert.equal(demo.disambiguations.insScopedConcept, "ins:ReserveBucket");
  assert.equal(demo.disambiguations.coreScopedConcept, "core:DeploymentBinding");
  assert.equal(demo.claimTranslations.fr, "sinistre");
  assert.equal(demo.claimTranslations.de, "Schadenfall");
  assert.equal(demo.claimTranslations.ja, "保険金請求");
  assert.equal(demo.semirings.apiCriticalLatencyMs, 30);
  assert.equal(demo.semirings.ledgerFinalEur, 532430);
  assert.equal(demo.semirings.rbnsReserveEur, 85008430);
  assert.deepEqual(demo.undoneTwin.entities, demo.baselineTwin.entities);
  assert.deepEqual(demo.undoneTwin.relators, demo.baselineTwin.relators);
});

test("21. W3C DCAT 3 JSON-LD export preserves canonical IDs (0 blank nodes), byteSize, DataService, ODRL policies & multilingual SKOS", () => {
  const demo = runEmbeddedIaasDemo(false);
  const dcatDoc = exportToDcat3JsonLd(fullSchema, demo.finalTwin);
  const dcatReport = validateDcat3Export(dcatDoc);
  assert.equal(dcatReport.valid, true);
  assert.ok(dcatReport.datasetCount >= 1);
  assert.ok(dcatReport.distributionCount >= 1);
  assert.ok(dcatReport.serviceCount >= 1);
  assert.equal(dcatReport.recordCount, dcatReport.datasetCount + dcatReport.serviceCount);

  // Verify EU Claims & Telemetry DB distribution byteSize (4096 GiB = 4398046511104 bytes)
  const piiDataset = dcatDoc["dcat:dataset"].find(
    (d) => d["@id"] === "urn:etalon:id:019cb000-0032-7000-8000-000000000032"
  );
  assert.ok(piiDataset !== undefined);
  assert.equal(piiDataset["dcat:distribution"]?.[0]["dcat:byteSize"], 4398046511104);
  assert.ok((piiDataset["odrl:hasPolicy"]?.length ?? 0) >= 1);

  // Verify EuroCover IaaS Platform & API appear as dcat:DataService serving the dataset
  const apiSvc = dcatDoc["dcat:service"].find(
    (s) => s["@id"] === "urn:etalon:id:019cb000-0008-7000-8000-000000000008"
  );
  assert.ok(apiSvc !== undefined);
  assert.ok(apiSvc["dcat:servesDataset"]?.includes("urn:etalon:id:019cb000-0032-7000-8000-000000000032"));

  // Verify multilingual SKOS concept for ins:InsuranceClaim
  const skosClaim = dcatDoc["skos:hasTopConcept"].find(
    (c) => c["skos:notation"] === "ins:InsuranceClaim"
  );
  assert.ok(skosClaim !== undefined);
  const langs = new Set(skosClaim["skos:prefLabel"].map((l) => l["@language"]));
  for (const lang of ["en", "fr", "de", "es", "ja"]) {
    assert.ok(langs.has(lang), `Missing SKOS prefLabel for ${lang}`);
  }
});

test("22. SEDA 8-entity explicit Insurance Claims Kernel enforces coverage, pending=0, allocation & payment caps", () => {
  const demo = runEmbeddedIaasDemo(false);
  const base = structuredClone(demo.finalTwin);
  const policyId = "urn:etalon:id:019cb000-3001-7000-8000-000000003001";
  const claimId = "urn:etalon:id:019cb000-3004-7000-8000-000000003004";
  const coverageId = "urn:etalon:id:019cb000-0012-7000-8000-000000000012";
  const evId = "urn:etalon:id:019cb000-4009-7000-8000-000000004009";
  const novaId = "urn:etalon:id:019cb000-0001-7000-8000-000000000001";
  const heliosId = "urn:etalon:id:019cb000-0002-7000-8000-000000000002";

  const lossId = "urn:etalon:id:019cb000-7001-7000-8000-000000007001";
  const noticeId = "urn:etalon:id:019cb000-7002-7000-8000-000000007002";
  const itemId = "urn:etalon:id:019cb000-7003-7000-8000-000000007003";
  const assessId = "urn:etalon:id:019cb000-7004-7000-8000-000000007004";
  const decId = "urn:etalon:id:019cb000-7005-7000-8000-000000007005";
  const allocId = "urn:etalon:id:019cb000-7006-7000-8000-000000007006";
  const payId = "urn:etalon:id:019cb000-7007-7000-8000-000000007007";

  base.entities.push(
    {
      id: lossId,
      kind: "ins:InsuranceLossEvent",
      properties: {
        validInterval: { start: "2026-12-04T10:15:00Z", end: "2026-12-04T10:17:00Z" },
        recordedAt: "2026-12-04T10:17:05Z",
        perilCode: "AV-CURB-COLLISION"
      }
    },
    {
      id: noticeId,
      kind: "ins:InsuranceClaimNotice",
      properties: {
        validInterval: { start: "2026-12-04T10:17:30Z", end: null },
        recordedAt: "2026-12-04T10:17:31Z",
        lossEventRef: lossId,
        notifierRef: novaId
      }
    },
    {
      id: itemId,
      kind: "ins:InsuranceClaimItem",
      properties: {
        claimRef: claimId,
        itemCategory: "av-sensor-hardware",
        claimedMinorUnits: 680000,
        itemCurrency: "EUR"
      }
    },
    {
      id: assessId,
      kind: "ins:InsuranceCoverageAssessment",
      properties: {
        world: "actual",
        claimItemRef: itemId,
        policyRef: policyId,
        coverageClauseRef: coverageId,
        evidenceRefs: [evId],
        assessmentConclusion: "covered"
      }
    },
    {
      id: decId,
      kind: "ins:InsuranceClaimDecision",
      properties: {
        context: "Covered LiDAR replacement",
        decidedOn: "2026-12-04",
        claimRef: claimId,
        assessmentRef: assessId,
        decisionOutcome: "approved",
        approvedMinorUnits: 680000,
        decisionCurrency: "EUR"
      }
    },
    {
      id: allocId,
      kind: "ins:InsuranceSettlementAllocation",
      properties: {
        claimDecisionRef: decId,
        payeeRef: novaId,
        allocatedMinorUnits: 680000,
        allocationCurrency: "EUR"
      }
    },
    {
      id: payId,
      kind: "ins:InsuranceClaimPayment",
      properties: {
        validInterval: { start: "2026-12-04T11:30:00Z", end: "2026-12-04T11:30:02Z" },
        recordedAt: "2026-12-04T11:30:02Z",
        initiator: heliosId,
        responder: novaId,
        allocationRef: allocId,
        paidMinorUnits: 680000,
        paymentCurrency: "EUR"
      }
    }
  );

  const ok = validateTwin(fullSchema, base);
  assert.equal(ok.valid, true, JSON.stringify(ok.errors));
  assert.equal(ok.signals.length, 0, JSON.stringify(ok.signals));

  // Adversarial 1: Approving an undetermined assessment triggers claim-coverage-consistency
  const badAssess = structuredClone(base);
  badAssess.entities.find((e) => e.id === assessId)!.properties.assessmentConclusion = "undetermined";
  assert.ok(validateTwin(fullSchema, badAssess).signals.some((s) => s.ruleId === "claim-coverage-consistency"));

  // Adversarial 2: Over-allocating beyond decision limit triggers claim-allocation-overflow
  const badAlloc = structuredClone(base);
  badAlloc.entities.find((e) => e.id === allocId)!.properties.allocatedMinorUnits = 900000;
  assert.ok(validateTwin(fullSchema, badAlloc).signals.some((s) => s.ruleId === "claim-allocation-overflow"));

  // Adversarial 3: Over-paying beyond allocation triggers claim-payment-overflow
  const badPay = structuredClone(base);
  badPay.entities.find((e) => e.id === payId)!.properties.paidMinorUnits = 700000;
  assert.ok(validateTwin(fullSchema, badPay).signals.some((s) => s.ruleId === "claim-payment-overflow"));
});

test("23. Three-policy ReferenceSet enforces closed/extensible/open and rejects inactive future codes even in open sets", () => {
  const closedSet = sealReferenceSet({
    id: "example/av/fault-codes",
    version: "1.0.0",
    authority: "EuroCover",
    policy: "closed",
    values: [
      { code: "GNSS-MULTIPATH", label: "GNSS Multipath", validFrom: "2026-01-01T00:00:00Z", provenance: "spec" }
    ]
  });
  assert.equal(resolveReferenceCode(closedSet, "GNSS-MULTIPATH", "2026-12-04T10:00:00Z").status, "accepted");
  assert.equal(resolveReferenceCode(closedSet, "UNKNOWN-99", "2026-12-04T10:00:00Z").status, "rejected-closed");

  const extSet = sealReferenceSet({
    id: "example/ins/incident-categories",
    version: "1.0.0",
    authority: "EuroCover",
    policy: "extensible",
    values: []
  });
  const extRes = resolveReferenceCode(extSet, "new-local-incident", "2026-12-04T10:00:00Z");
  assert.equal(extRes.status, "accepted-candidate");

  const openSet = sealReferenceSet({
    id: "example/supply/kits",
    version: "1.0.0",
    authority: "EuroCover",
    policy: "open",
    values: [
      { code: "future-kit-2027", label: "2027 Kit", validFrom: "2027-01-01T00:00:00Z", provenance: "roadmap" }
    ]
  });
  assert.equal(resolveReferenceCode(openSet, "experimental-kit", "2026-12-04T10:00:00Z").status, "accepted-open");
  // Known future code must be rejected in 2026 and accepted in 2027
  assert.equal(resolveReferenceCode(openSet, "future-kit-2027", "2026-12-04T10:00:00Z").status, "rejected-inactive");
  assert.equal(resolveReferenceCode(openSet, "future-kit-2027", "2027-02-01T00:00:00Z").status, "accepted");
});

test("24. Sealed Federation Bundle compiles transitive locks and rejects tampered hashes or missing pins", () => {
  const sCore = sealVocabularyModule(coreVocab, "AMASE-Core");
  const sIns = sealVocabularyModule(
    allVocabs.find((v) => v.namespace === "ins")!,
    "EuroCover-Ins",
    [sCore.pin]
  );
  const sAut = sealVocabularyModule(
    allVocabs.find((v) => v.namespace === "aut")!,
    "EuroCover-Aut",
    [sCore.pin]
  );
  const demo = runEmbeddedIaasDemo(false);
  const sealedWorld = sealWorldSnapshot({
    worldKind: "designed",
    twin: demo.finalTwin,
    modulePins: [sIns.pin, sAut.pin]
  });
  const lock = compileFederationBundle({
    contractVersion: 1,
    modules: [sCore, sIns, sAut],
    referenceSets: [],
    world: sealedWorld
  });
  assert.equal(lock.orderedModulePins.length, 3);
  assert.match(lock.lockHash, /^[a-f0-9]{64}$/);

  // Tampering with module content must fail seal check
  const tampered = structuredClone(sIns);
  tampered.module.name = "Tampered Name";
  assert.throws(
    () =>
      compileFederationBundle({
        contractVersion: 1,
        modules: [sCore, tampered, sAut],
        referenceSets: [],
        world: sealedWorld
      }),
    /Tampered module seal/
  );
});

test("25. Grounded AI extraction staging enforces exact UTF-16 quotes, abstention & evolutionary vocabulary refinement", () => {
  const text = "Le robotaxi R701 subit une perte GNSS sur voie urbaine.";
  const staged = stageAiExtraction(fullSchema, {
    source: { id: "note-1", text },
    at: "2026-12-04T10:15:00Z",
    candidates: [
      {
        kind: "ins:InsuranceLossEvent",
        properties: {
          validInterval: { start: "2026-12-04T10:15:00Z", end: null },
          recordedAt: "2026-12-04T10:15:01Z",
          perilCode: "GNSS-LOSS"
        },
        confidence: 0.92,
        evidence: [{ start: 27, end: 37, quote: "perte GNSS" }]
      }
    ]
  });
  assert.equal(staged.status, "staged");
  assert.equal(staged.staged[0].epistemicMode, "Inferred");

  // Empty candidates list = explicit abstention
  const abstained = stageAiExtraction(fullSchema, {
    source: { id: "note-1", text },
    at: "2026-12-04T10:15:00Z",
    candidates: []
  });
  assert.equal(abstained.status, "abstained");

  // Bad quote offset must reject
  const badQuote = stageAiExtraction(fullSchema, {
    source: { id: "note-1", text },
    at: "2026-12-04T10:15:00Z",
    candidates: [
      {
        kind: "ins:InsuranceLossEvent",
        properties: {
          validInterval: { start: "2026-12-04T10:15:00Z", end: null },
          recordedAt: "2026-12-04T10:15:01Z",
          perilCode: "GNSS-LOSS"
        },
        confidence: 0.9,
        evidence: [{ start: 0, end: 10, quote: "wrong text" }]
      }
    ]
  });
  assert.equal(badQuote.status, "rejected");

  // Evolutionary minor draft from Signal
  const insVocab = allVocabs.find((v) => v.namespace === "ins")!;
  const draft = prepareVocabularyRefinement(
    coreVocab,
    insVocab,
    {
      id: "sig:gnss-multipath",
      signalKind: "envelope-breach",
      signalSeverity: "warning",
      ruleId: "odd-to-mrc",
      message: "Need explicit urban multipath flag",
      drawnFrom: []
    },
    {
      addOptionalProperty: {
        targetKind: "ins:InsuranceLossEvent",
        propertyName: "multipathFlag",
        def: { type: "boolean", description: "Whether urban multipath contributed to loss." }
      },
      rationale: "Track urban GNSS multipath losses in Paris L4."
    }
  );
  assert.equal(draft.draftVersion, "0.3.0-draft");
  assert.equal(insVocab.kinds["ins:InsuranceLossEvent"].properties.multipathFlag, undefined);
});

test("26. Seeded discrete-event resilience simulator & double-run Proof Package across 5 fault profiles", () => {
  const attractors: AttractorSpec[] = [
    { id: "a1", name: "No double dispatch", kind: "constraint", metric: "doubleDispatches", operator: "eq", value: 0, weight: 1 },
    { id: "a2", name: "No capacity overflow", kind: "constraint", metric: "capacityOverflows", operator: "eq", value: 0, weight: 1 },
    { id: "a3", name: "High completion", kind: "target", metric: "completionRate", operator: "gte", value: 0.95, weight: 1 }
  ];
  const profiles: SimulationConfig["profile"][] = [
    "service-retry",
    "timeout-late-ignored",
    "provider-failover-compensation",
    "dead-letter-queue",
    "concurrent-capacity-pressure"
  ];
  const configs: SimulationConfig[] = profiles.map((profile, idx) => ({
    scenarioId: `sc-${idx + 1}`,
    profile,
    seed: "eurocover-seed-2026",
    incidentCount: 24,
    sharedTowCapacity: 4,
    slaLimitSec: 1800,
    attractors
  }));

  const simTimeout = runResilienceSimulation(configs[1]);
  assert.equal(simTimeout.lateResponsesIgnored, 24);
  assert.equal(simTimeout.doubleDispatches, 0);

  const pkg = buildProofPackage("lockhash-demo", configs);
  assert.equal(verifyProofPackage(pkg), true);
  assert.equal(pkg.controls.allReproducible, true);
  assert.equal(pkg.controls.zeroDoubleDispatches, true);
  assert.equal(pkg.controls.zeroCapacityOverflows, true);
  assert.equal(pkg.claim.universallyExhaustive, false);
});
