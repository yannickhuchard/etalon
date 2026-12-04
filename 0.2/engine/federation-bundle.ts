import { createHash } from "node:crypto";
import { canonicalJson } from "./patch-groupoid.ts";
import { sealReferenceSet, type ReferenceSetRelease } from "./reference-data.ts";
import { composePushout } from "./schema-pushout.ts";
import type { ComposedSchema, TwinState, VocabularyModule } from "./types.ts";

export interface ReleasePin {
  id: string;
  version: string;
  hash: string;
}

export interface SealedVocabularyModule {
  module: VocabularyModule;
  authority: string;
  pin: ReleasePin;
  dependencyPins: ReleasePin[];
}

export interface SealedWorldSnapshot {
  worldKind: "observed" | "designed" | "hypothetical";
  twin: TwinState;
  modulePins: ReleasePin[];
  referenceSetPins: ReleasePin[];
  hash: string;
}

export interface FederationBundle {
  contractVersion: 1;
  modules: SealedVocabularyModule[];
  referenceSets: Array<ReferenceSetRelease & { hash: string }>;
  world: SealedWorldSnapshot;
}

export interface FederationLock {
  contractVersion: 1;
  worldKind: SealedWorldSnapshot["worldKind"];
  worldHash: string;
  orderedModulePins: ReleasePin[];
  referenceSetPins: ReleasePin[];
  composedSchema: ComposedSchema;
  lockHash: string;
}

function sha256Hex(v: unknown): string {
  return createHash("sha256").update(canonicalJson(v)).digest("hex");
}

function pinKey(p: ReleasePin): string {
  return `${p.id}@${p.version}`;
}

export function sealVocabularyModule(
  mod: VocabularyModule,
  authority: string,
  dependencyPins: ReleasePin[] = []
): SealedVocabularyModule {
  if (!authority.trim()) {
    throw new Error(`Authority is required when sealing vocabulary '${mod.namespace}'`);
  }
  const payload = { module: mod, authority, dependencyPins };
  const hash = sha256Hex(payload);
  return {
    module: structuredClone(mod),
    authority,
    dependencyPins: structuredClone(dependencyPins),
    pin: { id: mod.namespace, version: mod.version, hash }
  };
}

export function sealWorldSnapshot(params: {
  worldKind: "observed" | "designed" | "hypothetical";
  twin: TwinState;
  modulePins: ReleasePin[];
  referenceSetPins?: ReleasePin[];
}): SealedWorldSnapshot {
  const { worldKind, twin, modulePins, referenceSetPins = [] } = params;
  if (worldKind === "designed") {
    const hasDecision = twin.entities.some(
      (e) => e.kind === "core:Decision" || e.kind === "ins:InsuranceClaimDecision"
    );
    if (!hasDecision) {
      throw new Error("A 'designed' world snapshot requires at least one Decision entity.");
    }
  }
  if (worldKind === "observed") {
    for (const ent of twin.entities) {
      for (const val of Object.values(ent.properties)) {
        if (typeof val === "object" && val !== null) {
          const mode = (val as { mode?: string }).mode;
          if (mode === "Planned" || mode === "Assumed") {
            throw new Error(
              `An 'observed' world snapshot cannot carry '${mode}' epistemic assertions (entity ${ent.id}).`
            );
          }
        }
      }
    }
  }

  const content = { worldKind, twin, modulePins, referenceSetPins };
  return {
    ...structuredClone(content),
    hash: sha256Hex(content)
  };
}

