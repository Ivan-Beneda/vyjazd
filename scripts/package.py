"""Build the inspected unsigned Windows x64 folder and verify a release ZIP.

Uses the installed interpreter and its notices. No network bootstrap, signing
service, one-file temporary extraction, or default user data directory.
"""

from __future__ import annotations

import bz2
import hashlib
import html
import importlib.metadata
import io
import os
import platform
import pyexpat
import re
import sqlite3
import ssl
import struct
import subprocess
import sys
import types
import zlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
NAME = "Vyjazd"
BUNDLE = "Vyjazd-1.2.0-windows-x64"
DIGESTS = {
    "openssl-3.5.10.txt": "7d5450cb2d142651b8afa315b5f238efc805dad827d91ba367d8516bc9d49e7a",
    "zlib-ng-2.2.5.txt": "6c9f0d975b41afaa34d22f55bb8986ce69e5cb7ad327cb2b28820cd425edf5ee",
    "expat-2.11.0.txt": "31b15de82aa19a845156169a17a5488bf597e561b2c318d159ed583139b25e87",
}


def check(value, why):
    if not value:
        raise RuntimeError(why)


def new_file(path, data):
    if isinstance(data, str):
        data = data.encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("xb") as f:
        f.write(data)
    check(path.read_bytes() == data, "Write verification failed for " + path.name)


def notices(target):
    folder = target / "notices"
    base = Path(sys.base_prefix)
    python = (base / "LICENSE.txt").read_bytes()
    check(b"Microsoft Distributable Code" in python, "Use the complete CPython Windows installer")
    new_file(folder / "CPython.txt", python)
    doc = (base / "Doc" / "html" / "license.html").read_text(encoding="utf-8")
    marker = '<section id="licenses-and-acknowledgements-for-incorporated-software">'
    start = doc.index(marker)
    end = doc.index("</section>\n</section>", start)
    raw = doc[start:end]
    texts = html.unescape(re.sub(r"<[^>]*>", "", raw)).replace("\u00b6", "")
    check(
        all(k in texts for k in ("Unicode", "OpenSSL", "mimalloc", "libffi")),
        "Incomplete CPython credits",
    )
    new_file(folder / "CPython-credits.txt", texts)
    dist = importlib.metadata.distribution("pyinstaller")
    license_file = dist.read_text("licenses/COPYING.txt") or ""
    check("Bootloader Exception" in license_file, "Missing bootloader terms")
    new_file(folder / "PyInstaller.txt", license_file)
    for name, digest in DIGESTS.items():
        data = (ROOT / "docs" / "notices" / name).read_bytes()
        check(hashlib.sha256(data).hexdigest() == digest, "Check notice for " + name)
        new_file(folder / name, data)
    new_file(
        folder / "README.txt",
        "Vyjazd 1.2.0 · Windows x64\n"
        "CPython " + platform.python_version() + " · unmodified interpreter components\n"
        "https://docs.python.org/3.14/license.html\n"
        "PyInstaller " + dist.version + " · bootloader exception, see PyInstaller.txt\n"
        "https://pyinstaller.org/en/stable/license.html\n"
        "SQLite "
        + sqlite3.sqlite_version
        + " · public domain, https://sqlite.org/copyright.html\n"
        + ssl.OPENSSL_VERSION
        + " · https://github.com/openssl/openssl\n"
        "zlib-ng "
        + zlib.ZLIBNG_VERSION
        + " · https://github.com/zlib-ng/zlib-ng\n"
        + pyexpat.EXPAT_VERSION
        + " · https://github.com/libexpat/libexpat\n"
        "IBM Plex Sans + Mono · SIL Open Font License 1.1\n"
        "See _internal/web/fonts/ibm-plex-*-OFL.txt in this distribution.\n"
        "Microsoft Distributable Code terms are in CPython.txt.\n"
        "For Microsoft Windows only. Preserve all third-party notices.\n",
    )


def inspect_raw(data, name):
    # Reject common Windows home/profile paths, tokens and personal email
    # providers. Scan every packaged file, not just filenames in the ZIP.
    flags = ["\\users\\", "/users/", "/home/", "@gmail.com", "@ucm.sk", "github_pat_"]
    for encoding in ("utf-8", "utf-16-le"):
        lower = data.lower()
        # CPython stores its io and bz2 author credits in the runtime as
        # well as the module archives. Exempt only those two exact credits.
        for module in (bz2, io):
            lower = lower.replace(module.__author__.encode(encoding).lower(), b"")
        for value in flags:
            check(value.encode(encoding) not in lower, "Review " + name + " for " + value)


def inspect_code(code):
    if isinstance(code, types.CodeType):
        check(not os.path.isabs(code.co_filename), "Absolute code path")
        for value in code.co_consts:
            inspect_code(value)
    elif isinstance(code, str):
        inspect_raw(code.encode("utf-8", "replace"), "bytecode")


def verify_executable(path):
    from PyInstaller.archive.readers import CArchiveReader

    pointer = struct.unpack_from("<I", path.read_bytes(), 0x3C)[0]
    check(path.read_bytes()[pointer : pointer + 6] == b"PE\0\0\x64\x86", "Wrong executable architecture")
    archive = CArchiveReader(str(path))
    for member in archive.toc:
        payload = archive.extract(member)
        if payload and not member.endswith(".pyz"):
            inspect_raw(payload, "executable/" + member)
        if member.endswith(".pyz"):
            frozen = archive.open_embedded_archive(member)
            for py in frozen.toc:
                inspect_code(frozen.extract(py))


