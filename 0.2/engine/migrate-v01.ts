import { createHash } from "node:crypto";
import type { EntityInstance, RelatorInstance, RoleAssertion, TwinState } from "./types.ts";

export interface Etalon01Entity {
  id: string;
  type: string;
  name?: string;
  summary?: string;
  owner?: string;
  partOf?: string;
  tags?: string[];
  [key: string]: unknown;
}

export interface Etalon01Relation {
  id: string;
  type: string;
  from: string;
  to: string;
  [key: string]: unknown;
}

export interface Etalon01Twin {
  etalon: "0.1";
  id: string;
  name: string;
  uses?: string[];
  entities: Etalon01Entity[];
  relations: Etalon01Relation[];
}

const ETALON_NAMESPACE_BYTES = Buffer.from("6ba7b8109dad11d180b400c04fd430c8", "hex");

/**
 * Deterministic RFC 4122 UUIDv5 canonical ID lifting from <twin.id>#<local.id>
 */
export function mintCanonicalIdV5(twinId: string, localId: string): string {
  const input = `${twinId}#${localId}`;
  const hash = createHash("sha1")
    .update(ETALON_NAMESPACE_BYTES)
    .update(input, "utf8")
    .digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant RFC 4122
  const hex = bytes.toString("hex");
  return `urn:etalon:id:${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

const ROLE_LIFT_MAP: Record<string, { rigidKind: string; role: string }> = {
  "etalon:Employee": { rigidKind: "core:NaturalAgent", role: "core:Employee" },
  "etalon:Customer": { rigidKind: "core:NaturalAgent", role: "core:Customer" },
  "etalon:HumanInTheLoop": { rigidKind: "core:NaturalAgent", role: "core:HumanInTheLoop" },
  "etalon:Regulator": { rigidKind: "core:LegalEntity", role: "core:Regulator" },
  "etalon:Supplier": { rigidKind: "core:LegalEntity", role: "core:Supplier" },
  "etalon:Partner": { rigidKind: "core:LegalEntity", role: "core:Partner" },
  "insurance:ClaimsHandler": { rigidKind: "core:NaturalAgent", role: "ins:ClaimsHandler" }
};

const KIND_LIFT_MAP: Record<string, string> = {
  "etalon:Person": "core:NaturalAgent",
  "etalon:Company": "core:LegalEntity",
  "etalon:Enterprise": "core:EnterpriseGroup",
  "etalon:Team": "core:Team",
  "etalon:Api": "core:Api",
  "insurance:ClaimApi": "core:Api",
  "etalon:Service": "core:Service",
  "etalon:Application": "core:Application",
  "etalon:Database": "core:Database",
  "etalon:RelationalDatabase": "core:Database",
  "etalon:Container": "core:Container",
  "etalon:VirtualMachine": "core:VirtualMachine",
  "etalon:Decision": "core:Decision",
  "etalon:CurrentStateArchitecture": "core:Architecture",
  "etalon:Dataset": "core:DomainConcept",
  "insurance:Claim": "core:DomainConcept"
};

const REL_LIFT_MAP: Record<string, { kind: string; srcSlot: string; dstSlot: string }> = {
  "etalon:Calls": { kind: "core:ServiceBinding", srcSlot: "caller", dstSlot: "callee" },
  "etalon:SendsTo": { kind: "core:ServiceBinding", srcSlot: "caller", dstSlot: "callee" },
  "etalon:FlowsTo": { kind: "core:DataFlowBinding", srcSlot: "flowSource", dstSlot: "flowTarget" },
  "etalon:RunsOn": { kind: "core:DeploymentBinding", srcSlot: "workload", dstSlot: "host" },
  "etalon:Protects": { kind: "core:ProtectionBinding", srcSlot: "guard", dstSlot: "protectedTarget" },
  "etalon:Realises": { kind: "core:RealisationBinding", srcSlot: "realiser", dstSlot: "realised" }
};

export function migrateFromEtalon01(twin01: Etalon01Twin, timestamp = "2026-12-04T00:00:00Z"): TwinState {
  const idMap = new Map<string, string>();
  for (const e of twin01.entities) {
    idMap.set(e.id, mintCanonicalIdV5(twin01.id, e.id));
  }
  const mapRef = (localId: string): string => idMap.get(localId) ?? mintCanonicalIdV5(twin01.id, localId);

  const entities: EntityInstance[] = [];
  const relators: RelatorInstance[] = [];
  const roles: RoleAssertion[] = [];
  let legalEntityForEmployment: string | null = null;

  for (const e of twin01.entities) {
    if (e.type === "etalon:Company" || e.type === "etalon:Enterprise") {
      legalEntityForEmployment = mapRef(e.id);
      break;
    }
  }

  for (const e of twin01.entities) {
    const cid = mapRef(e.id);
    const roleLift = ROLE_LIFT_MAP[e.type];
    const kind = roleLift ? roleLift.rigidKind : (KIND_LIFT_MAP[e.type] ?? "core:Service");

    const props: Record<string, unknown> = {
      aliases: { etalon01Uri: `${twin01.id}#${e.id}`, etalon01Type: e.type }
    };
    if (typeof e.summary === "string") props.summary = e.summary;
    if (typeof e.partOf === "string") props.partOf = mapRef(e.partOf);
    if (Array.isArray(e.tags)) props.tags = e.tags;

    if (kind === "core:LegalEntity") {
      props.registrationId = String(e.registrationId ?? `MIG-${e.id}`);
      props.country = String(e.country ?? "EU");
    } else if (kind === "core:Database") {
      props.dbEngine = String(e.engine ?? "PostgreSQL");
      if (typeof e.sizeGb === "number") {
        props.storageCapacity = { value: e.sizeGb, unit: "GiB", mode: "Declared", confidence: 1.0 };
      }
    } else if (kind === "core:Container") {
      props.image = String(e.image ?? `registry.local/${e.id}:latest`);
      if (typeof e.replicas === "number") {
        props.replicas = { value: e.replicas, unit: "1", mode: "Declared", confidence: 1.0 };
      }
      if (typeof e.memoryGb === "number") {
        props.memoryLimit = { value: e.memoryGb, unit: "GiB", mode: "Declared", confidence: 1.0 };
      }
    } else if (kind === "core:Api") {
      if (typeof e.protocol === "string") props.protocol = e.protocol;
      if (typeof e.exposure === "string") props.exposure = e.exposure;
    } else if (kind === "core:Decision") {
      props.context = String(e.context ?? e.summary ?? "Migrated ADR");
      props.decidedOn = String(e.decidedOn ?? timestamp.slice(0, 10));
    } else if (kind === "core:Architecture") {
      props.world = "actual";
      props.archKind = "current";
      if (Array.isArray(e.elements)) {
        props.elements = (e.elements as string[]).map(mapRef);
      }
    } else if (kind === "core:DomainConcept") {
      props.classification = "confidential";
      props.canonicalDefinition = String(e.summary ?? e.name ?? e.id);
    }

    entities.push({
      id: cid,
      kind,
      ...(e.name ? { name: e.name } : {}),
      properties: props
    });

    if (typeof e.owner === "string") {
      relators.push({
        id: mintCanonicalIdV5(twin01.id, `own-${e.id}`),
        kind: "core:Ownership",
        participants: { ownerParty: mapRef(e.owner), asset: cid },
        properties: {
          effectiveInterval: { start: timestamp, end: null },
          relatorStatus: "active"
        }
      });
    }

    if (roleLift && legalEntityForEmployment && roleLift.role === "ins:ClaimsHandler") {
      const empRelId = mintCanonicalIdV5(twin01.id, `emp-${e.id}`);
      relators.push({
        id: empRelId,
        kind: "core:Employment",
        participants: { employer: legalEntityForEmployment, employee: cid },
        properties: {
          effectiveInterval: { start: timestamp, end: null },
          relatorStatus: "active",
          roleTitle: "Claims Handler"
        }
      });
      roles.push({
        entityId: cid,
        role: "ins:ClaimsHandler",
        groundedBy: empRelId
      });
    }
  }

  for (const r of twin01.relations) {
    const spec = REL_LIFT_MAP[r.type] ?? {
      kind: "core:ServiceBinding",
      srcSlot: "caller",
      dstSlot: "callee"
    };
    relators.push({
      id: mapRef(r.id),
      kind: spec.kind,
      participants: {
        [spec.srcSlot]: mapRef(r.from),
        [spec.dstSlot]: mapRef(r.to)
      },
      properties: {
        effectiveInterval: { start: timestamp, end: null },
        relatorStatus: "active",
        ...(typeof r.protocol === "string" ? { bindingProtocol: r.protocol } : {})
      }
    });
  }

  return {
    etalonFormal: "0.2-formal",
    twinId: twin01.id,
    name: twin01.name,
    world: "actual",
    asOfValid: timestamp,
    asOfTx: timestamp,
    uses: ["core", "ins"],
    entities,
    relators,
    roles
  };
}

