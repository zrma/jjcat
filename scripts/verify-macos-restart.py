#!/usr/bin/env python3
"""로그인된 macOS 데스크톱에서 격리된 jjcat 번들의 재시작을 확인한다."""
from __future__ import annotations

import json
import os
import plistlib
import shutil
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "scripts/restart-smoke"


def bundle(path: Path, identifier: str, binary: Path) -> None:
    contents = path / "Contents"
    (contents / "MacOS").mkdir(parents=True)
    shutil.copy2(binary, contents / "MacOS" / binary.name)
    (contents / "Info.plist").write_bytes(plistlib.dumps({
        "CFBundleIdentifier": identifier,
        "CFBundleExecutable": binary.name,
        "CFBundlePackageType": "APPL",
        "CFBundleName": path.stem,
        "CFBundleVersion": "1",
    }))
    subprocess.run(["codesign", "--sign", "-", "--options", "runtime", path], check=True)


def build(work: Path, identifier: str, name: str, frontend: Path) -> None:
    # 배포용 설정과 서명 키를 사용하지 않는다. 두 앱만 같은 격리된 상태를 공유한다.
    config = {
        "identifier": identifier,
        "build": {"frontendDist": str(frontend)},
        "plugins": {"updater": {"pubkey": "", "endpoints": []}},
    }
    target = ROOT / "src-tauri/target"
    subprocess.run([
        "cargo", "build", "--locked", "--manifest-path", "src-tauri/Cargo.toml",
        "--target-dir", target, "--profile", "restart", "--config",
        'profile.restart.inherits="release"', "--features", "tauri/custom-protocol",
        "--bin", "jjcat",
    ], cwd=ROOT, env={**os.environ, "TAURI_CONFIG": json.dumps(config)}, check=True)
    bundle(work / name, identifier, target / "restart/jjcat")


def main() -> None:
    if sys.platform != "darwin" or not (ROOT / "dist/index.html").is_file():
        sys.exit("macOS desktop and pnpm build output required")
    identifier = "org.example.jjcat.restart-" + uuid.uuid4().hex
    with tempfile.TemporaryDirectory(prefix="jjcat-restart-") as folder:
        work = Path(folder).resolve()
        build(work, identifier, "jjcat.app", FIXTURE / "trigger")
        build(work, identifier, "replacement.app", ROOT / "dist")
        probe = work / "probe"
        subprocess.run(["swiftc", "-target", os.uname().machine + "-apple-macosx13.0", FIXTURE / "Probe.swift", "-o", probe], check=True)
        bundle(work / "Other.app", identifier + ".other", probe)
        try:
            subprocess.run([probe, work, identifier], check=True, timeout=110)
        finally:
            # 테스트별 고유 ID에 속한 데이터만 정리한다.
            for parent in ("Application Support", "Caches", "WebKit", "HTTPStorages"):
                for suffix in ("", ".other"):
                    data = Path.home() / "Library" / parent / (identifier + suffix)
                    if data.is_dir():
                        shutil.rmtree(data)


if __name__ == "__main__":
    main()
