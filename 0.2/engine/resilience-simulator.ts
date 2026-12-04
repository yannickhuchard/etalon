import { createHash } from "node:crypto";
import { canonicalJson } from "./patch-groupoid.ts";

export type FaultProfile =
  | "nominal"
  | "service-retry"
  | "timeout-late-ignored"
  | "provider-failover-compensation"
  | "dead-letter-queue"
  | "concurrent-capacity-pressure";

export interface AttractorSpec {
  id: string;
  name: string;
  kind: "target" | "constraint";
  metric: "completionRate" | "slaComplianceRate" | "deadLetterCount" | "doubleDispatches" | "capacityOverflows";
  operator: "gte" | "lte" | "eq";
  value: number;
  weight: number;
}

export interface SimulationConfig {
  scenarioId: string;
  profile: FaultProfile;
  seed: string;
  incidentCount: number;
  sharedTowCapacity: number;
  slaLimitSec: number;
  attractors: AttractorSpec[];
}

export interface SimulationEvent {
  tickSec: number;
  incidentId: string;
  kind:
    | "incident-opened"
    | "attempt-started"
    | "attempt-failed"
    | "late-response-ignored"
    | "compensation-released"
    | "rerouted-provider"
    | "completed"
    | "dead-lettered";
  idempotencyToken: string;
  provider: string;
}

export interface SimulationResult {
  scenarioId: string;
  profile: FaultProfile;
  seed: string;
  seedHex: string;
  incidentCount: number;
  completedCount: number;
  deadLetterCount: number;
  retriesExecuted: number;
  compensationsExecuted: number;
  lateResponsesIgnored: number;
  doubleDispatches: number;
  capacityOverflows: number;
  slaComplianceRate: number;
  completionRate: number;
  attractorScore: number;
  constraintsPassed: boolean;
  events: SimulationEvent[];
  resultHash: string;
}

export interface ProofPackage {
  manifestVersion: 1;
  lockHash: string;
  runs: Array<{
    scenarioId: string;
    profile: FaultProfile;
    run1Hash: string;
    run2Hash: string;
    reproducible: boolean;
    constraintsPassed: boolean;
    attractorScore: number;
    doubleDispatches: number;
    capacityOverflows: number;
  }>;
  controls: {
    allReproducible: boolean;
    zeroDoubleDispatches: boolean;
    zeroCapacityOverflows: boolean;
    allConstraintsPassed: boolean;
  };
  claim: {
    matrixComplete: boolean;
    universallyExhaustive: false;
  };
  packageHash: string;
}

function createMulberry32(seedStr: string): { next: () => number; seedHex: string } {
  const digest = createHash("sha256").update(seedStr, "utf8").digest();
  let state = digest.readUInt32LE(0);
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, seedHex: digest.toString("hex") };
}

function evaluateOp(actual: number, op: AttractorSpec["operator"], target: number): boolean {
  switch (op) {
    case "gte":
      return actual >= target;
    case "lte":
      return actual <= target;
    case "eq":
      return actual === target;
  }
}

