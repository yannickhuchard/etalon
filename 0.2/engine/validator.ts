import { getAllProperties, isRelatorKind, isSubkind } from "./schema-pushout.ts";
import {
  CANONICAL_ID_REGEX,
  type ComposedSchema,
  type Diagnostic,
  type DimensionalQuantity,
  type EntityInstance,
  type RelatorInstance,
  type SignalRecord,
  type TwinState,
  type ValidationReport,
  type WaiverRecord
} from "./types.ts";

function isQuantity(v: unknown): v is DimensionalQuantity {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as DimensionalQuantity).value === "number" &&
    typeof (v as DimensionalQuantity).unit === "string"
  );
}

function asIsoMs(ts: string): number {
  const n = Date.parse(ts);
  return Number.isNaN(n) ? 0 : n;
}

function hasCycle(adj: Map<string, string[]>): string[] | null {
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];

  const dfs = (node: string): string[] | null => {
    state.set(node, 1);
    stack.push(node);
    for (const nxt of adj.get(node) ?? []) {
      const s = state.get(nxt) ?? 0;
      if (s === 1) {
        const idx = stack.indexOf(nxt);
        return [...stack.slice(idx), nxt];
      }
      if (s === 0) {
        const res = dfs(nxt);
        if (res) return res;
      }
    }
    stack.pop();
    state.set(node, 2);
    return null;
  };

  for (const node of adj.keys()) {
    if ((state.get(node) ?? 0) === 0) {
      const res = dfs(node);
      if (res) return res;
    }
  }
  return null;
}

function isWaived(
  waivers: WaiverRecord[],
  ruleId: string,
  targetIds: string[],
  asOfValidMs: number
): boolean {
  return waivers.some(
    (w) =>
      w.ruleId === ruleId &&
      asIsoMs(w.until) >= asOfValidMs &&
      targetIds.some((id) => w.targetIds.includes(id))
  );
}

function sameBaseDimension(
  a: Record<string, number>,
  b: Record<string, number>
): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if ((a[k] ?? 0) !== (b[k] ?? 0)) return false;
  }
  return true;
}

