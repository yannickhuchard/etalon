import { createHash } from "node:crypto";
import type { CausalCommit, PatchOp, SignalRecord, TwinState } from "./types.ts";

function sortValue(v: unknown): unknown {
  if (Array.isArray(v)) {
    return v.map(sortValue);
  }
  if (v !== null && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      out[k] = sortValue((v as Record<string, unknown>)[k]);
    }
    return out;
  }
  return v;
}

export function canonicalJson(v: unknown): string {
  return JSON.stringify(sortValue(v));
}

export function computeCommitHash(payload: {
  parents: string[];
  world: string;
  validAt: string;
  txAt: string;
  by: string;
  via: string;
  because?: string;
  patches: PatchOp[];
}): string {
  const hash = createHash("sha256").update(canonicalJson(payload)).digest("hex");
  return `sha256:${hash}`;
}

export function invertPatch(op: PatchOp): PatchOp {
  switch (op.op) {
    case "AddEntity":
      return { op: "DelEntity", entity: structuredClone(op.entity) };
    case "DelEntity":
      return { op: "AddEntity", entity: structuredClone(op.entity) };
    case "SetAttr":
      return {
        op: "SetAttr",
        target: op.target,
        path: op.path,
        before: structuredClone(op.after),
        after: structuredClone(op.before)
      };
    case "BindRel":
      return { op: "UnbindRel", relator: structuredClone(op.relator) };
    case "UnbindRel":
      return { op: "BindRel", relator: structuredClone(op.relator) };
    case "SchemaExt":
      return { op: "SchemaRetract", vocabulary: op.vocabulary };
    case "SchemaRetract":
      return { op: "SchemaExt", vocabulary: op.vocabulary };
  }
}

export function invertPatchSequence(ops: PatchOp[]): PatchOp[] {
  return [...ops].reverse().map(invertPatch);
}

function deepEqual(a: unknown, b: unknown): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

function getAtPath(obj: Record<string, unknown>, path: string): unknown {
  if (path === "name") return obj.name;
  const parts = path.split(".");
  let cur: unknown = path.startsWith("properties.") ? obj : obj.properties;
  const startIdx = path.startsWith("properties.") ? 1 : 0;
  for (let i = startIdx; i < parts.length; i++) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[parts[i]];
  }
  return cur;
}

function setAtPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  if (path === "name") {
    if (value === undefined) delete obj.name;
    else obj.name = value;
    return;
  }
  const parts = path.split(".");
  const startIdx = path.startsWith("properties.") ? 1 : 0;
  let cur = (path.startsWith("properties.") ? obj.properties : obj.properties) as Record<string, unknown>;
  for (let i = startIdx; i < parts.length - 1; i++) {
    const key = parts[i];
    if (cur[key] === null || typeof cur[key] !== "object") {
      cur[key] = {};
    }
    cur = cur[key] as Record<string, unknown>;
  }
  const leaf = parts[parts.length - 1];
  if (value === undefined) {
    delete cur[leaf];
  } else {
    cur[leaf] = structuredClone(value);
  }
}

export function applyPatch(twin: TwinState, op: PatchOp): TwinState {
  const next = structuredClone(twin);
  switch (op.op) {
    case "AddEntity": {
      if (next.entities.some((e) => e.id === op.entity.id)) {
        throw new Error(`Patch precondition failed: entity ${op.entity.id} already exists`);
      }
      next.entities.push(structuredClone(op.entity));
      return next;
    }
    case "DelEntity": {
      const idx = next.entities.findIndex((e) => e.id === op.entity.id);
      if (idx === -1) {
        throw new Error(`Patch precondition failed: entity ${op.entity.id} does not exist`);
      }
      if (!deepEqual(next.entities[idx], op.entity)) {
        throw new Error(`Patch precondition failed: DelEntity snapshot mismatch for ${op.entity.id}`);
      }
      next.entities.splice(idx, 1);
      return next;
    }
    case "SetAttr": {
      const ent = next.entities.find((e) => e.id === op.target);
      if (ent) {
        const cur = getAtPath(ent as unknown as Record<string, unknown>, op.path);
        if (!deepEqual(cur, op.before)) {
          throw new Error(
            `Patch precondition failed on ${op.target}.${op.path}: expected ${canonicalJson(op.before)}, got ${canonicalJson(cur)}`
          );
        }
        setAtPath(ent as unknown as Record<string, unknown>, op.path, op.after);
        return next;
      }
      const rel = next.relators.find((r) => r.id === op.target);
      if (rel) {
        const cur = getAtPath(rel as unknown as Record<string, unknown>, op.path);
        if (!deepEqual(cur, op.before)) {
          throw new Error(
            `Patch precondition failed on ${op.target}.${op.path}: expected ${canonicalJson(op.before)}, got ${canonicalJson(cur)}`
          );
        }
        setAtPath(rel as unknown as Record<string, unknown>, op.path, op.after);
        return next;
      }
      throw new Error(`Patch precondition failed: target ${op.target} not found`);
    }
    case "BindRel": {
      if (next.relators.some((r) => r.id === op.relator.id)) {
        throw new Error(`Patch precondition failed: relator ${op.relator.id} already exists`);
      }
      next.relators.push(structuredClone(op.relator));
      return next;
    }
    case "UnbindRel": {
      const idx = next.relators.findIndex((r) => r.id === op.relator.id);
      if (idx === -1) {
        throw new Error(`Patch precondition failed: relator ${op.relator.id} does not exist`);
      }
      if (!deepEqual(next.relators[idx], op.relator)) {
        throw new Error(`Patch precondition failed: UnbindRel snapshot mismatch for ${op.relator.id}`);
      }
      next.relators.splice(idx, 1);
      return next;
    }
    case "SchemaExt": {
      if (!next.uses.includes(op.vocabulary)) {
        next.uses.push(op.vocabulary);
      }
      return next;
    }
    case "SchemaRetract": {
      const idx = next.uses.indexOf(op.vocabulary);
      if (idx === -1) {
        throw new Error(`Patch precondition failed: vocabulary ${op.vocabulary} not active`);
      }
      next.uses.splice(idx, 1);
      return next;
    }
  }
}

