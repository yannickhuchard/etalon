import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const vocabDir = join(rootDir, "vocabularies");
const schemaDir = join(rootDir, "schemas");

function loadVocabularies() {
  const files = readdirSync(vocabDir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  return files.map((file) => {
    const raw = readFileSync(join(vocabDir, file), "utf8");
    return { file, mod: JSON.parse(raw) };
  });
}

function composeAndCheck(entries) {
  const kinds = new Map();
  const roles = new Map();
  const units = new Set();

  // Load core first, then extensions in alphabetical order
  const ordered = [
    ...entries.filter((e) => e.mod.namespace === "core"),
    ...entries.filter((e) => e.mod.namespace !== "core")
  ];

  for (const { file, mod } of ordered) {
    if (mod.etalonFormal !== "0.2-formal") {
      throw new Error(`Unsupported etalonFormal in ${file}: ${mod.etalonFormal}`);
    }
    for (const u of Object.keys(mod.dimensions?.units ?? {})) {
      units.add(u);
    }
    for (const [kindId, def] of Object.entries(mod.kinds ?? {})) {
      if (kinds.has(kindId)) {
        throw new Error(`Schema pushout collision on kind ${kindId} in ${file}`);
      }
      kinds.set(kindId, { ...def, id: kindId, namespace: mod.namespace });
    }
    for (const [roleId, def] of Object.entries(mod.roles ?? {})) {
      if (roles.has(roleId)) {
        throw new Error(`Schema pushout collision on role ${roleId} in ${file}`);
      }
      roles.set(roleId, { ...def, id: roleId, namespace: mod.namespace });
    }
  }

  // Verify rooted acyclic tree and Axiom I2 monotonic property non-redefinition
  for (const [kindId, def] of kinds.entries()) {
    const visited = new Set([kindId]);
    let cursor = def.parent;
    const ownProps = new Set(Object.keys(def.properties ?? {}));
    while (cursor !== null) {
      if (visited.has(cursor)) {
        throw new Error(`Cycle detected in rigid kind tree at ${cursor}`);
      }
      visited.add(cursor);
      const parentDef = kinds.get(cursor);
      if (!parentDef) {
        throw new Error(`Missing parent kind ${cursor} referenced by ${kindId}`);
      }
      for (const pName of Object.keys(parentDef.properties ?? {})) {
        if (ownProps.has(pName)) {
          throw new Error(`Axiom I2 violation: ${kindId} redefines inherited property ${pName} from ${cursor}`);
        }
      }
      cursor = parentDef.parent;
    }
  }

  // Determine relator ancestry
  const isRelatorKind = (kindId) => {
    let cur = kindId;
    while (cur !== null) {
      if (cur === "core:Relator") return true;
      const d = kinds.get(cur);
      if (!d) return false;
      if (d.isRelator) return true;
      cur = d.parent;
    }
    return false;
  };

  const concreteEntityKinds = [];
  const concreteRelatorKinds = [];
  for (const [kindId, def] of kinds.entries()) {
    if (def.abstract) continue;
    if (isRelatorKind(kindId)) {
      concreteRelatorKinds.push(kindId);
    } else {
      concreteEntityKinds.push(kindId);
    }
  }

  concreteEntityKinds.sort();
  concreteRelatorKinds.sort();
  const allRoles = Array.from(roles.keys()).sort();
  const allUnits = Array.from(units).sort();

  return { concreteEntityKinds, concreteRelatorKinds, allRoles, allUnits };
}

function buildVocabularySchema() {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://amase.io/etalon/0.2-formal/schema/vocabulary.schema.json",
    title: "ETALON Formal Core Vocabulary Schema (Draft 0.2-formal)",
    type: "object",
    additionalProperties: false,
    required: ["etalonFormal", "namespace", "version", "name", "extendsVocabularies", "dimensions", "kinds", "roles", "invariants"],
    properties: {
      etalonFormal: { const: "0.2-formal" },
      namespace: { type: "string", pattern: "^[a-z][a-z0-9-]*$" },
      version: { type: "string", pattern: "^\\d+\\.\\d+\\.\\d+$" },
      name: { type: "string", minLength: 1 },
      extendsVocabularies: { type: "array", items: { type: "string", pattern: "^[a-z][a-z0-9-]*$" } },
      dimensions: {
        type: "object",
        additionalProperties: false,
        required: ["base", "units"],
        properties: {
          base: { type: "array", items: { type: "string", minLength: 1 } },
          units: {
            type: "object",
            additionalProperties: {
              type: "object",
              additionalProperties: false,
              required: ["base", "factor"],
              properties: {
                base: { type: "object", additionalProperties: { type: "integer" } },
                factor: { type: "number", exclusiveMinimum: 0 }
              }
            }
          }
        }
      },
      kinds: {
        type: "object",
        propertyNames: { pattern: "^[a-z][a-z0-9-]*:[A-Z][A-Za-z0-9]*$" },
        additionalProperties: {
          type: "object",
          additionalProperties: false,
          required: ["parent", "abstract", "description", "properties"],
          properties: {
            parent: { type: ["string", "null"], pattern: "^[a-z][a-z0-9-]*:[A-Z][A-Za-z0-9]*$" },
            abstract: { type: "boolean" },
            isRelator: { type: "boolean" },
            description: { type: "string", minLength: 1 },
            properties: {
              type: "object",
              propertyNames: { pattern: "^[a-z][A-Za-z0-9]*$" },
              additionalProperties: {
                type: "object",
                additionalProperties: false,
                required: ["description"],
                properties: {
                  type: { enum: ["string", "integer", "number", "boolean", "date", "datetime", "interval", "uri", "uuid", "map", "quantity", "any"] },
                  enum: { type: "array", minItems: 1, items: { type: "string", minLength: 1 } },
                  ref: { type: "string", pattern: "^[a-z][a-z0-9-]*:[A-Z][A-Za-z0-9]*$" },
                  dimension: { type: "string", minLength: 1 },
                  list: { type: "boolean" },
                  required: { type: "boolean" },
                  description: { type: "string", minLength: 1 }
                },
                oneOf: [
                  { required: ["type"] },
                  { required: ["enum"] },
                  { required: ["ref"] }
                ]
              }
            }
          }
        }
      },
      roles: {
        type: "object",
        propertyNames: { pattern: "^[a-z][a-z0-9-]*:[A-Z][A-Za-z0-9]*$" },
        additionalProperties: {
          type: "object",
          additionalProperties: false,
          required: ["category", "parent", "allowedKinds", "groundedByRelators"],
          properties: {
            category: { enum: ["role", "phase", "trait"] },
            parent: { type: ["string", "null"], pattern: "^[a-z][a-z0-9-]*:[A-Z][A-Za-z0-9]*$" },
            allowedKinds: { type: "array", items: { type: "string", pattern: "^[a-z][a-z0-9-]*:[A-Z][A-Za-z0-9]*$" } },
            groundedByRelators: { type: "array", items: { type: "string", pattern: "^[a-z][a-z0-9-]*:[A-Z][A-Za-z0-9]*$" } }
          }
        }
      },
      invariants: { type: "array", items: { type: "string", minLength: 1 } },
      lexicon: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["concept", "lang", "form", "relation"],
          properties: {
            concept: { type: "string", pattern: "^[a-z][a-z0-9-]*:[A-Z][A-Za-z0-9]*$" },
            lang: { type: "string", minLength: 2 },
            form: { type: "string", minLength: 1 },
            relation: { enum: ["preferredLabel", "exactSynonym", "altSynonym", "narrowerSynonym", "broaderSynonym", "deprecatedAlias"] },
            scope: {
              type: "object",
              additionalProperties: false,
              properties: {
                vertical: { type: "string" },
                jurisdiction: { type: "string" },
                legalEntity: { type: "string" }
              }
            }
          }
        }
      }
    }
  };
}

