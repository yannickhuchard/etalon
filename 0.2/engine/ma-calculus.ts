import type {
  DimensionalQuantity,
  EntityInstance,
  EvolutionTrajectory,
  RelatorInstance,
  SignalRecord,
  TwinState
} from "./types.ts";

export interface MergerSpec {
  mergerEventId: string;
  successorEntity: EntityInstance;
  predecessorIds: [string, string];
  effectiveAt: string;
  recordedAt: string;
  deduplications: Array<{
    relatorId: string;
    canonicalId: string;
    duplicateId: string;
  }>;
  intercompanyEliminationEur: number;
}

export function executeMerger(
  twinA: TwinState,
  twinB: TwinState,
  spec: MergerSpec
): {
  mergedTwin: TwinState;
  coequalizerMap: Record<string, string>;
  signals: SignalRecord[];
} {
  const coequalizerMap: Record<string, string> = {};
  for (const d of spec.deduplications) {
    coequalizerMap[d.duplicateId] = d.canonicalId;
  }

  const rewriteId = (id: string): string => coequalizerMap[id] ?? id;

  const sumReserve = (t: TwinState): number => {
    let s = 0;
    for (const e of t.entities) {
      if (e.kind === "ins:ReserveBucket") {
        const q = e.properties.reserveBalance as DimensionalQuantity | undefined;
        if (q && typeof q.value === "number") s += q.value;
      }
    }
    return s;
  };

  const reserveBeforeA = sumReserve(twinA);
  const reserveBeforeB = sumReserve(twinB);

  const entityMap = new Map<string, EntityInstance>();
  for (const ent of [...twinA.entities, ...twinB.entities]) {
    const cid = rewriteId(ent.id);
    if (!entityMap.has(cid)) {
      const cloned = structuredClone(ent);
      cloned.id = cid;
      if (spec.predecessorIds.includes(cid)) {
        cloned.phase = "Retired";
      }
      entityMap.set(cid, cloned);
    }
  }
  entityMap.set(spec.successorEntity.id, structuredClone(spec.successorEntity));

  // Add MergerEvent occurrent
  const mergerEvent: EntityInstance = {
    id: spec.mergerEventId,
    kind: "core:MergerEvent",
    name: `Merger into ${spec.successorEntity.name ?? spec.successorEntity.id}`,
    properties: {
      validInterval: { start: spec.effectiveAt, end: spec.effectiveAt },
      recordedAt: spec.recordedAt,
      entitiesIn: [...spec.predecessorIds],
      entitiesOut: [spec.successorEntity.id]
    }
  };
  entityMap.set(mergerEvent.id, mergerEvent);

  const relators: RelatorInstance[] = [];
  const seenRel = new Set<string>();
  for (const rel of [...twinA.relators, ...twinB.relators]) {
    if (seenRel.has(rel.id)) continue;
    seenRel.add(rel.id);
    const nr = structuredClone(rel);
    for (const [slot, val] of Object.entries(nr.participants)) {
      nr.participants[slot] = Array.isArray(val) ? val.map(rewriteId) : rewriteId(val);
    }
    // Apply intercompany elimination on matching reinsurance treaties if present
    if (
      nr.kind === "ins:ReinsuranceTreaty" &&
      spec.predecessorIds.includes(String(nr.participants.cedent)) &&
      spec.predecessorIds.includes(String(nr.participants.reinsurer))
    ) {
      nr.properties.relatorStatus = "expired";
    }
    relators.push(nr);
  }

  for (const d of spec.deduplications) {
    relators.push({
      id: d.relatorId,
      kind: "core:IdentityEquivalence",
      participants: {
        canonicalTarget: d.canonicalId,
        mergerEvent: spec.mergerEventId
      },
      properties: {
        effectiveInterval: { start: spec.effectiveAt, end: null },
        relatorStatus: "active",
        mergedAliasIds: [d.canonicalId, d.duplicateId]
      }
    });
  }

  const mergedTwin: TwinState = {
    etalonFormal: "0.2-formal",
    twinId: `urn:etalon:twin:merged-${spec.successorEntity.id.slice(-12)}`,
    name: `Merged Twin (${spec.successorEntity.name ?? spec.successorEntity.id})`,
    world: twinA.world,
    asOfValid: spec.effectiveAt,
    asOfTx: spec.recordedAt,
    uses: Array.from(new Set([...twinA.uses, ...twinB.uses])),
    entities: Array.from(entityMap.values()),
    relators,
    roles: [...(twinA.roles ?? []), ...(twinB.roles ?? [])].map((r) => ({
      ...r,
      entityId: rewriteId(r.entityId)
    })),
    waivers: [...(twinA.waivers ?? []), ...(twinB.waivers ?? [])]
  };

  // M&A Reserve Conservation Check
  const expectedMergedReserve = reserveBeforeA + reserveBeforeB - spec.intercompanyEliminationEur;
  const actualMergedReserve = sumReserve(mergedTwin) - spec.intercompanyEliminationEur;
  const signals: SignalRecord[] = [];
  if (Math.abs(actualMergedReserve - expectedMergedReserve) > 1e-6) {
    signals.push({
      id: `sig:ma-conservation:${spec.mergerEventId}`,
      signalKind: "conservation-breach",
      signalSeverity: "critical",
      ruleId: "ma-reserve-conservation",
      message: `Merged reserve ${actualMergedReserve} EUR != expected ${expectedMergedReserve} EUR`,
      drawnFrom: [spec.mergerEventId]
    });
  }

  return { mergedTwin, coequalizerMap, signals };
}

