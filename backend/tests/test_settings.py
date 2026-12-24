"""I-002 regression suite. From backend run python -m unittest discover -s tests -v."""

import json
import os
import shutil
import socket
import sqlite3
import subprocess
import sys
import time
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime
from http.client import HTTPConnection
from pathlib import Path
from threading import Barrier, Thread
from unittest.mock import patch

from alembic.migration import MigrationContext
from alembic.operations import Operations
import sqlalchemy as sa
import uvicorn

from app.config import settings


DEFAULTS = {
    "time_zone": "Asia/Taipei",
    "week_starts_on": 1,
    "block_minutes": 60,
    "weekly_capacity_minutes": None,
    "version": None,
}

TEST_ROOT = Path(__file__).parents[1]


def make_test_directory(prefix: str) -> Path:
    """Keep each database in its own disposable backend subdirectory."""

    directory = TEST_ROOT / f".test-settings-{prefix}-{uuid.uuid4().hex}"
    directory.mkdir()
    return directory


def run_isolated(path: Path, script: str, *args: str) -> str:
    """Run a child process on exactly ``path``.

    The child validates the resolved URL before importing the database module.
    This prevents a missing or ignored environment variable from ever falling
    back to ``backend/cc_assistant.db``.
    """

    env = os.environ.copy()
    expected = path.resolve()
    test_dir = expected.parent
    if test_dir.parent != TEST_ROOT or not test_dir.name.startswith(".test-settings-"):
        raise RuntimeError(f"migration path is outside the isolated test directory: {expected}")
    env["DATABASE_URL"] = f"sqlite:///{expected.as_posix()}"
    guard = """
import sys
from pathlib import Path
from app.config import settings

expected = Path(sys.argv[1]).resolve()
prefix = "sqlite:///"
if not settings.database_url.startswith(prefix):
    raise SystemExit("tests require a sqlite URL")
actual = Path(settings.database_url[len(prefix):]).resolve()
if actual != expected:
    raise SystemExit(f"migration URL escaped test database: {actual} != {expected}")
"""
    return subprocess.run(
        [sys.executable, "-c", guard + script, str(expected), *args],
        cwd=TEST_ROOT,
        env=env,
        check=True,
        capture_output=True,
        text=True,
    ).stdout


def migrate(path: Path, operation: str, revision: str) -> None:
    run_isolated(path, """
from alembic import command
from alembic.config import Config

config = Config("alembic.ini")
config.set_main_option("sqlalchemy.url", settings.database_url)
getattr(command, sys.argv[2])(config, sys.argv[3])
""", operation, revision)


class SettingsApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmpdir = make_test_directory("api")
        cls.addClassCleanup(shutil.rmtree, cls.tmpdir)
        cls.path = cls.tmpdir / "api.sqlite"
        url = f"sqlite:///{cls.path.as_posix()}"
        # Bind before importing the app. Refuse to run against a previously
        # initialized engine rather than risk writing to a non-test database.
        cls.enterClassContext(patch.object(settings, "database_url", url))
        migrate(cls.path, "upgrade", "head")
        from app.db import engine
        from app.main import app

        if str(engine.url) != url:
            raise RuntimeError("Settings tests require their own temporary database")
        cls.engine = engine
        cls.addClassCleanup(engine.dispose)

        sock = cls.enterClassContext(socket.socket())
        sock.bind(("127.0.0.1", 0))
        cls.port = sock.getsockname()[1]
        config = uvicorn.Config(app, log_level="warning", log_config=None, ws="none")
        server = uvicorn.Server(config)
        worker = Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        worker.start()
        cls.addClassCleanup(worker.join, 10)
        cls.addClassCleanup(setattr, server, "should_exit", True)
        deadline = time.monotonic() + 10
        while not server.started:
            if not worker.is_alive() or time.monotonic() >= deadline:
                raise RuntimeError("Temporary settings API did not start")
            time.sleep(0.01)

    def setUp(self):
        with self.engine.begin() as conn:
            conn.exec_driver_sql("DELETE FROM user_settings")

    def request(self, payload=None, path="/api/settings"):
        with closing(HTTPConnection("127.0.0.1", self.port, timeout=10)) as client:
            if payload is None:
                client.request("GET", path)
            else:
                client.request("PUT", path, json.dumps(payload), {"Content-Type": "application/json"})
            response = client.getresponse()
            return response.status, json.loads(response.read())

    def test_each_connection_enforces_foreign_keys(self):
        with self.engine.connect() as first, self.engine.connect() as second:
            for conn in (first, second):
                self.assertEqual(conn.exec_driver_sql("PRAGMA foreign_keys").scalar(), 1)
                self.assertEqual(conn.exec_driver_sql("PRAGMA foreign_key_check").all(), [])

    def test_initial_confirmation_and_stale_versions(self):
        self.assertEqual(self.request()[0], 404)
        self.assertEqual(self.request(dict(DEFAULTS, version=1))[0], 409)
        self.assertEqual(self.request()[0], 404)
        status, first = self.request(DEFAULTS)
        self.assertEqual(status, 200)
        self.assertEqual((first["id"], first["version"]), (1, 1))
        self.assertIsNone(first["weekly_capacity_minutes"])
        self.assertEqual(self.request(), (200, first))
        with closing(sqlite3.connect(self.path)) as conn:
            row = conn.execute("SELECT created_at, updated_at FROM user_settings").fetchone()
            for field, stored in zip(("created_at", "updated_at"), row):
                self.assertIsInstance(stored, int)
                self.assertTrue(first[field].endswith("Z"))
                self.assertEqual(datetime.fromisoformat(first[field]).timestamp(), stored)

        changes = dict(DEFAULTS, version=1, week_starts_on=7, block_minutes=1,
                       weekly_capacity_minutes=0, time_zone="America/New_York")
        status, second = self.request(changes)
        self.assertEqual(status, 200)
        self.assertEqual(second["version"], 2)
        self.assertEqual(second["created_at"], first["created_at"])
        self.assertEqual(second["weekly_capacity_minutes"], 0)
        self.assertEqual(second["week_starts_on"], 7)
        self.assertEqual(second["time_zone"], "America/New_York")
        for stale in (DEFAULTS, changes, {"time_zone": "UTC"}):
            self.assertEqual(self.request(stale)[0], 409)
            self.assertEqual(self.request(), (200, second))

        status, third = self.request(dict(DEFAULTS, version=2, block_minutes=1440,
                                           weekly_capacity_minutes=10080))
        self.assertEqual(status, 200)
        self.assertEqual((third["block_minutes"], third["weekly_capacity_minutes"]), (1440, 10080))
        self.assertEqual(self.request(dict(DEFAULTS, version=3))[0], 200)
        self.assertIsNone(self.request()[1]["weekly_capacity_minutes"])

    def test_invalid_values_do_not_create_settings(self):
        invalid = {
            "time_zone": ["", "  ", "Mars/Olympus", "../UTC", "/UTC", "a" * 101, "asia/taipei"],
            "week_starts_on": [0, 2, 8, True],
            "block_minutes": [0, 1441, 1.5, True],
            "weekly_capacity_minutes": [-1, 10081, 1.5, False],
            "version": [0, -1, True, 2**63],
        }
        for field, values in invalid.items():
            for value in values:
                with self.subTest(field=field, value=value):
                    status, body = self.request({**DEFAULTS, field: value})
                    self.assertEqual(status, 422, body)
                    self.assertEqual(body["detail"][0]["loc"][-1], field)
        self.assertEqual(self.request()[0], 404)

    def test_missing_zone_data_returns_unavailable_without_writing(self):
        with patch("app.routers.settings.known_time_zones", return_value=set()):
            self.assertEqual(self.request()[0], 503)
            self.assertEqual(self.request(DEFAULTS)[0], 503)
        self.assertEqual(self.request()[0], 404)

    def test_concurrent_create_and_update_have_one_winner(self):
        for version, next_version in [(None, 1), (1, 2)]:
            with self.subTest(version=version):
                barrier = Barrier(2, timeout=5)

                def save(minutes):
                    barrier.wait()
                    return self.request(dict(DEFAULTS, version=version, block_minutes=minutes))

                with ThreadPoolExecutor(max_workers=2) as pool:
                    responses = list(pool.map(save, [45, 90]))
                self.assertCountEqual([status for status, _ in responses], [200, 409])
                winner = next(body for status, body in responses if status == 200)
                self.assertEqual(winner["version"], next_version)
                self.assertEqual(self.request(), (200, winner))

    def test_calendar_available_before_and_unchanged_after_settings(self):
        with self.engine.begin() as conn:
            conn.exec_driver_sql(
                "INSERT INTO events (title, start_at, is_all_day) VALUES "
                "('all day', '2026-05-11 00:00:00', 1), ('timed', '2026-05-11 00:30:00', 0)"
            )
        path = "/api/calendar?start=2026-05-10&end=2026-05-12"
        status, before = self.request(path=path)
        self.assertEqual(status, 200)
        self.assertEqual([event["title"] for event in before["days"]["2026-05-11"]],
                         ["all day", "timed"])
        self.assertEqual(self.request(DEFAULTS)[0], 200)
        changed = dict(DEFAULTS, version=1, week_starts_on=7, time_zone="America/New_York")
        self.assertEqual(self.request(changed)[0], 200)
        self.assertEqual(self.request(path=path), (200, before))