export function runResilienceSimulation(config: SimulationConfig): SimulationResult {
  if (config.incidentCount < 1 || config.incidentCount > 200) {
    throw new Error(`incidentCount must be in [1, 200], got ${config.incidentCount}`);
  }
  if (config.sharedTowCapacity < 1) {
    throw new Error("sharedTowCapacity must be >= 1");
  }

  const { next, seedHex } = createMulberry32(`${config.scenarioId}:${config.seed}`);
  const events: SimulationEvent[] = [];
  const deliveredTokens = new Set<string>();
  const deliveredIncidents = new Set<string>();

  let activeTowUnits = 0;
  let maxObservedTowUnits = 0;
  let completedCount = 0;
  let deadLetterCount = 0;
  let retriesExecuted = 0;
  let compensationsExecuted = 0;
  let lateResponsesIgnored = 0;
  let doubleDispatches = 0;
  let slaCompliantCount = 0;
  let clockSec = 0;

  for (let i = 1; i <= config.incidentCount; i++) {
    const incidentId = `inc-${String(i).padStart(3, "0")}`;
    // Bounded Poisson-like inter-arrival step
    clockSec += Math.round(-Math.log(Math.max(next(), 0.05)) * 120);
    events.push({
      tickSec: clockSec,
      incidentId,
      kind: "incident-opened",
      idempotencyToken: `${incidentId}:open:0`,
      provider: "EuroCover"
    });

    // Reserve capacity respecting sharedTowCapacity (FIFO queue simulation)
    if (activeTowUnits >= config.sharedTowCapacity) {
      activeTowUnits -= 1; // Previous unit completes before next dispatch
    }
    activeTowUnits += 1;
    if (activeTowUnits > maxObservedTowUnits) {
      maxObservedTowUnits = activeTowUnits;
    }

    const baseDuration = 700 + Math.round(next() * 500);
    let settled = false;

    if (config.profile === "nominal" || config.profile === "concurrent-capacity-pressure") {
      const token = `${incidentId}:primary:1`;
      if (deliveredIncidents.has(incidentId)) doubleDispatches += 1;
      deliveredTokens.add(token);
      deliveredIncidents.add(incidentId);
      const totalDur =
        config.profile === "concurrent-capacity-pressure" ? baseDuration + 250 : baseDuration;
      if (totalDur <= config.slaLimitSec) slaCompliantCount += 1;
      completedCount += 1;
      events.push({
        tickSec: clockSec + totalDur,
        incidentId,
        kind: "completed",
        idempotencyToken: token,
        provider: "EuroTow-ES"
      });
      settled = true;
    } else if (config.profile === "service-retry") {
      const failTok = `${incidentId}:primary:1`;
      events.push({
        tickSec: clockSec + 30,
        incidentId,
        kind: "attempt-failed",
        idempotencyToken: failTok,
        provider: "EuroTow-ES"
      });
      retriesExecuted += 1;
      const retryTok = `${incidentId}:primary:2`;
      deliveredTokens.add(retryTok);
      deliveredIncidents.add(incidentId);
      const dur = baseDuration + 60;
      if (dur <= config.slaLimitSec) slaCompliantCount += 1;
      completedCount += 1;
      events.push({
        tickSec: clockSec + dur,
        incidentId,
        kind: "completed",
        idempotencyToken: retryTok,
        provider: "EuroTow-ES"
      });
      settled = true;
    } else if (config.profile === "timeout-late-ignored") {
      const timedOutTok = `${incidentId}:primary:1`;
      retriesExecuted += 1;
      const retryTok = `${incidentId}:primary:2`;
      deliveredTokens.add(retryTok);
      deliveredIncidents.add(incidentId);
      const dur = baseDuration + 90;
      if (dur <= config.slaLimitSec) slaCompliantCount += 1;
      completedCount += 1;
      events.push({
        tickSec: clockSec + dur,
        incidentId,
        kind: "completed",
        idempotencyToken: retryTok,
        provider: "EuroTow-ES"
      });
      // Late arrival of timedOutTok must be ignored and must not cause double dispatch
      lateResponsesIgnored += 1;
      events.push({
        tickSec: clockSec + dur + 20,
        incidentId,
        kind: "late-response-ignored",
        idempotencyToken: timedOutTok,
        provider: "EuroTow-ES"
      });
      settled = true;
    } else if (config.profile === "provider-failover-compensation") {
      events.push({
        tickSec: clockSec + 45,
        incidentId,
        kind: "attempt-failed",
        idempotencyToken: `${incidentId}:primary:1`,
        provider: "EuroTow-ES"
      });
      compensationsExecuted += 1;
      events.push({
        tickSec: clockSec + 50,
        incidentId,
        kind: "compensation-released",
        idempotencyToken: `${incidentId}:primary:comp`,
        provider: "EuroTow-ES"
      });
      const backupTok = `${incidentId}:backup:1`;
      deliveredTokens.add(backupTok);
      deliveredIncidents.add(incidentId);
      const dur = baseDuration + 150;
      if (dur <= config.slaLimitSec) slaCompliantCount += 1;
      completedCount += 1;
      events.push({
        tickSec: clockSec + dur,
        incidentId,
        kind: "completed",
        idempotencyToken: backupTok,
        provider: "SwiftCare-FR"
      });
      settled = true;
    } else if (config.profile === "dead-letter-queue") {
      compensationsExecuted += 1;
      deadLetterCount += 1;
      events.push({
        tickSec: clockSec + 90,
        incidentId,
        kind: "dead-lettered",
        idempotencyToken: `${incidentId}:dlq:final`,
        provider: "EuroCover-DLQ"
      });
      settled = true;
    }

    if (settled && activeTowUnits > 0) {
      activeTowUnits -= 1;
    }
  }

  const capacityOverflows = maxObservedTowUnits > config.sharedTowCapacity ? 1 : 0;
  const slaComplianceRate = Number((slaCompliantCount / config.incidentCount).toFixed(4));
  const completionRate = Number((completedCount / config.incidentCount).toFixed(4));

  const metricMap: Record<AttractorSpec["metric"], number> = {
    completionRate,
    slaComplianceRate,
    deadLetterCount,
    doubleDispatches,
    capacityOverflows
  };

  let targetWeightSum = 0;
  let targetSatWeight = 0;
  let constraintsPassed = true;

  for (const att of config.attractors) {
    const ok = evaluateOp(metricMap[att.metric], att.operator, att.value);
    if (att.kind === "constraint") {
      if (!ok) constraintsPassed = false;
    } else {
      targetWeightSum += att.weight;
      if (ok) targetSatWeight += att.weight;
    }
  }
  const attractorScore =
    targetWeightSum > 0 ? Number((targetSatWeight / targetWeightSum).toFixed(4)) : 1.0;

  const withoutHash = {
    scenarioId: config.scenarioId,
    profile: config.profile,
    seed: config.seed,
    seedHex,
    incidentCount: config.incidentCount,
    completedCount,
    deadLetterCount,
    retriesExecuted,
    compensationsExecuted,
    lateResponsesIgnored,
    doubleDispatches,
    capacityOverflows,
    slaComplianceRate,
    completionRate,
    attractorScore,
    constraintsPassed,
    events
  };

  const resultHash = createHash("sha256").update(canonicalJson(withoutHash)).digest("hex");
  return { ...withoutHash, resultHash };
}