export function compileFederationBundle(bundle: FederationBundle): FederationLock {
  if (bundle.contractVersion !== 1) {
    throw new Error(`Unsupported FederationBundle contractVersion: ${String(bundle.contractVersion)}`);
  }

  // Re-verify module seal hashes and index by id@version
  const moduleByKey = new Map<string, SealedVocabularyModule>();
  for (const sealedMod of bundle.modules) {
    const expected = sha256Hex({
      module: sealedMod.module,
      authority: sealedMod.authority,
      dependencyPins: sealedMod.dependencyPins
    });
    if (sealedMod.pin.hash !== expected) {
      throw new Error(`Tampered module seal on ${pinKey(sealedMod.pin)}`);
    }
    const k = pinKey(sealedMod.pin);
    if (moduleByKey.has(k)) {
      throw new Error(`Duplicate immutable module release in bundle: ${k}`);
    }
    moduleByKey.set(k, sealedMod);
  }

  // Re-verify reference set hashes
  const refByKey = new Map<string, ReferenceSetRelease & { hash: string }>();
  for (const rs of bundle.referenceSets) {
    const verified = sealReferenceSet(rs);
    const k = `${verified.id}@${verified.version}`;
    if (refByKey.has(k)) {
      throw new Error(`Duplicate immutable reference set release: ${k}`);
    }
    refByKey.set(k, verified);
  }

  // Verify world seal hash
  const expectedWorldHash = sha256Hex({
    worldKind: bundle.world.worldKind,
    twin: bundle.world.twin,
    modulePins: bundle.world.modulePins,
    referenceSetPins: bundle.world.referenceSetPins
  });
  if (bundle.world.hash !== expectedWorldHash) {
    throw new Error("Tampered world snapshot hash in FederationBundle.");
  }

  // Verify reference set pins
  const resolvedRefPins: ReleasePin[] = [];
  for (const rPin of bundle.world.referenceSetPins) {
    const rs = refByKey.get(pinKey(rPin));
    if (!rs || rs.hash !== rPin.hash) {
      throw new Error(`Missing or hash-mismatched ReferenceSet pin: ${pinKey(rPin)}`);
    }
    resolvedRefPins.push(rPin);
  }

  // Transitive dependency resolution & cycle / version conflict detection
  const visiting = new Set<string>();
  const resolvedById = new Map<string, SealedVocabularyModule>();
  const ordered: SealedVocabularyModule[] = [];

  const visit = (p: ReleasePin) => {
    const mod = moduleByKey.get(pinKey(p));
    if (!mod || mod.pin.hash !== p.hash) {
      throw new Error(`Missing or hash-mismatched module pin: ${pinKey(p)}`);
    }
    if (visiting.has(p.id)) {
      throw new Error(`Dependency cycle involving vocabulary '${p.id}'`);
    }
    const already = resolvedById.get(p.id);
    if (already) {
      if (already.pin.hash !== mod.pin.hash || already.pin.version !== mod.pin.version) {
        throw new Error(`Conflicting versions pinned for vocabulary '${p.id}'`);
      }
      return;
    }
    visiting.add(p.id);
    const deps = [...mod.dependencyPins].sort((a, b) => pinKey(a).localeCompare(pinKey(b)));
    for (const d of deps) {
      visit(d);
    }
    visiting.delete(p.id);
    resolvedById.set(p.id, mod);
    ordered.push(mod);
  };

  for (const rootPin of [...bundle.world.modulePins].sort((a, b) => pinKey(a).localeCompare(pinKey(b)))) {
    visit(rootPin);
  }

  const core = ordered.find((m) => m.module.namespace === "core")?.module;
  if (!core) {
    throw new Error("FederationBundle must transitively pin 'core' vocabulary.");
  }
  const exts = ordered.filter((m) => m.module.namespace !== "core").map((m) => m.module);
  const composedSchema = composePushout(core, exts);

  const orderedModulePins = ordered.map((m) => m.pin);
  const lockHash = sha256Hex({
    worldHash: bundle.world.hash,
    orderedModulePins,
    referenceSetPins: resolvedRefPins
  });

  return {
    contractVersion: 1,
    worldKind: bundle.world.worldKind,
    worldHash: bundle.world.hash,
    orderedModulePins,
    referenceSetPins: resolvedRefPins,
    composedSchema,
    lockHash
  };
}