export function validateTwin(schema: ComposedSchema, twin: TwinState): ValidationReport {
  const errors: Diagnostic[] = [];
  const signals: SignalRecord[] = [];
  const byId = new Map<string, { kind: string; isRelator: boolean }>();
  const entityMap = new Map<string, EntityInstance>();
  const relatorMap = new Map<string, RelatorInstance>();
  const waivers = twin.waivers ?? [];
  const asOfValidMs = asIsoMs(twin.asOfValid);

  const emitError = (code: string, message: string, subjectIds: string[]) => {
    errors.push({ code, severity: "error", message, subjectIds });
  };

  const emitSignal = (
    ruleId: string,
    signalKind: SignalRecord["signalKind"],
    signalSeverity: SignalRecord["signalSeverity"],
    message: string,
    drawnFrom: string[]
  ) => {
    if (isWaived(waivers, ruleId, drawnFrom, asOfValidMs)) {
      return;
    }
    signals.push({
      id: `sig:${ruleId}:${drawnFrom[0] ?? "twin"}`,
      signalKind,
      signalSeverity,
      ruleId,
      message,
      drawnFrom
    });
  };

  // 1. Verify entities & Theorem 3.1 intra-slice injectivity + closed-world properties
  for (const ent of twin.entities) {
    if (!CANONICAL_ID_REGEX.test(ent.id)) {
      emitError("E_ID_FORMAT", `Invalid canonical id '${ent.id}'`, [ent.id]);
    }
    if (byId.has(ent.id)) {
      emitError("E_ID_DUPLICATE", `Theorem 3.1 violation: duplicate canonical id '${ent.id}'`, [ent.id]);
    } else {
      byId.set(ent.id, { kind: ent.kind, isRelator: false });
      entityMap.set(ent.id, ent);
    }

    const kDef = schema.kinds.get(ent.kind);
    if (!kDef) {
      emitError("E_UNKNOWN_KIND", `Unknown entity kind '${ent.kind}'`, [ent.id]);
      continue;
    }
    if (kDef.abstract) {
      emitError("E_ABSTRACT_KIND", `Cannot instantiate abstract kind '${ent.kind}'`, [ent.id]);
    }
    if (isRelatorKind(schema, ent.kind)) {
      emitError("E_RELATOR_AS_ENTITY", `Relator kind '${ent.kind}' must live in twin.relators`, [ent.id]);
    }

    const allowedProps = getAllProperties(schema, ent.kind);
    for (const [pName, pVal] of Object.entries(ent.properties)) {
      const pDef = allowedProps.get(pName);
      if (!pDef) {
        emitError(
          "E_CLOSED_WORLD",
          `Axiom I3 violation: undeclared property '${pName}' on kind '${ent.kind}'`,
          [ent.id]
        );
        continue;
      }
      if (pDef.type === "quantity") {
        if (!isQuantity(pVal)) {
          emitError("E_QTY_TYPE", `Property '${pName}' must be a DimensionalQuantity`, [ent.id]);
        } else {
          const uDef = schema.units.get(pVal.unit);
          if (!uDef) {
            emitError("E_UNKNOWN_UNIT", `Unknown dimensional unit '${pVal.unit}' on '${pName}'`, [ent.id]);
          } else if (pDef.dimension && pDef.dimension !== "any") {
            const normUnit: Record<string, number> =
              pDef.dimension === "1"
                ? {}
                : pDef.dimension === "W"
                  ? { kg: 1, m: 2, s: -3 }
                  : pDef.dimension === "V"
                    ? { kg: 1, m: 2, s: -3, A: -1 }
                    : pDef.dimension === "Hz"
                      ? { s: -1 }
                      : pDef.dimension === "m/s"
                        ? { m: 1, s: -1 }
                        : { [pDef.dimension]: 1 };
            if (!sameBaseDimension(uDef.base, normUnit)) {
              emitError(
                "E_DIMENSION_MISMATCH",
                `Dimension mismatch on '${pName}': expected ${pDef.dimension}, got unit ${pVal.unit}`,
                [ent.id]
              );
            }
          }
        }
      }
    }
    for (const [pName, pDef] of allowedProps.entries()) {
      if (pDef.required && ent.properties[pName] === undefined) {
        emitError("E_MISSING_REQUIRED", `Missing required property '${pName}' on '${ent.kind}'`, [ent.id]);
      }
    }

    // Traits compatibility check
    for (const tr of ent.traits ?? []) {
      const rDef = schema.roles.get(tr);
      if (!rDef) {
        emitError("E_UNKNOWN_ROLE", `Unknown trait/role '${tr}'`, [ent.id]);
      } else if (!rDef.allowedKinds.some((ak) => isSubkind(schema, ent.kind, ak))) {
        emitError("E_DISALLOWED_TRAIT", `Kind '${ent.kind}' cannot bear trait '${tr}'`, [ent.id]);
      }
    }
  }

  // 2. Verify relators
  for (const rel of twin.relators) {
    if (!CANONICAL_ID_REGEX.test(rel.id)) {
      emitError("E_ID_FORMAT", `Invalid canonical relator id '${rel.id}'`, [rel.id]);
    }
    if (byId.has(rel.id)) {
      emitError("E_ID_DUPLICATE", `Theorem 3.1 violation: duplicate canonical id '${rel.id}'`, [rel.id]);
    } else {
      byId.set(rel.id, { kind: rel.kind, isRelator: true });
      relatorMap.set(rel.id, rel);
    }

    const kDef = schema.kinds.get(rel.kind);
    if (!kDef) {
      emitError("E_UNKNOWN_KIND", `Unknown relator kind '${rel.kind}'`, [rel.id]);
      continue;
    }
    if (kDef.abstract || !isRelatorKind(schema, rel.kind)) {
      emitError("E_NOT_RELATOR", `Kind '${rel.kind}' is not a concrete Relator`, [rel.id]);
    }

    const participantRefs: string[] = [];
    for (const val of Object.values(rel.participants)) {
      if (Array.isArray(val)) participantRefs.push(...val);
      else participantRefs.push(val);
    }
    if (participantRefs.length < 2) {
      emitError("E_RELATOR_ARITY", `Relator '${rel.id}' must bind at least 2 participants`, [rel.id]);
    }
    for (const target of participantRefs) {
      if (!byId.has(target)) {
        emitError("E_DANGLING_REF", `Relator '${rel.id}' references missing id '${target}'`, [rel.id, target]);
      }
    }
  }

  // 3. Verify entity ref properties resolve and match kind signatures
  for (const ent of twin.entities) {
    const allowedProps = getAllProperties(schema, ent.kind);
    for (const [pName, pVal] of Object.entries(ent.properties)) {
      const pDef = allowedProps.get(pName);
      if (!pDef?.ref || pVal === undefined) continue;
      const refs = Array.isArray(pVal) ? pVal : [pVal];
      for (const r of refs) {
        if (typeof r !== "string" || !byId.has(r)) {
          emitError("E_DANGLING_REF", `Property '${pName}' on '${ent.id}' references unknown id '${String(r)}'`, [
            ent.id
          ]);
          continue;
        }
        const targetInfo = byId.get(r)!;
        if (!isSubkind(schema, targetInfo.kind, pDef.ref)) {
          emitError(
            "E_REF_TYPE",
            `Property '${pName}' on '${ent.id}' expects '${pDef.ref}', got '${targetInfo.kind}'`,
            [ent.id, r]
          );
        }
      }
    }
  }

  // 4. Verify OntoClean Roles & Relator Grounding
  for (const roleAssn of twin.roles ?? []) {
    const ent = entityMap.get(roleAssn.entityId);
    const rDef = schema.roles.get(roleAssn.role);
    const rel = relatorMap.get(roleAssn.groundedBy);
    if (!ent) {
      emitError("E_ROLE_ENTITY", `Role '${roleAssn.role}' assigned to unknown entity '${roleAssn.entityId}'`, [
        roleAssn.entityId
      ]);
      continue;
    }
    if (!rDef) {
      emitError("E_UNKNOWN_ROLE", `Unknown role '${roleAssn.role}'`, [ent.id]);
      continue;
    }
    if (!rDef.allowedKinds.some((ak) => isSubkind(schema, ent.kind, ak))) {
      emitError(
        "E_DISALLOWED_ROLE",
        `Kind '${ent.kind}' is not allowed to play role '${roleAssn.role}'`,
        [ent.id]
      );
    }
    if (rDef.category === "role") {
      if (!rel || !rDef.groundedByRelators.includes(rel.kind)) {
        emitError(
          "E_UNGROUNDED_ROLE",
          `Role '${roleAssn.role}' on '${ent.id}' must be grounded by one of [${rDef.groundedByRelators.join(", ")}]`,
          [ent.id, roleAssn.groundedBy]
        );
      } else {
        const allParticipants = Object.values(rel.participants).flat();
        if (!allParticipants.includes(ent.id)) {
          emitError(
            "E_ROLE_PARTICIPANT",
            `Grounding relator '${rel.id}' does not list '${ent.id}' as a participant`,
            [ent.id, rel.id]
          );
        }
      }
    }
  }

  // 5. Acyclicity checks (partOf, DeploymentBinding, Delegation, Decision.supersedes)
  const partOfAdj = new Map<string, string[]>();
  const supersedesAdj = new Map<string, string[]>();
  for (const ent of twin.entities) {
    if (typeof ent.properties.partOf === "string") {
      partOfAdj.set(ent.id, [ent.properties.partOf]);
    }
    if (typeof ent.properties.supersedes === "string") {
      supersedesAdj.set(ent.id, [ent.properties.supersedes]);
    }
  }
  const partCycle = hasCycle(partOfAdj);
  if (partCycle) {
    emitError("E_CYCLE_PARTOF", `Cycle detected in partOf: ${partCycle.join(" -> ")}`, partCycle);
  }
  const supCycle = hasCycle(supersedesAdj);
  if (supCycle) {
    emitError("E_CYCLE_SUPERSEDES", `Cycle detected in Decision.supersedes: ${supCycle.join(" -> ")}`, supCycle);
  }

  const deployAdj = new Map<string, string[]>();
  const delegAdj = new Map<string, string[]>();
  for (const rel of twin.relators) {
    if (rel.kind === "core:DeploymentBinding") {
      const w = rel.participants.workload;
      const h = rel.participants.host;
      if (typeof w === "string" && typeof h === "string") {
        deployAdj.set(w, [...(deployAdj.get(w) ?? []), h]);
      }
    }
    if (rel.kind === "core:Delegation") {
      const p = rel.participants.principal;
      const d = rel.participants.delegate;
      if (typeof p === "string" && typeof d === "string") {
        delegAdj.set(d, [...(delegAdj.get(d) ?? []), p]);
      }
    }
  }
  const deployCycle = hasCycle(deployAdj);
  if (deployCycle) {
    emitError("E_CYCLE_RUNSON", `Cycle detected in DeploymentBinding: ${deployCycle.join(" -> ")}`, deployCycle);
  }
  const delegCycle = hasCycle(delegAdj);
  if (delegCycle) {
    emitError("E_CYCLE_DELEGATION", `Cycle detected in Delegation chain: ${delegCycle.join(" -> ")}`, delegCycle);
  }

  // 6. Theorem 4.1 — AI Accountable Agency
  for (const ent of twin.entities) {
    if (ent.kind !== "core:AiAgent") continue;
    const autonomy = ent.properties.autonomy;
    if (autonomy !== "informational") {
      // Walk delegation ancestors to a NaturalAgent or LegalEntity
      let reachedPrincipal = false;
      const queue = [ent.id];
      const visited = new Set<string>();
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (visited.has(cur)) continue;
        visited.add(cur);
        const curEnt = entityMap.get(cur);
        if (curEnt && (curEnt.kind === "core:NaturalAgent" || curEnt.kind === "core:LegalEntity")) {
          reachedPrincipal = true;
          break;
        }
        for (const parent of delegAdj.get(cur) ?? []) {
          queue.push(parent);
        }
      }
      if (!reachedPrincipal) {
        emitSignal(
          "ai-accountable-agency",
          "rule-violation",
          "critical",
          `AiAgent '${ent.id}' with autonomy '${String(autonomy)}' lacks an accountable Delegation chain to a NaturalAgent or LegalEntity.`,
          [ent.id]
        );
      }
      if (autonomy === "acts-alone") {
        const protectedByGuard = twin.relators.some(
          (r) => r.kind === "core:ProtectionBinding" && r.participants.protectedTarget === ent.id
        );
        if (!protectedByGuard) {
          emitSignal(
            "ai-accountable-agency",
            "rule-violation",
            "critical",
            `AiAgent '${ent.id}' operates as acts-alone without an active ProtectionBinding guardrail.`,
            [ent.id]
          );
        }
      }
    }
  }

  // 7. Theorem 4.2 — Sovereign Data Residency
  for (const rel of twin.relators) {
    if (rel.kind !== "core:DataFlowBinding") continue;
    const targetId = rel.participants.flowTarget;
    const carried = rel.participants.carriedInfo;
    if (typeof targetId !== "string") continue;
    const infoIds = Array.isArray(carried) ? carried : typeof carried === "string" ? [carried] : [];
    const hostJurisdiction = resolveHostJurisdiction(targetId, entityMap, twin.relators);
    for (const infoId of infoIds) {
      const infoEnt = entityMap.get(infoId);
      if (!infoEnt || infoEnt.properties.infoPersonalData !== true) continue;
      const allowed = Array.isArray(infoEnt.properties.allowedJurisdictions)
        ? (infoEnt.properties.allowedJurisdictions as string[])
        : [];
      if (allowed.length > 0 && (!hostJurisdiction || !allowed.includes(hostJurisdiction))) {
        emitSignal(
          "sovereign-data-residency",
          "rule-violation",
          "critical",
          `Personal data '${infoId}' flows to '${targetId}' in unauthorized jurisdiction '${hostJurisdiction ?? "unknown"}'.`,
          [rel.id, infoId, targetId]
        );
      }
    }
  }

  // 8. TSA Expiry Enforcement (§8.1(3))
  for (const rel of twin.relators) {
    if (rel.kind !== "core:TransitionServiceAgreement") continue;
    const until = typeof rel.properties.until === "string" ? rel.properties.until : "";
    if (until && asIsoMs(until) < asOfValidMs && rel.properties.relatorStatus !== "expired") {
      emitSignal(
        "tsa-expiry",
        "tsa-expiry",
        "critical",
        `TransitionServiceAgreement '${rel.id}' expired at ${until} while still active at ${twin.asOfValid}.`,
        [rel.id]
      );
    }
  }

  // 9. Domain Conservation & Safety Invariants
  for (const ent of twin.entities) {
    // Banking double-entry ledger conservation
    if (ent.kind === "bnk:CoreBankingLedger") {
      const deb = ent.properties.debitsTotal;
      const cred = ent.properties.creditsTotal;
      if (isQuantity(deb) && isQuantity(cred) && Math.abs(deb.value - cred.value) > 1e-6) {
        emitSignal(
          "double-entry-ledger-conservation",
          "conservation-breach",
          "critical",
          `CoreBankingLedger '${ent.id}' unbalanced: debits ${deb.value} ${deb.unit} != credits ${cred.value} ${cred.unit}.`,
          [ent.id]
        );
      }
    }

    // Power Kirchhoff nodal balance
    if (ent.kind === "pwr:Substation") {
      const gen = ent.properties.busGenPower;
      const load = ent.properties.busLoadPower;
      const loss = ent.properties.busLossPower;
      if (isQuantity(gen) && isQuantity(load) && isQuantity(loss)) {
        const toW = (q: DimensionalQuantity) => q.value * (schema.units.get(q.unit)?.factor ?? 1);
        const residualW = toW(gen) - toW(load) - toW(loss);
        if (Math.abs(residualW) > 1.0) {
          emitSignal(
            "kirchhoff-nodal-balance",
            "conservation-breach",
            "critical",
            `Substation '${ent.id}' violates Kirchhoff balance (residual ${residualW.toFixed(2)} W).`,
            [ent.id]
          );
        }
      }
    }

    // Automotive ODD-to-MRC safety invariant
    if (ent.kind === "aut:AutonomousVehicle" && ent.properties.drivingMode === "Automated") {
      const oddId = ent.properties.oddRef;
      const oddEnt = typeof oddId === "string" ? entityMap.get(oddId) : undefined;
      if (oddEnt) {
        const locErr = ent.properties.localizationErrorM;
        const maxLocErr = oddEnt.properties.maxLocalizationErrorM;
        const rain = ent.properties.currentRainMmH;
        const maxRain = oddEnt.properties.maxRainMmH;
        const speed = ent.properties.currentSpeedMs;
        const maxSpeed = oddEnt.properties.maxSpeedMs;

        let outOfOdd = false;
        if (isQuantity(locErr) && isQuantity(maxLocErr) && locErr.value > maxLocErr.value) outOfOdd = true;
        if (isQuantity(rain) && isQuantity(maxRain) && rain.value > maxRain.value) outOfOdd = true;
        if (isQuantity(speed) && isQuantity(maxSpeed) && speed.value > maxSpeed.value) outOfOdd = true;

        const phase = ent.properties.vehiclePhase;
        if (outOfOdd && phase !== "TransitionToMRC" && phase !== "MinimalRiskCondition") {
          emitSignal(
            "odd-to-mrc-safety-invariant",
            "envelope-breach",
            "critical",
            `AutonomousVehicle '${ent.id}' exited ODD '${oddEnt.id}' while remaining in phase '${String(phase)}' instead of TransitionToMRC/MinimalRiskCondition.`,
            [ent.id, oddEnt.id]
          );
        }
      }
    }
  }

  // Space RF link margin check against FlightAndLinkEnvelope
  const flightEnvelopes = twin.entities.filter((e) => e.kind === "spc:FlightAndLinkEnvelope");
  for (const rel of twin.relators) {
    if (rel.kind !== "spc:RfLinkBinding") continue;
    const margin = rel.properties.linkMarginDb;
    if (!isQuantity(margin)) continue;
    for (const env of flightEnvelopes) {
      const minMargin = env.properties.minLinkMarginDb;
      if (isQuantity(minMargin) && margin.value < minMargin.value) {
        emitSignal(
          "rf-link-margin-threshold",
          "envelope-breach",
          "critical",
          `RfLinkBinding '${rel.id}' margin ${margin.value} dB below threshold ${minMargin.value} dB.`,
          [rel.id, env.id]
        );
      }
    }
  }

  // Insurance 8-Entity Claims Kernel invariants (SEDA Claims Pilot alignment)
  const allocByDecision = new Map<string, number>();
  for (const ent of twin.entities) {
    if (ent.kind !== "ins:InsuranceSettlementAllocation") continue;
    const decId = String(ent.properties.claimDecisionRef ?? "");
    const amt = typeof ent.properties.allocatedMinorUnits === "number" ? ent.properties.allocatedMinorUnits : 0;
    if (amt < 0) {
      emitSignal(
        "claim-allocation-overflow",
        "conservation-breach",
        "critical",
        `InsuranceSettlementAllocation '${ent.id}' has negative minor units (${amt}).`,
        [ent.id]
      );
    }
    allocByDecision.set(decId, (allocByDecision.get(decId) ?? 0) + amt);
  }

  const paidByAlloc = new Map<string, number>();
  for (const ent of twin.entities) {
    if (ent.kind !== "ins:InsuranceClaimPayment") continue;
    const allocId = String(ent.properties.allocationRef ?? "");
    const amt = typeof ent.properties.paidMinorUnits === "number" ? ent.properties.paidMinorUnits : 0;
    if (amt < 0) {
      emitSignal(
        "claim-payment-overflow",
        "conservation-breach",
        "critical",
        `InsuranceClaimPayment '${ent.id}' has negative minor units (${amt}).`,
        [ent.id]
      );
    }
    paidByAlloc.set(allocId, (paidByAlloc.get(allocId) ?? 0) + amt);
  }

  for (const ent of twin.entities) {
    if (ent.kind === "ins:InsuranceClaimDecision") {
      const outcome = ent.properties.decisionOutcome;
      const approvedUnits =
        typeof ent.properties.approvedMinorUnits === "number" ? ent.properties.approvedMinorUnits : 0;
      const assessId = String(ent.properties.assessmentRef ?? "");
      const assess = entityMap.get(assessId);
      if (outcome === "approved") {
        const evidenceList = Array.isArray(assess?.properties.evidenceRefs)
          ? (assess?.properties.evidenceRefs as unknown[])
          : [];
        if (
          !assess ||
          assess.kind !== "ins:InsuranceCoverageAssessment" ||
          assess.properties.assessmentConclusion !== "covered" ||
          evidenceList.length === 0
        ) {
          emitSignal(
            "claim-coverage-consistency",
            "rule-violation",
            "critical",
            `Approved InsuranceClaimDecision '${ent.id}' requires a 'covered' InsuranceCoverageAssessment with verified evidenceRefs.`,
            [ent.id, assessId]
          );
        }
      } else if (outcome === "pending" && approvedUnits !== 0) {
        emitSignal(
          "claim-coverage-consistency",
          "rule-violation",
          "critical",
          `Pending InsuranceClaimDecision '${ent.id}' must have approvedMinorUnits === 0 (got ${approvedUnits}).`,
          [ent.id]
        );
      }

      const totalAlloc = allocByDecision.get(ent.id) ?? 0;
      if (totalAlloc > approvedUnits) {
        emitSignal(
          "claim-allocation-overflow",
          "conservation-breach",
          "critical",
          `Total allocations (${totalAlloc}) exceed InsuranceClaimDecision '${ent.id}' limit (${approvedUnits}).`,
          [ent.id]
        );
      }
    } else if (ent.kind === "ins:InsuranceSettlementAllocation") {
      const allocUnits =
        typeof ent.properties.allocatedMinorUnits === "number" ? ent.properties.allocatedMinorUnits : 0;
      const totalPaid = paidByAlloc.get(ent.id) ?? 0;
      if (totalPaid > allocUnits) {
        emitSignal(
          "claim-payment-overflow",
          "conservation-breach",
          "critical",
          `Total payments (${totalPaid}) exceed InsuranceSettlementAllocation '${ent.id}' (${allocUnits}).`,
          [ent.id]
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    signals
  };
}

function resolveHostJurisdiction(
  targetId: string,
  entityMap: Map<string, EntityInstance>,
  relators: RelatorInstance[]
): string | null {
  const visited = new Set<string>();
  const queue = [targetId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const ent = entityMap.get(cur);
    if (ent) {
      if (typeof ent.properties.spatialLocation === "string") {
        const loc = entityMap.get(ent.properties.spatialLocation);
        if (loc?.kind === "core:LegalJurisdiction") return loc.id;
      }
      if (typeof ent.properties.jurisdiction === "string") {
        return ent.properties.jurisdiction;
      }
      if (typeof ent.properties.hostRef === "string") {
        queue.push(ent.properties.hostRef);
      }
    }
    for (const rel of relators) {
      if (rel.kind === "core:DeploymentBinding" && rel.participants.workload === cur) {
        if (typeof rel.participants.host === "string") queue.push(rel.participants.host);
      }
    }
  }
  return null;
}

export function validateWorldlineRigidity(slices: TwinState[]): Diagnostic[] {
  const seenKind = new Map<string, { kind: string; world: string }>();
  const errors: Diagnostic[] = [];
  for (const slice of slices) {
    for (const ent of slice.entities) {
      const prev = seenKind.get(ent.id);
      if (prev && prev.kind !== ent.kind) {
        errors.push({
          code: "E_WORLDLINE_KIND_MUTATION",
          severity: "error",
          message: `Theorem 3.1(2) violation: entity '${ent.id}' changed rigid kind from '${prev.kind}' (${prev.world}) to '${ent.kind}' (${slice.world}).`,
          subjectIds: [ent.id]
        });
      } else if (!prev) {
        seenKind.set(ent.id, { kind: ent.kind, world: slice.world });
      }
    }
  }
  return errors;
}
