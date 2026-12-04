import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("sqlserver", Path(__file__).resolve().parents[1] / "scripts/acceptance/sqlserver.py")
sql = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sql)
IMAGE = "mcr.microsoft.com/mssql/server@sha256:" + "a" * 64


class SqlAcceptanceTests(unittest.TestCase):
    def test_prepare_is_exclusive_preserves_originals_and_separates_secrets(self):
        with tempfile.TemporaryDirectory() as directory:
            run = Path(directory)
            (run / "prepared.json").write_text(json.dumps({"project": sql.PROJECT}))
            (run / "compose.env").write_text("original-phase5d")
            sql.prepare(run, IMAGE)
            private = run / "phase5e/private"
            self.assertNotEqual((private / "sa_password").read_text(), (private / "app_password").read_text())
            self.assertNotIn((private / "sa_password").read_text().strip(), (private / "sql_url").read_text())
            self.assertEqual((run / "compose.env").read_text(), "original-phase5d")
            before = (private / "app_password").read_bytes()
            with self.assertRaises(FileExistsError): sql.prepare(run, IMAGE)
            self.assertEqual((private / "app_password").read_bytes(), before)
            with self.assertRaises(ValueError): sql.prepare(run, "mcr.microsoft.com/mssql/server:2022-latest")

    def fixture(self):
        info = {"Config": {"Labels": {"com.docker.compose.project": sql.PROJECT, "com.docker.compose.service": sql.SERVICE},
                           "Hostname": "it-assets-phase5e-sql", "Image": IMAGE, "User": "10001:10001"},
                "State": {"Running": True}, "HostConfig": {"PortBindings": {}, "CapDrop": ["ALL"], "CapAdd": ["NET_BIND_SERVICE"]},
                "NetworkSettings": {"Networks": {sql.PROJECT + "_isolated": {}}},
                "Mounts": [{"Destination": "/var/opt/mssql", "Type": "volume", "Name": sql.PROJECT + "_phase5e_sql"}]}
        volume = {"Labels": {"com.docker.compose.project": sql.PROJECT, "com.docker.compose.volume": "phase5e_sql", "it-assets.acceptance.phase": "5e"}}
        return info, {"Internal": True}, volume

    def test_guard_refuses_foreign_project_volume_egress_ports_and_privileges(self):
        sql.validate_container(*self.fixture(), IMAGE)
        for change in [
            lambda i, n, v: i["Config"]["Labels"].update({"com.docker.compose.project": "astra"}),
            lambda i, n, v: i["Config"].update({"Hostname": "staging"}),
            lambda i, n, v: i["Config"].update({"Image": "untrusted"}),
            lambda i, n, v: i["Config"].update({"User": "0"}),
            lambda i, n, v: i["Config"].update({"User": "10001:0"}),
            lambda i, n, v: i["HostConfig"].update({"PortBindings": {"1433/tcp": [{}]}}),
            lambda i, n, v: i["HostConfig"].update({"Privileged": True}),
            lambda i, n, v: i["NetworkSettings"]["Networks"].update({"outbound": {}}),
            lambda i, n, v: n.update({"Internal": False}),
            lambda i, n, v: i["Mounts"][0].update({"Name": "staging"}),
            lambda i, n, v: v["Labels"].update({"com.docker.compose.project": "astra"}),
        ]:
            fixture = copy.deepcopy(self.fixture()); change(*fixture)
            with self.assertRaises(ValueError): sql.validate_container(*fixture, IMAGE)

    def test_only_verified_capability_exception_is_accepted(self):
        for capability in ["NET_BIND_SERVICE", "CAP_NET_BIND_SERVICE"]:
            info, network, volume = self.fixture()
            info["HostConfig"]["CapAdd"] = [capability]
            sql.validate_container(info, network, volume, IMAGE)
        for drop, add in [(None, ["NET_BIND_SERVICE"]), ([], ["NET_BIND_SERVICE"]),
                          (["ALL"], None), (["ALL"], []), (["ALL"], ["ALL"]),
                          (["ALL"], ["NET_BIND_SERVICE", "SYS_ADMIN"]),
                          (["CHOWN"], ["NET_BIND_SERVICE"])]:
            info, network, volume = self.fixture()
            info["HostConfig"].update(CapDrop=drop, CapAdd=add)
            with self.assertRaises(ValueError): sql.validate_container(info, network, volume, IMAGE)

    def test_invalid_confirmation_never_contacts_docker(self):
        with patch.object(sql, "quiet") as quiet:
            with self.assertRaises(ValueError): sql.execute(Path("unused"), "provision", "wrong")
            with self.assertRaises(ValueError): sql.execute(Path("unused"), "reset", sql.CONFIRM)
            quiet.assert_not_called()

    def test_preflight_refuses_wrong_host_and_existing_volume(self):
        with patch.object(sql, "quiet", return_value=b"production"):
            with self.assertRaises(ValueError): sql.preflight(Path("unused"))
        with patch.object(sql, "quiet", side_effect=[b"docker-vm-dev", b"", (sql.PROJECT + "_phase5e_sql\n").encode()]):
            with self.assertRaises(ValueError): sql.preflight(Path("unused"))

    def test_sql_is_fixed_target_and_no_reset_or_overwrite_is_generated(self):
        password = "Aa1_" + "b" * 48
        query = sql.provision_sql(password)
        self.assertLess(query.index("database_id > 4"), query.index("CREATE DATABASE"))
        self.assertIn("THROW 51000", query)
        self.assertIn("ALTER ROLE [db_owner]", query)
        self.assertNotIn("sysadmin", query)
        self.assertNotIn("DROP", query)
        with self.assertRaises(ValueError): sql.provision_sql("injection';--")
        backup = sql.backup_sql("sql-after-initialize-01")
        self.assertIn("COPY_ONLY, CHECKSUM", backup)
        self.assertIn("RESTORE VERIFYONLY", backup)
        self.assertNotIn("WITH REPLACE", backup)
        for label in ["../existing", "a';--", "", "x" * 51]:
            with self.assertRaises(ValueError): sql.backup_sql(label)

    def test_backup_directory_collision_prevents_sql_execution(self):
        with patch.object(sql, "guarded_container", return_value="fixture-id"), patch.object(sql, "quiet", side_effect=ValueError("already exists")) as quiet:
            with self.assertRaises(ValueError): sql.execute(Path("unused"), "backup", sql.CONFIRM, "existing")
            self.assertEqual(quiet.call_count, 1)
            self.assertNotIn("sqlcmd", " ".join(quiet.call_args.args[0]))

    def test_guard_refuses_running_application_before_any_sql_command(self):
        info, network, volume = self.fixture()
        with tempfile.TemporaryDirectory() as directory:
            run = Path(directory); (run / "phase5e").mkdir()
            (run / "phase5e/compose.env").write_text("ACCEPTANCE_SQL_IMAGE=" + IMAGE)
            replies = [b"docker-vm-dev", b"fixture-id", json.dumps([info]).encode(), json.dumps([network]).encode(),
                       json.dumps([volume]).encode(), b"inventory\nsql-acceptance\napp\n"]
            with patch.object(sql, "quiet", side_effect=replies) as quiet:
                with self.assertRaises(ValueError): sql.guarded_container(run)
                self.assertEqual(quiet.call_count, 6)

    def test_provision_password_only_passed_over_stdin(self):
        with tempfile.TemporaryDirectory() as directory:
            run = Path(directory); private = run / "phase5e/private"; private.mkdir(parents=True)
            password = "Aa1_" + "b" * 48
            (private / "app_password").write_text(password)
            with patch.object(sql, "guarded_container", return_value="fixture-id"), patch.object(sql, "quiet") as quiet:
                sql.execute(run, "provision", sql.CONFIRM)
                args, kwargs = quiet.call_args
                self.assertNotIn(password, " ".join(args[0]))
                self.assertIn(password.encode(), kwargs["input"])
                self.assertIn("tcp:127.0.0.1,1433", args[0][-1])


if __name__ == "__main__": unittest.main()