function buildTwinSchema({ concreteEntityKinds, concreteRelatorKinds, allRoles, allUnits }) {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://amase.io/etalon/0.2-formal/schema/twin.schema.json",
    title: "ETALON Formal Core Twin Snapshot Schema (Draft 0.2-formal)",
    type: "object",
    additionalProperties: false,
    required: ["etalonFormal", "twinId", "name", "world", "asOfValid", "asOfTx", "uses", "entities", "relators"],
    $defs: {
      CanonicalId: {
        type: "string",
        pattern: "^urn:etalon:id:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
      },
      EpistemicMode: {
        enum: ["Observed", "Declared", "Inferred", "Planned", "Assumed"]
      },
      DimensionalQuantity: {
        type: "object",
        additionalProperties: false,
        required: ["value", "unit"],
        properties: {
          value: { type: "number" },
          unit: { enum: allUnits },
          mode: { $ref: "#/$defs/EpistemicMode" },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          prov: { type: "array", items: { type: "string", minLength: 1 } }
        }
      },
      Interval: {
        type: "object",
        additionalProperties: false,
        required: ["start"],
        properties: {
          start: { type: "string", minLength: 1 },
          end: { type: ["string", "null"] }
        }
      },
      EntityInstance: {
        type: "object",
        additionalProperties: false,
        required: ["id", "kind", "properties"],
        properties: {
          id: { $ref: "#/$defs/CanonicalId" },
          kind: { enum: concreteEntityKinds },
          name: { type: "string" },
          properties: { type: "object" },
          traits: { type: "array", items: { enum: allRoles } },
          phase: { type: "string" }
        }
      },
      RelatorInstance: {
        type: "object",
        additionalProperties: false,
        required: ["id", "kind", "participants", "properties"],
        properties: {
          id: { $ref: "#/$defs/CanonicalId" },
          kind: { enum: concreteRelatorKinds },
          participants: {
            type: "object",
            minProperties: 2,
            additionalProperties: {
              oneOf: [
                { $ref: "#/$defs/CanonicalId" },
                { type: "array", minItems: 1, items: { $ref: "#/$defs/CanonicalId" } }
              ]
            }
          },
          properties: { type: "object" }
        }
      },
      RoleAssertion: {
        type: "object",
        additionalProperties: false,
        required: ["entityId", "role", "groundedBy"],
        properties: {
          entityId: { $ref: "#/$defs/CanonicalId" },
          role: { enum: allRoles },
          groundedBy: { $ref: "#/$defs/CanonicalId" },
          validInterval: { $ref: "#/$defs/Interval" }
        }
      },
      WaiverRecord: {
        type: "object",
        additionalProperties: false,
        required: ["id", "ruleId", "targetIds", "until", "approvedBy", "riskId"],
        properties: {
          id: { $ref: "#/$defs/CanonicalId" },
          ruleId: { type: "string", minLength: 1 },
          targetIds: { type: "array", minItems: 1, items: { $ref: "#/$defs/CanonicalId" } },
          until: { type: "string", minLength: 1 },
          approvedBy: { $ref: "#/$defs/CanonicalId" },
          riskId: { $ref: "#/$defs/CanonicalId" }
        }
      }
    },
    properties: {
      $schema: { type: "string" },
      etalonFormal: { const: "0.2-formal" },
      twinId: { type: "string", pattern: "^[a-z][a-z0-9+.-]*:\\S+$" },
      name: { type: "string", minLength: 1 },
      world: { type: "string", minLength: 1 },
      asOfValid: { type: "string", minLength: 1 },
      asOfTx: { type: "string", minLength: 1 },
      uses: { type: "array", items: { type: "string", pattern: "^[a-z][a-z0-9-]*$" } },
      entities: { type: "array", items: { $ref: "#/$defs/EntityInstance" } },
      relators: { type: "array", items: { $ref: "#/$defs/RelatorInstance" } },
      roles: { type: "array", items: { $ref: "#/$defs/RoleAssertion" } },
      waivers: { type: "array", items: { $ref: "#/$defs/WaiverRecord" } },
      signals: { type: "array", items: { type: "object" } }
    }
  };
}