class SettingsMigrationTests(unittest.TestCase):
    def setUp(self):
        tmpdir = make_test_directory("migration")
        self.addCleanup(shutil.rmtree, tmpdir)
        self.path = tmpdir / "migration.sqlite"

    def simulate_interrupted_upgrade(self):
        # Reproduce a committed CREATE TABLE followed by a lost revision update.
        migrate(self.path, "upgrade", "0006")
        migrate(self.path, "stamp", "0005")

    def test_migration_guard_rejects_paths_outside_fixture(self):
        with self.assertRaises(RuntimeError):
            migrate(TEST_ROOT / "wrong-path.sqlite", "upgrade", "head")

    def test_import_and_offline_upgrade_do_not_open_database(self):
        run_isolated(self.path, "import app.main")
        self.assertFalse(self.path.exists())
        sql = run_isolated(self.path, """
from alembic.config import main
main(argv=["upgrade", "--sql", "0005:0006"])
""")
        self.assertFalse(self.path.exists())
        self.assertIn("CREATE TABLE user_settings", sql)
        self.assertIn(") STRICT", sql)
        self.assertIn("UPDATE alembic_version SET version_num='0006'", sql)

    def test_failed_revision_update_also_rolls_back_table_creation(self):
        migrate(self.path, "upgrade", "0005")
        # In this test-only database, simulate a failure after DDL is executed.
        engine = sa.create_engine(f"sqlite:///{self.path.as_posix()}")
        self.addCleanup(engine.dispose)
        with engine.begin() as conn:
            Operations(MigrationContext.configure(conn)).execute(
                "CREATE TRIGGER fail_revision BEFORE UPDATE ON alembic_version "
                "BEGIN SELECT RAISE(ABORT, 'revision blocked'); END"
            )
        self.assert_upgrade_blocked("revision blocked")
        with closing(sqlite3.connect(self.path)) as conn:
            self.assertIsNone(conn.execute(
                "SELECT sql FROM sqlite_master WHERE name = 'user_settings'"
            ).fetchone())

    def assert_upgrade_blocked(self, message):
        with self.assertRaises(subprocess.CalledProcessError) as error:
            migrate(self.path, "upgrade", "0006")
        self.assertIn(message, error.exception.stderr.lower())
        with closing(sqlite3.connect(self.path)) as conn:
            self.assertEqual(conn.execute("SELECT version_num FROM alembic_version").fetchone(), ("0005",))

    def test_same_name_without_constraints_is_rejected(self):
        migrate(self.path, "upgrade", "0005")
        # An obsolete table may have matching column names but no CHECKs.
        engine = sa.create_engine(f"sqlite:///{self.path.as_posix()}")
        self.addCleanup(engine.dispose)
        with engine.begin() as conn:
            Operations(MigrationContext.configure(conn)).create_table(
                "user_settings",
                sa.Column("id", sa.Integer, primary_key=True),
                sa.Column("time_zone", sa.Text, nullable=False),
                sa.Column("week_starts_on", sa.Integer, nullable=False),
                sa.Column("block_minutes", sa.Integer, nullable=False),
                sa.Column("weekly_capacity_minutes", sa.Integer),
                sa.Column("version", sa.Integer, nullable=False),
                sa.Column("created_at", sa.Integer, nullable=False),
                sa.Column("updated_at", sa.Integer, nullable=False),
            )
        self.assert_upgrade_blocked("user_settings")

    def test_same_name_with_existing_data_is_rejected(self):
        self.simulate_interrupted_upgrade()
        with closing(sqlite3.connect(self.path)) as conn:
            with conn:
                conn.execute(
                    "INSERT INTO user_settings (time_zone, created_at, updated_at) "
                    "VALUES ('UTC', 1, 1)"
                )
            self.assert_upgrade_blocked("user_settings")
            self.assertEqual(conn.execute("SELECT time_zone FROM user_settings").fetchall(), [("UTC",)])

    def test_same_name_exact_empty_table_is_reused_after_interruption(self):
        self.simulate_interrupted_upgrade()
        migrate(self.path, "upgrade", "0006")
        with closing(sqlite3.connect(self.path)) as conn:
            self.assertEqual(conn.execute("SELECT version_num FROM alembic_version").fetchone(), ("0006",))
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM user_settings").fetchone(), (0,))

    def insert_orphan(self):
        with closing(sqlite3.connect(self.path)) as conn:
            conn.execute("PRAGMA foreign_keys=OFF")
            with conn:
                conn.execute("INSERT INTO event_tags (event_id, tag_id) VALUES (999, 999)")

    def test_orphan_rows_block_application_startup(self):
        migrate(self.path, "upgrade", "0006")
        self.insert_orphan()
        with self.assertRaises(subprocess.CalledProcessError) as error:
            run_isolated(self.path, """
import asyncio
from app.main import app

async def start():
    async with app.router.lifespan_context(app):
        pass

asyncio.run(start())
""")
        self.assertIn("SQLite foreign key violations found", error.exception.stderr)

    def test_orphan_rows_block_upgrade_before_schema_change(self):
        migrate(self.path, "upgrade", "0005")
        self.insert_orphan()
        self.assert_upgrade_blocked("foreign key")
        with closing(sqlite3.connect(self.path)) as conn:
            self.assertIsNone(conn.execute(
                "SELECT name FROM sqlite_master WHERE name='user_settings'"
            ).fetchone())

    def test_upgrade_constraints_and_downgrade_preserve_old_data(self):
        path = self.path
        migrate(path, "upgrade", "0005")
        with closing(sqlite3.connect(path)) as conn:
            conn.execute("PRAGMA foreign_keys=ON")
            with conn:
                conn.execute("INSERT INTO events (title, start_at) VALUES ('legacy', '2026-05-11 00:30:00')")
                conn.execute("INSERT INTO tags (name, color) VALUES ('sample', '#121212')")
                conn.execute("INSERT INTO event_tags (event_id, tag_id) VALUES (1, 1)")
            old = conn.execute("SELECT * FROM events JOIN event_tags ON events.id=event_id").fetchall()
            for operation, revision in [("upgrade", "0006"), ("downgrade", "0005")]:
                migrate(path, operation, revision)
                self.assertEqual(conn.execute("SELECT version_num FROM alembic_version").fetchone(), (revision,))
                self.assertEqual(conn.execute("PRAGMA foreign_key_check").fetchall(), [])
                self.assertEqual(conn.execute("PRAGMA integrity_check").fetchone(), ("ok",))
                self.assertEqual(conn.execute("SELECT * FROM events JOIN event_tags ON events.id=event_id").fetchall(), old)
                table = conn.execute("SELECT strict FROM pragma_table_list WHERE name='user_settings'").fetchone()
                if revision == "0005":
                    self.assertIsNone(table)
                    continue
                self.assertEqual(table, (1,))
                with conn:
                    conn.execute("INSERT INTO user_settings (time_zone, created_at, updated_at) VALUES ('UTC', 1, 1)")
                    self.assertEqual(conn.execute("SELECT id, week_starts_on, block_minutes, weekly_capacity_minutes, version FROM user_settings").fetchone(),
                                     (1, 1, 60, None, 1))
                    for assignment in ["id=2", "time_zone=' '", "week_starts_on=2", "block_minutes=0",
                                       "block_minutes=1441", "block_minutes=1.5", "weekly_capacity_minutes=-1",
                                       "weekly_capacity_minutes=10081", "version=0", "created_at='yesterday'"]:
                        with self.subTest(assignment=assignment), self.assertRaises(sqlite3.IntegrityError):
                            conn.execute(f"UPDATE user_settings SET {assignment}")
