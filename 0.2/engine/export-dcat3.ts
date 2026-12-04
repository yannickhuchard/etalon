import { buildLexiconIndex } from "./lexicon.ts";
import { isSubkind } from "./schema-pushout.ts";
import {
  CANONICAL_ID_REGEX,
  type ComposedSchema,
  type DimensionalQuantity,
  type EntityInstance,
  type TwinState
} from "./types.ts";

export interface Dcat3LangLiteral {
  "@value": string;
  "@language": string;
}

export interface Dcat3DistributionNode {
  "@id": string;
  "@type": "dcat:Distribution";
  "dcterms:title": string;
  "dcat:byteSize"?: number;
  "dcat:mediaType"?: string;
  "spdx:checksum"?: {
    "@id": string;
    "@type": "spdx:Checksum";
    "spdx:algorithm": "spdx:checksumAlgorithm_sha256";
    "spdx:checksumValue": string;
  };
}

export interface Dcat3DatasetNode {
  "@id": string;
  "@type": "dcat:Dataset" | "dcat:DatasetSeries";
  "dcterms:title": string;
  "dcterms:description"?: string;
  "dcat:theme": string;
  "dcat:version"?: string;
  "dcat:temporalResolution"?: string;
  "dcat:spatialResolutionInMeters"?: number;
  "dcterms:spatial"?: string[];
  "odrl:hasPolicy"?: Array<{ "@id": string; "@type": "odrl:Policy"; "dcterms:title": string }>;
  "dcat:distribution"?: Dcat3DistributionNode[];
  "dcat:seriesMember"?: string[];
  "dcat:prev"?: string;
}

export interface Dcat3DataServiceNode {
  "@id": string;
  "@type": "dcat:DataService";
  "dcterms:title": string;
  "dcat:endpointDescription"?: string;
  "dcat:servesDataset"?: string[];
  "dcat:theme": string;
}

export interface Dcat3CatalogRecordNode {
  "@id": string;
  "@type": "dcat:CatalogRecord";
  "foaf:primaryTopic": string;
  "dcterms:modified": string;
  "prov:wasGeneratedBy": string;
}

export interface Dcat3SkosConceptNode {
  "@id": string;
  "@type": "skos:Concept";
  "skos:inScheme": string;
  "skos:notation": string;
  "skos:prefLabel": Dcat3LangLiteral[];
  "skos:altLabel"?: Dcat3LangLiteral[];
}

export interface Dcat3CatalogDocument {
  "@context": Record<string, string>;
  "@id": string;
  "@type": "dcat:Catalog";
  "dcterms:title": string;
  "dcterms:issued": string;
  "dcterms:modified": string;
  "dcat:themeTaxonomy": {
    "@id": string;
    "@type": "skos:ConceptScheme";
    "dcterms:title": string;
  };
  "dcat:dataset": Dcat3DatasetNode[];
  "dcat:service": Dcat3DataServiceNode[];
  "dcat:record": Dcat3CatalogRecordNode[];
  "skos:hasTopConcept": Dcat3SkosConceptNode[];
}

function conceptUri(kindId: string): string {
  const [ns, name] = kindId.split(":");
  return `urn:etalon:concept:${ns}:${name}`;
}

function computeByteSize(schema: ComposedSchema, cap: unknown): number | undefined {
  if (
    typeof cap !== "object" ||
    cap === null ||
    typeof (cap as DimensionalQuantity).value !== "number" ||
    typeof (cap as DimensionalQuantity).unit !== "string"
  ) {
    return undefined;
  }
  const q = cap as DimensionalQuantity;
  const uDef = schema.units.get(q.unit);
  if (!uDef || (uDef.base.bit ?? 0) !== 1) return undefined;
  const bits = q.value * uDef.factor;
  return Math.round(bits / 8);
}

function toDistribution(schema: ComposedSchema, carrier: EntityInstance): Dcat3DistributionNode {
  const byteSize = computeByteSize(schema, carrier.properties.storageCapacity);
  const mediaType =
    typeof carrier.properties.mediaType === "string"
      ? carrier.properties.mediaType
      : carrier.kind === "core:Database"
        ? "application/sql"
        : carrier.kind === "core:Stream"
          ? "application/cloudevents+json"
          : "application/octet-stream";

  const node: Dcat3DistributionNode = {
    "@id": carrier.id,
    "@type": "dcat:Distribution",
    "dcterms:title": carrier.name ?? carrier.id,
    ...(byteSize !== undefined ? { "dcat:byteSize": byteSize } : {}),
    "dcat:mediaType": mediaType
  };

  if (typeof carrier.properties.checksumSha256 === "string") {
    node["spdx:checksum"] = {
      "@id": `${carrier.id}#checksum`,
      "@type": "spdx:Checksum",
      "spdx:algorithm": "spdx:checksumAlgorithm_sha256",
      "spdx:checksumValue": carrier.properties.checksumSha256
    };
  }
  return node;
}