function buildCommitSchema() {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://amase.io/etalon/0.2-formal/schema/commit.schema.json",
    title: "ETALON Formal Core Causal Commit Schema (CloudEvents 1.0)",
    type: "object",
    additionalProperties: false,
    required: ["specversion", "id", "source", "type", "subject", "time", "datacontenttype", "data"],
    $defs: {
      CanonicalId: {
        type: "string",
        pattern: "^urn:etalon:id:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
      },
      PatchOp: {
        oneOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "entity"],
            properties: {
              op: { const: "AddEntity" },
              entity: { type: "object", required: ["id", "kind", "properties"] }
            }
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "entity"],
            properties: {
              op: { const: "DelEntity" },
              entity: { type: "object", required: ["id", "kind", "properties"] }
            }
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "target", "path", "before", "after"],
            properties: {
              op: { const: "SetAttr" },
              target: { $ref: "#/$defs/CanonicalId" },
              path: { type: "string", minLength: 1 },
              before: {},
              after: {}
            }
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "relator"],
            properties: {
              op: { const: "BindRel" },
              relator: { type: "object", required: ["id", "kind", "participants", "properties"] }
            }
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "relator"],
            properties: {
              op: { const: "UnbindRel" },
              relator: { type: "object", required: ["id", "kind", "participants", "properties"] }
            }
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "vocabulary"],
            properties: {
              op: { const: "SchemaExt" },
              vocabulary: { type: "string", minLength: 1 }
            }
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "vocabulary"],
            properties: {
              op: { const: "SchemaRetract" },
              vocabulary: { type: "string", minLength: 1 }
            }
          }
        ]
      }
    },
    properties: {
      specversion: { const: "1.0" },
      id: { type: "string", pattern: "^urn:etalon:commit:[0-9a-fA-F-]+$" },
      source: { type: "string", minLength: 1 },
      type: { const: "io.amase.etalon.formal.Commit" },
      subject: { $ref: "#/$defs/CanonicalId" },
      time: { type: "string", minLength: 1 },
      datacontenttype: { const: "application/json" },
      data: {
        type: "object",
        additionalProperties: false,
        required: ["parents", "commitHash", "world", "validAt", "by", "via", "patches"],
        properties: {
          parents: { type: "array", items: { type: "string", pattern: "^sha256:[0-9a-f]{64}$" } },
          commitHash: { type: "string", pattern: "^sha256:[0-9a-f]{64}$" },
          world: { type: "string", minLength: 1 },
          validAt: { type: "string", minLength: 1 },
          by: { $ref: "#/$defs/CanonicalId" },
          via: { type: "string", minLength: 1 },
          because: { $ref: "#/$defs/CanonicalId" },
          patches: { type: "array", minItems: 1, items: { $ref: "#/$defs/PatchOp" } }
        }
      }
    }
  };
}

function main() {
  const entries = loadVocabularies();
  const composed = composeAndCheck(entries);
  mkdirSync(schemaDir, { recursive: true });

  const schemas = {
    "vocabulary.schema.json": buildVocabularySchema(),
    "twin.schema.json": buildTwinSchema(composed),
    "commit.schema.json": buildCommitSchema()
  };

  for (const [name, schema] of Object.entries(schemas)) {
    writeFileSync(join(schemaDir, name), JSON.stringify(schema, null, 2) + "\n", "utf8");
  }

  console.log(
    JSON.stringify(
      {
        generated: Object.keys(schemas),
        concreteEntityKinds: composed.concreteEntityKinds.length,
        concreteRelatorKinds: composed.concreteRelatorKinds.length,
        roles: composed.allRoles.length,
        units: composed.allUnits.length
      },
      null,
      2
    )
  );
}

main();
