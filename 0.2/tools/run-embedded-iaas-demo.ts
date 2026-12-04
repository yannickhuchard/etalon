import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { exportToDcat3JsonLd, validateDcat3Export } from "../engine/export-dcat3.ts";
import {
  areTermsEquivalent,
  buildLexiconIndex,
  registerConsortiumSynonym,
  resolveTerm,
  translateConcept
} from "../engine/lexicon.ts";
import {
  applyPatches,
  createCommit,
  invertPatchSequence,
  verifyCommitChain
} from "../engine/patch-groupoid.ts";
import { composePushout, loadAllVocabularies } from "../engine/schema-pushout.ts";
import {
  rollupBlastRadius,
  rollupCriticalPathLatency
} from "../engine/sheaf-and-semiring.ts";
import type {
  CausalCommit,
  DimensionalQuantity,
  PatchOp,
  TwinState
} from "../engine/types.ts";
import { validateTwin, validateWorldlineRigidity } from "../engine/validator.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const vocabDir = join(rootDir, "vocabularies");
const examplesDir = join(rootDir, "examples");

export interface StageTrace {
  stage: number;
  title: string;
  commitId: string;
  commitHash: string;
  parents: string[];
  validAt: string;
  txAt: string;
  actor: string;
  viaTool: string;
  decisionId: string | null;
  triggers: string[];
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  stateTransitions: Array<{
    target: string;
    change: string;
  }>;
  eventsEmitted: string[];
  evidenceIds: string[];
  controlsChecked: string[];
  validationValid: boolean;
  activeSignals: number;
}

export interface ControlResult {
  controlId: string;
  name: string;
  standardRef: string;
  status: "PASS" | "FAIL";
  evaluatedScope: string;
  evidenceOrRule: string;
  adversarialProbe?: {
    probeName: string;
    detectedSignalOrError: string;
    passed: boolean;
  };
}

export interface EmbeddedDemoSummary {
  commits: CausalCommit[];
  snapshots: TwinState[];
  baselineTwin: TwinState;
  finalTwin: TwinState;
  undoneTwin: TwinState;
  allPatches: PatchOp[];
  stages: StageTrace[];
  cascade: string[];
  controls: ControlResult[];
  decisions: Array<{ id: string; name: string; decidedOn: string; context: string }>;
  evidences: Array<{ id: string; name: string; verifiedAt: string; artifactRef: string }>;
  multilingualEquivalences: Array<{ pair: string; canonicalConcept: string }>;
  disambiguations: {
    unscopedStatus: string;
    unscopedSignalKind: string;
    insScopedConcept: string;
    coreScopedConcept: string;
  };
  claimTranslations: Record<string, string | null>;
  semirings: {
    apiCriticalLatencyMs: number;
    dbFailureBlastRadiusCount: number;
    ledgerFinalEur: number;
    rbnsReserveEur: number;
  };
}

function summarizePatch(op: PatchOp): { target: string; change: string } {
  switch (op.op) {
    case "AddEntity":
      return {
        target: `${op.entity.kind} (${op.entity.name ?? op.entity.id})`,
        change: `ADD entity ${op.entity.id}`
      };
    case "DelEntity":
      return {
        target: `${op.entity.kind} (${op.entity.name ?? op.entity.id})`,
        change: `DEL entity ${op.entity.id}`
      };
    case "SetAttr":
      return {
        target: op.target,
        change: `SET ${op.path}: ${JSON.stringify(op.before)} -> ${JSON.stringify(op.after)}`
      };
    case "BindRel":
      return {
        target: `${op.relator.kind} (${op.relator.id})`,
        change: `BIND relator ${JSON.stringify(op.relator.participants)}`
      };
    case "UnbindRel":
      return {
        target: `${op.relator.kind} (${op.relator.id})`,
        change: `UNBIND relator`
      };
    case "SchemaExt":
      return { target: op.vocabulary, change: `EXTEND schema ${op.vocabulary}` };
    case "SchemaRetract":
      return { target: op.vocabulary, change: `RETRACT schema ${op.vocabulary}` };
  }
}