export function exportToDcat3JsonLd(
  schema: ComposedSchema,
  twin: TwinState
): Dcat3CatalogDocument {
  const entityMap = new Map(twin.entities.map((e) => [e.id, e]));
  const taxonomyId = "urn:etalon:taxonomy:core-multilingual";

  // Identify InformationEntities -> Datasets, DataCarriers -> Distributions, Services/APIs -> DataServices
  const infoEntities = twin.entities
    .filter((e) => isSubkind(schema, e.kind, "core:InformationEntity"))
    .sort((a, b) => a.id.localeCompare(b.id));

  const dataCarriers = twin.entities.filter((e) => isSubkind(schema, e.kind, "core:DataCarrier"));
  const carrierMap = new Map(dataCarriers.map((c) => [c.id, c]));

  const rules = twin.entities.filter((e) => isSubkind(schema, e.kind, "core:Rule"));

  // Map DataFlowBindings: infoEntityId -> Set<carrierId>, service/callerId -> Set<infoEntityId>
  const infoToCarriers = new Map<string, Set<string>>();
  const carrierToInfo = new Map<string, Set<string>>();
  for (const rel of twin.relators) {
    if (rel.kind !== "core:DataFlowBinding") continue;
    const dst = rel.participants.flowTarget;
    const carried = rel.participants.carriedInfo;
    const infoIds = Array.isArray(carried)
      ? carried
      : typeof carried === "string"
        ? [carried]
        : [];
    if (typeof dst === "string" && carrierMap.has(dst)) {
      for (const infoId of infoIds) {
        if (!infoToCarriers.has(infoId)) infoToCarriers.set(infoId, new Set());
        infoToCarriers.get(infoId)!.add(dst);
        if (!carrierToInfo.has(dst)) carrierToInfo.set(dst, new Set());
        carrierToInfo.get(dst)!.add(infoId);
      }
    }
  }

  // Fallback: if a DataCarrier has no explicit carriedInfo link, keep available for DataService linkage
  const datasets: Dcat3DatasetNode[] = infoEntities.map((ent) => {
    const carrierIds = Array.from(infoToCarriers.get(ent.id) ?? []).sort();
    const distributions = carrierIds
      .map((cid) => carrierMap.get(cid))
      .filter((c): c is EntityInstance => c !== undefined)
      .map((c) => toDistribution(schema, c));

    const jurisdictions = Array.isArray(ent.properties.allowedJurisdictions)
      ? (ent.properties.allowedJurisdictions as string[])
      : undefined;

    const applicablePolicies = rules
      .filter(
        (r) =>
          !Array.isArray(r.properties.appliesTo) ||
          (r.properties.appliesTo as string[]).includes(ent.id)
      )
      .map((r) => ({
        "@id": r.id,
        "@type": "odrl:Policy" as const,
        "dcterms:title": r.name ?? r.id
      }));

    const isSeries = ent.kind === "core:DatasetSeries";
    const node: Dcat3DatasetNode = {
      "@id": ent.id,
      "@type": isSeries ? "dcat:DatasetSeries" : "dcat:Dataset",
      "dcterms:title": ent.name ?? ent.id,
      "dcat:theme": conceptUri(ent.kind),
      ...(typeof ent.properties.canonicalDefinition === "string"
        ? { "dcterms:description": ent.properties.canonicalDefinition }
        : {}),
      ...(typeof ent.properties.datasetVersion === "string"
        ? { "dcat:version": ent.properties.datasetVersion }
        : {}),
      ...(typeof ent.properties.temporalResolution === "string"
        ? { "dcat:temporalResolution": ent.properties.temporalResolution }
        : {}),
      ...(typeof ent.properties.spatialResolutionMeters === "object" &&
      ent.properties.spatialResolutionMeters !== null
        ? {
            "dcat:spatialResolutionInMeters": (
              ent.properties.spatialResolutionMeters as DimensionalQuantity
            ).value
          }
        : {}),
      ...(jurisdictions && jurisdictions.length > 0 ? { "dcterms:spatial": jurisdictions } : {}),
      ...(applicablePolicies.length > 0 ? { "odrl:hasPolicy": applicablePolicies } : {}),
      ...(distributions.length > 0 ? { "dcat:distribution": distributions } : {})
    };

    if (isSeries) {
      if (Array.isArray(ent.properties.seriesMembers)) {
        node["dcat:seriesMember"] = ent.properties.seriesMembers as string[];
      }
      if (typeof ent.properties.previousSeriesVersion === "string") {
        node["dcat:prev"] = ent.properties.previousSeriesVersion;
      }
    }

    return node;
  });

  // Services / APIs / McpServers / EmbeddedMarketplaces -> dcat:DataService
  const serviceEntities = twin.entities
    .filter(
      (e) =>
        e.kind === "core:Api" ||
        e.kind === "core:McpServer" ||
        e.kind === "core:Service" ||
        e.kind === "ins:EmbeddedMarketplace"
    )
    .sort((a, b) => a.id.localeCompare(b.id));

  const services: Dcat3DataServiceNode[] = serviceEntities.map((svc) => {
    const served = new Set<string>();
    // Direct ServiceBinding to a carrier or API
    for (const rel of twin.relators) {
      if (rel.kind === "core:ServiceBinding" && rel.participants.caller === svc.id) {
        const calleeId = String(rel.participants.callee);
        for (const dsId of carrierToInfo.get(calleeId) ?? []) {
          served.add(dsId);
        }
      }
      if (
        rel.kind === "core:ServiceBinding" &&
        rel.participants.callee === svc.id &&
        typeof rel.participants.caller === "string"
      ) {
        // Also inspect if API connects downstream to a carrier
        for (const r2 of twin.relators) {
          if (r2.kind === "core:ServiceBinding" && r2.participants.caller === svc.id) {
            for (const dsId of carrierToInfo.get(String(r2.participants.callee)) ?? []) {
              served.add(dsId);
            }
          }
        }
      }
    }
    // Marketplace linked discoveryApi inherits datasets served by discoveryApi
    if (typeof svc.properties.discoveryApi === "string") {
      const apiId = svc.properties.discoveryApi;
      for (const rel of twin.relators) {
        if (rel.kind === "core:ServiceBinding" && rel.participants.caller === apiId) {
          for (const dsId of carrierToInfo.get(String(rel.participants.callee)) ?? []) {
            served.add(dsId);
          }
        }
      }
    }

    return {
      "@id": svc.id,
      "@type": "dcat:DataService",
      "dcterms:title": svc.name ?? svc.id,
      "dcat:theme": conceptUri(svc.kind),
      ...(typeof svc.properties.apiSpec === "string"
        ? { "dcat:endpointDescription": svc.properties.apiSpec }
        : {}),
      ...(served.size > 0 ? { "dcat:servesDataset": Array.from(served).sort() } : {})
    };
  });

  // CatalogRecords separating transaction time (asOfTx) from dataset content
  const records: Dcat3CatalogRecordNode[] = [...datasets, ...services].map((item) => {
    const suffix = item["@id"].replace("urn:etalon:id:", "");
    const ent = entityMap.get(item["@id"]);
    return {
      "@id": `urn:etalon:record:${suffix}`,
      "@type": "dcat:CatalogRecord",
      "foaf:primaryTopic": item["@id"],
      "dcterms:modified": twin.asOfTx,
      "prov:wasGeneratedBy": `urn:etalon:twin-snapshot:${ent?.kind.replace(":", "-") ?? "unknown"}`
    };
  });

  // Multilingual SKOS ConceptScheme from Lexicon (§2.5)
  const lex = buildLexiconIndex(schema, twin.relators);
  const concepts = Array.from(lex.byConcept.keys()).sort();
  const skosConcepts: Dcat3SkosConceptNode[] = concepts.map((c) => {
    const entries = lex.byConcept.get(c) ?? [];
    const prefByLang = new Map<string, string>();
    const altList: Dcat3LangLiteral[] = [];
    for (const e of entries) {
      if (e.relation === "preferredLabel" && !prefByLang.has(e.lang)) {
        prefByLang.set(e.lang, e.form);
      } else if (e.relation !== "deprecatedAlias") {
        altList.push({ "@value": e.form, "@language": e.lang });
      }
    }
    const prefLabels: Dcat3LangLiteral[] = Array.from(prefByLang.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([lang, val]) => ({ "@value": val, "@language": lang }));

    return {
      "@id": conceptUri(c),
      "@type": "skos:Concept",
      "skos:inScheme": taxonomyId,
      "skos:notation": c,
      "skos:prefLabel": prefLabels,
      ...(altList.length > 0 ? { "skos:altLabel": altList } : {})
    };
  });

  return {
    "@context": {
      dcat: "http://www.w3.org/ns/dcat#",
      dcterms: "http://purl.org/dc/terms/",
      odrl: "http://www.w3.org/ns/odrl/2/",
      prov: "http://www.w3.org/ns/prov#",
      skos: "http://www.w3.org/2004/02/skos/core#",
      spdx: "http://spdx.org/rdf/terms#",
      foaf: "http://xmlns.com/foaf/0.1/",
      xsd: "http://www.w3.org/2001/XMLSchema#"
    },
    "@id": twin.twinId,
    "@type": "dcat:Catalog",
    "dcterms:title": twin.name,
    "dcterms:issued": twin.asOfValid,
    "dcterms:modified": twin.asOfTx,
    "dcat:themeTaxonomy": {
      "@id": taxonomyId,
      "@type": "skos:ConceptScheme",
      "dcterms:title": "ETALON Formal Core Multilingual Concept Taxonomy"
    },
    "dcat:dataset": datasets,
    "dcat:service": services,
    "dcat:record": records,
    "skos:hasTopConcept": skosConcepts
  };
}

