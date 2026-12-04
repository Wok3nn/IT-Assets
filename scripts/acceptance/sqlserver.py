#!/usr/bin/env python3
"""Operator-only Phase 5E preparation/provision/backup. No reset, restore or migration."""
import argparse
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys

PROJECT = "it-assets-v060-upgrade-acceptance"
SERVICE = "sql-acceptance"
DATABASE = "it_assets_phase5e"
CONFIRM = PROJECT + ":" + SERVICE + ":" + DATABASE
REPO = Path(__file__).resolve().parents[2]
IMAGE = re.compile(r"mcr\.microsoft\.com/mssql/server@sha256:[a-f0-9]{64}")
PASSWORD = re.compile(r"Aa1_[a-f0-9]{48}")


def quiet(args, input=None):
    result = subprocess.run(args, input=input, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
    if result.returncode:
        raise ValueError("Command refused")
    return result.stdout


def compose(run, *args):
    return ["docker", "compose", "--env-file", str(run / "compose.env"), "--env-file", str(run / "phase5e/compose.env"),
            "-p", PROJECT, "-f", str(REPO / "docker/compose.acceptance.yml"),
            "-f", str(REPO / "docker/compose.acceptance-sql-local.yml"), "--profile", "phase5e", *args]


def prepare(run, image):
    if not IMAGE.fullmatch(image or ""):
        raise ValueError("Pinned Microsoft image required")
    if json.loads((run / "prepared.json").read_text()).get("project") != PROJECT:
        raise ValueError("Existing acceptance run required")
    # Exclusive directory creation; never rewrite Phase 5D inputs or an earlier 5E run.
    directory = run / "phase5e"
    directory.mkdir(mode=0o700)
    private = directory / "private"
    private.mkdir(mode=0o700)
    sa, app = ["Aa1_" + secrets.token_hex(24) for _ in range(2)]
    files = {
        "sa_password": sa,
        "app_password": app,
        "sql_url": f"sqlserver://sql-acceptance:1433;database={{{DATABASE}}};user={{phase5e_app}};password={{{app}}};encrypt=true;trustServerCertificate=true;connectionTimeout=5;schema=dbo",
    }
    for name, value in files.items():
        target = private / name
        with target.open("x") as stream:
            stream.write(value + "\n")
        # SA is a single-file bind mount read by UID 10001. Host parent stays 0700.
        target.chmod(0o444 if name == "sa_password" else 0o600)
    with (directory / "compose.env").open("x") as stream:
        stream.write("ACCEPTANCE_SQL_IMAGE=" + image + "\n")


def host_guard():
    if quiet(["docker", "info", "--format", "{{.Name}}" ]).decode().strip() != "docker-vm-dev":
        raise ValueError("Unexpected Docker host")


def preflight(run):
    host_guard()
    quiet(compose(run, "config", "--quiet"))
    volumes = quiet(["docker", "volume", "ls", "--format", "{{.Name}}"] ).decode().splitlines()
    if PROJECT + "_phase5e_sql" in volumes or quiet(compose(run, "ps", "-aq", SERVICE)).strip():
        raise ValueError("SQL acceptance storage already exists; never reuse implicitly")


def validate_container(info, network, volume, image):
    labels = info["Config"]["Labels"]
    if labels.get("com.docker.compose.project") != PROJECT or labels.get("com.docker.compose.service") != SERVICE:
        raise ValueError("Wrong project/service")
    if info["Config"]["Hostname"] != "it-assets-phase5e-sql" or info["Config"]["Image"] != image or not IMAGE.fullmatch(image):
        raise ValueError("Wrong instance/image")
    if info["Config"]["User"] != "10001:10001" or not info["State"]["Running"]:
        raise ValueError("Wrong runtime")
    # Docker may report capability names with or without the CAP_ prefix.
    caps = lambda key: {value.removeprefix("CAP_") for value in (info["HostConfig"].get(key) or [])}
    if caps("CapDrop") != {"ALL"} or caps("CapAdd") != {"NET_BIND_SERVICE"}:
        raise ValueError("Unexpected capabilities")
    if info["HostConfig"].get("PortBindings") or info["HostConfig"].get("Privileged") or info["HostConfig"].get("NetworkMode") == "host":
        raise ValueError("Unexpected exposure")
    if list(info["NetworkSettings"]["Networks"]) != [PROJECT + "_isolated"] or network.get("Internal") is not True:
        raise ValueError("Unexpected network")
    mounts = [m for m in info["Mounts"] if m["Destination"] == "/var/opt/mssql"]
    if len(mounts) != 1 or mounts[0].get("Type") != "volume" or mounts[0].get("Name") != PROJECT + "_phase5e_sql":
        raise ValueError("Unexpected SQL storage")
    labels = volume.get("Labels") or {}
    if labels.get("com.docker.compose.project") != PROJECT or labels.get("com.docker.compose.volume") != "phase5e_sql" or labels.get("it-assets.acceptance.phase") != "5e":
        raise ValueError("Unexpected volume labels")


def guarded_container(run):
    host_guard()
    ids = quiet(compose(run, "ps", "-q", SERVICE)).decode().split()
    if len(ids) != 1:
        raise ValueError("SQL service missing")
    info = json.loads(quiet(["docker", "inspect", ids[0]]))[0]
    network = json.loads(quiet(["docker", "network", "inspect", PROJECT + "_isolated"]))[0]
    volume = json.loads(quiet(["docker", "volume", "inspect", PROJECT + "_phase5e_sql"]))[0]
    image_line = (run / "phase5e/compose.env").read_text().strip()
    if not image_line.startswith("ACCEPTANCE_SQL_IMAGE="):
        raise ValueError()
    validate_container(info, network, volume, image_line.split("=", 1)[1])
    running = quiet(["docker", "ps", "--filter", "label=com.docker.compose.project=" + PROJECT,
                     "--format", '{{.Label "com.docker.compose.service"}}']).decode().split()
    if any(name not in {"inventory", "rollback-db", SERVICE} for name in running):
        raise ValueError("Stop acceptance applications/maintenance first")
    return ids[0]


INSTANCE_GUARD = """SET NOCOUNT ON;
IF CONVERT(nvarchar(128), SERVERPROPERTY('ServerName')) <> N'it-assets-phase5e-sql'
  THROW 51000, 'Unexpected acceptance instance', 1;
IF CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) <> 16
  THROW 51000, 'SQL Server 2022 required', 1;
"""


def provision_sql(password):
    if not PASSWORD.fullmatch(password):
        raise ValueError("Unexpected credential format")
    return INSTANCE_GUARD + f"""
IF EXISTS (SELECT 1 FROM sys.databases WHERE database_id > 4)
 OR SUSER_ID(N'phase5e_app') IS NOT NULL
  THROW 51000, 'Refuse existing user database or login', 1;
CREATE DATABASE [{DATABASE}];
CREATE LOGIN [phase5e_app] WITH PASSWORD=N'{password}', CHECK_POLICY=ON, DEFAULT_DATABASE=[{DATABASE}];
EXEC(N'USE [{DATABASE}]; CREATE USER [phase5e_app] FOR LOGIN [phase5e_app] WITH DEFAULT_SCHEMA=[dbo]; ALTER ROLE [db_owner] ADD MEMBER [phase5e_app];');
"""


def backup_sql(label):
    if not re.fullmatch(r"[a-z0-9-]{1,50}", label or ""):
        raise ValueError("Unsafe label")
    return INSTANCE_GUARD + f"""
IF DB_ID(N'{DATABASE}') IS NULL OR EXISTS (SELECT 1 FROM sys.databases WHERE database_id > 4 AND name <> N'{DATABASE}')
  THROW 51000, 'Unexpected acceptance databases', 1;
BACKUP DATABASE [{DATABASE}] TO DISK=N'/var/opt/mssql/phase5e-backups/{label}/database.bak' WITH COPY_ONLY, CHECKSUM;
RESTORE VERIFYONLY FROM DISK=N'/var/opt/mssql/phase5e-backups/{label}/database.bak' WITH CHECKSUM;
"""


def execute(run, operation, confirmation, label=None):
    if confirmation != CONFIRM or operation not in {"provision", "backup"}:
        raise ValueError("Explicit target confirmation required")
    sql = provision_sql((run / "phase5e/private/app_password").read_text().strip()) if operation == "provision" else backup_sql(label)
    container = guarded_container(run)
    if operation == "backup":
        # Exclusive directory; interrupted or prior backups are never overwritten.
        quiet(["docker", "exec", container, "/bin/bash", "-c", 'umask 077; mkdir -p /var/opt/mssql/phase5e-backups && mkdir "$1"',
               "backup", "/var/opt/mssql/phase5e-backups/" + label])
    # Fixed loopback connection inside the label-checked SQL container. No arbitrary
    # hostname/URL/database/SQL CLI input; password never appears in argv or output.
    quiet(["docker", "exec", "-i", container, "/bin/bash", "-c",
           'export SQLCMDPASSWORD="$(cat /run/secrets/phase5e_sa_password)"; exec /opt/mssql-tools18/bin/sqlcmd -S tcp:127.0.0.1,1433 -U sa -d master -N -C -b -l 10'], input=sql.encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("operation", choices=["prepare", "preflight", "provision", "backup"])
    parser.add_argument("--run", type=Path, required=True)
    parser.add_argument("--image")
    parser.add_argument("--confirm")
    parser.add_argument("--label")
    args = parser.parse_args()
    os.umask(0o077)
    try:
        if args.operation == "prepare":
            if args.confirm != CONFIRM:
                raise ValueError()
            prepare(args.run.resolve(), args.image)
        elif args.operation == "preflight":
            preflight(args.run.resolve())
        else:
            execute(args.run.resolve(), args.operation, args.confirm, args.label)
        print("PASS: Phase 5E operator operation completed; no credentials or records printed.")
    except Exception:
        print("FAIL: Phase 5E operation refused or failed. Preserve partial evidence; never reset or rerun provisioning against existing storage.")
        sys.exit(1)
