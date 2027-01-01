"""Tests for the notebook tools (run with the locked environment's interpreter):

    RUN_NOTEBOOKS_SCRIPT=<path> notebooks/.venv/bin/python -m unittest notebooks/tools/test_tools.py

Three things are proved here:
  * the executor C-NB relies on (SUG's scripts/notebooks/run_notebooks.py) skips cells
    tagged `optional` and exits 1 when a cell that runs raises (NB-AC-08, NB-AC-01);
  * check_evidence.py refuses an evidence folder that holds a row of the data, a long
    CSV, or a summary without package versions and the data file's SHA-256 (NB-AC-04);
  * check_evidence.py accepts a folder that has none of those faults.

PutTogetherTest and SavedFilesTest show that a count of fewer than ten people cannot be read from, or worked out from, the
files a notebook saves.
"""
import ast
import hashlib
import importlib.metadata
import json
import os
import platform
import re
import subprocess
import sys
import tempfile
import types
import unittest
import urllib.request
import zipfile
from pathlib import Path

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
REPO = Path(__file__).resolve().parents[2]
CHECK = Path(__file__).resolve().parent / "check_evidence.py"
EXECUTOR = Path(os.environ.get("RUN_NOTEBOOKS_SCRIPT", "scripts/notebooks/run_notebooks.py"))
if not EXECUTOR.is_absolute():
    EXECUTOR = REPO / EXECUTOR


def notebook(*cells):
    """A minimal nbformat 4.4 notebook; each cell is (source, tags)."""
    return {
        "nbformat": 4,
        "nbformat_minor": 4,
        "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"}},
        "cells": [
            {"cell_type": "code", "metadata": {"tags": list(tags)}, "source": src, "outputs": [], "execution_count": None}
            for src, tags in cells
        ],
    }


class ExecutorTest(unittest.TestCase):
    def run_executor(self, root, nb):
        (root / "data").mkdir()
        (root / "data" / "resources.json").write_text(json.dumps({"templates": [], "notebooks": []}))
        (root / "notebooks" / "technical").mkdir(parents=True)
        (root / "notebooks" / "technical" / "x.ipynb").write_text(json.dumps(nb))
        self.assertTrue(EXECUTOR.is_file(), f"the executor is not at {EXECUTOR}: set RUN_NOTEBOOKS_SCRIPT")
        return subprocess.run(
            [sys.executable, str(EXECUTOR), "--root", str(root), "--only", "x.ipynb", "--out", str(root / "out")],
            capture_output=True, text=True, timeout=300,
        )

    def test_executor_skips_optional_and_fails_on_error(self):
        # FR-SUG-07 NB-AC-01 NB-AC-08
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            ok = self.run_executor(root, notebook(("raise RuntimeError('optional cell ran')", ["optional"]), ("print(1)", ["method"])))
            self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
            executed = json.loads((root / "out" / "x.ipynb").read_text())
            self.assertEqual(len(executed["cells"]), 1, "the optional cell must be removed from the executed copy")
            self.assertIsNotNone(executed["cells"][0]["execution_count"])
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            bad = self.run_executor(
                root,
                notebook(("raise RuntimeError('optional cell ran')", ["optional"]), ("print(1)", ["method"]), ("1 / 0", ["method"])),
            )
            self.assertEqual(bad.returncode, 1, bad.stdout + bad.stderr)


class EvidenceFixture(unittest.TestCase):
    """A control C-99 whose notebook imports numpy and pandas, with a data file of rows `age,Private,income`."""

    ROWS = 1500  # more than a thousand, so a check that stops early is caught

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = Path(self._tmp.name)
        self.technical = self.root / "technical"
        self.evidence = self.technical / "evidence"
        self.evidence.mkdir(parents=True)
        self.data = self.root / "data.csv"
        self.write_data(self.data_lines())
        (self.technical / "C-99_demo.ipynb").write_text(
            json.dumps(
                notebook(
                    ('"""A docstring line:\nfrom the census extract"""', ["setup"]),
                    ("import numpy as np\nimport pandas as pd\nimport json", ["setup"]),
                    ("import not_a_package_xyz", ["optional"]),
                )
            )
        )
        self.write_summary()

    def data_lines(self):
        return ["age,workclass,income"] + [
            f"{20 + i % 60},Private{i},{'>50K' if i % 3 == 0 else '<=50K'}" for i in range(self.ROWS)
        ]

    def write_data(self, lines):
        self.data.write_text("\n".join(lines) + "\n")
        self.sha = hashlib.sha256(self.data.read_bytes()).hexdigest()

    def versions_block(self, names=("numpy", "pandas"), python=None):
        lines = [f"- Python {python or platform.python_version()}"]
        lines += [f"- {n} {importlib.metadata.version(n)}" for n in names]
        return "\n".join(lines)

    def write_summary(self, versions=None, sha=None, extra=""):
        sha = self.sha if sha is None else sha
        versions = self.versions_block() if versions is None else versions
        (self.evidence / "C-99_summary.md").write_text(
            f"# C-99 summary\n\nSelection rate by group: 0.31 and 0.12.\n\n## Packages\n{versions}\n\n## Data\nSHA-256 {sha}\n{extra}\n"
        )

    def check(self, *more_data):
        return subprocess.run(
            [sys.executable, str(CHECK), str(self.evidence), "C-99", str(self.data), *map(str, more_data)],
            capture_output=True, text=True, timeout=120,
        )

    def assertRefused(self, done, message):
        self.assertEqual(done.returncode, 1, done.stdout + done.stderr)
        self.assertIn(message, done.stderr)


