-- Run in the database selected in Start_PostGIS.bat after BinFlow launches.
SELECT id, name, kind, ST_AsText(geom) AS location FROM bf_bins ORDER BY id;
SELECT revision, strategy, trip_no, stops, load_l, capacity_l, distance_m,
       ST_SRID(geom) AS srid, ST_IsValid(geom) AS valid_line,
       ROUND(ST_Length(geom::geography)) AS simplified_line_m
FROM bf_trips WHERE revision = (SELECT MAX(revision) FROM bf_trips)
ORDER BY strategy, trip_no;
SELECT bin_id, source, fill_pct, status, to_timestamp(timestamp_ms / 1000.0) AS measured_at
FROM bf_readings ORDER BY revision DESC, ordinal LIMIT 15;
