CREATE TABLE IF NOT EXISTS visitas (
  id        INTEGER PRIMARY KEY,
  fecha     TEXT NOT NULL DEFAULT (datetime('now')), -- UTC
  ip        TEXT NOT NULL,
  pais      TEXT NOT NULL,
  pagina    TEXT NOT NULL,
  navegador TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS visitas_fecha ON visitas (fecha);