export interface DivisionDisposition {
  entityId: string;
  mode: "transfer" | "share-via-tsa" | "clone";
  targetLegalEntityId: string;
  cloneEntity?: EntityInstance;
  clonedFromRelatorId?: string;
  tsaRelator?: RelatorInstance;
}

export interface DivisionSpec {
  divisionEventId: string;
  parentEntityId: string;
  remainCoId: string;
  spinCoId: string;
  effectiveAt: string;
  recordedAt: string;
  dispositions: DivisionDisposition[];
}

export function executeDivision(
  parentTwin: TwinState,
  spec: DivisionSpec
): {
  remainTwin: TwinState;
  spinTwin: TwinState;
  sharedSpanRelators: RelatorInstance[];
} {
  const parentMap = new Map(parentTwin.entities.map((e) => [e.id, e]));
  const remainEntities = new Map<string, EntityInstance>();
  const spinEntities = new Map<string, EntityInstance>();
  const sharedSpanRelators: RelatorInstance[] = [];

  for (const disp of spec.dispositions) {
    const orig = parentMap.get(disp.entityId);
    if (!orig) {
      throw new Error(`Division references missing parent entity ${disp.entityId}`);
    }
    if (disp.mode === "transfer") {
      if (disp.targetLegalEntityId === spec.spinCoId) {
        spinEntities.set(orig.id, structuredClone(orig));
      } else {
        remainEntities.set(orig.id, structuredClone(orig));
      }
    } else if (disp.mode === "share-via-tsa") {
      remainEntities.set(orig.id, structuredClone(orig));
      if (!disp.tsaRelator) {
        throw new Error(`share-via-tsa requires explicit TransitionServiceAgreement relator for ${orig.id}`);
      }
      sharedSpanRelators.push(structuredClone(disp.tsaRelator));
    } else if (disp.mode === "clone") {
      remainEntities.set(orig.id, structuredClone(orig));
      if (!disp.cloneEntity || !disp.clonedFromRelatorId) {
        throw new Error(`clone disposition requires cloneEntity and clonedFromRelatorId for ${orig.id}`);
      }
      if (disp.cloneEntity.id === orig.id) {
        throw new Error(
          `Theorem 3.1 violation: cloned entity must mint fresh UUID != source (${orig.id})`
        );
      }
      spinEntities.set(disp.cloneEntity.id, structuredClone(disp.cloneEntity));
      sharedSpanRelators.push({
        id: disp.clonedFromRelatorId,
        kind: "core:ClonedFrom",
        participants: {
          clone: disp.cloneEntity.id,
          sourceEntity: orig.id,
          divisionEvent: spec.divisionEventId
        },
        properties: {
          effectiveInterval: { start: spec.effectiveAt, end: null },
          relatorStatus: "active"
        }
      });
    }
  }

  const remainTwin: TwinState = {
    etalonFormal: "0.2-formal",
    twinId: `urn:etalon:twin:remainco`,
    name: "RemainCo Twin",
    world: parentTwin.world,
    asOfValid: spec.effectiveAt,
    asOfTx: spec.recordedAt,
    uses: [...parentTwin.uses],
    entities: Array.from(remainEntities.values()),
    relators: [...sharedSpanRelators]
  };

  const spinTwin: TwinState = {
    etalonFormal: "0.2-formal",
    twinId: `urn:etalon:twin:spinco`,
    name: "SpinCo Twin",
    world: parentTwin.world,
    asOfValid: spec.effectiveAt,
    asOfTx: spec.recordedAt,
    uses: [...parentTwin.uses],
    entities: Array.from(spinEntities.values()),
    relators: [...sharedSpanRelators]
  };

  return { remainTwin, spinTwin, sharedSpanRelators };
}

export function forkEvolutionBranch(
  trajectory: EvolutionTrajectory,
  fromBranch: string,
  newBranch: string,
  forkCommitHash: string | null
): EvolutionTrajectory {
  const source = trajectory.branches[fromBranch];
  if (!source) {
    throw new Error(`Unknown source branch '${fromBranch}'`);
  }
  if (trajectory.branches[newBranch]) {
    throw new Error(`Branch '${newBranch}' already exists`);
  }
  const clonedTwin = structuredClone(source.latestTwin);
  clonedTwin.world = newBranch;
  return {
    ...trajectory,
    branches: {
      ...trajectory.branches,
      [newBranch]: {
        forkCommit: forkCommitHash,
        commits: [...source.commits],
        latestTwin: clonedTwin
      }
    }
  };
}