class CheckEvidenceTest(EvidenceFixture):
    def test_check_evidence_accepts_a_clean_folder(self):
        # NB-AC-04
        (self.evidence / "table.csv").write_text("group,rate\nA,0.31\nB,0.12\n")
        (self.evidence / "plot.png").write_bytes(PNG_SIGNATURE + b"rest of an image")
        done = self.check()
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)

    def test_check_evidence_refuses_a_data_row(self):
        # NB-AC-04: the summary holds a full row of the data file
        self.write_summary(extra="Example person: 27,Private7,<=50K")
        self.assertRefused(self.check(), "C-99_summary.md holds a full row of the data")

    def test_check_evidence_refuses_a_data_row_in_a_csv(self):
        # NB-AC-04: any file, not only the summary
        (self.evidence / "sample.csv").write_text("a,b\n27,Private7,<=50K\n")
        self.assertRefused(self.check(), "sample.csv holds a full row of the data")

    def test_check_evidence_searches_every_row_not_the_first_thousand(self):
        # NB-AC-04: a row from far down the file
        (self.evidence / "late.csv").write_text("a,b\n" + self.data_lines()[1400] + "\n")
        self.assertRefused(self.check(), "late.csv holds a full row of the data")

    def test_check_evidence_sees_a_row_however_it_was_written_out(self):
        # NB-AC-04: pandas turns 27 into 27.0, to_string pads with spaces, quotes may wrap a field, a cleaner drops a full stop
        for name, text in {
            "float.csv": "age,w,i\n27.0,Private7,<=50K\n",
            "padded.md": "   age  workclass  income\n7   27  Private7   <=50K\n",
            "quoted.csv": 'age,w,i\n27,"Private7","<=50K"\n',
            "pipes.md": "| 27 | Private7 | <=50K |\n",
            "stopped.csv": "age,w,i\n27,Private7,<=50K.\n",
            "semicolon.csv": "age;w;i\n27;Private7;<=50K\n",
        }.items():
            with self.subTest(name):
                path = self.evidence / name
                path.write_text(text)
                self.assertRefused(self.check(), f"{name} holds a full row of the data")
                path.unlink()

    def test_check_evidence_refuses_a_file_it_cannot_search(self):
        # NB-AC-04: a compressed or structured file could hold every row
        (self.evidence / "all.csv.gz").write_bytes(b"\x1f\x8b")
        self.assertRefused(self.check(), "all.csv.gz: a .csv.gz file cannot be searched for rows")

    def test_check_evidence_does_not_pass_when_rows_are_too_short_to_search(self):
        # NB-AC-04: a two-field data file must not make the row check vacuous
        self.write_data(["id,score"] + [f"{i},0.{i}" for i in range(1, 60)])
        self.write_summary()
        (self.evidence / "copy.csv").write_text(self.data.read_text())
        self.assertRefused(self.check(), "copy.csv holds a full row of the data")

    def test_check_evidence_refuses_a_long_csv(self):
        # NB-AC-04: no CSV of more than 200 rows
        (self.evidence / "long.csv").write_text("n\n" + "\n".join(str(i) for i in range(201)) + "\n")
        self.assertRefused(self.check(), "long.csv has 201 data rows, more than 200")
        (self.evidence / "long.csv").write_text("n\n" + "\n".join(str(i) for i in range(200)) + "\n")
        self.assertEqual(self.check().returncode, 0)
        (self.evidence / "long.csv").write_text("\n".join(str(i) for i in range(201)) + "\n")  # no header line
        self.assertRefused(self.check(), "long.csv has 201 data rows, more than 200")

    def test_check_evidence_requires_versions_and_hash(self):
        # NB-AC-04
        self.write_summary(sha="0" * 64)
        self.assertRefused(self.check(), "does not hold the SHA-256 of data.csv")
        self.write_summary(versions=self.versions_block(("numpy",)))
        self.assertRefused(self.check(), "does not name pandas")
        wrong = self.versions_block().replace(importlib.metadata.version("pandas"), "0.0.1")
        self.write_summary(versions=wrong)
        done = self.check()
        self.assertRefused(done, "does not name pandas")
        self.assertNotIn("not_a_package_xyz", done.stderr, "an optional cell's import is not required")

    def test_check_evidence_requires_the_python_version(self):
        # NB-AC-04: a longer number that merely starts the same does not count
        self.write_summary(versions=self.versions_block(python=platform.python_version() + "0"))
        self.assertRefused(self.check(), f"does not name Python {platform.python_version()}")
        self.write_summary(versions=self.versions_block().replace("- Python", "- Snake"))
        self.assertRefused(self.check(), f"does not name Python {platform.python_version()}")

    def test_check_evidence_requires_exactly_one_notebook(self):
        # NB-AC-04: without the notebook the packages cannot be listed
        (self.technical / "C-99_demo.ipynb").unlink()
        self.assertRefused(self.check(), "expected one C-99_*.ipynb")

    def test_check_evidence_requires_the_summary_file_and_still_reports_the_rest(self):
        # NB-AC-04: the first problem does not hide the others
        (self.evidence / "C-99_summary.md").unlink()
        (self.evidence / "all.csv").write_text(self.data.read_text())
        done = self.check()
        self.assertRefused(done, "C-99_summary.md is missing or empty")
        self.assertIn("all.csv holds a full row of the data", done.stderr)

    def test_check_evidence_exit_codes_tell_misuse_and_breakage_from_refusal(self):
        # NB-AC-04: 2 for wrong use, never 0 for an unchecked folder
        misuse = subprocess.run([sys.executable, str(CHECK), str(self.evidence)], capture_output=True, text=True, timeout=120)
        self.assertEqual(misuse.returncode, 2)
        empty = self.root / "empty.csv"
        empty.write_text("id,score\n")
        refused = subprocess.run(
            [sys.executable, str(CHECK), str(self.evidence), "C-99", str(empty)], capture_output=True, text=True, timeout=120
        )
        self.assertEqual(refused.returncode, 1)
        self.assertIn("has no data row", refused.stderr)

    # --- fix round 1 -------------------------------------------------------------------------------------------

    def test_check_evidence_sees_a_row_with_missing_values_once_pandas_has_written_it_back(self):
        # NB-AC-04 (CR-1, SO-2): the data file holds the text NaN, None and ? in some fields. pandas reads the first two
        # as missing and writes them back as an empty field (to_csv) or as NaN (to_string); '?' is missing with na_values.
        import pandas as pd

        lines = ["id,race,weight,glu,A1C,gender,stay"] + [
            f"{1000 + i},Caucasian{i},NaN,None,None,Female,{i % 14 + 1}" for i in range(50)
        ] + [f"{2000 + i},Asian{i},?,None,>8,Male,{i % 14 + 1}" for i in range(50)]
        self.write_data(lines)
        self.write_summary()
        for na_values in (None, ["?"]):
            frame = pd.read_csv(self.data, na_values=na_values)
            row = frame.iloc[[7 if na_values is None else 60]]
            for name, text in {
                # With a header line, and without one (a header line alone is not a data row, N-4).
                "to_csv.csv": row.to_csv(index=False),
                "to_csv_noheader.csv": row.to_csv(index=False, header=False),
                "to_csv_index_noheader.csv": row.to_csv(header=False),
                "to_string.md": row.to_string(),
                "to_string_noheader.md": row.to_string(header=False),
                "to_string_noindex.md": row.to_string(index=False, header=False),
                "pipes.md": row.to_markdown(index=False) if hasattr(row, "to_markdown") and _has_tabulate() else row.to_csv(index=False, sep="|"),
                "pipes_noheader.md": row.to_csv(index=False, header=False, sep="|"),
                "tabs_noheader.csv": row.to_csv(index=False, header=False, sep="\t"),
                "na_dash_noheader.csv": row.to_csv(index=False, header=False, na_rep="-"),
                "na_slash_noheader.md": row.to_string(index=False, header=False, na_rep="n/a"),
                "na_upper_noheader.csv": row.to_csv(index=False, header=False, na_rep="N/A"),
            }.items():
                with self.subTest(name=name, na_values=na_values):
                    path = self.evidence / name
                    path.write_text(text)
                    self.assertRefused(self.check(), f"{name} holds a full row of the data")
                    path.unlink()

    def test_check_evidence_does_not_match_a_different_row_because_of_missing_markers(self):
        # NB-AC-04 (N-4): dropping '-' and 'n/a' must not make a row with another value match
        import pandas as pd

        self.write_data(["id,race,weight,glu,stay"] + [f"{1000 + i},Caucasian{i},NaN,None,{i % 14 + 1}" for i in range(50)])
        self.write_summary()
        row = pd.read_csv(self.data).iloc[[7]].copy()
        row["race"] = "Asian7"
        for na_rep in ("-", "n/a", ""):
            (self.evidence / "other.csv").write_text(row.to_csv(index=False, header=False, na_rep=na_rep))
            self.assertEqual(self.check().returncode, 0, f"na_rep {na_rep!r}")

    def test_check_evidence_does_not_flag_a_table_that_only_shares_missing_markers(self):
        # NB-AC-04: dropping missing markers must not make an ordinary table look like a data row
        (self.evidence / "counts.csv").write_text("group,missing,share\nA,NaN,0.31\nB,None,0.12\n")
        self.assertEqual(self.check().returncode, 0)

    def test_check_evidence_searches_every_data_file_and_needs_every_hash(self):
        # NB-AC-04 (SF-5): C-16 reads twelve files; a row of any of them is a data row, and every hash is named
        other = self.root / "other.tsv"
        other.write_text("t\tu\tv\n" + "\n".join(f"alpha{i}\tbeta{i}\tgamma{i}" for i in range(40)) + "\n")
        other_sha = hashlib.sha256(other.read_bytes()).hexdigest()
        done = self.check(other)
        self.assertRefused(done, f"does not hold the SHA-256 of other.tsv ({other_sha})")
        self.write_summary(extra=f"also {other_sha}")
        self.assertEqual(self.check(other).returncode, 0, "both hashes named, no row")
        (self.evidence / "leak.csv").write_text("a,b,c\nalpha7,beta7,gamma7\n")
        self.assertRefused(self.check(other), "leak.csv holds a full row of the data")
        self.assertEqual(self.check().returncode, 0, "the second file is not searched unless it is given")

    def test_check_evidence_refuses_text_saved_under_a_png_name(self):
        # NB-AC-04 (SF-3): a file it does not open must at least be an image
        (self.evidence / "rows.png").write_text(self.data.read_text())
        self.assertRefused(self.check(), "rows.png: not a PNG image")

    def test_check_evidence_refuses_a_link(self):
        # NB-AC-04 (SF-4): a linked folder is listed but not entered, so it cannot be checked
        outside = self.root / "outside"
        outside.mkdir()
        (outside / "rows.csv").write_text(self.data.read_text())
        (self.evidence / "sub").symlink_to(outside, target_is_directory=True)
        self.assertRefused(self.check(), "sub: a link cannot be checked")

    def test_check_evidence_does_not_refuse_a_table_that_carries_the_dataset_header(self):
        # NB-AC-04 (N-3): the header line of the data file is not a data row. A column-count table, describe() of every
        # column and an empty head() all start with the header; a real row in the same folder is still refused.
        import pandas as pd

        lines = ["age,workclass,fnlwgt,education,income"] + [
            f"{20 + i % 40},Private,{100000 + i},Bachelors,{'>50K' if i % 3 == 0 else '<=50K'}" for i in range(60)
        ]
        self.write_data(lines)
        self.write_summary()
        frame = pd.read_csv(self.data)
        tables = {
            "describe.csv": frame.describe(include="all").to_csv(),
            "head0.csv": frame.head(0).to_csv(index=False),
            "missing_counts.csv": frame.isna().sum().to_frame().T.to_csv(index=False),
        }
        for name, text in tables.items():
            with self.subTest(name):
                (self.evidence / name).write_text(text)
        self.assertEqual(self.check().returncode, 0, self.check().stderr)
        (self.evidence / "row.csv").write_text(frame.iloc[[5]].to_csv(index=False))
        self.assertRefused(self.check(), "row.csv holds a full row of the data")