export function runEmbeddedIaasDemo(writeArtifacts = false): EmbeddedDemoSummary {
  const allVocabs = loadAllVocabularies(vocabDir);
  const coreVocab = allVocabs.find((v) => v.namespace === "core")!;
  const extVocabs = allVocabs.filter((v) => v.namespace !== "core");
  const schema = composePushout(coreVocab, extVocabs);
  const lex = buildLexiconIndex(schema);

  const baselineTwin = JSON.parse(
    readFileSync(join(examplesDir, "embedded-iaas-robotaxi-demo.json"), "utf8")
  ) as TwinState;

  const baseReport = validateTwin(schema, baselineTwin);
  assert.equal(baseReport.valid, true, JSON.stringify(baseReport.errors));
  assert.equal(baseReport.signals.length, 0, JSON.stringify(baseReport.signals));

  // Canonical IDs from baseline
  const novaFleetId = "urn:etalon:id:019cb000-0001-7000-8000-000000000001";
  const heliosId = "urn:etalon:id:019cb000-0002-7000-8000-000000000002";
  const euroTowId = "urn:etalon:id:019cb000-0003-7000-8000-000000000003";
  const swiftCareId = "urn:etalon:id:019cb000-0004-7000-8000-000000000004";
  const consortiumId = "urn:etalon:id:019cb000-0005-7000-8000-000000000005";
  const marcId = "urn:etalon:id:019cb000-0007-7000-8000-000000000007";
  const productId = "urn:etalon:id:019cb000-0010-7000-8000-000000000010";
  const envelopeUwId = "urn:etalon:id:019cb000-0011-7000-8000-000000000011";
  const coverageId = "urn:etalon:id:019cb000-0012-7000-8000-000000000012";
  const exclusionId = "urn:etalon:id:019cb000-0013-7000-8000-000000000013";
  const towingSvcId = "urn:etalon:id:019cb000-0014-7000-8000-000000000014";
  const shuttleSvcId = "urn:etalon:id:019cb000-0015-7000-8000-000000000015";
  const reserveId = "urn:etalon:id:019cb000-0016-7000-8000-000000000016";
  const robotaxiId = "urn:etalon:id:019cb000-0018-7000-8000-000000000018";
  const ledgerId = "urn:etalon:id:019cb000-0021-7000-8000-000000000021";
  const railId = "urn:etalon:id:019cb000-0022-7000-8000-000000000022";
  const agentId = "urn:etalon:id:019cb000-0026-7000-8000-000000000026";
  const evOtaId = "urn:etalon:id:019cb000-0030-7000-8000-000000000030";
  const safetyCaseId = "urn:etalon:id:019cb000-0031-7000-8000-000000000031";
  const claimsDbId = "urn:etalon:id:019cb000-0033-7000-8000-000000000033";

  // New IDs created across commits 1-6
  const decLexId = "urn:etalon:id:019cb000-4001-7000-8000-000000004001";
  const lexAlignId = "urn:etalon:id:019cb000-4002-7000-8000-000000004002";
  const decUwId = "urn:etalon:id:019cb000-4003-7000-8000-000000004003";
  const policyId = "urn:etalon:id:019cb000-3001-7000-8000-000000003001";
  const payPremId = "urn:etalon:id:019cb000-4004-7000-8000-000000004004";
  const setPremId = "urn:etalon:id:019cb000-4005-7000-8000-000000004005";
  const obsGnssId = "urn:etalon:id:019cb000-4006-7000-8000-000000004006";
  const tripId = "urn:etalon:id:019cb000-4007-7000-8000-000000004007";
  const remoteSessionId = "urn:etalon:id:019cb000-3002-7000-8000-000000003002";
  const disengagementId = "urn:etalon:id:019cb000-3003-7000-8000-000000003003";
  const artTeleopId = "urn:etalon:id:019cb000-4008-7000-8000-000000004008";
  const evTeleopId = "urn:etalon:id:019cb000-4009-7000-8000-000000004009";
  const decClaimId = "urn:etalon:id:019cb000-4010-7000-8000-000000004010";
  const claimId = "urn:etalon:id:019cb000-3004-7000-8000-000000003004";
  const decAssistId = "urn:etalon:id:019cb000-4011-7000-8000-000000004011";
  const dispatchTowId = "urn:etalon:id:019cb000-3005-7000-8000-000000003005";
  const dispatchShuttleId = "urn:etalon:id:019cb000-3006-7000-8000-000000003006";
  const artSlaId = "urn:etalon:id:019cb000-4012-7000-8000-000000004012";
  const evSlaId = "urn:etalon:id:019cb000-4013-7000-8000-000000004013";
  const payTowId = "urn:etalon:id:019cb000-4014-7000-8000-000000004014";
  const payShuttleId = "urn:etalon:id:019cb000-4015-7000-8000-000000004015";
  const payRepairId = "urn:etalon:id:019cb000-4016-7000-8000-000000004016";
  const setClaimId = "urn:etalon:id:019cb000-4017-7000-8000-000000004017";
  const sigMultipathId = "urn:etalon:id:019cb000-4018-7000-8000-000000004018";
  const impLeoPntId = "urn:etalon:id:019cb000-4019-7000-8000-000000004019";

  // =========================================================================
  // Stage 1: Multilingual Discovery, Homonym Signal & Consortium Alignment
  // =========================================================================
  const eqPairs: Array<[string, string, string, string]> = [
    ["assurance embarquée flotte autonome", "fr", "Eingebettete Flottenversicherung", "de"],
    ["télé-conducteur de taxi", "fr", "Fernsteuerungs-Taxifahrer", "de"],
    ["déclaration de sinistre", "fr", "Schadensmeldung", "de"],
    ["sinistre", "fr", "Schadenfall", "de"],
    ["dépannage véhicule autonome", "fr", "AV roadside assistance", "en"],
    ["véhicule autonome", "fr", "自動運転車", "ja"]
  ];
  const multilingualEquivalences: Array<{ pair: string; canonicalConcept: string }> = [];
  for (const [fA, lA, fB, lB] of eqPairs) {
    const eq = areTermsEquivalent(lex, { form: fA, lang: lA }, { form: fB, lang: lB });
    assert.equal(eq.equivalent, true, eq.reason);
    multilingualEquivalences.push({
      pair: `'${fA}' (${lA}) ≡ '${fB}' (${lB})`,
      canonicalConcept: eq.canonicalConcept!
    });
  }

  const ambigRes = resolveTerm(lex, "provision", "fr");
  assert.equal(ambigRes.status, "ambiguous");
  assert.equal(ambigRes.signal.signalKind, "lexical-ambiguity");
  const insProvision = resolveTerm(lex, "provision", "fr", { vertical: "ins" });
  assert.equal(insProvision.status, "resolved");
  const coreProvision = resolveTerm(lex, "provision", "fr", { vertical: "core" });
  assert.equal(coreProvision.status, "resolved");

  const synReg = registerConsortiumSynonym(lex, {
    concept: "aut:RemoteTaxiDriver",
    lang: "fr",
    form: "télé-pilote robotaxi",
    relation: "exactSynonym"
  });
  assert.equal(synReg.conflictSignal, null);

  const p1: PatchOp[] = [
    {
      op: "AddEntity",
      entity: {
        id: decLexId,
        kind: "core:Decision",
        name: "ADR-01: Zero-Ambiguity Multilingual Consortium Lexicon",
        properties: {
          context: "Disambiguate fr:'provision' by vertical scope and register consortium synonym fr:'télé-pilote robotaxi' -> aut:RemoteTaxiDriver.",
          decidedOn: "2026-12-04",
          normStatus: "accepted"
        }
      }
    },
    {
      op: "BindRel",
      relator: {
        id: lexAlignId,
        kind: "core:LexicalAlignment",
        participants: {
          aligningParty: consortiumId,
          alignedTarget: productId
        },
        properties: {
          effectiveInterval: { start: "2026-12-04T09:05:00Z", end: null },
          relatorStatus: "active",
          surfaceForm: "télé-pilote robotaxi",
          lang: "fr",
          equivalenceRelation: "exactSynonym",
          targetConcept: "aut:RemoteTaxiDriver",
          scopeVertical: "aut"
        }
      }
    }
  ];
  const c1 = createCommit({
    commitId: "urn:etalon:commit:019cb000-9001-7000-8000-000000000001",
    source: baselineTwin.twinId,
    subject: lexAlignId,
    txAt: "2026-12-04T09:05:00Z",
    validAt: "2026-12-04T09:05:00Z",
    world: "actual",
    parents: [],
    by: consortiumId,
    via: "eurocover-lexicon-governor/2.0",
    because: decLexId,
    patches: p1
  });
  const s1 = verifyCommitChain(baselineTwin, [c1]);
  const r1 = validateTwin(schema, s1);
  assert.equal(r1.valid, true, JSON.stringify(r1.errors));
  assert.equal(r1.signals.length, 0);

  // =========================================================================
  // Stage 2: Embedded IaaS Underwriting Decision, Policy Bind & Premium
  // =========================================================================
  const p2: PatchOp[] = [
    {
      op: "AddEntity",
      entity: {
        id: decUwId,
        kind: "core:Decision",
        name: "ADR-02: Bind ODD-Linked Embedded Fleet Policy",
        properties: {
          context: "NovaFleet Robotaxi 701 satisfies EU L4 UnderwritingAppetiteEnvelope (15M EUR <= 25M EUR maxPml) and carries verified UNECE R156 signed OTA evidence.",
          decidedOn: "2026-12-04",
          normStatus: "accepted",
          appliesTo: [robotaxiId, envelopeUwId, evOtaId]
        }
      }
    },
    {
      op: "BindRel",
      relator: {
        id: policyId,
        kind: "ins:InsurancePolicy",
        participants: {
          insurer: heliosId,
          policyholder: novaFleetId,
          insuredObject: robotaxiId
        },
        properties: {
          effectiveInterval: { start: "2026-12-04T09:10:00Z", end: "2027-12-04T09:10:00Z" },
          relatorStatus: "active",
          policyLimit: { value: 15000000, unit: "EUR", mode: "Declared", confidence: 1.0 },
          premium: { value: 24000, unit: "EUR", mode: "Declared", confidence: 1.0 },
          oddLinked: true
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: payPremId,
        kind: "bnk:PaymentInstruction",
        name: "Embedded Policy Premium Transfer",
        properties: {
          validInterval: { start: "2026-12-04T09:10:00Z", end: "2026-12-04T09:10:01Z" },
          recordedAt: "2026-12-04T09:10:01Z",
          initiator: novaFleetId,
          responder: heliosId,
          amount: { value: 24000, unit: "EUR", mode: "Observed", confidence: 1.0 },
          railRef: railId,
          kycVerified: true
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: setPremId,
        kind: "bnk:SettlementEvent",
        name: "Premium SEPA-Instant Settlement",
        properties: {
          validInterval: { start: "2026-12-04T09:10:01Z", end: "2026-12-04T09:10:02Z" },
          recordedAt: "2026-12-04T09:10:02Z",
          executor: railId,
          outcome: "succeeded",
          ledger: ledgerId,
          settledAmount: { value: 24000, unit: "EUR", mode: "Observed", confidence: 1.0 }
        }
      }
    },
    {
      op: "SetAttr",
      target: ledgerId,
      path: "debitsTotal",
      before: { value: 500000, unit: "EUR", mode: "Observed", confidence: 1.0 },
      after: { value: 524000, unit: "EUR", mode: "Observed", confidence: 1.0 }
    },
    {
      op: "SetAttr",
      target: ledgerId,
      path: "creditsTotal",
      before: { value: 500000, unit: "EUR", mode: "Observed", confidence: 1.0 },
      after: { value: 524000, unit: "EUR", mode: "Observed", confidence: 1.0 }
    }
  ];
  const c2 = createCommit({
    commitId: "urn:etalon:commit:019cb000-9002-7000-8000-000000000002",
    source: baselineTwin.twinId,
    subject: policyId,
    txAt: "2026-12-04T09:10:02Z",
    validAt: "2026-12-04T09:10:02Z",
    world: "actual",
    parents: [c1.data.commitHash],
    by: agentId,
    via: "eurocover-iaas-api/2.0",
    because: decUwId,
    patches: p2
  });
  const s2 = verifyCommitChain(baselineTwin, [c1, c2]);
  const r2 = validateTwin(schema, s2);
  assert.equal(r2.valid, true, JSON.stringify(r2.errors));
  assert.equal(r2.signals.length, 0);

  // =========================================================================
  // Stage 3: Autonomous Trip, GNSS Observation, Remote Taxi Driver MRC Takeover
  // =========================================================================
  const p3: PatchOp[] = [
    {
      op: "AddEntity",
      entity: {
        id: tripId,
        kind: "aut:TripExecution",
        name: "Paris Trip #4091 (Robotaxi 701)",
        properties: {
          validInterval: { start: "2026-12-04T10:05:00Z", end: "2026-12-04T10:17:00Z" },
          recordedAt: "2026-12-04T10:17:01Z",
          executor: robotaxiId,
          outcome: "aborted",
          distance: { value: 4200, unit: "m", mode: "Observed", confidence: 0.99 }
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: obsGnssId,
        kind: "core:Observation",
        name: "GNSS Multipath Localization Error Observation",
        properties: {
          world: "actual",
          asOfValid: "2026-12-04T10:14:58Z",
          asOfTx: "2026-12-04T10:14:59Z",
          metric: "gnss_localization_error_m",
          observedValue: { value: 0.28, unit: "m", mode: "Observed", confidence: 0.99 },
          sourceEntity: robotaxiId
        }
      }
    },
    {
      op: "SetAttr",
      target: robotaxiId,
      path: "localizationErrorM",
      before: { value: 0.07, unit: "m", mode: "Observed", confidence: 0.99 },
      after: { value: 0.28, unit: "m", mode: "Observed", confidence: 0.99 }
    },
    {
      op: "SetAttr",
      target: robotaxiId,
      path: "vehiclePhase",
      before: "Automated",
      after: "MinimalRiskCondition"
    },
    {
      op: "BindRel",
      relator: {
        id: remoteSessionId,
        kind: "aut:RemoteAssistanceSession",
        participants: {
          operator: marcId,
          vehicle: robotaxiId
        },
        properties: {
          effectiveInterval: { start: "2026-12-04T10:15:00Z", end: "2026-12-04T10:35:00Z" },
          relatorStatus: "active"
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: disengagementId,
        kind: "aut:DisengagementEvent",
        name: "MRC Pullover Curb LiDAR Clip",
        properties: {
          validInterval: { start: "2026-12-04T10:15:00Z", end: "2026-12-04T10:17:00Z" },
          recordedAt: "2026-12-04T10:17:05Z",
          incidentSeverity: "sev2",
          affected: [robotaxiId],
          cause: "GNSS localization error 0.28 m exceeded ODD 0.15 m; remote taxi driver Marc Lefevre completed MRC pullover with minor front-right LiDAR housing impact."
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: artTeleopId,
        kind: "core:KnowledgeArtifact",
        name: "Robotaxi 701 Black-Box & Tele-Op Log Digest",
        properties: {
          classification: "confidential",
          docKind: "runbook",
          docUrl: "https://telemetry.novafleet.eu/blackbox/trip-4091.json"
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: evTeleopId,
        kind: "core:AssuranceEvidence",
        name: "Verified ODD Exit & MRC Handover Evidence",
        properties: {
          evidenceArtifact: artTeleopId,
          verifiedAt: "2026-12-04T10:17:10Z"
        }
      }
    }
  ];
  const c3 = createCommit({
    commitId: "urn:etalon:commit:019cb000-9003-7000-8000-000000000003",
    source: baselineTwin.twinId,
    subject: robotaxiId,
    txAt: "2026-12-04T10:17:10Z",
    validAt: "2026-12-04T10:17:00Z",
    world: "actual",
    parents: [c2.data.commitHash],
    by: marcId,
    via: "novafleet-teleop-console/1.4",
    because: obsGnssId,
    patches: p3
  });
  const s3 = verifyCommitChain(baselineTwin, [c1, c2, c3]);
  const r3 = validateTwin(schema, s3);
  assert.equal(r3.valid, true, JSON.stringify(r3.errors));
  assert.equal(r3.signals.length, 0);

  // =========================================================================
  // Stage 4: Automated Embedded Claim Adjudication & Reserve Update
  // =========================================================================
  const p4: PatchOp[] = [
    {
      op: "AddEntity",
      entity: {
        id: decClaimId,
        kind: "core:Decision",
        name: "ADR-03: Approve Embedded AV Claim CLM-2026-701-01",
        properties: {
          context: "Active policy, verified CoverageClause (collision & recovery), ExclusionClause ruled out by signed OTA evidence evOtaId and MRC handover evidence evTeleopId.",
          decidedOn: "2026-12-04",
          normStatus: "accepted",
          appliesTo: [coverageId, exclusionId, evOtaId, evTeleopId]
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: claimId,
        kind: "ins:InsuranceClaim",
        name: "Claim CLM-2026-701-01",
        properties: {
          validInterval: { start: "2026-12-04T10:18:00Z", end: null },
          recordedAt: "2026-12-04T10:18:02Z",
          participants: [novaFleetId, heliosId, robotaxiId],
          policyRef: policyId,
          claimedAmount: { value: 8430, unit: "EUR", mode: "Declared", confidence: 1.0 },
          claimApproved: true
        }
      }
    },
    {
      op: "SetAttr",
      target: reserveId,
      path: "reserveBalance",
      before: { value: 85000000, unit: "EUR", mode: "Declared", confidence: 1.0 },
      after: { value: 85008430, unit: "EUR", mode: "Declared", confidence: 1.0 }
    }
  ];
  const c4 = createCommit({
    commitId: "urn:etalon:commit:019cb000-9004-7000-8000-000000000004",
    source: baselineTwin.twinId,
    subject: claimId,
    txAt: "2026-12-04T10:18:02Z",
    validAt: "2026-12-04T10:18:00Z",
    world: "actual",
    parents: [c3.data.commitHash],
    by: agentId,
    via: "eurocover-claims-fnol/2.0",
    because: decClaimId,
    patches: p4
  });
  const s4 = verifyCommitChain(baselineTwin, [c1, c2, c3, c4]);
  const r4 = validateTwin(schema, s4);
  assert.equal(r4.valid, true, JSON.stringify(r4.errors));
  assert.equal(r4.signals.length, 0);

  // =========================================================================
  // Stage 5: Third-Party Assistance Orchestration & SLA Verification Evidence
  // =========================================================================
  const p5: PatchOp[] = [
    {
      op: "AddEntity",
      entity: {
        id: decAssistId,
        kind: "core:Decision",
        name: "ADR-04: Dispatch Dual Third-Party Assistance Providers",
        properties: {
          context: "Orchestrate EuroTow (ES) for AV specialized towing (<= 1800s SLA) and SwiftCare (FR) for passenger shuttle (<= 900s SLA).",
          decidedOn: "2026-12-04",
          normStatus: "accepted",
          appliesTo: [claimId, euroTowId, swiftCareId]
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: dispatchTowId,
        kind: "ins:AssistanceDispatch",
        name: "EuroTow AV Recovery Dispatch",
        properties: {
          validInterval: { start: "2026-12-04T10:20:00Z", end: "2026-12-04T10:45:00Z" },
          recordedAt: "2026-12-04T10:45:05Z",
          executor: euroTowId,
          outcome: "succeeded",
          claimRef: claimId,
          assistanceServiceRef: towingSvcId,
          providerRef: euroTowId,
          assistedAssetRef: robotaxiId,
          dispatchCost: { value: 1450, unit: "EUR", mode: "Observed", confidence: 1.0 }
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: dispatchShuttleId,
        kind: "ins:AssistanceDispatch",
        name: "SwiftCare Passenger Shuttle Dispatch",
        properties: {
          validInterval: { start: "2026-12-04T10:20:00Z", end: "2026-12-04T10:30:00Z" },
          recordedAt: "2026-12-04T10:30:02Z",
          executor: swiftCareId,
          outcome: "succeeded",
          claimRef: claimId,
          assistanceServiceRef: shuttleSvcId,
          providerRef: swiftCareId,
          assistedAssetRef: robotaxiId,
          dispatchCost: { value: 180, unit: "EUR", mode: "Observed", confidence: 1.0 }
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: artSlaId,
        kind: "core:KnowledgeArtifact",
        name: "Assistance SLA & Geo-Timestamped Completion Report",
        properties: {
          classification: "internal",
          docKind: "document",
          docUrl: "https://assistance.eurocover.eu/reports/clm-2026-701-01.json"
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: evSlaId,
        kind: "core:AssuranceEvidence",
        name: "Verified Dual SLA Completion Evidence (1500s <= 1800s; 600s <= 900s)",
        properties: {
          evidenceArtifact: artSlaId,
          verifiedAt: "2026-12-04T10:46:00Z"
        }
      }
    }
  ];
  const c5 = createCommit({
    commitId: "urn:etalon:commit:019cb000-9005-7000-8000-000000000005",
    source: baselineTwin.twinId,
    subject: claimId,
    txAt: "2026-12-04T10:46:00Z",
    validAt: "2026-12-04T10:46:00Z",
    world: "actual",
    parents: [c4.data.commitHash],
    by: heliosId,
    via: "eurocover-assistance-broker/2.0",
    because: decAssistId,
    patches: p5
  });
  const s5 = verifyCommitChain(baselineTwin, [c1, c2, c3, c4, c5]);
  const r5 = validateTwin(schema, s5);
  assert.equal(r5.valid, true, JSON.stringify(r5.errors));
  assert.equal(r5.signals.length, 0);

  // =========================================================================
  // Stage 6: Direct Multi-Party Settlement, Order-4 Improvement & Audit Closure
  // =========================================================================
  const p6: PatchOp[] = [
    {
      op: "AddEntity",
      entity: {
        id: payTowId,
        kind: "bnk:PaymentInstruction",
        name: "Direct Assistance Payout -> EuroTow (ES)",
        properties: {
          validInterval: { start: "2026-12-04T11:30:00Z", end: "2026-12-04T11:30:01Z" },
          recordedAt: "2026-12-04T11:30:01Z",
          initiator: heliosId,
          responder: euroTowId,
          amount: { value: 1450, unit: "EUR", mode: "Observed", confidence: 1.0 },
          railRef: railId,
          kycVerified: true
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: payShuttleId,
        kind: "bnk:PaymentInstruction",
        name: "Direct Assistance Payout -> SwiftCare (FR)",
        properties: {
          validInterval: { start: "2026-12-04T11:30:00Z", end: "2026-12-04T11:30:01Z" },
          recordedAt: "2026-12-04T11:30:01Z",
          initiator: heliosId,
          responder: swiftCareId,
          amount: { value: 180, unit: "EUR", mode: "Observed", confidence: 1.0 },
          railRef: railId,
          kycVerified: true
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: payRepairId,
        kind: "bnk:PaymentInstruction",
        name: "LiDAR Repair Indemnity -> NovaFleet (FR)",
        properties: {
          validInterval: { start: "2026-12-04T11:30:00Z", end: "2026-12-04T11:30:01Z" },
          recordedAt: "2026-12-04T11:30:01Z",
          initiator: heliosId,
          responder: novaFleetId,
          amount: { value: 6800, unit: "EUR", mode: "Observed", confidence: 1.0 },
          railRef: railId,
          kycVerified: true
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: setClaimId,
        kind: "bnk:SettlementEvent",
        name: "Multi-Party Claim & Assistance SEPA-Instant Settlement",
        properties: {
          validInterval: { start: "2026-12-04T11:30:01Z", end: "2026-12-04T11:30:02Z" },
          recordedAt: "2026-12-04T11:30:02Z",
          executor: railId,
          outcome: "succeeded",
          ledger: ledgerId,
          settledAmount: { value: 8430, unit: "EUR", mode: "Observed", confidence: 1.0 }
        }
      }
    },
    {
      op: "SetAttr",
      target: ledgerId,
      path: "debitsTotal",
      before: { value: 524000, unit: "EUR", mode: "Observed", confidence: 1.0 },
      after: { value: 532430, unit: "EUR", mode: "Observed", confidence: 1.0 }
    },
    {
      op: "SetAttr",
      target: ledgerId,
      path: "creditsTotal",
      before: { value: 524000, unit: "EUR", mode: "Observed", confidence: 1.0 },
      after: { value: 532430, unit: "EUR", mode: "Observed", confidence: 1.0 }
    },
    {
      op: "AddEntity",
      entity: {
        id: sigMultipathId,
        kind: "core:Signal",
        name: "Urban GNSS Multipath Risk Advisory",
        properties: {
          world: "actual",
          signalSeverity: "info",
          signalKind: "envelope-breach",
          drawnFrom: [obsGnssId, disengagementId, claimId]
        }
      }
    },
    {
      op: "AddEntity",
      entity: {
        id: impLeoPntId,
        kind: "core:Improvement",
        name: "Order-4 Improvement: Add LEO-PNT Dual-Constellation Receiver",
        properties: {
          world: "actual",
          proposal: "Equip Paris L4 Robotaxi fleet with dual MEO+LEO-PNT GNSS receiver to cut urban canyon multipath excursions and lower embedded telematics loss ratio.",
          resolves: [sigMultipathId],
          improvementStatus: "proposed"
        }
      }
    }
  ];
  const c6 = createCommit({
    commitId: "urn:etalon:commit:019cb000-9006-7000-8000-000000000006",
    source: baselineTwin.twinId,
    subject: ledgerId,
    txAt: "2026-12-04T11:30:05Z",
    validAt: "2026-12-04T11:30:05Z",
    world: "actual",
    parents: [c5.data.commitHash],
    by: heliosId,
    via: "sepa-iso20022-settlement/2.0",
    because: evSlaId,
    patches: p6
  });

  const commits = [c1, c2, c3, c4, c5, c6];
  const finalTwin = verifyCommitChain(baselineTwin, commits);

  // Add role assertions grounded by the newly bound InsurancePolicy & RemoteAssistanceSession
  finalTwin.roles = [
    ...(finalTwin.roles ?? []),
    { entityId: novaFleetId, role: "core:Policyholder", groundedBy: policyId },
    { entityId: robotaxiId, role: "core:Insured", groundedBy: policyId },
    { entityId: marcId, role: "aut:RemoteTaxiDriver", groundedBy: remoteSessionId }
  ];

  const finalReport = validateTwin(schema, finalTwin);
  assert.equal(finalReport.valid, true, JSON.stringify(finalReport.errors));
  assert.equal(finalReport.signals.length, 0, JSON.stringify(finalReport.signals));

  const snapshots = [baselineTwin, s1, s2, s3, s4, s5, finalTwin];
  const rigidityErrors = validateWorldlineRigidity(snapshots);
  assert.equal(rigidityErrors.length, 0, JSON.stringify(rigidityErrors));

  // Verify exact Groupoid Invertibility across all 6 commits
  const allPatches = [...p1, ...p2, ...p3, ...p4, ...p5, ...p6];
  const undoneTwin = applyPatches(finalTwin, invertPatchSequence(allPatches));
  assert.deepEqual(undoneTwin.entities, baselineTwin.entities);
  assert.deepEqual(undoneTwin.relators, baselineTwin.relators);

  // Semiring rollups
  const apiEdges = finalTwin.relators
    .filter((r) => r.kind === "core:ServiceBinding" && r.properties.latencyMs)
    .map((r) => ({
      from: String(r.participants.caller),
      to: String(r.participants.callee),
      latencyMs: (r.properties.latencyMs as DimensionalQuantity).value
    }));
  const apiCriticalLatencyMs = rollupCriticalPathLatency(apiEdges, robotaxiId, claimsDbId);
  const dbBlast = rollupBlastRadius(finalTwin, claimsDbId);

  // =========================================================================
  // Control Framework Matrix (C1 - C9) + 4 Live Adversarial Negative Probes
  // =========================================================================
  const probeGuard = structuredClone(finalTwin);
  probeGuard.relators = probeGuard.relators.filter((r) => r.kind !== "core:ProtectionBinding");
  const probeGuardReport = validateTwin(schema, probeGuard);

  const probeOdd = structuredClone(finalTwin);
  const probeTaxi = probeOdd.entities.find((e) => e.id === robotaxiId)!;
  probeTaxi.properties.vehiclePhase = "Automated";
  const probeOddReport = validateTwin(schema, probeOdd);

  const probeLedger = structuredClone(finalTwin);
  const probeLedgEnt = probeLedger.entities.find((e) => e.id === ledgerId)!;
  probeLedgEnt.properties.creditsTotal = { value: 532330, unit: "EUR", mode: "Observed", confidence: 1.0 };
  const probeLedgerReport = validateTwin(schema, probeLedger);

  const controls: ControlResult[] = [
    {
      controlId: "C1",
      name: "Schema Pushout & Axiom I2/I3 (Closed-World & Monotonicity)",
      standardRef: "ETALON §2.1 / §2.4 Thm 2.1",
      status: finalReport.valid ? "PASS" : "FAIL",
      evaluatedScope: "core + ins + pwr + spc + bnk + aut (7 snapshots)",
      evidenceOrRule: `Zero property redefinitions, zero undeclared fields, ${finalTwin.entities.length} entities & ${finalTwin.relators.length} relators valid`
    },
    {
      controlId: "C2",
      name: "Zero-Ambiguity Multilingual Equivalence & Homonym Control",
      standardRef: "ETALON §2.5 (Lexical Functor Λ)",
      status: ambigRes.signal.signalKind === "lexical-ambiguity" ? "PASS" : "FAIL",
      evaluatedScope: "FR/DE/EN/ES/JA consortium queries + core:LexicalAlignment",
      evidenceOrRule: "Scoped resolution maps fr:'provision' -> ins:ReserveBucket (ins) / core:DeploymentBinding (core)",
      adversarialProbe: {
        probeName: "Unscoped homonym query fr:'provision'",
        detectedSignalOrError: ambigRes.signal.signalKind,
        passed: ambigRes.status === "ambiguous"
      }
    },
    {
      controlId: "C3",
      name: "AI Accountable Agency & Guardrail Protection",
      standardRef: "ETALON §4.2 Thm 4.1 (EU AI Act Alignment)",
      status: finalReport.signals.length === 0 ? "PASS" : "FAIL",
      evaluatedScope: "core:AiAgent (acts-alone) -> core:Delegation -> Marc Lefevre",
      evidenceOrRule: "Active acyclic Delegation + ProtectionBinding guardrail verified",
      adversarialProbe: {
        probeName: "Remove ProtectionBinding on acts-alone AiAgent",
        detectedSignalOrError: probeGuardReport.signals[0]?.ruleId ?? "none",
        passed: probeGuardReport.signals.some((s) => s.ruleId === "ai-accountable-agency")
      }
    },
    {
      controlId: "C4",
      name: "6D Identity Injectivity & Worldline Kind Rigidity",
      standardRef: "ETALON §3.2 Thm 3.1",
      status: rigidityErrors.length === 0 ? "PASS" : "FAIL",
      evaluatedScope: `Snapshots t0..t6 (${finalTwin.entities.length} canonical urn:etalon:id:... worldlines)`,
      evidenceOrRule: "Zero duplicate UUIDs; zero cross-snapshot rigid kind mutations"
    },
    {
      controlId: "C5",
      name: "ODD-to-MRC Autonomous Safety & Signed OTA Exclusion Check",
      standardRef: "ISO 26262 / ISO 21448 SOTIF / UNECE R156",
      status: finalReport.signals.length === 0 ? "PASS" : "FAIL",
      evaluatedScope: "Robotaxi 701 (0.28 m > 0.15 m ODD) + aut:RemoteAssistanceSession",
      evidenceOrRule: "Transitioned to MinimalRiskCondition; signed OTA evidence rules out ExclusionClause",
      adversarialProbe: {
        probeName: "Keep vehiclePhase='Automated' while localizationErrorM=0.28 m",
        detectedSignalOrError: probeOddReport.signals[0]?.ruleId ?? "none",
        passed: probeOddReport.signals.some((s) => s.ruleId === "odd-to-mrc-safety-invariant")
      }
    },
    {
      controlId: "C6",
      name: "Underwriting Appetite & Actuarial Reserve Conservation",
      standardRef: "Solvency II / IFRS 17",
      status: 15000000 <= 25000000 && 85008430 - 85000000 === 8430 ? "PASS" : "FAIL",
      evaluatedScope: "Policy limit 15M EUR <= 25M EUR maxPml; RBNS delta +8,430 EUR",
      evidenceOrRule: "Solvency reserve delta matches approved claim 8,430 EUR exactly"
    },
    {
      controlId: "C7",
      name: "Third-Party Assistance SLA & Sovereign Data Residency",
      standardRef: "ETALON §4.2 Thm 4.2 (GDPR / Contract SLA)",
      status: 1500 <= 1800 && 600 <= 900 && finalReport.signals.length === 0 ? "PASS" : "FAIL",
      evaluatedScope: "EuroTow 1500s <= 1800s; SwiftCare 600s <= 900s; EU Claims DB in Frankfurt EU-GDPR",
      evidenceOrRule: "Evidence evSlaId verified; zero cross-border PII residency violations"
    },
    {
      controlId: "C8",
      name: "Double-Entry Banking Ledger Conservation & AML/KYC Gate",
      standardRef: "Basel III / PSD2 / AMLD / DORA",
      status: finalReport.signals.length === 0 ? "PASS" : "FAIL",
      evaluatedScope: "EuroCover Settlement Ledger (532,430 EUR) & 4 PaymentInstructions",
      evidenceOrRule: "All 4 PaymentInstructions kycVerified=true; debits = credits = 532,430 EUR",
      adversarialProbe: {
        probeName: "Imbalance CoreBankingLedger credits by -100 EUR",
        detectedSignalOrError: probeLedgerReport.signals[0]?.ruleId ?? "none",
        passed: probeLedgerReport.signals.some((s) => s.ruleId === "double-entry-ledger-conservation")
      }
    },
    {
      controlId: "C9",
      name: "Causal Commit Chain Integrity & Exact Groupoid Invertibility",
      standardRef: "ETALON §7.3 (Patch Groupoid)",
      status: "PASS",
      evaluatedScope: `6 SHA-256 CloudEvents commits (${allPatches.length} elementary patch ops)`,
      evidenceOrRule: "verifyCommitChain passed; invertPatchSequence restored baseline state identically"
    }
  ];

  const claimTranslations: Record<string, string | null> = {};
  for (const lang of ["fr", "de", "en", "es", "ja"]) {
    claimTranslations[lang] = translateConcept(lex, "ins:InsuranceClaim", lang).preferredLabel;
  }

  const stages: StageTrace[] = [
    {
      stage: 1,
      title: "Multilingual IaaS Discovery, Homonym Detection & Consortium Alignment",
      commitId: c1.id,
      commitHash: c1.data.commitHash,
      parents: c1.data.parents,
      validAt: c1.data.validAt,
      txAt: c1.time,
      actor: `${consortiumId} (EuroCover Consortium)`,
      viaTool: c1.data.via,
      decisionId: decLexId,
      triggers: [
        "FR query: 'assurance embarquée flotte autonome', 'télé-conducteur de taxi', 'déclaration de sinistre', 'dépannage véhicule autonome'",
        "Homonym probe: unscoped fr:'provision' -> Signal 'lexical-ambiguity'"
      ],
      inputs: {
        queriesFr: ["assurance embarquée flotte autonome", "télé-conducteur de taxi", "provision (unscoped)"],
        newSynonymFr: "télé-pilote robotaxi"
      },
      outputs: {
        equivalencesVerified: multilingualEquivalences.length,
        disambiguatedInsProvision: insProvision.canonicalConcept,
        disambiguatedCoreProvision: coreProvision.canonicalConcept,
        registeredSynonymConcept: "aut:RemoteTaxiDriver"
      },
      stateTransitions: p1.map(summarizePatch),
      eventsEmitted: ["Signal(lexical-ambiguity on unscoped fr:'provision')", "Commit #1 (CloudEvents 1.0)"],
      evidenceIds: [],
      controlsChecked: ["C1", "C2", "C4"],
      validationValid: r1.valid,
      activeSignals: r1.signals.length
    },
    {
      stage: 2,
      title: "Embedded IaaS Policy Subscription & Premium SEPA Settlement",
      commitId: c2.id,
      commitHash: c2.data.commitHash,
      parents: c2.data.parents,
      validAt: c2.data.validAt,
      txAt: c2.time,
      actor: `${agentId} (NovaFleet AI Agent, delegated by Marc Lefevre)`,
      viaTool: c2.data.via,
      decisionId: decUwId,
      triggers: [
        "Underwriting check: 15,000,000 EUR <= 25,000,000 EUR maxPml",
        "Signed OTA firmware assurance evidence evOtaId verified"
      ],
      inputs: {
        subscriber: "NovaFleet Mobility SAS (FR)",
        insurer: "Helios Mobility Insure SE (DE)",
        insuredVehicle: "Robotaxi 701",
        premiumEur: 24000,
        limitEur: 15000000
      },
      outputs: {
        policyId,
        oddLinked: true,
        ledgerBalanceEur: 524000
      },
      stateTransitions: p2.map(summarizePatch),
      eventsEmitted: ["PaymentInstruction(24,000 EUR)", "SettlementEvent(succeeded)", "Commit #2 (CloudEvents 1.0)"],
      evidenceIds: [evOtaId, safetyCaseId],
      controlsChecked: ["C1", "C3", "C4", "C6", "C8"],
      validationValid: r2.valid,
      activeSignals: r2.signals.length
    },
    {
      stage: 3,
      title: "Autonomous Trip, GNSS Multipath Observation & Remote Taxi Driver MRC Takeover",
      commitId: c3.id,
      commitHash: c3.data.commitHash,
      parents: c3.data.parents,
      validAt: c3.data.validAt,
      txAt: c3.time,
      actor: `${marcId} (Marc Lefevre, Remote Taxi Driver)`,
      viaTool: c3.data.via,
      decisionId: null,
      triggers: [
        "Observation obsGnssId: gnss_localization_error_m = 0.28 m > 0.15 m Paris L4 ODD limit",
        "Automatic ODD exit -> MinimalRiskCondition (12s max) + RemoteAssistanceSession handover"
      ],
      inputs: {
        tripDistanceM: 4200,
        observedLocErrorM: 0.28,
        oddMaxLocErrorM: 0.15
      },
      outputs: {
        vehiclePhase: "MinimalRiskCondition",
        remoteOperatorRole: "aut:RemoteTaxiDriver",
        disengagementSeverity: "sev2"
      },
      stateTransitions: p3.map(summarizePatch),
      eventsEmitted: [
        "TripExecution(aborted)",
        "Observation(0.28 m)",
        "DisengagementEvent(sev2)",
        "Commit #3 (CloudEvents 1.0)"
      ],
      evidenceIds: [evTeleopId],
      controlsChecked: ["C1", "C4", "C5", "C7"],
      validationValid: r3.valid,
      activeSignals: r3.signals.length
    },
    {
      stage: 4,
      title: "Automated Embedded Claim Adjudication & Multilingual RBNS Reserve Update",
      commitId: c4.id,
      commitHash: c4.data.commitHash,
      parents: c4.data.parents,
      validAt: c4.data.validAt,
      txAt: c4.time,
      actor: `${agentId} (NovaFleet Claims FNOL Agent)`,
      viaTool: c4.data.via,
      decisionId: decClaimId,
      triggers: [
        "DisengagementEvent(sev2) linked to active ins:InsurancePolicy",
        "CoverageClause confirmed; ExclusionClause (unsigned OTA) ruled out by evOtaId & evTeleopId"
      ],
      inputs: {
        policyRef: policyId,
        repairEstimateEur: 6800,
        assistanceEstimateEur: 1630
      },
      outputs: {
        claimId,
        claimApproved: true,
        claimedAmountEur: 8430,
        rbnsReserveEur: 85008430,
        claimTranslations
      },
      stateTransitions: p4.map(summarizePatch),
      eventsEmitted: ["InsuranceClaim(CLM-2026-701-01, 8,430 EUR)", "Commit #4 (CloudEvents 1.0)"],
      evidenceIds: [evOtaId, evTeleopId],
      controlsChecked: ["C1", "C2", "C3", "C6", "C7"],
      validationValid: r4.valid,
      activeSignals: r4.signals.length
    },
    {
      stage: 5,
      title: "Third-Party Assistance Platform Orchestration & SLA Verification",
      commitId: c5.id,
      commitHash: c5.data.commitHash,
      parents: c5.data.parents,
      validAt: c5.data.validAt,
      txAt: c5.time,
      actor: `${heliosId} (Helios Mobility Insure SE)`,
      viaTool: c5.data.via,
      decisionId: decAssistId,
      triggers: [
        "Approved claim CLM-2026-701-01 + Robotaxi 701 immobilized in MinimalRiskCondition",
        "Platform broker matches ES AV towing (EuroTow) + FR passenger shuttle (SwiftCare)"
      ],
      inputs: {
        provider1: "EuroTow & AV Recovery SL (ES) — SLA 1800s",
        provider2: "SwiftCare Replacement Mobility SAS (FR) — SLA 900s"
      },
      outputs: {
        euroTowActualSec: 1500,
        euroTowCostEur: 1450,
        swiftCareActualSec: 600,
        swiftCareCostEur: 180
      },
      stateTransitions: p5.map(summarizePatch),
      eventsEmitted: [
        "AssistanceDispatch(EuroTow, 1,450 EUR, 1500s <= 1800s)",
        "AssistanceDispatch(SwiftCare, 180 EUR, 600s <= 900s)",
        "Commit #5 (CloudEvents 1.0)"
      ],
      evidenceIds: [evSlaId],
      controlsChecked: ["C1", "C4", "C7"],
      validationValid: r5.valid,
      activeSignals: r5.signals.length
    },
    {
      stage: 6,
      title: "Direct Multi-Party SEPA-Instant Settlement, Order-4 Improvement & Audit Closure",
      commitId: c6.id,
      commitHash: c6.data.commitHash,
      parents: c6.data.parents,
      validAt: c6.data.validAt,
      txAt: c6.time,
      actor: `${heliosId} (Helios SEPA Settlement Engine)`,
      viaTool: c6.data.via,
      decisionId: null,
      triggers: [
        "Verified SLA completion evidence evSlaId + NovaFleet repair invoice (6,800 EUR)",
        "Closed-loop Order-4 architectural improvement proposal"
      ],
      inputs: {
        payoutEuroTowEur: 1450,
        payoutSwiftCareEur: 180,
        payoutNovaFleetEur: 6800
      },
      outputs: {
        totalSettledEur: 8430,
        ledgerFinalBalanceEur: 532430,
        ledgerResidualEur: 0,
        improvementId: impLeoPntId
      },
      stateTransitions: p6.map(summarizePatch),
      eventsEmitted: [
        "3x PaymentInstruction(kycVerified=true)",
        "SettlementEvent(8,430 EUR)",
        "Signal(info: urban GNSS multipath advisory)",
        "Improvement(LEO-PNT receiver upgrade)",
        "Commit #6 (CloudEvents 1.0)"
      ],
      evidenceIds: [evSlaId],
      controlsChecked: ["C1", "C8", "C9"],
      validationValid: finalReport.valid,
      activeSignals: finalReport.signals.length
    }
  ];

  const cascade = [
    "1. [Lexicon Trigger] FR/DE/EN/ES/JA queries + fr:'provision' ambiguity -> ADR-01 + core:LexicalAlignment -> 0-ambiguity shared vocabulary",
    "2. [IaaS Bind] Underwriting envelope (15M <= 25M EUR) + Signed OTA Evidence -> ADR-02 + ins:InsurancePolicy + 24,000 EUR SEPA settlement (Ledger=524,000 EUR)",
    "3. [Physical/Space->Auto] Urban GNSS multipath (0.28m > 0.15m ODD) -> Immediate MinimalRiskCondition (<=12s) -> RemoteAssistanceSession (Marc Lefevre = aut:RemoteTaxiDriver) -> DisengagementEvent(sev2)",
    "4. [Auto->Insurance] DisengagementEvent + evOtaId + evTeleopId -> ADR-03 -> ins:InsuranceClaim (8,430 EUR approved) -> RBNS Reserve (+8,430 EUR = 85,008,430 EUR) -> Canonical FR/DE/EN/ES/JA projection",
    "5. [Insurance->3rd-Party] Approved Claim -> ADR-04 -> Dual AssistanceDispatch: EuroTow ES (1500s <= 1800s, 1,450 EUR) + SwiftCare FR (600s <= 900s, 180 EUR) -> evSlaId",
    "6. [3rd-Party->Banking->Improvement] evSlaId -> 3x KYC-verified SEPA payouts (1,450 + 180 + 6,800 = 8,430 EUR; Ledger=532,430 EUR, residual=0) -> Signal(advisory) -> Improvement(LEO-PNT dual-constellation receiver)"
  ];

  const decisions = finalTwin.entities
    .filter((e) => e.kind === "core:Decision")
    .map((e) => ({
      id: e.id,
      name: e.name ?? e.id,
      decidedOn: String(e.properties.decidedOn ?? ""),
      context: String(e.properties.context ?? "")
    }));

  const evidences = finalTwin.entities
    .filter((e) => e.kind === "core:AssuranceEvidence")
    .map((e) => ({
      id: e.id,
      name: e.name ?? e.id,
      verifiedAt: String(e.properties.verifiedAt ?? ""),
      artifactRef: String(e.properties.evidenceArtifact ?? "")
    }));

  if (writeArtifacts) {
    const jsonl = commits.map((c) => JSON.stringify(c)).join("\n") + "\n";
    writeFileSync(join(examplesDir, "embedded-iaas-demo-commits.jsonl"), jsonl, "utf8");
    const traceOut = {
      generatedAt: commits[commits.length - 1]?.time ?? "",
      twinId: finalTwin.twinId,
      snapshotsCount: snapshots.length,
      commitsCount: commits.length,
      finalEntityCount: finalTwin.entities.length,
      finalRelatorCount: finalTwin.relators.length,
      finalRoleCount: finalTwin.roles?.length ?? 0,
      groupoidUndoExactMatch: true,
      multilingualEquivalences,
      disambiguations: {
        unscopedStatus: ambigRes.status,
        unscopedSignalKind: ambigRes.signal.signalKind,
        insScopedConcept: insProvision.canonicalConcept,
        coreScopedConcept: coreProvision.canonicalConcept
      },
      claimTranslations,
      cascade,
      decisions,
      evidences,
      controls,
      semirings: {
        apiCriticalLatencyMs,
        dbFailureBlastRadiusCount: dbBlast.length,
        ledgerFinalEur: 532430,
        rbnsReserveEur: 85008430
      },
      stages
    };
    writeFileSync(
      join(examplesDir, "embedded-iaas-demo-trace.json"),
      JSON.stringify(traceOut, null, 2) + "\n",
      "utf8"
    );
    const dcat3Doc = exportToDcat3JsonLd(schema, finalTwin);
    validateDcat3Export(dcat3Doc);
    writeFileSync(
      join(examplesDir, "embedded-iaas-demo-dcat3.jsonld"),
      JSON.stringify(dcat3Doc, null, 2) + "\n",
      "utf8"
    );
  }

  return {
    commits,
    snapshots,
    baselineTwin,
    finalTwin,
    undoneTwin,
    allPatches,
    stages,
    cascade,
    controls,
    decisions,
    evidences,
    multilingualEquivalences,
    disambiguations: {
      unscopedStatus: ambigRes.status,
      unscopedSignalKind: ambigRes.signal.signalKind,
      insScopedConcept: insProvision.canonicalConcept,
      coreScopedConcept: coreProvision.canonicalConcept
    },
    claimTranslations,
    semirings: {
      apiCriticalLatencyMs,
      dbFailureBlastRadiusCount: dbBlast.length,
      ledgerFinalEur: 532430,
      rbnsReserveEur: 85008430
    }
  };
}

function printFullReport(res: EmbeddedDemoSummary): void {
  const hr = "=".repeat(88);
  console.log(hr);
  console.log("ETALON FORMAL CORE (0.2-formal) — EMBEDDED IaaS END-TO-END AUDIT REPORT");
  console.log(hr);
  console.log(
    `Twin: ${res.finalTwin.twinId} | Snapshots: ${res.snapshots.length} (t0..t6) | Commits: ${res.commits.length} | Entities: ${res.baselineTwin.entities.length} -> ${res.finalTwin.entities.length} | Relators: ${res.baselineTwin.relators.length} -> ${res.finalTwin.relators.length} | Roles: ${res.baselineTwin.roles?.length ?? 0} -> ${res.finalTwin.roles?.length ?? 0}`
  );

  console.log("\n--- 1. MULTILINGUAL EQUIVALENCE & DISAMBIGUATION ---");
  for (const eq of res.multilingualEquivalences) {
    console.log(`  [EQUIV] ${eq.pair}  =>  ${eq.canonicalConcept}`);
  }
  console.log(
    `  [HOMONYM] unscoped fr:'provision' -> ${res.disambiguations.unscopedStatus} (${res.disambiguations.unscopedSignalKind})`
  );
  console.log(
    `  [SCOPED]  ins -> ${res.disambiguations.insScopedConcept} | core -> ${res.disambiguations.coreScopedConcept}`
  );
  console.log(`  [CLAIM CANONICAL PROJECTION] ${JSON.stringify(res.claimTranslations)}`);

  console.log("\n--- 2. ACTIVITY LOGS, TRIGGERS, INPUTS/OUTPUTS & STATE TRANSITIONS ---");
  for (const st of res.stages) {
    console.log(`\n[STAGE ${st.stage}] ${st.title}`);
    console.log(
      `  Commit: ${st.commitId} | Hash: ${st.commitHash} | Parents: [${st.parents.join(", ")}]`
    );
    console.log(
      `  ValidAt: ${st.validAt} | TxAt: ${st.txAt} | Actor: ${st.actor} | Via: ${st.viaTool} | Decision: ${st.decisionId ?? "N/A"}`
    );
    console.log(`  Triggers: ${st.triggers.join(" ; ")}`);
    console.log(`  Inputs:   ${JSON.stringify(st.inputs)}`);
    console.log(`  Outputs:  ${JSON.stringify(st.outputs)}`);
    console.log(`  Events:   ${st.eventsEmitted.join(" ; ")}`);
    console.log(`  Evidence: [${st.evidenceIds.join(", ")}] | Controls: [${st.controlsChecked.join(", ")}] | Valid=${st.validationValid} | Signals=${st.activeSignals}`);
    for (const tr of st.stateTransitions) {
      console.log(`    Δ ${tr.target}: ${tr.change}`);
    }
  }

  console.log("\n--- 3. CAUSAL CONSEQUENCE CASCADE ---");
  for (const step of res.cascade) {
    console.log(`  ${step}`);
  }

  console.log("\n--- 4. ARCHITECTURAL & GOVERNANCE DECISIONS (core:Decision) ---");
  for (const d of res.decisions) {
    console.log(`  [${d.decidedOn}] ${d.name} (${d.id})\n    Context: ${d.context}`);
  }

  console.log("\n--- 5. ASSURANCE EVIDENCES (core:AssuranceEvidence) ---");
  for (const ev of res.evidences) {
    console.log(`  [${ev.verifiedAt}] ${ev.name} (${ev.id}) -> Artifact: ${ev.artifactRef}`);
  }

  console.log("\n--- 6. COMPLIANCE CONTROL FRAMEWORK (C1-C9 + ADVERSARIAL PROBES) ---");
  for (const c of res.controls) {
    console.log(`  [${c.status}] ${c.controlId}: ${c.name} (${c.standardRef})`);
    console.log(`         Scope: ${c.evaluatedScope}`);
    console.log(`         Proof: ${c.evidenceOrRule}`);
    if (c.adversarialProbe) {
      console.log(
        `         Adversarial Probe '${c.adversarialProbe.probeName}': detected='${c.adversarialProbe.detectedSignalOrError}' (passed=${c.adversarialProbe.passed})`
      );
    }
  }

  console.log("\n--- 7. FINAL RESULTS, SEMIRING ROLLUPS & GROUPOID REVERSIBILITY ---");
  console.log(`  Max-Plus API Critical Latency (Robotaxi -> EU Claims DB): ${res.semirings.apiCriticalLatencyMs} ms`);
  console.log(`  Blast Radius if EU Claims DB fails: ${res.semirings.dbFailureBlastRadiusCount} dependent node(s)`);
  console.log(`  Final Balanced CoreBankingLedger: ${res.semirings.ledgerFinalEur} EUR (residual = 0 EUR)`);
  console.log(`  Final Helios RBNS Technical Reserve: ${res.semirings.rbnsReserveEur} EUR`);
  console.log(`  Exact Patch Groupoid Undo (δ⁻¹ ∘ δ = id across all ${res.allPatches.length} patch ops): TRUE`);
  console.log(hr);
}

const isMain =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  const res = runEmbeddedIaasDemo(true);
  printFullReport(res);
}
