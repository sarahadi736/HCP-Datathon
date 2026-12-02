ALTER TABLE entreprises
  ADD COLUMN province TEXT NOT NULL DEFAULT '';

CREATE INDEX idx_entreprises_province ON entreprises(province);
