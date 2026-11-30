#!/bin/bash
set -eu
set +x
# Password is file-backed, not a Compose environment value or command argument.
case "${1:-}" in
  start)
    test "$#" -eq 1
    export MSSQL_SA_PASSWORD="$(cat /run/secrets/phase5e_sa_password)"
    exec /opt/mssql/bin/sqlservr
    ;;
  health)
    test "$#" -eq 1
    export SQLCMDPASSWORD="$(cat /run/secrets/phase5e_sa_password)"
    exec /opt/mssql-tools18/bin/sqlcmd -S tcp:127.0.0.1,1433 -U sa -N -C -b -l 5 -Q 'SET NOCOUNT ON; SELECT 1' >/dev/null 2>&1
    ;;
  *) exit 1 ;;
esac
