import { canonicalJson } from "./patch-groupoid.ts";
import {
  EPISTEMIC_ORDER,
  type DimensionalQuantity,
  type EntityInstance,
  type EpistemicMode,
  type EpistemicValue,
  type SignalRecord,
  type TwinState,
  type ViewSlice
} from "./types.ts";

function isQty(v: unknown): v is DimensionalQuantity {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as DimensionalQuantity).value === "number" &&
    typeof (v as DimensionalQuantity).unit === "string"
  );
}

/**
 * Multi-View Consistency as a Sheaf Condition (§7.2):
 * Overlapping views must agree on rigid kind, canonical ID, and shared Observed/Declared attributes.
 */
export function checkSheafGluing(views: ViewSlice[]): {
  glued: TwinState | null;
  obstructions: SignalRecord[];
} {
  if (views.length === 0) {
    throw new Error("checkSheafGluing requires at least one view slice");
  }
  const obstructions: SignalRecord[] = [];
  const mergedEntities = new Map<string, { view: string; ent: EntityInstance }>();
  const mergedRelators = new Map<string, { view: string; rel: TwinState["relators"][number] }>();

  for (const { viewpoint, twin } of views) {
    for (const ent of twin.entities) {
      const existing = mergedEntities.get(ent.id);
      if (!existing) {
        mergedEntities.set(ent.id, { view: viewpoint, ent: structuredClone(ent) });
        continue;
      }
      if (existing.ent.kind !== ent.kind) {
        obstructions.push({
          id: `sig:sheaf-kind:${ent.id}`,
          signalKind: "sheaf-obstruction",
          signalSeverity: "critical",
          ruleId: "sheaf-gluing-kind",
          message: `Views '${existing.view}' and '${viewpoint}' disagree on rigid kind of ${ent.id}: ${existing.ent.kind} vs ${ent.kind}`,
          drawnFrom: [ent.id]
        });
        continue;
      }
      for (const [prop, val] of Object.entries(ent.properties)) {
        if (prop in existing.ent.properties) {
          const prevVal = existing.ent.properties[prop];
          if (canonicalJson(prevVal) !== canonicalJson(val)) {
            obstructions.push({
              id: `sig:sheaf-prop:${ent.id}:${prop}`,
              signalKind: "sheaf-obstruction",
              signalSeverity: "critical",
              ruleId: "sheaf-gluing-overlap",
              message: `Views '${existing.view}' and '${viewpoint}' disagree on ${ent.id}.${prop}`,
              drawnFrom: [ent.id]
            });
          }
        } else {
          existing.ent.properties[prop] = structuredClone(val);
        }
      }
    }

    for (const rel of twin.relators) {
      const existing = mergedRelators.get(rel.id);
      if (!existing) {
        mergedRelators.set(rel.id, { view: viewpoint, rel: structuredClone(rel) });
      } else if (canonicalJson(existing.rel) !== canonicalJson(rel)) {
        obstructions.push({
          id: `sig:sheaf-rel:${rel.id}`,
          signalKind: "sheaf-obstruction",
          signalSeverity: "critical",
          ruleId: "sheaf-gluing-relator",
          message: `Views '${existing.view}' and '${viewpoint}' disagree on relator ${rel.id}`,
          drawnFrom: [rel.id]
        });
      }
    }
  }

  if (obstructions.length > 0) {
    return { glued: null, obstructions };
  }

  const base = views[0].twin;
  const glued: TwinState = {
    etalonFormal: "0.2-formal",
    twinId: base.twinId,
    name: base.name,
    world: base.world,
    asOfValid: base.asOfValid,
    asOfTx: base.asOfTx,
    uses: Array.from(new Set(views.flatMap((v) => v.twin.uses))),
    entities: Array.from(mergedEntities.values()).map((x) => x.ent),
    relators: Array.from(mergedRelators.values()).map((x) => x.rel),
    roles: views.flatMap((v) => v.twin.roles ?? []),
    waivers: views.flatMap((v) => v.twin.waivers ?? [])
  };
  return { glued, obstructions: [] };
}

function combineEpistemic(
  accMode: EpistemicMode,
  accConf: number,
  q: DimensionalQuantity
): { mode: EpistemicMode; confidence: number } {
  const m = q.mode ?? "Declared";
  const c = q.confidence ?? 1.0;
  return {
    mode: EPISTEMIC_ORDER[m] < EPISTEMIC_ORDER[accMode] ? m : accMode,
    confidence: Number((accConf * c).toFixed(6))
  };
}

