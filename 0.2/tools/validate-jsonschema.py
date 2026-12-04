import hashlib
import json
from pathlib import Path
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent
SCHEMAS_DIR = ROOT / "schemas"
VOCAB_DIR = ROOT / "vocabularies"
EXAMPLES_DIR = ROOT / "examples"


def load_json(path: Path):
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def main() -> int:
    vocab_schema = load_json(SCHEMAS_DIR / "vocabulary.schema.json")
    twin_schema = load_json(SCHEMAS_DIR / "twin.schema.json")
    commit_schema = load_json(SCHEMAS_DIR / "commit.schema.json")

    for name, s in [
        ("vocabulary.schema.json", vocab_schema),
        ("twin.schema.json", twin_schema),
        ("commit.schema.json", commit_schema),
    ]:
        Draft202012Validator.check_schema(s)
        print(f"OK schema check: {name}")

    vocab_val = Draft202012Validator(vocab_schema)
    twin_val = Draft202012Validator(twin_schema)
    commit_val = Draft202012Validator(commit_schema)

    for vfile in sorted(VOCAB_DIR.glob("*.json")):
        vdata = load_json(vfile)
        vocab_val.validate(vdata)
        print(f"OK vocabulary: {vfile.name}")

    robotaxi = load_json(EXAMPLES_DIR / "five-vertical-robotaxi.json")
    twin_val.validate(robotaxi)
    print("OK twin snapshot: five-vertical-robotaxi.json")

    ma_scenario = load_json(EXAMPLES_DIR / "ma-evolution-scenario.json")
    twin_val.validate(ma_scenario["twinA_exampleInsurance"])
    print("OK twin snapshot: ma-evolution-scenario.json[twinA_exampleInsurance]")
    twin_val.validate(ma_scenario["twinB_heliosMobility"])
    print("OK twin snapshot: ma-evolution-scenario.json[twinB_heliosMobility]")

    embedded_demo = load_json(EXAMPLES_DIR / "embedded-iaas-robotaxi-demo.json")
    twin_val.validate(embedded_demo)
    print("OK twin snapshot: embedded-iaas-robotaxi-demo.json")

    sample_commit = {
        "specversion": "1.0",
        "id": "urn:etalon:commit:019ca000-2001-7000-8000-000000000001",
        "source": "urn:etalon:twin:five-vertical-robotaxi",
        "type": "io.amase.etalon.formal.Commit",
        "subject": "urn:etalon:id:019ca000-0009-7000-8000-000000000009",
        "time": "2026-12-04T12:05:00Z",
        "datacontenttype": "application/json",
        "data": {
            "parents": [],
            "commitHash": "sha256:" + hashlib.sha256(b"sample").hexdigest(),
            "world": "actual",
            "validAt": "2026-12-04T12:05:00Z",
            "by": "urn:etalon:id:019ca000-0004-7000-8000-000000000004",
            "via": "etalon-validator/0.2",
            "patches": [
                {
                    "op": "SetAttr",
                    "target": "urn:etalon:id:019ca000-0009-7000-8000-000000000009",
                    "path": "currentSpeedMs",
                    "before": {"value": 11.2, "unit": "m/s", "mode": "Observed", "confidence": 0.99},
                    "after": {"value": 10.5, "unit": "m/s", "mode": "Observed", "confidence": 0.99},
                }
            ],
        },
    }
    commit_val.validate(sample_commit)
    print("OK commit event: sample CloudEvents 1.0 causal commit")

    commits_jsonl = EXAMPLES_DIR / "embedded-iaas-demo-commits.jsonl"
    if commits_jsonl.exists():
        lines = [ln for ln in commits_jsonl.read_text(encoding="utf-8").splitlines() if ln.strip()]
        for idx, ln in enumerate(lines, start=1):
            commit_val.validate(json.loads(ln))
        print(f"OK commit stream: embedded-iaas-demo-commits.jsonl ({len(lines)} commits)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
