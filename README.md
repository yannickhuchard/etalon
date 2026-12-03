# AMASE ETALON 0.1

**Enterprise Twin Assembly & Architecture Language and ONtology** · **Status** draft · **Date** 2026-12-03 · **Licence** [MIT](LICENSE)

ETALON names everything in an enterprise, so that its architecture can be kept as a digital twin and every change to it can be seen. An *étalon* is the standard others are measured against.

It gives three things:

1. **An ontology** (§2): one tree of types. An API, a virtual machine, a journey, a feature, a decision, a reference architecture and a current-state architecture are all types in it.
2. **A twin** (§4): a JSON file of typed things and the relations between them.
3. **Records** (§5): a stream of everything that happened to the twin, which can be replayed and displayed.

ETALON is part of AMASE, the Accelerated Method for building an Adaptive and Sustainable Ecosystem, by Yannick Huchard. Using ETALON does not require using the method. MUST, SHOULD and MAY are to be read as in RFC 2119.

## 1. An example

An insurer's Claim API is not just "an API". It is a type of its own, which has everything an API has, and more:

```json
"ClaimApi": {
  "extends": "etalon:Api",
  "label": "Claim API",
  "description": "Opens, reads and settles claims.",
  "properties": {
    "linesOfBusiness": { "enum": ["motor", "home", "health"], "list": true, "required": true, "description": "The kinds of insurance it handles claims for." }
  }
}
```

The one the insurer runs is a thing of that type. `protocol` comes from API, `lifecycle` from Element, `owner` from Thing:

```json
{ "id": "claim-api", "type": "insurance:ClaimApi", "name": "Claim API",
  "properties": { "owner": "claims-team", "lifecycle": "live", "protocol": "REST", "linesOfBusiness": ["motor", "home"] } }
```

## 2. The ontology

Everything is an `etalon:Thing`. Below it:

| Branch | What it holds | Examples |
| --- | --- | --- |
| `Party` | Who acts, decides or is accountable | Persona, Customer, Team, Regulator, HumanInTheLoop |
| `Element` | What the enterprise is made of, runs or offers: business, software, data, infrastructure, security | Capability, Journey, Feature, Api, AiAgent, Database, Container, VirtualMachine, ApiGateway, AiGateway |
| `Intent` | What it wants, must do or chooses | Objective, Decision, Policy, Regulation, Risk, SystemicDebt |
| `Architecture` | A set of things seen as one whole | ReferenceArchitecture, CurrentStateArchitecture, TargetStateArchitecture, TransitionArchitecture |
| `Relation` | A named link from one thing to another | Calls, SendsTo, RunsOn, Governs, Realises |
| `Record` | What happened to the twin | Observation, Added, Updated, Removed, Signal, Improvement |
| `Document`, `Skill` | What is written, what people can do | Runbook, Pattern |

The full list is [`0.1/vocabularies/core.json`](0.1/vocabularies/core.json), one type a line.

The ontology is **total** and **unique**:

- Every type has exactly one parent, and its parents lead to `etalon:Thing`. No type is in two branches.
- A type's name is `namespace:TypeName`, and is defined once.
- A type has all the properties of its parents. It MAY add properties and MUST NOT define an inherited one again, so a property means the same thing everywhere below the type that defines it.
- An abstract type has no things of its own, only subtypes.
- Every thing has exactly one type. It MUST NOT have a property its type does not define.
- A thing's global name is the twin's `id`, `#`, and the thing's `id`: `https://example.com/twins/claims#claim-api`.

## 3. Vocabularies

A vocabulary is a file of types in one namespace. `etalon` is the core. An industry or an enterprise writes its own and extends the core, as [`insurance.json`](0.1/vocabularies/insurance.json) does. Schema: [`vocabulary.json`](0.1/schema/vocabulary.json).

A property has a `description` and one of:

- `type`: `string`, `integer`, `number`, `boolean`, `date`, `datetime` (UTC), `uri` or `any`;
- `enum`: one of these words;
- `ref`: the id of a thing of this type, or of a type below it.

`list` makes it several values, `required` makes it mandatory. A relation type says what it may link with `from` and `to`.

## 4. The twin