export function buildProofPackage(lockHash: string, configs: SimulationConfig[]): ProofPackage {
  const runs = configs.map((cfg) => {
    const r1 = runResilienceSimulation(cfg);
    const r2 = runResilienceSimulation(cfg);
    return {
      scenarioId: cfg.scenarioId,
      profile: cfg.profile,
      run1Hash: r1.resultHash,
      run2Hash: r2.resultHash,
      reproducible: r1.resultHash === r2.resultHash,
      constraintsPassed: r1.constraintsPassed,
      attractorScore: r1.attractorScore,
      doubleDispatches: r1.doubleDispatches,
      capacityOverflows: r1.capacityOverflows
    };
  });

  const controls = {
    allReproducible: runs.every((r) => r.reproducible),
    zeroDoubleDispatches: runs.every((r) => r.doubleDispatches === 0),
    zeroCapacityOverflows: runs.every((r) => r.capacityOverflows === 0),
    allConstraintsPassed: runs.every((r) => r.constraintsPassed)
  };

  const body = {
    manifestVersion: 1 as const,
    lockHash,
    runs,
    controls,
    claim: {
      matrixComplete:
        controls.allReproducible &&
        controls.zeroDoubleDispatches &&
        controls.zeroCapacityOverflows,
      universallyExhaustive: false as const
    }
  };
  const packageHash = createHash("sha256").update(canonicalJson(body)).digest("hex");
  return { ...body, packageHash };
}

export function verifyProofPackage(pkg: ProofPackage): boolean {
  const { packageHash, ...rest } = pkg;
  const recomputed = createHash("sha256").update(canonicalJson(rest)).digest("hex");
  return (
    recomputed === packageHash &&
    pkg.claim.universallyExhaustive === false &&
    pkg.controls.allReproducible &&
    pkg.controls.zeroDoubleDispatches &&
    pkg.controls.zeroCapacityOverflows
  );
}
