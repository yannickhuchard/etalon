import { createHash } from "node:crypto";
import { canonicalJson } from "./patch-groupoid.ts";
import type { EpistemicMode, SignalRecord } from "./types.ts";

export type ReferencePolicy = "closed" | "extensible" | "open";

export interface ReferenceValue {
  code: string;
  label: string;
  validFrom: string;
  validTo?: string | null;
  provenance: string;
}

export interface ReferenceSetRelease {
  id: string;
  version: string;
  authority: string;
  policy: ReferencePolicy;
  values: ReferenceValue[];
  hash?: string;
}

export type ReferenceResolution =
  | {
      status: "accepted";
      epistemicMode: EpistemicMode;
      value: ReferenceValue;
    }
  | {
      status: "rejected-inactive";
      reason: string;
      signal: SignalRecord;
    }
  | {
      status: "rejected-closed";
      reason: string;
      signal: SignalRecord;
    }
  | {
      status: "accepted-candidate";
      epistemicMode: EpistemicMode;
      requiresReview: true;
      signal: SignalRecord;
    }
  | {
      status: "accepted-open";
      epistemicMode: EpistemicMode;
      unlisted: true;
    };

export function sealReferenceSet(set: ReferenceSetRelease): ReferenceSetRelease & { hash: string } {
  const withoutHash = {
    id: set.id,
    version: set.version,
    authority: set.authority,
    policy: set.policy,
    values: set.values
  };
  const computed = createHash("sha256").update(canonicalJson(withoutHash)).digest("hex");
  if (set.hash !== undefined && set.hash !== computed) {
    throw new Error(
      `ReferenceSet hash mismatch for ${set.id}@${set.version}: expected ${computed}, got ${set.hash}`
    );
  }
  return { ...withoutHash, hash: computed };
}

function isActiveAt(val: ReferenceValue, atIso: string): boolean {
  const atMs = Date.parse(atIso);
  const fromMs = Date.parse(val.validFrom);
  if (Number.isNaN(atMs) || Number.isNaN(fromMs)) return false;
  if (atMs < fromMs) return false;
  if (val.validTo !== undefined && val.validTo !== null) {
    const toMs = Date.parse(val.validTo);
    if (!Number.isNaN(toMs) && atMs >= toMs) return false;
  }
  return true;
}

/**
 * Resolves a code against a sealed 3-policy ReferenceSet at UTC instant atIso ([validFrom, validTo)).
 * Known inactive codes are rejected even in 'open' sets (SEDA invariance rule).
 */
export function resolveReferenceCode(
  refSet: ReferenceSetRelease,
  code: string,
  atIso: string
): ReferenceResolution {
  const known = refSet.values.find((v) => v.code === code);
  if (known) {
    if (isActiveAt(known, atIso)) {
      return {
        status: "accepted",
        epistemicMode: "Declared",
        value: known
      };
    }
    return {
      status: "rejected-inactive",
      reason: `Reference code '${code}' in ${refSet.id}@${refSet.version} is outside [${known.validFrom}, ${known.validTo ?? "∞"}) at ${atIso}.`,
      signal: {
        id: `sig:ref-inactive:${refSet.id}:${code}`,
        signalKind: "rule-violation",
        signalSeverity: "critical",
        ruleId: "reference-set-temporal-validity",
        message: `Inactive reference code '${code}' at ${atIso}.`,
        drawnFrom: [refSet.id]
      }
    };
  }

  switch (refSet.policy) {
    case "closed":
      return {
        status: "rejected-closed",
        reason: `Code '${code}' is not in closed ReferenceSet ${refSet.id}@${refSet.version}.`,
        signal: {
          id: `sig:ref-closed:${refSet.id}:${code}`,
          signalKind: "rule-violation",
          signalSeverity: "critical",
          ruleId: "reference-set-closed-policy",
          message: `Unlisted code '${code}' rejected by closed ReferenceSet ${refSet.id}.`,
          drawnFrom: [refSet.id]
        }
      };
    case "extensible":
      return {
        status: "accepted-candidate",
        epistemicMode: "Inferred",
        requiresReview: true,
        signal: {
          id: `sig:ref-extensible:${refSet.id}:${code}`,
          signalKind: "rule-violation",
          signalSeverity: "info",
          ruleId: "reference-set-extensible-candidate",
          message: `Unlisted code '${code}' staged as candidate requiring governance review in ${refSet.id}.`,
          drawnFrom: [refSet.id]
        }
      };
    case "open":
      return {
        status: "accepted-open",
        epistemicMode: "Inferred",
        unlisted: true
      };
  }
}