export function applyPatches(twin: TwinState, ops: PatchOp[]): TwinState {
  let state = twin;
  for (const op of ops) {
    state = applyPatch(state, op);
  }
  return state;
}

export function createCommit(params: {
  commitId: string;
  source: string;
  subject: string;
  txAt: string;
  validAt: string;
  world: string;
  parents: string[];
  by: string;
  via: string;
  because?: string;
  patches: PatchOp[];
}): CausalCommit {
  const commitHash = computeCommitHash({
    parents: params.parents,
    world: params.world,
    validAt: params.validAt,
    txAt: params.txAt,
    by: params.by,
    via: params.via,
    because: params.because,
    patches: params.patches
  });
  return {
    specversion: "1.0",
    id: params.commitId,
    source: params.source,
    type: "io.amase.etalon.formal.Commit",
    subject: params.subject,
    time: params.txAt,
    datacontenttype: "application/json",
    data: {
      parents: params.parents,
      commitHash,
      world: params.world,
      validAt: params.validAt,
      by: params.by,
      via: params.via,
      ...(params.because ? { because: params.because } : {}),
      patches: params.patches
    }
  };
}

export function verifyCommitChain(initialTwin: TwinState, commits: CausalCommit[]): TwinState {
  let state = initialTwin;
  const seenHashes = new Set<string>();
  for (const c of commits) {
    const recomputed = computeCommitHash({
      parents: c.data.parents,
      world: c.data.world,
      validAt: c.data.validAt,
      txAt: c.time,
      by: c.data.by,
      via: c.data.via,
      because: c.data.because,
      patches: c.data.patches
    });
    if (recomputed !== c.data.commitHash) {
      throw new Error(`Commit digest mismatch on ${c.id}`);
    }
    for (const p of c.data.parents) {
      if (!seenHashes.has(p)) {
        throw new Error(`Missing causal parent ${p} referenced by ${c.id}`);
      }
    }
    seenHashes.add(c.data.commitHash);
    state = applyPatches(state, c.data.patches);
    state.asOfValid = c.data.validAt;
    state.asOfTx = c.time;
    state.world = c.data.world;
  }
  return state;
}

function patchWriteKey(op: PatchOp): string {
  switch (op.op) {
    case "AddEntity":
    case "DelEntity":
      return `entity:${op.entity.id}`;
    case "SetAttr":
      return `attr:${op.target}:${op.path}`;
    case "BindRel":
    case "UnbindRel":
      return `rel:${op.relator.id}`;
    case "SchemaExt":
    case "SchemaRetract":
      return `schema:${op.vocabulary}`;
  }
}

export function mergeConcurrentPatches(
  base: TwinState,
  opsA: PatchOp[],
  opsB: PatchOp[]
): { merged: TwinState | null; conflicts: SignalRecord[] } {
  const byKeyA = new Map<string, PatchOp>();
  for (const op of opsA) {
    byKeyA.set(patchWriteKey(op), op);
  }
  const conflicts: SignalRecord[] = [];
  const filteredB: PatchOp[] = [];

  for (const opB of opsB) {
    const key = patchWriteKey(opB);
    const opA = byKeyA.get(key);
    if (opA) {
      if (!deepEqual(opA, opB)) {
        conflicts.push({
          id: `sig:conflict:${key}`,
          signalKind: "conflict",
          signalSeverity: "critical",
          ruleId: "causal-merge-conflict",
          message: `Concurrent conflicting write on '${key}'`,
          drawnFrom: [key]
        });
      }
    } else {
      filteredB.push(opB);
    }
  }

  if (conflicts.length > 0) {
    return { merged: null, conflicts };
  }

  const stateAfterA = applyPatches(base, opsA);
  const merged = applyPatches(stateAfterA, filteredB);
  return { merged, conflicts: [] };
}
