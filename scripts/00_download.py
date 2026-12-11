"""Download and verify the exact upstream files pinned in data/sources.csv."""
import argparse
import csv
import hashlib
from pathlib import Path
import subprocess
import yaml

ROOT = Path(__file__).resolve().parents[1]


def verify(path, digest):
    with path.open("rb") as stream:
        observed = hashlib.file_digest(stream, "sha256").hexdigest()
    if observed != digest:
        raise ValueError(f"SHA256 mismatch: {path.name}, observed {observed}")


def collect(region, cache, dry_run):
    config = yaml.safe_load((ROOT / f"config/region_{region}.yml").read_text())
    with (ROOT / "data/sources.csv").open(encoding="utf-8") as stream:
        sources = {row["id"]: row for row in csv.DictReader(stream)}
    for key in config["sources"]:
        row = sources[key]
        target = cache / row["filename"]
        print(f"{key}: {row['url']} -> {target.name}", flush=True)
        if dry_run:
            continue
        cache.mkdir(parents=True, exist_ok=True)
        if target.exists():
            verify(target, row["sha256"])
            continue
        partial = target.with_suffix(target.suffix + ".part")
        if not partial.exists() or partial.stat().st_size != int(row["bytes"]):
            for attempt in range(4):
                fetched = subprocess.run(["curl", "--fail", "--location", "--retry", "2", "--continue-at", "-",
                                          "--output", str(partial), row["url"]])
                if fetched.returncode == 0 or partial.exists() and partial.stat().st_size == int(row["bytes"]):
                    break
                if attempt == 3:
                    fetched.check_returncode()
        try:
            verify(partial, row["sha256"])
        except ValueError:
            partial.unlink()
            raise
        partial.replace(target)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--region", choices=["jezero", "global"], default="jezero")
    p.add_argument("--cache", type=Path, default=ROOT / ".cache")
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args()
    collect(args.region, args.cache, args.dry_run)
