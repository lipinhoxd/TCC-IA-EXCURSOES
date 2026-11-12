-- Campos oficiais ausentes. NULL preserva registros anteriores sem inventar dados.
ALTER TABLE excursions ADD COLUMN image_url TEXT;
ALTER TABLE excursions ADD COLUMN event_location TEXT;
ALTER TABLE excursions ADD COLUMN boarding_point TEXT;
ALTER TABLE excursions ADD COLUMN departure_at INTEGER CHECK (departure_at IS NULL OR departure_at >= 0);
ALTER TABLE excursions ADD COLUMN timezone TEXT;
ALTER TABLE excursions ADD COLUMN start_date TEXT;
ALTER TABLE excursions ADD COLUMN end_date TEXT;