def verify_folder(target):
    files = sorted(p for p in target.rglob("*") if not p.is_dir())
    required = [
        "Vyjazd.exe",
        "START.txt",
        "_internal/schema.sql",
        "_internal/web/index.html",
        "_internal/web/catalog.json",
        "_internal/web/optimizer.mjs",
        "_internal/web/briefing.mjs",
        "_internal/web/comparison.mjs",
        "_internal/web/shift.mjs",
        "_internal/web/shift.css",
        "_internal/web/fonts/ibm-plex-sans-OFL.txt",
        "_internal/web/fonts/ibm-plex-mono-OFL.txt",
        "_internal/python314.dll",
        "_internal/sqlite3.dll",
        "_internal/_sqlite3.pyd",
    ]
    for rel in required:
        check((target / rel).is_file(), "Missing " + rel)
    for source in [ROOT / "schema.sql", *(ROOT / "web").rglob("*")]:
        if source.is_file():
            baseline = target / "_internal" / source.relative_to(ROOT)
            data = source.read_bytes()
            check(any(data), "Empty asset " + source.name)
            if source.suffix in {".js", ".mjs", ".css", ".svg", ".json", ".html", ".sql", ".txt"}:
                check(b"\0" not in data, "Invalid text asset " + source.name)
            check(data == baseline.read_bytes(), "Asset mismatch " + source.name)
    forbidden = {
        ".sqlite",
        ".sqlite3",
        ".db",
        ".log",
        ".env",
        ".bak",
        ".ini",
        ".pdb",
        ".pem",
        ".key",
        ".spec",
    }
    for f in files:
        name = f.relative_to(target).as_posix()
        check(not f.is_symlink() and f.suffix.lower() not in forbidden, "Unexpected file " + name)
        inspect_raw(f.read_bytes(), name)
        if f.suffix == ".zip":
            with ZipFile(f) as inner:
                for member in inner.namelist():
                    inspect_raw(inner.read(member), member)
    verify_executable(target / (NAME + ".exe"))
    return files


def build(dest):
    check(
        not dest.exists() and not dest.is_relative_to(ROOT), "Choose a fresh path outside the repository"
    )
    check(
        sys.platform == "win32" and platform.machine().lower() == "amd64" and struct.calcsize("P") == 8,
        "x64 Windows required",
    )
    check(sys.version_info[:2] == (3, 14), "Use Python 3.14 x64 for this packaging recipe")
    check(importlib.metadata.version("pyinstaller") == "6.22.3", "Use the documented packager version")
    check(
        ssl.OPENSSL_VERSION.startswith("OpenSSL 3.5.10 ")
        and zlib.ZLIBNG_VERSION == "2.2.5"
        and pyexpat.EXPAT_VERSION == "expat_2.11.0",
        "Refresh third-party notices for this runtime before packaging",
    )
    dest.mkdir(parents=True)
    for key in ["TMP", "TEMP", "PYINSTALLER_CONFIG_DIR"]:
        place = dest / ("temp" if key != "PYINSTALLER_CONFIG_DIR" else "pyi-cache")
        place.mkdir(exist_ok=True)
        os.environ[key] = str(place)
    subprocess.run(
        [sys.executable, "-B", "-I", ROOT / "tests/local.py", dest / "checked-books"],
        check=True,
        cwd=ROOT,
    )
    subprocess.run(
        [
            sys.executable,
            "-B",
            "-I",
            "-m",
            "PyInstaller",
            "--console",
            "--onedir",
            "--noupx",
            "--log-level",
            "WARN",
            "--name",
            NAME,
            "--distpath",
            dest / "portable",
            "--workpath",
            dest / "obj",
            "--specpath",
            dest / "spec",
            "--icon",
            ROOT / "scripts/Vyjazd.ico",
            "--version-file",
            ROOT / "scripts/version.txt",
            "--add-data",
            str(ROOT / "web") + ":web",
            "--add-data",
            str(ROOT / "schema.sql") + ":.",
            "--exclude-module",
            "tkinter",
            "--exclude-module",
            "unittest",
            ROOT / "server.py",
        ],
        check=True,
        cwd=ROOT,
    )
    target = dest / "portable" / NAME
    new_file(target / "START.txt", (ROOT / "START.txt").read_bytes())
    notices(target)
    files = verify_folder(target)
    output = dest / (BUNDLE + ".zip")
    with ZipFile(output, "x", compression=ZIP_DEFLATED, compresslevel=9) as package:
        for path in files:
            package.write(path, path.relative_to(target.parent).as_posix())
    with ZipFile(output) as package:
        check(len(package.infolist()) == len(files), "Unexpected ZIP entries")
        for source in files:
            name = source.relative_to(target.parent).as_posix()
            check(source.read_bytes() == package.read(name), "ZIP mismatch " + name)
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    new_file(dest / (output.name + ".sha256"), digest + "  " + output.name + "\n")
    print(output.name, output.stat().st_size, "bytes,", len(files), "files")
    print("SHA256", digest)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Pass a new build folder")
    build(Path(sys.argv[1]).resolve())