class EvidenceArchiveTest(EvidenceFixture):
    """The archive step each notebook's evidence-summary cell runs (D8): one ZIP beside the folder, holding only the files the cell wrote."""

    MAX_ZIP_BYTES = 10 * 1024 * 1024  # lib/evidence/inspect.ts accepts a ZIP up to 10 MiB

    def archive_steps(self):
        """The archive step of the evidence-summary cell of each of the ten notebooks, as written.

        The rule: the step runs from the line that starts `Path('<C>_evidence.zip').unlink(` (removal of an earlier ZIP)
        to the line that starts `os.replace(` (the move of the .part file onto the final name), both included. The
        notebooks have exactly one of each, and between them the removal of the .part, the `with zipfile.ZipFile(` block
        and its literal list of file names. Returns {control: (step source, the list of names in it)}.
        """
        steps = {}
        for path in sorted((REPO / "notebooks" / "technical").glob("C-*.ipynb")):
            cells = [c for c in json.loads(path.read_text())["cells"] if "evidence-summary" in c["metadata"].get("tags", [])]
            self.assertEqual(len(cells), 1, f"{path.name}: one evidence-summary cell")
            source = "".join(cells[0]["source"])
            lines = source.splitlines()
            starts = [i for i, ln in enumerate(lines) if ln.startswith("Path('") and "_evidence.zip').unlink(" in ln]
            ends = [i for i, ln in enumerate(lines) if ln.startswith("os.replace(")]
            self.assertEqual((len(starts), len(ends)), (1, 1), f"{path.name}: one removal and one move")
            self.assertLess(starts[0], ends[0])
            step = "\n".join(lines[starts[0]:ends[0] + 1])
            self.assertEqual(step.count("zipfile.ZipFile("), 1, f"{path.name}: one zipfile block in the step")
            self.assertNotIn("make_archive", source, f"{path.name}: no make_archive")
            self.assertNotIn("glob(", source, f"{path.name}: no glob")
            listed = ast.literal_eval("[" + step.split("for name in [", 1)[1].split("]:", 1)[0] + "]")
            written = re.findall(r"EVIDENCE_DIR / '([^']+)'", source)
            self.assertEqual(sorted(listed), sorted(written), f"{path.name}: the list is what the cell writes")
            steps[path.name[:4]] = (step, listed)
        self.assertEqual(len(steps), 10)
        return steps

    def run_step(self, step, fail_after=None):
        """Runs the archive step in the folder that holds `evidence/`. `fail_after=N` makes the (N+1)th member fail to be added."""
        prelude = "import os, zipfile\nfrom pathlib import Path\nEVIDENCE_DIR = Path('evidence')\n"
        if fail_after is not None:
            prelude += (
                "_write, _count = zipfile.ZipFile.write, [0]\n"
                "def _failing(self, *a, **k):\n"
                f"    if _count[0] >= {fail_after}: raise RuntimeError('disk full')\n"
                "    _count[0] += 1\n"
                "    return _write(self, *a, **k)\n"
                "zipfile.ZipFile.write = _failing\n"
            )
        # -I and a working folder of its own: the step writes its ZIP next to `evidence`, as it does in a notebook.
        return subprocess.run([sys.executable, "-I", "-c", prelude + step + "\n"], cwd=self.technical, capture_output=True, text=True, timeout=120)

    def members(self, archive):
        with zipfile.ZipFile(archive) as z:
            self.assertIsNone(z.testzip())
            return z.namelist()

    def write_listed(self, names):
        """Writes every listed file with content of its kind (a PNG needs its signature, so the checker accepts the folder)."""
        for name in names:
            body = PNG_SIGNATURE + b"rest of an image" if name.endswith(".png") else b"group,rate\nA,0.31\n" if name.endswith(".csv") else b"# own " + name.encode() + b"\n"
            (self.evidence / name).write_bytes(body)

    def clear(self, control, extra=()):
        for p in list(self.evidence.iterdir()):
            if p.name.startswith(f"{control}_") or p.name in extra:
                if p.is_dir() and not p.is_symlink():
                    for q in p.iterdir():
                        q.unlink()
                    p.rmdir()
                else:
                    p.unlink()
        for leftover in self.technical.glob(f"{control}_evidence.zip*"):
            leftover.unlink()

    def test_the_zip_exists_starts_with_pk_is_small_and_the_folder_still_passes(self):
        # D8 NB-AC-04
        for control, (step, listed) in self.archive_steps().items():
            with self.subTest(control=control):
                self.write_listed(listed)
                done = self.run_step(step)
                self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
                archive = self.technical / f"{control}_evidence.zip"
                self.assertTrue(archive.is_file(), f"{archive.name} is written beside the evidence folder")
                self.assertFalse((self.evidence / archive.name).exists(), "the ZIP is not inside the evidence folder")
                self.assertFalse((self.technical / f"{control}_evidence.zip.part").exists(), "the move leaves no .part file")
                self.assertEqual(archive.read_bytes()[:4], b"PK\x03\x04")
                self.assertLess(archive.stat().st_size, self.MAX_ZIP_BYTES)
                self.assertEqual(self.members(archive), sorted(listed), "the listed files, sorted, under bare names")
                # The folder is as before: the checker still accepts it (a ZIP inside it would be refused).
                done = self.check()
                self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
                self.clear(control)

    def test_the_zip_holds_only_the_listed_files_whatever_else_is_in_the_folder(self):
        # D8 H2: notebooks run side by side share evidence/; another control's files, a person's own file with this
        # control's prefix, a stray file, a folder and a link stay out
        for control, (step, listed) in self.archive_steps().items():
            with self.subTest(control=control):
                self.write_listed(listed)
                others = {"C-77_summary.md", "C-77_table.csv", "C-77_plot.png", "notes.txt", f"{control}.csv", f"x{control}_table.csv", "C-1_table.csv", f"{control}_anonymised.csv", f"{control}_own.png"}
                for name in others:
                    (self.evidence / name).write_bytes(b"not one of the files the notebook wrote")
                (self.evidence / f"{control}_folder").mkdir()
                (self.evidence / f"{control}_folder" / f"{control}_inner.csv").write_text("a\n1\n")
                (self.evidence / f"{control}_link.csv").symlink_to(self.data)
                # A ZIP of the same name left by an earlier run is replaced, not added to.
                with zipfile.ZipFile(self.technical / f"{control}_evidence.zip", "w") as old:
                    old.writestr("stale_member.csv", "old")
                done = self.run_step(step)
                self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
                final = self.technical / f"{control}_evidence.zip"
                self.assertEqual(self.members(final), sorted(listed))
                with zipfile.ZipFile(final) as z:
                    for name in listed:
                        self.assertEqual(z.read(name), (self.evidence / name).read_bytes())
                self.clear(control, extra=others)

    def test_a_link_at_the_part_name_is_not_written_through(self):
        # D8 H1: a symbolic link planted at <C>_evidence.zip.part must not send the archive into its target
        outside = self.root / "outside.txt"
        for control, (step, listed) in self.archive_steps().items():
            with self.subTest(control=control):
                outside.write_bytes(b"a file outside the folder, not to be touched")
                self.write_listed(listed)
                part = self.technical / f"{control}_evidence.zip.part"
                part.symlink_to(outside)
                done = self.run_step(step)
                self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
                self.assertEqual(outside.read_bytes(), b"a file outside the folder, not to be touched")
                self.assertFalse(part.exists() or part.is_symlink(), "the link was removed and the .part moved away")
                self.assertEqual(self.members(self.technical / f"{control}_evidence.zip"), sorted(listed))
                self.clear(control)

    def test_a_missing_or_linked_listed_file_leaves_no_zip(self):
        # D8: complete or absent, and a listed file that is not a regular file is an error, not a skip
        for control, (step, listed) in self.archive_steps().items():
            with self.subTest(control=control):
                for kind in ("missing", "link"):
                    self.write_listed(listed)
                    victim = self.evidence / listed[-1]
                    victim.unlink()
                    if kind == "link":
                        victim.symlink_to(self.data)
                    final = self.technical / f"{control}_evidence.zip"
                    with zipfile.ZipFile(final, "w") as earlier:
                        earlier.writestr(listed[0], "the previous run")
                    done = self.run_step(step)
                    self.assertNotEqual(done.returncode, 0, f"{kind}: the step stops with an error")
                    self.assertIn(listed[-1], done.stderr)
                    self.assertIn("missing or is a link", done.stderr)
                    self.assertIn("Run this notebook again from the top; if the file is a link, delete it first.", done.stderr)
                    self.assertFalse(final.exists(), f"{kind}: no ZIP carries the final name, and the previous run's ZIP is gone")
                    self.assertFalse((self.evidence / final.name).exists())
                    self.clear(control)

    def test_a_failure_while_adding_members_leaves_no_zip(self):
        # D8: complete or absent. The platform takes a ZIP by its first bytes, so a part-written one must never carry the final name.
        for control, (step, listed) in self.archive_steps().items():
            with self.subTest(control=control):
                self.write_listed(listed)
                final = self.technical / f"{control}_evidence.zip"
                with zipfile.ZipFile(final, "w") as earlier:
                    earlier.writestr(f"{control}_summary.md", "the previous run")
                done = self.run_step(step, fail_after=1)
                self.assertNotEqual(done.returncode, 0, "the step stops with an error")
                self.assertIn("disk full", done.stderr)
                self.assertFalse(final.exists(), "no ZIP carries the final name, and the previous run's ZIP is gone")
                part = self.technical / f"{control}_evidence.zip.part"
                self.assertFalse((self.evidence / part.name).exists(), "a leftover .part file is beside the folder, never in it")
                # A later successful run replaces the leftover and leaves only the final ZIP.
                done = self.run_step(step)
                self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
                self.assertTrue(final.is_file())
                self.assertFalse(part.exists(), "the move leaves no .part file")
                self.assertEqual(self.members(final), sorted(listed))
                self.clear(control)