| Field | What |
| --- | --- |
| `etalon` | The version of this spec: `0.1` |
| `id` | The twin's URI. It never changes. |
| `name`, `description` | For people |
| `uses` | Where the vocabularies it needs besides the core are |
| `namespace`, `types` | Types of its own, when it has some |
| `entities` | Its things: `id`, `type`, `name`, `description`, `properties` |
| `relations` | Its relations: the same, with `from` and `to` |

`entities` and `relations` are sets: their order means nothing. Schema: [`twin.json`](0.1/schema/twin.json). Examples: [November](0.1/examples/claims-2026-11.json) and [December](0.1/examples/claims-2026-12.json) of the same twin.

An architecture is a thing like any other. It lists its `elements`, and a relation belongs to it when both its ends do. The same API can therefore be in the current state, the target state and a reference architecture without being written three times.

## 5. Records: the telemetry of change

A record is written once and never edited. Records come in the four orders of data of the AMASE data architecture:

| Order | Type | What it says |
| --- | --- | --- |
| 1 | `Observation` | A fact as it was seen: a measure, a version found running |
| 2 | `Added`, `Updated`, `Removed` | The move from one state of the twin to the next |
| 3 | `Signal` | Something worth a person's attention, drawn from the first two |
| 4 | `Improvement` | A way for the enterprise to evolve, learnt from the rest |

A record is a [CloudEvents 1.0](https://cloudevents.io) event in JSON, so existing event tools carry it. Its `type` is `io.amase.etalon.` and the name of the record type, `source` is the twin's id, `subject` is what it is about, and `data` holds the properties of the record type. A file of records has one a line (`.jsonl`). Schema: [`record.json`](0.1/schema/record.json).

```json
{ "specversion": "1.0", "id": "2026-12-03T09:00:00Z/5", "source": "https://example.com/twins/claims",
  "type": "io.amase.etalon.Updated", "subject": "r4", "time": "2026-12-03T09:00:00Z",
  "data": { "of": "relation", "by": "Claims team", "because": "leave-vms", "before": { "to": "claims-vm" }, "after": { "to": "claims-container" } } }
```

- **Nothing changes unseen.** A writer MUST record every change to entities, relations, the twin's own types (`of: type`) and the twin itself (`of: twin`).
- **Changes replay.** The first state and the changes, in file order, give every later state exactly. Because a change holds what was there before, it can also be undone. A reader MUST refuse a change that does not fit the state it finds.
- **Changes with the same `time` are one step.** The twin conforms after each step, not in the middle of one.
- `because` names the decision behind a change; `via` the tool it went through, such as an AI assistant.

A display of the twin SHOULD show at least: changes per day, additions, updates and removals, what changes most, who or what changes it, and the signals.

## 6. Conformance

A twin conforms when its types follow §2, it is valid against `twin.json`, every id is used once, every reference names a thing of the right type in the twin, and every relation links what its type allows. JSON Schema alone does not check references, or the properties of types outside the core.

[Archipelego](https://archipelego.app), a live architecture whiteboard, has the first implementation: it checks twins, finds the changes between two of them and replays those changes.

## 7. Archipelego, CALM and ETALON

Every element of the Archipelego palette has an ETALON type: the 41 built-in kinds, the 3 kinds of connection and the 184 blocks of the ready-made packs ([`archipelego.json`](0.1/mappings/archipelego.json)). A block a room invents becomes a type of the twin, under the kind it was made from. Post-its, positions and which layer a block sits in stay on the board.

Archipelego also writes one board as a [FINOS CALM](https://calm.finos.org) file for a Git repository. ETALON names the whole enterprise and follows it over time. They share ids: a block's id is its CALM `unique-id` and its ETALON `id`.

## 8. Versioning

The schemas are identified by addresses under `https://amase.io/etalon/`. They are names: nothing is served there yet, so validate with the files in [`0.1/schema`](0.1/schema).

The spec and its vocabularies follow semantic versioning. Until 1.0, a minor version MAY break files. From 1.0, a type or a property is never removed or given another meaning within a major version.

## Licence

MIT, © 2026 Yannick Huchard. The spec, its vocabularies, schemas and examples may be used, changed and extended freely.
