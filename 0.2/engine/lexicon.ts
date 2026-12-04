import type {
  ComposedSchema,
  LexicalEntry,
  LexicalRelation,
  LexicalScope,
  RelatorInstance,
  SignalRecord
} from "./types.ts";

export interface LexiconIndex {
  entries: LexicalEntry[];
  byLangForm: Map<string, LexicalEntry[]>;
  byConcept: Map<string, LexicalEntry[]>;
}

export type TermResolutionResult =
  | {
      status: "resolved";
      canonicalConcept: string;
      matchedEntries: LexicalEntry[];
    }
  | {
      status: "ambiguous";
      candidateConcepts: string[];
      matchedEntries: LexicalEntry[];
      signal: SignalRecord;
    }
  | {
      status: "unknown";
    };

/**
 * Normalizes Latin diacritics & casing while preserving non-Latin scripts (e.g. Japanese/CJK) intact.
 */
export function normalizeLexicalForm(form: string): string {
  return form
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFKC")
    .replace(/\s+/g, " ");
}

function normalizeLang(lang: string): string {
  return lang.trim().toLowerCase();
}

function indexKey(lang: string, form: string): string {
  return `${normalizeLang(lang)}::${normalizeLexicalForm(form)}`;
}

function addEntryToIndex(index: LexiconIndex, entry: LexicalEntry): void {
  index.entries.push(entry);
  const k = indexKey(entry.lang, entry.form);
  index.byLangForm.set(k, [...(index.byLangForm.get(k) ?? []), entry]);
  index.byConcept.set(entry.concept, [...(index.byConcept.get(entry.concept) ?? []), entry]);
}

export function buildLexiconIndex(
  schema: ComposedSchema,
  runtimeAlignments: RelatorInstance[] = []
): LexiconIndex {
  const index: LexiconIndex = {
    entries: [],
    byLangForm: new Map(),
    byConcept: new Map()
  };

  for (const e of schema.lexicon) {
    addEntryToIndex(index, structuredClone(e));
  }

  for (const rel of runtimeAlignments) {
    if (rel.kind !== "core:LexicalAlignment") continue;
    const form = rel.properties.surfaceForm;
    const lang = rel.properties.lang;
    const relation = rel.properties.equivalenceRelation;
    const concept = rel.properties.targetConcept;
    if (
      typeof form === "string" &&
      typeof lang === "string" &&
      typeof relation === "string" &&
      typeof concept === "string"
    ) {
      const scope: LexicalScope = {};
      if (typeof rel.properties.scopeVertical === "string") {
        scope.vertical = rel.properties.scopeVertical;
      }
      if (typeof rel.properties.scopeJurisdiction === "string") {
        scope.jurisdiction = rel.properties.scopeJurisdiction;
      }
      addEntryToIndex(index, {
        concept,
        lang,
        form,
        relation: relation as LexicalRelation,
        ...(Object.keys(scope).length > 0 ? { scope } : {})
      });
    }
  }

  return index;
}

function scopeMatches(entryScope: LexicalScope | undefined, requested?: LexicalScope): boolean {
  if (!requested) return true;
  if (!entryScope) return true;
  if (requested.vertical && entryScope.vertical && entryScope.vertical !== requested.vertical) {
    return false;
  }
  if (
    requested.jurisdiction &&
    entryScope.jurisdiction &&
    entryScope.jurisdiction !== requested.jurisdiction
  ) {
    return false;
  }
  if (
    requested.legalEntity &&
    entryScope.legalEntity &&
    entryScope.legalEntity !== requested.legalEntity
  ) {
    return false;
  }
  return true;
}

function scopeSpecificity(entryScope: LexicalScope | undefined, requested?: LexicalScope): number {
  if (!requested || !entryScope) return 0;
  let score = 0;
  if (requested.vertical && entryScope.vertical === requested.vertical) score += 1;
  if (requested.jurisdiction && entryScope.jurisdiction === requested.jurisdiction) score += 1;
  if (requested.legalEntity && entryScope.legalEntity === requested.legalEntity) score += 1;
  return score;
}

export function resolveTerm(
  index: LexiconIndex,
  form: string,
  lang: string,
  scope?: LexicalScope
): TermResolutionResult {
  const normLang = normalizeLang(lang);
  let candidates = index.byLangForm.get(indexKey(normLang, form)) ?? [];

  // Fallback to base BCP-47 language subtag (e.g. fr-CH -> fr)
  if (candidates.length === 0 && normLang.includes("-")) {
    const baseLang = normLang.split("-")[0];
    candidates = index.byLangForm.get(indexKey(baseLang, form)) ?? [];
  }

  if (candidates.length === 0) {
    return { status: "unknown" };
  }

  let scoped = candidates.filter((c) => scopeMatches(c.scope, scope));
  if (scoped.length === 0) {
    return { status: "unknown" };
  }

  // If caller provided a scope and some entries specifically match it, prefer those over unscoped entries
  if (scope) {
    const maxSpec = Math.max(...scoped.map((e) => scopeSpecificity(e.scope, scope)));
    if (maxSpec > 0) {
      scoped = scoped.filter((e) => scopeSpecificity(e.scope, scope) === maxSpec);
    }
  }

  const distinctConcepts = Array.from(new Set(scoped.map((e) => e.concept))).sort();
  if (distinctConcepts.length === 1) {
    return {
      status: "resolved",
      canonicalConcept: distinctConcepts[0],
      matchedEntries: scoped
    };
  }

  return {
    status: "ambiguous",
    candidateConcepts: distinctConcepts,
    matchedEntries: scoped,
    signal: {
      id: `sig:lex-ambig:${normLang}:${normalizeLexicalForm(form)}`,
      signalSeverity: "warning",
      signalKind: "lexical-ambiguity",
      ruleId: "zero-ambiguity-multilingual-lexicon",
      message: `Term '${form}' (${lang}) is ambiguous across [${distinctConcepts.join(", ")}]; supply scope or LexicalAlignment.`,
      drawnFrom: distinctConcepts
    }
  };
}

