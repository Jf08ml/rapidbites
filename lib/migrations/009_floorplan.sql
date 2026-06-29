-- RapidBites — Plano del salón: posición de cada mesa en un lienzo 2D.
-- pos_x / pos_y se guardan como centésimas de porcentaje (0–10000) para que el
-- plano sea responsivo (left = pos_x/100 %). NULL = mesa aún sin ubicar.
-- SOLO ADITIVO. Idempotente. Run con scripts/migrate.ts.

ALTER TABLE tables ADD COLUMN IF NOT EXISTS pos_x INTEGER;
ALTER TABLE tables ADD COLUMN IF NOT EXISTS pos_y INTEGER;