function assertNoBlankNodes(node: unknown, path = "$"): void {
  if (Array.isArray(node)) {
    node.forEach((item, i) => assertNoBlankNodes(item, `${path}[${i}]`));
    return;
  }
  if (node !== null && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if (typeof obj["@id"] === "string" && obj["@id"].startsWith("_:")) {
      throw new Error(`DCAT 3 export violation at ${path}: blank node '${obj["@id"]}' is forbidden`);
    }
    for (const [k, v] of Object.entries(obj)) {
      assertNoBlankNodes(v, `${path}.${k}`);
    }
  }
}

export function validateDcat3Export(doc: Dcat3CatalogDocument): {
  valid: boolean;
  datasetCount: number;
  distributionCount: number;
  serviceCount: number;
  recordCount: number;
  skosConceptCount: number;
} {
  for (const prefix of ["dcat", "dcterms", "odrl", "prov", "skos"]) {
    if (!doc["@context"][prefix]) {
      throw new Error(`Missing required JSON-LD @context prefix '${prefix}'`);
    }
  }
  if (doc["@type"] !== "dcat:Catalog") {
    throw new Error(`Root @type must be 'dcat:Catalog', got '${String(doc["@type"])}'`);
  }
  assertNoBlankNodes(doc);

  let distributionCount = 0;
  for (const ds of doc["dcat:dataset"]) {
    if (!CANONICAL_ID_REGEX.test(ds["@id"])) {
      throw new Error(`Dataset @id '${ds["@id"]}' violates canonical urn:etalon:id format`);
    }
    for (const dist of ds["dcat:distribution"] ?? []) {
      distributionCount += 1;
      if (!CANONICAL_ID_REGEX.test(dist["@id"])) {
        throw new Error(`Distribution @id '${dist["@id"]}' violates canonical urn:etalon:id format`);
      }
      if (dist["dcat:byteSize"] !== undefined && (!Number.isInteger(dist["dcat:byteSize"]) || dist["dcat:byteSize"] <= 0)) {
        throw new Error(`Distribution '${dist["@id"]}' has invalid dcat:byteSize '${String(dist["dcat:byteSize"])}'`);
      }
    }
  }

  for (const svc of doc["dcat:service"]) {
    if (!CANONICAL_ID_REGEX.test(svc["@id"])) {
      throw new Error(`DataService @id '${svc["@id"]}' violates canonical urn:etalon:id format`);
    }
  }

  const hasMultilingualSkos = doc["skos:hasTopConcept"].some(
    (c) => c["skos:prefLabel"].length >= 3
  );
  if (!hasMultilingualSkos) {
    throw new Error("DCAT 3 export must include multilingual SKOS concepts with >= 3 prefLabels");
  }

  return {
    valid: true,
    datasetCount: doc["dcat:dataset"].length,
    distributionCount,
    serviceCount: doc["dcat:service"].length,
    recordCount: doc["dcat:record"].length,
    skosConceptCount: doc["skos:hasTopConcept"].length
  };
}