const STRICT_EQUIV_RELATIONS = new Set<LexicalRelation>(["preferredLabel", "exactSynonym"]);

export function areTermsEquivalent(
  index: LexiconIndex,
  termA: { form: string; lang: string; scope?: LexicalScope },
  termB: { form: string; lang: string; scope?: LexicalScope }
): {
  equivalent: boolean;
  canonicalConcept?: string;
  reason: string;
} {
  const resA = resolveTerm(index, termA.form, termA.lang, termA.scope);
  const resB = resolveTerm(index, termB.form, termB.lang, termB.scope);

  if (resA.status !== "resolved") {
    return {
      equivalent: false,
      reason: `Term '${termA.form}' (${termA.lang}) did not resolve uniquely (${resA.status}).`
    };
  }
  if (resB.status !== "resolved") {
    return {
      equivalent: false,
      reason: `Term '${termB.form}' (${termB.lang}) did not resolve uniquely (${resB.status}).`
    };
  }
  if (resA.canonicalConcept !== resB.canonicalConcept) {
    return {
      equivalent: false,
      reason: `Distinct canonical concepts: ${resA.canonicalConcept} != ${resB.canonicalConcept}.`
    };
  }

  const strictA = resA.matchedEntries.some((e) => STRICT_EQUIV_RELATIONS.has(e.relation));
  const strictB = resB.matchedEntries.some((e) => STRICT_EQUIV_RELATIONS.has(e.relation));
  if (!strictA || !strictB) {
    return {
      equivalent: false,
      canonicalConcept: resA.canonicalConcept,
      reason: `Both resolve to ${resA.canonicalConcept}, but one or both use non-exact synonym relation.`
    };
  }

  return {
    equivalent: true,
    canonicalConcept: resA.canonicalConcept,
    reason: `Both '${termA.form}' (${termA.lang}) and '${termB.form}' (${termB.lang}) denote ${resA.canonicalConcept}.`
  };
}

export function translateConcept(
  index: LexiconIndex,
  canonicalConcept: string,
  targetLang: string,
  scope?: LexicalScope
): {
  canonicalConcept: string;
  targetLang: string;
  preferredLabel: string | null;
  synonyms: string[];
} {
  const normLang = normalizeLang(targetLang);
  const baseLang = normLang.split("-")[0];
  const entries = (index.byConcept.get(canonicalConcept) ?? []).filter((e) => {
    const eLang = normalizeLang(e.lang);
    return (eLang === normLang || eLang === baseLang) && scopeMatches(e.scope, scope);
  });

  const preferred = entries.find((e) => e.relation === "preferredLabel")?.form ?? null;
  const synonyms = Array.from(
    new Set(
      entries
        .filter((e) => e.relation !== "preferredLabel" && e.relation !== "deprecatedAlias")
        .map((e) => e.form)
    )
  );

  return {
    canonicalConcept,
    targetLang,
    preferredLabel: preferred,
    synonyms
  };
}

function scopesOverlap(a?: LexicalScope, b?: LexicalScope): boolean {
  if (!a || !b) return true;
  if (a.vertical && b.vertical && a.vertical !== b.vertical) return false;
  if (a.jurisdiction && b.jurisdiction && a.jurisdiction !== b.jurisdiction) return false;
  if (a.legalEntity && b.legalEntity && a.legalEntity !== b.legalEntity) return false;
  return true;
}

export function registerConsortiumSynonym(
  index: LexiconIndex,
  entry: LexicalEntry
): {
  added: boolean;
  conflictSignal: SignalRecord | null;
} {
  const existing = index.byLangForm.get(indexKey(entry.lang, entry.form)) ?? [];
  const conflicting = existing.filter(
    (e) => e.concept !== entry.concept && scopesOverlap(e.scope, entry.scope)
  );

  addEntryToIndex(index, structuredClone(entry));

  if (conflicting.length > 0) {
    const concepts = Array.from(new Set([entry.concept, ...conflicting.map((c) => c.concept)])).sort();
    return {
      added: true,
      conflictSignal: {
        id: `sig:synonym-conflict:${normalizeLang(entry.lang)}:${normalizeLexicalForm(entry.form)}`,
        signalSeverity: "warning",
        signalKind: "lexical-ambiguity",
        ruleId: "zero-ambiguity-multilingual-lexicon",
        message: `Registered synonym '${entry.form}' (${entry.lang}) overlaps across distinct concepts [${concepts.join(", ")}].`,
        drawnFrom: concepts
      }
    };
  }

  return { added: true, conflictSignal: null };
}
