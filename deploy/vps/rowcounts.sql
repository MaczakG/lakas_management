-- Minden tábla pontos sorszáma (a public sémában) — a költözés előtt a régi, utána az új gépen; a két kimenetnek
-- egyeznie kell. Használat: psql -U lakaskezelo -d <adatbázis> -tA -F '|' -f rowcounts.sql
SELECT table_name,
       (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