/**
 * 1. FinOps Cost Semiring (Additive CCY Monoid + conservative epistemic join)
 */
export function rollupCost(twin: TwinState, targetCurrency: string): EpistemicValue<number> {
  let total = 0;
  let mode: EpistemicMode = "Observed";
  let confidence = 1.0;
  for (const ent of twin.entities) {
    const cost = ent.properties.monthlyCost;
    if (isQty(cost) && cost.unit === targetCurrency) {
      total += cost.value;
      const joined = combineEpistemic(mode, confidence, cost);
      mode = joined.mode;
      confidence = joined.confidence;
    }
  }
  return { value: Number(total.toFixed(4)), mode, confidence };
}

/**
 * 2. Carbon Footprint Semiring (Additive kgCO2e Monoid)
 */
export function rollupCarbon(twin: TwinState): EpistemicValue<number> {
  let total = 0;
  let mode: EpistemicMode = "Observed";
  let confidence = 1.0;
  for (const ent of twin.entities) {
    const c = ent.properties.carbonFootprint;
    if (isQty(c) && c.unit === "kgCO2e") {
      total += c.value;
      const joined = combineEpistemic(mode, confidence, c);
      mode = joined.mode;
      confidence = joined.confidence;
    }
  }
  return { value: Number(total.toFixed(4)), mode, confidence };
}

/**
 * 3. Critical-Path Latency (Max-Plus Tropical Semiring over DAG edges)
 */
export function rollupCriticalPathLatency(
  edges: Array<{ from: string; to: string; latencyMs: number }>,
  startId: string,
  endId: string
): number {
  const dist = new Map<string, number>();
  dist.set(startId, 0);
  // Relax up to |V| times (Bellman-Ford in max-plus)
  const nodes = new Set<string>([startId, endId]);
  for (const e of edges) {
    nodes.add(e.from);
    nodes.add(e.to);
  }
  for (let i = 0; i < nodes.size; i++) {
    for (const e of edges) {
      const d = dist.get(e.from);
      if (d === undefined) continue;
      const cand = d + e.latencyMs;
      if (cand > (dist.get(e.to) ?? -Infinity)) {
        dist.set(e.to, cand);
      }
    }
  }
  return dist.get(endId) ?? -Infinity;
}

/**
 * 4. Availability / Reliability (Series-Parallel Semiring)
 */
export type AvailabilityExpr =
  | { kind: "node"; value: number }
  | { kind: "series"; items: AvailabilityExpr[] }
  | { kind: "parallel"; items: AvailabilityExpr[] };

export function rollupAvailability(expr: AvailabilityExpr): number {
  switch (expr.kind) {
    case "node":
      return expr.value;
    case "series":
      return expr.items.reduce((acc, item) => acc * rollupAvailability(item), 1);
    case "parallel": {
      const unavail = expr.items.reduce((acc, item) => acc * (1 - rollupAvailability(item)), 1);
      return 1 - unavail;
    }
  }
}

/**
 * 5. Blast Radius (Reachability Semiring over derived dependsOn closure)
 * If rootId fails, any node that transitively depends on rootId is impacted.
 */
export function rollupBlastRadius(twin: TwinState, rootId: string): string[] {
  const dependentsOf = new Map<string, Set<string>>();
  const addDep = (dependent: string, dependency: string) => {
    if (!dependentsOf.has(dependency)) dependentsOf.set(dependency, new Set());
    dependentsOf.get(dependency)!.add(dependent);
  };

  for (const rel of twin.relators) {
    if (rel.kind === "core:ServiceBinding") {
      if (typeof rel.participants.caller === "string" && typeof rel.participants.callee === "string") {
        addDep(rel.participants.caller, rel.participants.callee);
      }
    } else if (rel.kind === "core:DeploymentBinding") {
      if (typeof rel.participants.workload === "string" && typeof rel.participants.host === "string") {
        addDep(rel.participants.workload, rel.participants.host);
      }
    } else if (rel.kind === "core:DataFlowBinding") {
      if (typeof rel.participants.flowSource === "string" && typeof rel.participants.flowTarget === "string") {
        addDep(rel.participants.flowTarget, rel.participants.flowSource);
      }
    }
  }

  const impacted = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const dep of dependentsOf.get(cur) ?? []) {
      if (!impacted.has(dep)) {
        impacted.add(dep);
        queue.push(dep);
      }
    }
  }
  return Array.from(impacted).sort();
}
