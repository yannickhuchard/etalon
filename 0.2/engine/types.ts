export type EpistemicMode =
  | "Observed"
  | "Declared"
  | "Inferred"
  | "Planned"
  | "Assumed";

export const EPISTEMIC_ORDER: Record<EpistemicMode, number> = {
  Assumed: 0,
  Planned: 1,
  Inferred: 2,
  Declared: 3,
  Observed: 4
};

export interface EpistemicValue<T> {
  value: T;
  mode: EpistemicMode;
  confidence: number;
  prov?: string[];
}

export function epistemicJoin<T>(
  a: EpistemicValue<unknown>,
  b: EpistemicValue<unknown>,
  value: T
): EpistemicValue<T> {
  const mode = EPISTEMIC_ORDER[a.mode] <= EPISTEMIC_ORDER[b.mode] ? a.mode : b.mode;
  const confidence = Number((a.confidence * b.confidence).toFixed(6));
  const prov = Array.from(new Set([...(a.prov ?? []), ...(b.prov ?? [])]));
  return { value, mode, confidence, prov };
}

export interface DimensionalQuantity {
  value: number;
  unit: string;
  mode?: EpistemicMode;
  confidence?: number;
  prov?: string[];
}

export interface Interval {
  start: string;
  end?: string | null;
}

export interface PropertyDef {
  type?:
    | "string"
    | "integer"
    | "number"
    | "boolean"
    | "date"
    | "datetime"
    | "interval"
    | "uri"
    | "uuid"
    | "map"
    | "quantity"
    | "any";
  enum?: string[];
  ref?: string;
  dimension?: string;
  list?: boolean;
  required?: boolean;
  description: string;
}

export interface KindDef {
  parent: string | null;
  abstract: boolean;
  isRelator?: boolean;
  description: string;
  properties: Record<string, PropertyDef>;
}

export interface RoleDef {
  category: "role" | "phase" | "trait";
  parent: string | null;
  allowedKinds: string[];
  groundedByRelators: string[];
}

export interface UnitDef {
  base: Record<string, number>;
  factor: number;
}

export type LexicalRelation =
  | "preferredLabel"
  | "exactSynonym"
  | "altSynonym"
  | "narrowerSynonym"
  | "broaderSynonym"
  | "deprecatedAlias";

export interface LexicalScope {
  vertical?: string;
  jurisdiction?: string;
  legalEntity?: string;
}

export interface LexicalEntry {
  concept: string;
  lang: string;
  form: string;
  relation: LexicalRelation;
  scope?: LexicalScope;
}

export interface VocabularyModule {
  etalonFormal: "0.2-formal";
  namespace: string;
  version: string;
  name: string;
  extendsVocabularies: string[];
  dimensions: {
    base: string[];
    units: Record<string, UnitDef>;
  };
  kinds: Record<string, KindDef>;
  roles: Record<string, RoleDef>;
  invariants: string[];
  lexicon?: LexicalEntry[];
}

export interface ComposedSchema {
  namespaces: string[];
  units: Map<string, UnitDef>;
  kinds: Map<string, KindDef & { namespace: string }>;
  roles: Map<string, RoleDef & { namespace: string }>;
  invariants: Set<string>;
  lexicon: LexicalEntry[];
}

export interface EntityInstance {
  id: string;
  kind: string;
  name?: string;
  properties: Record<string, unknown>;
  traits?: string[];
  phase?: string;
}

export interface RelatorInstance {
  id: string;
  kind: string;
  participants: Record<string, string | string[]>;
  properties: Record<string, unknown>;
}

export interface RoleAssertion {
  entityId: string;
  role: string;
  groundedBy: string;
  validInterval?: Interval;
}

export interface WaiverRecord {
  id: string;
  ruleId: string;
  targetIds: string[];
  until: string;
  approvedBy: string;
  riskId: string;
}

export interface SignalRecord {
  id: string;
  signalSeverity: "info" | "warning" | "critical";
  signalKind:
    | "rule-violation"
    | "sheaf-obstruction"
    | "conservation-breach"
    | "tsa-expiry"
    | "conflict"
    | "envelope-breach"
    | "lexical-ambiguity";
  ruleId: string;
  message: string;
  drawnFrom: string[];
}

export interface TwinState {
  $schema?: string;
  etalonFormal: "0.2-formal";
  twinId: string;
  name: string;
  world: string;
  asOfValid: string;
  asOfTx: string;
  uses: string[];
  entities: EntityInstance[];
  relators: RelatorInstance[];
  roles?: RoleAssertion[];
  waivers?: WaiverRecord[];
  signals?: SignalRecord[];
}

export type PatchOp =
  | { op: "AddEntity"; entity: EntityInstance }
  | { op: "DelEntity"; entity: EntityInstance }
  | { op: "SetAttr"; target: string; path: string; before: unknown; after: unknown }
  | { op: "BindRel"; relator: RelatorInstance }
  | { op: "UnbindRel"; relator: RelatorInstance }
  | { op: "SchemaExt"; vocabulary: string }
  | { op: "SchemaRetract"; vocabulary: string };

export interface CausalCommit {
  specversion: "1.0";
  id: string;
  source: string;
  type: "io.amase.etalon.formal.Commit";
  subject: string;
  time: string;
  datacontenttype: "application/json";
  data: {
    parents: string[];
    commitHash: string;
    world: string;
    validAt: string;
    by: string;
    via: string;
    because?: string;
    patches: PatchOp[];
  };
}

export interface ViewSlice {
  viewpoint: string;
  twin: TwinState;
}

export interface EvolutionTrajectory {
  id: string;
  branches: Record<
    string,
    {
      forkCommit: string | null;
      commits: CausalCommit[];
      latestTwin: TwinState;
    }
  >;
}

export interface Diagnostic {
  code: string;
  severity: "error" | "warning";
  message: string;
  subjectIds: string[];
}

export interface ValidationReport {
  valid: boolean;
  errors: Diagnostic[];
  signals: SignalRecord[];
}

export const CANONICAL_ID_REGEX =
  /^urn:etalon:id:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