class FetchCheckedTest(unittest.TestCase):
    """N2: each notebook's own fetch_checked stops on wrong bytes, from the cache or from the network (SO-3)."""

    TECHNICAL = REPO / "notebooks" / "technical"

    def sources(self):
        return sorted(self.TECHNICAL.glob("C-*.ipynb"))

    def helper_source(self, path):
        """The text of the helper pieces in the load-data cell: fetch_checked and the constants it reads."""
        nb = json.loads(path.read_text(encoding="utf-8"))
        cell = next(c for c in nb["cells"] if "load-data" in c["metadata"].get("tags", []))
        text = "".join(cell["source"])
        tree = ast.parse(text)
        wanted = [
            node for node in tree.body
            if (isinstance(node, ast.FunctionDef) and node.name == "fetch_checked")
            or (isinstance(node, ast.Assign) and any(getattr(t, "id", "") == "MAX_DOWNLOAD_BYTES" for t in node.targets))
        ]
        return "\n\n".join(ast.get_source_segment(text, node) for node in wanted)

    def load(self, path, cache):
        # A stand-in for urllib, so a test replaces urlopen here and never in the real module.
        fake_urllib = types.SimpleNamespace(request=types.SimpleNamespace(Request=urllib.request.Request, urlopen=None))
        namespace = {"hashlib": hashlib, "urllib": fake_urllib, "os": os, "tempfile": tempfile, "Path": Path, "CACHE_DIR": cache}
        exec(compile(self.helper_source(path), str(path), "exec"), namespace)
        return namespace

    class Response:
        def __init__(self, body, url="https://example.org/x.csv"):
            self.body, self.url, self.at = body, url, 0

        def read(self, size=-1):
            size = len(self.body) - self.at if size is None or size < 0 else size
            block = self.body[self.at:self.at + size]
            self.at += len(block)
            return block

        def geturl(self):
            return self.url

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

    def test_the_ten_helpers_are_identical(self):
        bodies = {path.name: self.helper_source(path) for path in self.sources()}
        self.assertEqual(len(bodies), 10)
        self.assertEqual(len(set(bodies.values())), 1, "the ten fetch_checked copies have drifted apart")
        self.assertIn("MAX_DOWNLOAD_BYTES", next(iter(bodies.values())))

    def test_a_cache_file_with_the_wrong_bytes_stops_the_notebook(self):
        for path in self.sources():
            with self.subTest(path.name), tempfile.TemporaryDirectory() as tmp:
                cache = Path(tmp)
                (cache / "d.csv").write_bytes(b"tampered")
                fetch = self.load(path, cache)["fetch_checked"]
                with self.assertRaises(RuntimeError) as caught:
                    fetch("https://example.org/d.csv", hashlib.sha256(b"genuine").hexdigest(), "d.csv")
                self.assertIn("d.csv", str(caught.exception))
                self.assertEqual((cache / "d.csv").read_bytes(), b"tampered", "the cache file is left as it was")

    def test_a_download_with_the_wrong_bytes_is_not_kept(self):
        for path in self.sources():
            with self.subTest(path.name), tempfile.TemporaryDirectory() as tmp:
                cache = Path(tmp)
                namespace = self.load(path, cache)
                namespace["urllib"].request.urlopen = lambda request, timeout=None: self.Response(b"tampered")
                with self.assertRaises(RuntimeError):
                    namespace["fetch_checked"]("https://example.org/d.csv", hashlib.sha256(b"genuine").hexdigest(), "d.csv")
                self.assertEqual(list(cache.iterdir()), [], "nothing is kept: no file and no half-written file")

    def test_a_good_download_is_kept_and_then_checked_again(self):
        for path in self.sources():
            with self.subTest(path.name), tempfile.TemporaryDirectory() as tmp:
                cache = Path(tmp)
                namespace = self.load(path, cache)
                namespace["urllib"].request.urlopen = lambda request, timeout=None: self.Response(b"genuine")
                digest = hashlib.sha256(b"genuine").hexdigest()
                self.assertEqual(namespace["fetch_checked"]("https://example.org/d.csv", digest, "d.csv"), b"genuine")
                self.assertEqual([p.name for p in cache.iterdir()], ["d.csv"])
                self.assertEqual(namespace["fetch_checked"]("https://example.org/d.csv", digest, "d.csv"), b"genuine")

    def test_a_download_past_the_cap_is_refused_before_it_is_hashed_whole(self):
        for path in self.sources():
            with self.subTest(path.name), tempfile.TemporaryDirectory() as tmp:
                cache = Path(tmp)
                namespace = self.load(path, cache)
                cap = namespace["MAX_DOWNLOAD_BYTES"]
                body = b"\0" * (cap + 1)
                namespace["urllib"].request.urlopen = lambda request, timeout=None: self.Response(body)
                with self.assertRaises(RuntimeError) as caught:
                    namespace["fetch_checked"]("https://example.org/d.csv", hashlib.sha256(body).hexdigest(), "d.csv")
                self.assertIn("larger than", str(caught.exception))
                self.assertEqual(list(cache.iterdir()), [])

    def test_a_file_name_cannot_leave_the_cache_and_an_address_must_be_https(self):
        for path in self.sources():
            with self.subTest(path.name), tempfile.TemporaryDirectory() as tmp:
                fetch = self.load(path, Path(tmp))["fetch_checked"]
                with self.assertRaises(ValueError):
                    fetch("https://example.org/d.csv", "0" * 64, "../d.csv")
                with self.assertRaises(ValueError):
                    fetch("http://example.org/d.csv", "0" * 64, "d.csv")


