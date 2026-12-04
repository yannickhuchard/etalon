import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  ComposedSchema,
  KindDef,
  LexicalEntry,
  PropertyDef,
  RoleDef,
  UnitDef,
  VocabularyModule
} from "./types.ts";

export function loadVocabularyFromFile(filePath: string): VocabularyModule {
  const raw = readFileSync(filePath, "utf8");
  return JSON.parse(raw) as VocabularyModule;
}

export function loadAllVocabularies(vocabDir: string): VocabularyModule[] {
  const files = readdirSync(vocabDir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  const mods = files.map((f) => loadVocabularyFromFile(join(vocabDir, f)));
  return [
    ...mods.filter((m) => m.namespace === "core"),
    ...mods.filter((m) => m.namespace !== "core")
  ];
}

export function composePushout(
  base: VocabularyModule,
  extensions: VocabularyModule[]
): ComposedSchema {
  const modules = [base, ...extensions];
  const namespaces: string[] = [];
  const units = new Map<string, UnitDef>();
  const kinds = new Map<string, KindDef & { namespace: string }>();
  const roles = new Map<string, RoleDef & { namespace: string }>();
  const invariants = new Set<string>();
  const lexicon: LexicalEntry[] = [];

  for (const mod of modules) {
    if (mod.etalonFormal !== "0.2-formal") {
      throw new Error(`Invalid etalonFormal version in ${mod.namespace}: ${mod.etalonFormal}`);
    }
    if (namespaces.includes(mod.namespace)) {
      throw new Error(`Duplicate vocabulary namespace in pushout: ${mod.namespace}`);
    }
    namespaces.push(mod.namespace);

    for (const req of mod.extendsVocabularies) {
      if (!namespaces.includes(req)) {
        throw new Error(`Missing base vocabulary ${req} required by ${mod.namespace}`);
      }
    }

    for (const [uName, uDef] of Object.entries(mod.dimensions?.units ?? {})) {
      if (units.has(uName)) {
        throw new Error(`Unit collision on ${uName} in ${mod.namespace}`);
      }
      units.set(uName, uDef);
    }

    for (const [kId, kDef] of Object.entries(mod.kinds ?? {})) {
      if (kinds.has(kId)) {
        throw new Error(`Pushout collision: kind ${kId} defined twice`);
      }
      kinds.set(kId, { ...kDef, namespace: mod.namespace });
    }

    for (const [rId, rDef] of Object.entries(mod.roles ?? {})) {
      if (roles.has(rId)) {
        throw new Error(`Pushout collision: role ${rId} defined twice`);
      }
      roles.set(rId, { ...rDef, namespace: mod.namespace });
    }

    for (const inv of mod.invariants ?? []) {
      invariants.add(inv);
    }

    for (const lex of mod.lexicon ?? []) {
      lexicon.push(structuredClone(lex));
    }
  }

  // Verify rooted acyclic tree (Theorem 2.1) and monotonic non-redefinition (Axiom I2)
  for (const [kId, kDef] of kinds.entries()) {
    if (kId !== "core:Thing" && kDef.parent === null) {
      throw new Error(`Orphan root kind ${kId}: only core:Thing may have parent null`);
    }
    const seen = new Set<string>([kId]);
    const ownProps = new Set(Object.keys(kDef.properties ?? {}));
    let cur = kDef.parent;
    while (cur !== null) {
      if (seen.has(cur)) {
        throw new Error(`Cycle in rigid kind tree involving ${cur}`);
      }
      seen.add(cur);
      const pDef = kinds.get(cur);
      if (!pDef) {
        throw new Error(`Missing parent kind ${cur} referenced by ${kId}`);
      }
      for (const propName of Object.keys(pDef.properties ?? {})) {
        if (ownProps.has(propName)) {
          throw new Error(
            `Axiom I2 violation: kind ${kId} redefines inherited property '${propName}' from ${cur}`
          );
        }
      }
      cur = pDef.parent;
    }
  }

  // Verify role parent acyclicity
  for (const [rId, rDef] of roles.entries()) {
    const seen = new Set<string>([rId]);
    let cur = rDef.parent;
    while (cur !== null) {
      if (seen.has(cur)) {
        throw new Error(`Cycle in role semilattice involving ${cur}`);
      }
      seen.add(cur);
      const pRole = roles.get(cur);
      if (!pRole) {
        throw new Error(`Missing parent role ${cur} referenced by ${rId}`);
      }
      cur = pRole.parent;
    }
  }

  return { namespaces, units, kinds, roles, invariants, lexicon };
}

export function isSubkind(schema: ComposedSchema, childKind: string, ancestorKind: string): boolean {
  let cur: string | null = childKind;
  while (cur !== null) {
    if (cur === ancestorKind) return true;
    const def = schema.kinds.get(cur);
    if (!def) return false;
    cur = def.parent;
  }
  return false;
}

export function isRelatorKind(schema: ComposedSchema, kindId: string): boolean {
  let cur: string | null = kindId;
  while (cur !== null) {
    if (cur === "core:Relator") return true;
    const def = schema.kinds.get(cur);
    if (!def) return false;
    if (def.isRelator) return true;
    cur = def.parent;
  }
  return false;
}

export function getAllProperties(
  schema: ComposedSchema,
  kindId: string
): Map<string, PropertyDef> {
  const result = new Map<string, PropertyDef>();
  const chain: string[] = [];
  let cur: string | null = kindId;
  while (cur !== null) {
    chain.unshift(cur);
    cur = schema.kinds.get(cur)?.parent ?? null;
  }
  for (const k of chain) {
    const def = schema.kinds.get(k);
    if (!def) continue;
    for (const [pName, pDef] of Object.entries(def.properties ?? {})) {
      result.set(pName, pDef);
    }
  }
  return result;
}