/**
 * Backward projection functor Δ_F recovering valid ETALON 0.1 JSON structure.
 */
export function projectToEtalon01(formalTwin: TwinState): Etalon01Twin {
  const localIdOf = (cid: string, aliases?: Record<string, unknown>): string => {
    const uri = typeof aliases?.etalon01Uri === "string" ? aliases.etalon01Uri : "";
    const hashIdx = uri.indexOf("#");
    return hashIdx >= 0 ? uri.slice(hashIdx + 1) : cid.slice(-12);
  };

  const idToLocal = new Map<string, string>();
  for (const e of formalTwin.entities) {
    idToLocal.set(e.id, localIdOf(e.id, e.properties.aliases as Record<string, unknown> | undefined));
  }

  const entities: Etalon01Entity[] = formalTwin.entities.map((e) => {
    const aliases = e.properties.aliases as Record<string, unknown> | undefined;
    const origType = typeof aliases?.etalon01Type === "string" ? aliases.etalon01Type : `etalon:${e.kind.split(":")[1]}`;
    const out: Etalon01Entity = {
      id: idToLocal.get(e.id)!,
      type: origType,
      ...(e.name ? { name: e.name } : {})
    };
    if (typeof e.properties.summary === "string") out.summary = e.properties.summary;
    if (typeof e.properties.protocol === "string") out.protocol = e.properties.protocol;
    return out;
  });

  const relations: Etalon01Relation[] = [];
  for (const r of formalTwin.relators) {
    if (r.kind === "core:ServiceBinding") {
      relations.push({
        id: r.id.slice(-12),
        type: "etalon:Calls",
        from: idToLocal.get(String(r.participants.caller)) ?? String(r.participants.caller),
        to: idToLocal.get(String(r.participants.callee)) ?? String(r.participants.callee)
      });
    } else if (r.kind === "core:DeploymentBinding") {
      relations.push({
        id: r.id.slice(-12),
        type: "etalon:RunsOn",
        from: idToLocal.get(String(r.participants.workload)) ?? String(r.participants.workload),
        to: idToLocal.get(String(r.participants.host)) ?? String(r.participants.host)
      });
    } else if (r.kind === "core:DataFlowBinding") {
      relations.push({
        id: r.id.slice(-12),
        type: "etalon:FlowsTo",
        from: idToLocal.get(String(r.participants.flowSource)) ?? String(r.participants.flowSource),
        to: idToLocal.get(String(r.participants.flowTarget)) ?? String(r.participants.flowTarget)
      });
    }
  }

  return {
    etalon: "0.1",
    id: formalTwin.twinId,
    name: formalTwin.name,
    entities,
    relations
  };
}