def _has_tabulate():
    try:
        import tabulate  # noqa: F401
    except ImportError:
        return False
    return True


def cells_of(control):
    """The code cells of one notebook that always run."""
    path = next((REPO / "notebooks" / "technical").glob(f"{control}_*.ipynb"))
    cells = json.loads(path.read_text(encoding="utf-8"))["cells"]
    return [c for c in cells if c["cell_type"] == "code" and "optional" not in c["metadata"].get("tags", [])]


class PutTogetherTest(unittest.TestCase):
    """The helper that makes the groups a saved file is worked out from."""

    WITH_GROUPS = ("C-03", "C-04", "C-05", "C-13", "C-14", "C-15", "C-16", "C-21")

    def helper(self):
        import numpy as np
        import pandas as pd
        sources = set()
        for control in self.WITH_GROUPS:
            text = next("".join(c["source"]) for c in cells_of(control) if "def put_together(" in "".join(c["source"]))
            sources.add(text[text.index("SMALLEST_COUNT = "):text.index("PACKAGES = ")])
        self.assertEqual(len(sources), 1, "the helper is the same in every notebook")
        space = {"np": np, "pd": pd}
        exec(sources.pop(), space)
        return space["put_together"], space["for_files"]

    def test_every_group_has_enough_people_or_one_group_is_left(self):
        import numpy as np
        import pandas as pd
        put_together, _ = self.helper()
        rng = np.random.default_rng(3)
        joined_some = 0
        for _ in range(300):
            sizes = rng.choice([0, 1, 4, 9, 10, 11, 25, 60, 400], rng.integers(2, 7))
            groups = pd.Series(np.repeat([f"g{i}" for i in range(len(sizes))], sizes), dtype=str)
            if groups.empty:
                continue
            result = pd.Series(rng.random(len(groups)) < rng.choice([0.05, 0.3, 0.5]))
            for by in (None, result):
                files = put_together(groups, by)
                counts = pd.crosstab(files, "all" if by is None else by)
                self.assertTrue(files.nunique() == 1 or counts.to_numpy().min() >= 10, counts)
                members = groups.groupby(files).nunique()
                self.assertTrue(all((" + " in name) == (n > 1) for name, n in members.items()))
                joined_some += int((members > 1).any() and files.nunique() > 1)
                # A group that is put together is never put together with nobody: its count would then stand alone.
                own = pd.crosstab(groups, "all" if by is None else by).min(axis=1)
                if groups.nunique() > 1:
                    self.assertTrue(all(own[g] >= 10 for g in set(files) & set(groups)))
        self.assertGreater(joined_some, 50)

    def test_a_person_with_rows_in_two_small_groups_counts_once(self):
        import pandas as pd
        put_together, _ = self.helper()
        # Six people have a row in g1 and a row in g2: together the two groups still hold six people, so a third joins them.
        person = pd.Series([*range(6), *range(6), *range(100, 120), *range(200, 260)])
        groups = pd.Series(["g1"] * 6 + ["g2"] * 6 + ["g3"] * 20 + ["g4"] * 60)
        self.assertEqual(sorted(put_together(groups, person=person).unique()), ["g1 + g2 + g3", "g4"])
        self.assertEqual(sorted(put_together(groups).unique()), ["g1 + g2", "g3", "g4"])

    def test_groups_that_are_large_enough_stay_as_they_are(self):
        import pandas as pd
        put_together, for_files = self.helper()
        groups = pd.Series(["a"] * 10 + ["b"] * 30)
        self.assertEqual(put_together(groups).tolist(), groups.tolist())
        self.assertEqual(list(for_files({"x": groups})), ["x"])

    def test_two_small_groups_that_would_give_each_other_away_take_a_third(self):
        import pandas as pd
        put_together, _ = self.helper()
        # Both are known to have fewer than ten people, so a total of 18 says nine each, and 17 says eight and nine.
        for a, b, joined in ((9, 9, "a + b + c"), (8, 9, "a + b + c"), (7, 9, "a + b")):
            groups = pd.Series(["a"] * a + ["b"] * b + ["c"] * 20 + ["d"] * 60)
            self.assertIn(joined, set(put_together(groups)))

    def test_a_small_group_joins_the_smallest_of_the_others(self):
        import pandas as pd
        put_together, for_files = self.helper()
        groups = pd.Series(["a"] * 4 + ["b"] * 30 + ["c"] * 20)
        self.assertEqual(put_together(groups).value_counts().to_dict(), {"b": 30, "a + c": 24})
        # A combination is left out whole, because its totals stand in the single columns; so is a column with one group left.
        self.assertEqual(list(for_files({"one": groups, "two": groups}, crossed=["two"])), ["one"])
        self.assertEqual(for_files({"yes or no": groups.where(groups == "a", "z")}), {})


