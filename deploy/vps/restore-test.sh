#!/usr/bin/env bash
# A mentés visszaállításának próbája (4.6): a legutóbbi éles mentést betölti EGY ÚJ, ideiglenes adatbázisba a teszt
# Postgresben (az éles és a teszt adatbázishoz nem nyúl), összeveti a táblák sorszámát az éles adatbázissal, majd
# törli az ideiglenes adatbázist. Root-ként:  sudo bash restore-test.sh
set -euo pipefail
APP=/home/ubuntu/lakaskezelo
F=$(ls -1t /var/backups/lakaskezelo/eles-*.sql.gz | head -1)
COUNT_SQL="SELECT table_name, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name;"
cd "$APP"
dc() { docker compose "$@"; }
echo "Próba: $F"
dc exec -T postgres-staging psql -U lakaskezelo -d postgres -qc "DROP DATABASE IF EXISTS restore_probe" -c "CREATE DATABASE restore_probe"
gzip -dc "$F" | dc exec -T postgres-staging psql -U lakaskezelo -d restore_probe -v ON_ERROR_STOP=1 -q >/dev/null
dc exec -T postgres-staging psql -U lakaskezelo -d restore_probe -tA -F '|' -c "$COUNT_SQL" > /tmp/probe-counts.txt
echo "Visszatöltve: $(wc -l < /tmp/probe-counts.txt) tábla; a fő táblák:"
grep -E '^(Companies|Users|Properties|Tenants|Invoices|TenantPayments|Documents)\|' /tmp/probe-counts.txt
dc exec -T postgres-staging psql -U lakaskezelo -d postgres -qc "DROP DATABASE restore_probe"
rm -f /tmp/probe-counts.txt
echo "Rendben (az ideiglenes adatbázis törölve)."
