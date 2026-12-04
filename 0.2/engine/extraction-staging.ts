import { resolveReferenceCode, type ReferenceSetRelease } from "./reference-data.ts";
import { composePushout, getAllProperties, isRelatorKind } from "./schema-pushout.ts";
import type {
  ComposedSchema,
  Diagnostic,
  EpistemicValue,
  KindDef,
  PropertyDef,
  SignalRecord,
  VocabularyModule
} from "./types.ts";

export interface QuoteSpan {
  start: number;
  end: number;
  quote: string;
}

export interface ExtractionCandidate {
  kind: string;
  properties: Record<string, unknown>;
  confidence: number;
  evidence: QuoteSpan[];
  referenceChecks?: Array<{ setId: string; code: string }>;
}

export interface ExtractionRequest {
  source: { id: string; text: string };
  at: string;
  candidates: ExtractionCandidate[];
}

export interface StagedCandidate {
  status: "candidate";
  kind: string;
  epistemicMode: "Inferred";
  confidence: number;
  provenance: Array<{ sourceId: string; start: number; end: number; quote: string }>;
  properties: Record<string, EpistemicValue<unknown> | unknown>;
  referenceWarnings: SignalRecord[];
}

export type ExtractionStagingResult =
  | {
      status: "abstained";
      abstained: true;
      staged: [];
      errors: [];
    }
  | {
      status: "staged" | "rejected";
      abstained: false;
      staged: StagedCandidate[];
      errors: Diagnostic[];
    };

export function stageAiExtraction(
  schema: ComposedSchema,
  request: ExtractionRequest,
  referenceSets: ReferenceSetRelease[] = []
): ExtractionStagingResult {
  if (request.candidates.length === 0) {
    return { status: "abstained", abstained: true, staged: [], errors: [] };
  }

  const refMap = new Map(referenceSets.map((r) => [r.id, r]));
  const errors: Diagnostic[] = [];
  const staged: StagedCandidate[] = [];

  request.candidates.forEach((cand, idx) => {
    const subj = `${request.source.id}#cand-${idx}`;

    if (typeof cand.confidence !== "number" || cand.confidence < 0 || cand.confidence > 1) {
      errors.push({
        code: "E_EXTRACT_CONFIDENCE",
        severity: "error",
        message: `Candidate ${idx} confidence must be in [0,1]`,
        subjectIds: [subj]
      });
    }

    if (!Array.isArray(cand.evidence) || cand.evidence.length === 0) {
      errors.push({
        code: "E_EXTRACT_NO_EVIDENCE",
        severity: "error",
        message: `Candidate ${idx} must provide at least one exact UTF-16 quote span`,
        subjectIds: [subj]
      });
    } else {
      for (const ev of cand.evidence) {
        const sliced = request.source.text.slice(ev.start, ev.end);
        if (sliced !== ev.quote) {
          errors.push({
            code: "E_EXTRACT_QUOTE_MISMATCH",
            severity: "error",
            message: `UTF-16 span [${ev.start}, ${ev.end}) yielded '${sliced}', expected '${ev.quote}'`,
            subjectIds: [subj]
          });
        }
      }
    }

    const kDef = schema.kinds.get(cand.kind);
    if (!kDef) {
      errors.push({
        code: "E_EXTRACT_UNKNOWN_KIND",
        severity: "error",
        message: `Unknown kind '${cand.kind}'`,
        subjectIds: [subj]
      });
      return;
    }
    if (kDef.abstract || isRelatorKind(schema, cand.kind)) {
      errors.push({
        code: "E_EXTRACT_NON_CONCRETE",
        severity: "error",
        message: `Extraction kind '${cand.kind}' must be a concrete non-relator entity kind`,
        subjectIds: [subj]
      });
    }

    const allowedProps = getAllProperties(schema, cand.kind);
    for (const pName of Object.keys(cand.properties)) {
      if (!allowedProps.has(pName)) {
        errors.push({
          code: "E_EXTRACT_CLOSED_WORLD",
          severity: "error",
          message: `Undeclared property '${pName}' on kind '${cand.kind}' (Axiom I3)`,
          subjectIds: [subj]
        });
      }
    }
    for (const [pName, pDef] of allowedProps.entries()) {
      if (pDef.required && cand.properties[pName] === undefined) {
        errors.push({
          code: "E_EXTRACT_MISSING_REQUIRED",
          severity: "error",
          message: `Missing required property '${pName}' on '${cand.kind}'`,
          subjectIds: [subj]
        });
      }
    }

    const referenceWarnings: SignalRecord[] = [];
    for (const rc of cand.referenceChecks ?? []) {
      const refSet = refMap.get(rc.setId);
      if (!refSet) {
        errors.push({
          code: "E_EXTRACT_MISSING_REFSET",
          severity: "error",
          message: `Unknown ReferenceSet '${rc.setId}'`,
          subjectIds: [subj]
        });
        continue;
      }
      const res = resolveReferenceCode(refSet, rc.code, request.at);
      if (res.status === "rejected-closed" || res.status === "rejected-inactive") {
        errors.push({
          code: "E_EXTRACT_REF_REJECTED",
          severity: "error",
          message: res.reason,
          subjectIds: [subj]
        });
      } else if (res.status === "accepted-candidate") {
        referenceWarnings.push(res.signal);
      }
    }

    const provList = cand.evidence.map((ev) => ({
      sourceId: request.source.id,
      start: ev.start,
      end: ev.end,
      quote: ev.quote
    }));

    const liftedProps: Record<string, EpistemicValue<unknown> | unknown> = {};
    for (const [k, v] of Object.entries(cand.properties)) {
      liftedProps[k] = {
        value: v,
        mode: "Inferred",
        confidence: cand.confidence,
        prov: [request.source.id]
      };
    }

    staged.push({
      status: "candidate",
      kind: cand.kind,
      epistemicMode: "Inferred",
      confidence: cand.confidence,
      provenance: provList,
      properties: liftedProps,
      referenceWarnings
    });
  });

  return {
    status: errors.length === 0 ? "staged" : "rejected",
    abstained: false,
    staged: errors.length === 0 ? staged : [],
    errors
  };
}