class SavedFilesTest(unittest.TestCase):
    """
    In these cases, a count under ten cannot be worked out from the files a notebook saves. Each notebook runs on made-up
    people whose data differ only in how many of them belong to two small groups, from 1 to 9. The files, pictures included,
    must be the same bytes every time: then nothing in them depends on the hidden count. Other data can still give one away,
    which the last page of each notebook says.
    """

    ADAPT = {
        "C-03": """ROW_ID_COLUMN, PERSON_ID_COLUMN = 'rid', 'pid'
GROUP_COLUMNS, RANGE_RULES, ALLOWED_CODES = ['disability', 'region'], {'x1': (-9, 9)}, {'disability': ['no'], 'region': ['north', 'south', 'east']}
OUTLIER_COLUMNS, MAKEUP_COLUMNS, ALIGN_VALUES = ['x1'], [MAKEUP], {}
REFERENCE_TABLE = pd.DataFrame({'disability': ['no', 'yes'], 'population': [88., 12.]}) if MAKEUP == 'disability' else pd.DataFrame({'sex': ['female', 'male'], 'population': [50., 50.]}) if MAKEUP == 'sex' else pd.DataFrame({'region': REGIONS, 'population': [25.] * len(REGIONS)})""",
        "C-04": """LABEL, FAVOURABLE, GROUP_COLUMNS = 'label', 'yes', ['disability', 'region']
NUMERIC, CATEGORICAL, PROTECTED = ['x1', 'x2'], TIES, PROTECTS""",
        "C-05": """LABEL, SMALLER_CLASS, GROUP_COLUMNS, INTERSECTION = 'label', 'yes', ['sex', 'disability', 'region'], ['region', 'disability']
REFERENCE_SHARES = {'disability': {'no': .88, 'yes': .12}, 'region': {'north': .3, 'south': .3, 'east': .3, 'islands': .1}}""",
        "C-13": """LABEL, FAVOURABLE, GROUP_COLUMNS, SCORE_COLUMN, N_BOOTSTRAP = 'label', 'yes', ['disability', 'region'], 'score', 20""",
        "C-14": """ID_COLUMN, ORDER_COLUMN, LABEL, POSITIVE, EXCLUDE_COLUMN, EXCLUDE_VALUES = 'pid', 'rid', 'label', 'yes', 'kind', []
GROUP_COLUMNS, INTERSECTIONS, SCORE_COLUMN, THRESHOLD = ['disability', 'region', 'sex'], [['disability', 'region'], ['sex', 'region']], 'score', .5
MIN_GROUP_SIZE, MIN_POSITIVES, N_BOOTSTRAP, FACTOR_COLUMN, FACTOR_VALUE = 100, 10, 20, 'kind', 'a'""",
    }

    def people(self, small, in_test_part=False, few_results=False):
        """
        2,000 invented people; `small` of them have a disability and `small` live on the islands. All else is the same. With
        `few_results`, 60 live on the islands and `small` of these have the label "yes".
        """
        import numpy as np
        import pandas as pd
        rng, n = np.random.default_rng(7), 2000
        table = pd.DataFrame({"pid": np.arange(n), "rid": np.arange(n) + 1, "sex": rng.choice(["female", "male"], n), "x1": rng.normal(size=n), "x2": rng.normal(size=n), "kind": rng.choice(["a", "b"], n)})
        table["region"], table["disability"] = rng.choice(["north", "south", "east"], n, p=[.18, .42, .40]), "no"
        table["score"] = 1 / (1 + np.exp(-(1.3 * table.x1 + .8 * table.x2 - .8)))
        table["label"] = np.where(rng.random(n) < table.score, "yes", "no")
        table["x3"] = table.x2.where(rng.random(n) >= .05)
        order = rng.permutation(n)
        if in_test_part:  # C-13 and C-14 look at this part of the people only
            from sklearn.model_selection import train_test_split
            tested = train_test_split(table.index, test_size=0.3, stratify=(table.label == "yes").astype(int), random_state=20261030)[1]
            order = order[np.isin(order, tested)]
        north = order[(table.region[order] == "north").to_numpy()]
        if few_results:
            yes = (table.label[north] == "yes").to_numpy()
            table.loc[[*north[yes][:small], *north[~yes][:60 - small]], "region"] = "islands"
        else:
            table.loc[order[:small], "disability"] = "yes"
            table.loc[north[:small], "region"] = "islands"
        return table

    def files_of(self, control, table, **given):
        """Runs the notebook on `table` in an empty folder and returns the bytes of each file it saves."""
        import contextlib
        import io
        import matplotlib
        import pandas as pd
        matplotlib.use("Agg")
        space, here = {"__name__": "notebook", "pd": pd, **given}, os.getcwd()
        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()):
            os.chdir(folder)
            try:
                for cell in cells_of(control):
                    tags = cell["metadata"].get("tags", [])
                    if "load-data" in tags:
                        space.update(df=table.copy(), DATA_SHA256_USED="made up", reference_table=None)
                        space["annotations"] = self.annotations()  # C-04 makes this table in its load cell
                        continue
                    exec(compile("".join(cell["source"]), control, "exec"), space)
                    if "adapt-here" in tags:
                        exec(self.ADAPT[control], space)
                import matplotlib.pyplot as plt
                plt.close("all")
                return {p.name: p.read_bytes() for p in sorted(Path("evidence").iterdir())}
            finally:
                os.chdir(here)

    def annotations(self):
        import numpy as np
        import pandas as pd
        rng = np.random.default_rng(1)
        few = getattr(self, "few_items", 0)
        return pd.DataFrame({"item_group": ["group A"] * 60 + ["group C"] * few + ["group B"] * (40 - few), **{f"annotator_{i}": rng.integers(0, 2, 100) for i in (1, 2, 3)}})

    def assert_the_same(self, control, in_test_part=False, few_results=False, few=range(1, 10), change=lambda table, small: table, **given):
        first = self.files_of(control, change(self.people(few[0], in_test_part, few_results), few[0]), **given)
        self.assertGreater(len(first), 2)
        for small in few[1:]:
            other = self.files_of(control, change(self.people(small, in_test_part, few_results), small), **given)
            self.assertEqual([name for name in first if first[name] != other.get(name)], [], f"{control}: these files change when the hidden count is {small} and not 1")
        return {name: data.decode() for name, data in first.items() if not name.endswith(".png")}

    def need(self, *packages):
        for package in packages:
            try:
                __import__(package)
            except ImportError:
                self.skipTest(f"{package} is not installed")

    def test_c03(self):
        self.need("scipy", "matplotlib")
        self.assert_the_same("C-03", MAKEUP="disability", REGIONS=None)
        # The islands are in the reference, and then are not.
        files = self.assert_the_same("C-03", MAKEUP="region", REGIONS=["north", "south", "east", "islands"])
        self.assertIn("islands + north", files["C-03_makeup.csv"])

        def few_from_the_first(_, small):  # no missing values: the table of missing values puts the islands with another group
            table = self.people(0).drop(columns="x3")
            table.loc[table.index[table.region == "north"][:small], "region"] = "islands"
            return table

        files = self.assert_the_same("C-03", MAKEUP="region", REGIONS=["north", "south", "east"], change=few_from_the_first)
        self.assertIn("north + not in the reference", files["C-03_makeup.csv"])
        import numpy as np
        import pandas as pd

        def filled_in_for_few(table, small):
            return table.assign(x4=table.x1.where(table.index < small))

        self.assert_the_same("C-03", MAKEUP="disability", REGIONS=None, change=filled_in_for_few)

        def few_people_many_rows(_, small):
            """90 rows of the islands that belong to `small` people."""
            rng, table = np.random.default_rng(5), self.people(0)
            rows = pd.DataFrame({**{c: table.loc[0, c] for c in table}, "x1": rng.normal(size=90), "x2": rng.normal(size=90)}, index=range(2000, 2090))
            rows["pid"], rows["rid"], rows["region"] = np.arange(90) % small, np.arange(3000, 3090), "islands"
            return pd.concat([table, rows])

        files = self.assert_the_same("C-03", MAKEUP="region", REGIONS=["north", "south", "east", "islands"], change=few_people_many_rows)
        self.assertIn("islands + north", files["C-03_makeup.csv"])

        def seen_twice(table, small):
            """`small` people have a second row; all others have one."""
            more = pd.concat([table.loc[[0]]] * 9, ignore_index=True).assign(rid=range(5000, 5009), x1=[k / 10 for k in range(9)])
            more["pid"] = [k if k < small else 6000 + k for k in range(9)]
            return pd.concat([table, more], ignore_index=True)

        self.assert_the_same("C-03", MAKEUP="sex", REGIONS=None, change=lambda t, small: seen_twice(self.people(0), small))

        def outside_the_reference(small, few, many):
            """59 people are in no group of the reference: `small` of them have the value `few`, the others have `many`."""
            rng, table = np.random.default_rng(1), self.people(0)
            rows = rng.permutation(len(table))[:59]
            table.loc[rows[small:], "region"], table.loc[rows[:small], "region"] = many, few
            return table

        for few, many in ((None, "abroad"), ("abroad", None), ("abroad", "at sea")):
            files = self.assert_the_same("C-03", MAKEUP="region", REGIONS=["north", "south", "east"], change=lambda _, small: outside_the_reference(small, few, many))
            self.assertIn("not saved", files["C-03_validity.csv"])
        # The islands are in the reference and not on the list of allowed values, as is a large group beside them.
        self.ADAPT = {**self.ADAPT, "C-03": self.ADAPT["C-03"].replace("['north', 'south', 'east']}", "['north', 'south']}")}
        self.assert_the_same("C-03", MAKEUP="region", REGIONS=["north", "south", "east", "islands"])

        def few_islanders_many_abroad(table, small):
            abroad = table.index[table.region == "south"][:60]
            table.loc[abroad, "region"] = "abroad"
            return table

        # People from abroad are not in the reference. They are not counted as islanders, of whom there are too few.
        self.ADAPT = {**self.ADAPT, "C-03": self.ADAPT["C-03"].replace("[25.] * len(REGIONS)", "[33., 33., 33., 1.]")}
        files = self.assert_the_same("C-03", MAKEUP="region", REGIONS=["north", "south", "east", "islands"], change=few_islanders_many_abroad)
        self.assertIn("islands + north", files["C-03_makeup.csv"])
        self.assertNotIn("not in the reference", files["C-03_makeup.csv"])
        self.assertIn("People in groups the reference does not have: not compared", files["C-03_summary.md"])
        self.assertIn("A gap here can be smaller than the one on the screen", files["C-03_summary.md"])
        # A table with nothing missing has no gap to report, and the notebook still runs to its end.
        self.assertGreater(len(self.files_of("C-03", self.people(1).drop(columns="x3"), MAKEUP="disability", REGIONS=None)), 2)

    def test_c04(self):
        self.need("sklearn", "statsmodels", "matplotlib")
        # With few results the islands are 60 other people each time, so their ties to other columns do change; those are left out.
        for few_results, ties in ((False, ["kind", "region", "disability"]), (True, ["kind"])):
            self.assertIn("islands + north", self.assert_the_same("C-04", few_results=few_results, PROTECTS="sex", TIES=ties)["C-04_label_rates.csv"])
        self.assertIn("Not saved", self.assert_the_same("C-04", PROTECTS="disability", TIES=["kind", "region"], few=(1, 5, 9))["C-04_associations.csv"])
        self.assertIn("kind,categorical", self.assert_the_same("C-04", PROTECTS="region", TIES=["kind", "disability"], few=(1, 5, 9))["C-04_associations.csv"])

        def few_items(table, small):
            self.few_items = small
            return self.people(1)

        files = self.assert_the_same("C-04", PROTECTS="sex", TIES=["kind"], change=few_items)
        self.assertIn("group B + group C (40 items)", files["C-04_annotator_agreement.csv"])
        self.assertIn("A gap here can be smaller than the one on the screen", files["C-04_summary.md"])

    def test_c05(self):
        self.need("scipy", "matplotlib")
        files = self.assert_the_same("C-05")
        for name in ("C-05_group_counts.csv", "C-05_class_balance.csv", "C-05_reference_comparison.csv"):
            self.assertIn("islands + north", files[name])
        self.assertIn("A gap here can be smaller than the one on the screen", files["C-05_summary.md"])
        self.assertIn("or because only one group was left: disability\n", files["C-05_summary.md"])

        # Where a small group is put together with one that the reference does not have, the joined share would be a false one.
        def many_abroad(_, small):
            table = self.people(0)
            rows = table.index[table.region == "south"][:60]
            table.loc[rows[small:], "region"], table.loc[rows[:small], "region"] = "abroad", "islands"
            return table

        abroad = self.assert_the_same("C-05", change=many_abroad, few=(1, 5, 9))
        self.assertIn("abroad + islands", abroad["C-05_group_counts.csv"])
        self.assertNotIn("region", abroad["C-05_reference_comparison.csv"])
        self.assertIn("or because only one group was left: disability, region\n", abroad["C-05_summary.md"])
        # A cell with nobody in it hides no count, so the crossed table stays and shows who is missing.
        nobody = self.people(0)
        nobody["disability"] = "no"
        nobody.loc[nobody.index[nobody.region == "south"][:100], "disability"] = "yes"
        self.assertRegex(self.files_of("C-05", nobody)["C-05_intersection.csv"].decode(), r"north,\d+,0\b|north,0,\d+")
        files = self.assert_the_same("C-05", few_results=True)
        self.assertIn("region,islands,60", files["C-05_group_counts.csv"])
        self.assertIn("islands + north", files["C-05_class_balance.csv"])

    def test_c10_saves_no_average_of_a_few_people(self):
        import contextlib
        import io
        import numpy as np
        import pandas as pd
        cell = next("".join(c["source"]) for c in cells_of("C-10") if "C-10_cost.csv" in "".join(c["source"]))
        cost_cell = next("".join(c["source"]) for c in cells_of("C-10") if "original_statistic = " in "".join(c["source"]))
        before = pd.DataFrame({"g": ["many"] * 50 + ["gone"] * 12 + ["fewer"] * 15 + ["one"] + ["unknown"] * 40 + ["less two"] * 30 + ["rare"] * 20 + ["a few"] * 5, "x": np.arange(173.0)})
        before.loc[(before.g == "unknown") & (before.index > 80), "x"] = np.nan  # 40 rows, 3 of them with a value
        before.loc[147, "x"] = np.nan
        after = before[(before.g != "gone") & ~((before.g == "fewer") & (before.index % 2 == 0)) & ~before.index.isin([118, 119])]
        after = after.assign(g=after.g.replace({"rare": "other", "a few": "other"}))  # the notebook merges rare values of a column it is told to
        space = {"pd": pd, "df": before, "final": after, "released": before, "STATISTIC_GROUP": "g", "STATISTIC_COLUMN": "x", "QUASI_IDENTIFIERS": ["g"]}
        with contextlib.redirect_stdout(io.StringIO()):
            exec(cost_cell, space)
            exec(cell[cell.index("# An average of a few people"):cell.index("# Counts only")], space)
        self.assertEqual(list(space["file_cost"].index), ["gone", "many", "rare"])  # "other" less "rare" would give the average of "a few"; a group that is gone altogether hides no small count; "less two" lost two people, whose average the two others give

    def test_c13(self):
        self.need("sklearn", "fairlearn", "matplotlib")
        for few_results in (False, True):
            files = self.assert_the_same("C-13", in_test_part=True, few_results=few_results)
            self.assertIn("islands + north", files["C-13_metrics_by_group.csv"])

    def test_c14(self):
        self.need("sklearn", "fairlearn", "matplotlib")
        for few_results in (False, True):
            files = self.assert_the_same("C-14", in_test_part=True, few_results=few_results)
            self.assertIn("islands + north", files["C-14_per_group.csv"])

    def test_c15(self):
        """Its methods learn from the groups, so its models change with them. What is saved about the groups must not."""
        self.need("sklearn", "fairlearn")
        import numpy as np
        import pandas as pd
        from fairlearn.metrics import demographic_parity_difference, equalized_odds_difference
        helper = next("".join(c["source"]) for c in cells_of("C-15") if "def put_together(" in "".join(c["source"]))
        cell = next("".join(c["source"]) for c in cells_of("C-15") if "# For the files and the picture" in "".join(c["source"]))
        saved = []
        for small in range(1, 10):
            table = self.people(small)
            space = {"np": np, "pd": pd, "demographic_parity_difference": demographic_parity_difference, "equalized_odds_difference": equalized_odds_difference,
                     "group_test": table.region, "y_test": (table.label == "yes").astype(int), "comparison": pd.DataFrame({"accuracy": [0.9, 0.8]}, index=["one", "two"]),
                     "predictions": {"one": (table.score >= 0.5).astype(int).to_numpy(), "two": (table.x1 >= 0).astype(int).to_numpy()}}
            exec(helper[helper.index("SMALLEST_COUNT = "):helper.index("PACKAGES = ")] + cell[cell.index("# For the files and the picture"):].split("\nprint(")[0], space)
            saved.append((space["file_comparison"].to_csv(), sorted(space["file_groups"].unique())))
        self.assertEqual(saved[0][1], ["east", "islands + north", "south"])
        self.assertTrue(all(s == saved[0] for s in saved))

    def test_c16(self):
        """Its models learn from the groups, so they change with them. What is saved about the groups must not show how small one is."""
        self.need("sklearn", "matplotlib")
        import contextlib
        import io
        import matplotlib
        import numpy as np
        import pandas as pd
        matplotlib.use("Agg")
        cells = {i: "".join(c["source"]) for i, c in enumerate(cells_of("C-16"))}
        imports, adapt = next(s for s in cells.values() if "def put_together(" in s), next(s for s in cells.values() if s.startswith("# ADAPT HERE"))
        steps = [next(s for s in cells.values() if mark in s) for mark in ("def intervals_by_group(", "def decision_table_of(", "# For the files and the picture")]
        save = next(s for s in cells.values() if "C-16_decision_table.csv" in s and "write_text(" in s)
        blanks = dict.fromkeys(("DESIGN_WE_CHOSE", "WHO_THIS_SERVES_WORST", "DATA_WE_WILL_COLLECT", "LEAKAGE_SOURCES_WE_NAMED", "WHO_DECIDED"), "")

        def files_saved(space, shares_a_key):
            space.update(blanks, GROUPS=["a", "b"], PACKAGES=[], DATA_SHA256_USED={}, leakage=pd.Series({"rows that share a key": shares_a_key, "macro F1": .5}),
                         curve=pd.DataFrame({"training articles from it": [30], "separate model macro F1": [.5], "pooled model macro F1": [.5]}))
            here = os.getcwd()
            with contextlib.redirect_stdout(io.StringIO()), tempfile.TemporaryDirectory() as folder:
                os.chdir(folder)
                try:
                    exec(steps[2][steps[2].index("# For the files and the picture"):], space)
                    exec(save, space)
                finally:
                    os.chdir(here)
                    matplotlib.pyplot.close("all")
                return {f.name: f.read_bytes() for f in (Path(folder) / "evidence").iterdir()}

        for in_test in (True, False):  # the small group is small in the test part, or in the part for development
            saved = []
            for small in range(1, 10):
                table = self.people(0)
                part = table.index % 4 == 0
                table["split"], table["language"] = np.where(part, "test", "train"), table.region
                north = table.index[(table.region == "north") & (part == in_test)]
                table.loc[north[:small], "language"] = "islands"
                table.loc[table.index[(table.region == "north") & (part != in_test)][:30], "language"] = "islands"
                split = table.split == "test"
                space = {"__name__": "notebook"}
                with contextlib.redirect_stdout(io.StringIO()):
                    exec(imports[:imports.index("print(")].replace("from fairlearn.metrics import MetricFrame\n", ""), space)
                    exec(adapt, space)
                    held_out, development = table[split].reset_index(drop=True), table[~split].reset_index(drop=True)
                    space.update(df=table, is_test=split, LABEL="label", N_BOOTSTRAP=20, held_out=held_out, development=development, smallest_group="islands", macro_f1=lambda a, b: space["f1_score"](a, b, average="macro", zero_division=0),
                                 pooled_prediction=held_out.score.ge(.5).map({True: "yes", False: "no"}), separate_prediction=held_out.x1.ge(0).map({True: "yes", False: "no"}),
                                 curve=pd.DataFrame({"training articles from it": [small], "separate model macro F1": [.5], "pooled model macro F1": [.5]}), leakage=pd.Series({"rows": small}))
                    for step in steps:
                        exec(step[step.index("# For the files and the picture"):] if "# For the files and the picture" in step else step, space)
                saved.append(files_saved(space, small))
                self.assertIn("islands", set(space["intervals"].group))  # the screen shows every group
            for files in saved:
                self.assertEqual([name for name in files if files[name] != saved[0][name]], [])
            words = saved[0]["C-16_summary.md"].decode()
            self.assertIn("islands + north", words)
            self.assertIn("Not saved: islands is put together with others in the files, because a group has fewer than 10 rows", words)
            self.assertIn("can be the opposite of the reading for a small group in it", words)
        # The smallest group is large enough here, and four of its rows share a key.
        space["smallest_group"] = "south"
        self.assertIn("south", set(space["put_together"](table[space["GROUP_COLUMN"]], split)))
        self.assertIn("rows that share a key,fewer than 10", files_saved(space, 4)["C-16_leakage_check.csv"].decode())
        self.assertIn("rows that share a key,12.0", files_saved(space, 12)["C-16_leakage_check.csv"].decode())

    def test_c21(self):
        self.need("sklearn", "scipy", "fairlearn", "matplotlib")
        import numpy as np
        import pandas as pd
        self.ADAPT = {**self.ADAPT, "C-21": """DATE_COLUMN, REFERENCE_START, REFERENCE_END, WINDOW, TARGET = 'day', '2026-01-01', '2026-01-31', 'M', 'label'
NUMERIC_FEATURES, CATEGORY_FEATURES, GROUP_COLUMN, PREDICTION_COLUMN = ['x1', 'x2'], ['kind', 'disability'], 'disability', 'score'"""}
        first = None
        for small in range(1, 10):
            table = self.people(0)
            table["label"], table["day"] = (table.label == "yes").astype(int), pd.date_range("2026-01-01", periods=120).repeat(17)[:2000]
            table["disability"] = np.where(np.arange(2000) % 3 == 0, "yes", "no")
            march = table.index[table.day.dt.month == 3]
            table.loc[march, "disability"] = np.where(np.arange(len(march)) < small, "yes", "no")
            files = self.files_of("C-21", table)
            first = first or files
            self.assertEqual([name for name in first if first[name] != files.get(name)], [], small)
        gaps = first["C-21_group_gaps_by_window.csv"].decode()
        self.assertIn("2026-02", gaps)
        self.assertNotIn("2026-03", gaps)
        self.assertIn("disability not judged", first["C-21_alerts_by_window.csv"].decode())
        # A share of 5 percent in the reference: one person in March is a watch on the screen, and two are not.
        first = None
        for small in range(1, 10):
            table = self.people(0)[:1900].copy()
            table["label"] = (table.label == "yes").astype(int)
            table["day"] = pd.to_datetime(["2026-01-10"] * 1000 + ["2026-02-10"] * 700 + ["2026-03-10"] * 200)
            table["disability"] = "no"
            table.loc[[*range(50), *range(1000, 1140), *range(1700, 1700 + small)], "disability"] = "yes"
            files = self.files_of("C-21", table)
            first = first or files
            self.assertEqual([name for name in first if first[name] != files.get(name)], [], small)

    def test_c21_a_new_category_still_shows_as_drift(self):
        """Nobody in the reference and many in a window is no small count, so its number stays."""
        self.need("sklearn", "scipy", "fairlearn", "matplotlib")
        import numpy as np
        import pandas as pd
        source = next("".join(c["source"]) for c in cells_of("C-21") if "def psi_to_save(" in "".join(c["source"]))
        helper = next("".join(c["source"]) for c in cells_of("C-21") if "def put_together(" in "".join(c["source"]))
        space = {"np": np, "pd": pd}
        exec(helper[helper.index("SMALLEST_COUNT = "):helper.index("PACKAGES = ")] + source[:source.index("psi_rows, ks_rows, ")], space)
        before, after = pd.Series(["a"] * 100 + ["b"] * 100), pd.Series(["a"] * 100 + ["b"] * 60 + ["c"] * 40)
        self.assertEqual(space["psi_to_save"](before, after), space["psi_categories"](before.to_numpy(), after.to_numpy()))
        # With 5 rows of a fourth category, it is counted with the smallest of the others and the number stays.
        self.assertGreater(space["psi_to_save"](before, pd.concat([after, pd.Series(["d"] * 5)])), 1)
        self.assertTrue(np.isnan(space["psi_to_save"](before, pd.Series(["a"] * 195 + ["b"] * 5))))


if __name__ == "__main__":
    unittest.main()