export interface VocabularyRefinementProposal {
  addKind?: { id: string; def: KindDef };
  addOptionalProperty?: { targetKind: string; propertyName: string; def: PropertyDef };
  rationale: string;
}

export interface VocabularyDraftResult {
  draftVersion: string;
  draftModule: VocabularyModule;
  provenance: {
    baseNamespace: string;
    baseVersion: string;
    triggerSignalId: string;
    rationale: string;
  };
}

function bumpMinorDraft(version: string): string {
  const parts = version.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    throw new Error(`Invalid semantic version '${version}'`);
  }
  return `${parts[0]}.${parts[1] + 1}.0-draft`;
}

export function prepareVocabularyRefinement(
  coreVocab: VocabularyModule,
  baseVocab: VocabularyModule,
  triggerSignal: SignalRecord,
  proposal: VocabularyRefinementProposal
): VocabularyDraftResult {
  const draft = structuredClone(baseVocab);
  const draftVersion = bumpMinorDraft(baseVocab.version);

  if (proposal.addKind) {
    if (draft.kinds[proposal.addKind.id]) {
      throw new Error(`Kind '${proposal.addKind.id}' already exists in ${baseVocab.namespace}`);
    }
    draft.kinds[proposal.addKind.id] = structuredClone(proposal.addKind.def);
  }

  if (proposal.addOptionalProperty) {
    const { targetKind, propertyName, def } = proposal.addOptionalProperty;
    if (def.required) {
      throw new Error(
        `Minor vocabulary refinement '${propertyName}' on '${targetKind}' cannot be required.`
      );
    }
    const target = draft.kinds[targetKind];
    if (!target) {
      throw new Error(`Target kind '${targetKind}' not found in ${baseVocab.namespace}`);
    }
    target.properties[propertyName] = structuredClone(def);
  }

  // Validate draft against core pushout (Axiom I2 + tree acyclicity) without altering baseVocab
  const checkExts = baseVocab.namespace === "core" ? [] : [draft];
  const checkBase = baseVocab.namespace === "core" ? draft : coreVocab;
  composePushout(checkBase, checkExts);

  return {
    draftVersion,
    draftModule: draft,
    provenance: {
      baseNamespace: baseVocab.namespace,
      baseVersion: baseVocab.version,
      triggerSignalId: triggerSignal.id,
      rationale: proposal.rationale
    }
  };
}
