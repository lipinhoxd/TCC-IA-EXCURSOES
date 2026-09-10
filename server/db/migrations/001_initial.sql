-- Valores monetários: centavos inteiros. Instantes: Unix em milissegundos UTC.
-- Estados são vocabulário de armazenamento; transições pertencem à aplicação.
CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) > 0),
  cpf TEXT NOT NULL UNIQUE CHECK (length(cpf) = 11 AND cpf NOT GLOB '*[^0-9]*'),
  birth_date TEXT NOT NULL CHECK (
    length(birth_date) = 10 AND date(birth_date, '+0 days') IS NOT NULL
    AND date(birth_date, '+0 days') = birth_date
  ),
  phone TEXT NOT NULL CHECK (length(trim(phone)) > 0),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (
    email = trim(email) AND length(email) > 0
  ),
  password_hash TEXT NOT NULL CHECK (length(trim(password_hash)) > 0),
  role TEXT NOT NULL DEFAULT 'passenger' CHECK (role IN ('passenger', 'admin')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'disabled')),
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (created_at >= 0),
  updated_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (updated_at >= created_at)
) STRICT;

CREATE TABLE excursions (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  description TEXT NOT NULL,
  presentation_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(presentation_json) AND json_type(presentation_json) = 'object'),
  starts_at INTEGER NOT NULL CHECK (starts_at >= 0),
  ends_at INTEGER NOT NULL CHECK (ends_at >= starts_at),
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 9007199254740991),
  full_price_cents INTEGER NOT NULL CHECK (full_price_cents BETWEEN 0 AND 9007199254740991),
  allows_installments INTEGER NOT NULL DEFAULT 0 CHECK (allows_installments IN (0, 1)),
  second_installment_due_at INTEGER,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed', 'completed', 'cancelled')),
  administrative_notes TEXT,
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (created_at >= 0),
  updated_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (updated_at >= created_at),
  CHECK ((allows_installments = 0 AND second_installment_due_at IS NULL)
    OR (allows_installments = 1 AND second_installment_due_at IS NOT NULL AND second_installment_due_at >= 0))
) STRICT;

CREATE TABLE reservations (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  excursion_id TEXT NOT NULL REFERENCES excursions(id) ON DELETE RESTRICT,
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('full', 'two_installments')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired', 'completed')),
  financial_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (financial_status IN ('unpaid', 'partially_paid', 'paid', 'overdue', 'partially_refunded', 'refunded')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 9007199254740991),
  occupancy_status TEXT NOT NULL DEFAULT 'unoccupied' CHECK (occupancy_status IN ('unoccupied', 'occupied', 'released')),
  second_installment_due_at INTEGER CHECK (second_installment_due_at IS NULL OR second_installment_due_at >= 0),
  cancelled_at INTEGER,
  cancellation_reason TEXT,
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (created_at >= 0),
  updated_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (updated_at >= created_at),
  UNIQUE (id, excursion_id),
  CHECK ((payment_mode = 'full' AND second_installment_due_at IS NULL)
    OR (payment_mode = 'two_installments' AND second_installment_due_at IS NOT NULL)),
  CHECK ((status = 'cancelled' AND cancelled_at IS NOT NULL AND cancelled_at >= created_at)
    OR (status <> 'cancelled' AND cancelled_at IS NULL AND cancellation_reason IS NULL))
) STRICT;

CREATE TABLE payments (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
  installment TEXT NOT NULL CHECK (installment IN ('full', 'first', 'second')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 9007199254740991),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'failed', 'cancelled', 'partially_refunded', 'refunded')),
  provider TEXT CHECK (provider IS NULL OR length(trim(provider)) > 0),
  external_id TEXT CHECK (external_id IS NULL OR length(trim(external_id)) > 0),
  reconciliation_reference TEXT,
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (created_at >= 0),
  confirmed_at INTEGER CHECK (confirmed_at IS NULL OR confirmed_at >= created_at),
  UNIQUE (id, reservation_id),
  UNIQUE (provider, external_id),
  CHECK (external_id IS NULL OR provider IS NOT NULL),
  CHECK (status NOT IN ('confirmed', 'partially_refunded', 'refunded') OR confirmed_at IS NOT NULL)
) STRICT;

CREATE TABLE seat_holds (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  excursion_id TEXT NOT NULL REFERENCES excursions(id) ON DELETE RESTRICT,
  reservation_id TEXT,
  checkout_reference TEXT CHECK (checkout_reference IS NULL OR length(trim(checkout_reference)) > 0),
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (created_at >= 0),
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'converted', 'expired', 'cancelled')),
  FOREIGN KEY (reservation_id, excursion_id) REFERENCES reservations(id, excursion_id) ON DELETE RESTRICT,
  CHECK (status <> 'converted' OR reservation_id IS NOT NULL)
) STRICT;

CREATE TABLE refunds (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
  payment_id TEXT,
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  percentage_basis_points INTEGER NOT NULL CHECK (percentage_basis_points BETWEEN 0 AND 10000),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 9007199254740991),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'processing', 'processed', 'failed', 'cancelled')),
  provider TEXT CHECK (provider IS NULL OR length(trim(provider)) > 0),
  external_reference TEXT CHECK (external_reference IS NULL OR length(trim(external_reference)) > 0),
  requested_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (requested_at >= 0),
  processed_at INTEGER CHECK (processed_at IS NULL OR processed_at >= requested_at),
  FOREIGN KEY (payment_id, reservation_id) REFERENCES payments(id, reservation_id) ON DELETE RESTRICT,
  UNIQUE (provider, external_reference),
  CHECK (external_reference IS NULL OR provider IS NOT NULL),
  CHECK (status <> 'processed' OR processed_at IS NOT NULL)
) STRICT;

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  actor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('user', 'excursion', 'reservation', 'payment', 'seat_hold', 'refund')),
  entity_id TEXT NOT NULL CHECK (length(trim(entity_id)) > 0),
  operation TEXT NOT NULL CHECK (length(trim(operation)) > 0),
  previous_state TEXT,
  next_state TEXT,
  correlation_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(details_json) AND json_type(details_json) = 'object'),
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) CHECK (created_at >= 0)
) STRICT;

CREATE INDEX reservations_user_idx ON reservations(user_id);
CREATE INDEX reservations_occupancy_idx ON reservations(excursion_id, occupancy_status);
CREATE INDEX reservations_due_idx ON reservations(financial_status, second_installment_due_at);
CREATE INDEX payments_reservation_idx ON payments(reservation_id, status);
CREATE INDEX holds_availability_idx ON seat_holds(excursion_id, status, expires_at);
CREATE INDEX holds_reservation_idx ON seat_holds(reservation_id, excursion_id);
CREATE UNIQUE INDEX holds_active_reservation_idx ON seat_holds(reservation_id) WHERE status = 'active' AND reservation_id IS NOT NULL;
CREATE UNIQUE INDEX holds_active_checkout_idx ON seat_holds(checkout_reference) WHERE status = 'active' AND checkout_reference IS NOT NULL;
CREATE INDEX refunds_reservation_idx ON refunds(reservation_id);
CREATE INDEX refunds_payment_idx ON refunds(payment_id, reservation_id);
CREATE INDEX audit_entity_idx ON audit_events(entity_type, entity_id, created_at);
CREATE INDEX audit_actor_idx ON audit_events(actor_user_id);

CREATE TRIGGER users_updated AFTER UPDATE ON users BEGIN
  UPDATE users SET updated_at = max(NEW.updated_at, OLD.updated_at + 1, CAST(unixepoch('subsec') * 1000 AS INTEGER)) WHERE id = NEW.id;
END;
CREATE TRIGGER excursions_updated AFTER UPDATE ON excursions BEGIN
  UPDATE excursions SET updated_at = max(NEW.updated_at, OLD.updated_at + 1, CAST(unixepoch('subsec') * 1000 AS INTEGER)) WHERE id = NEW.id;
END;
CREATE TRIGGER reservations_updated AFTER UPDATE ON reservations BEGIN
  UPDATE reservations SET updated_at = max(NEW.updated_at, OLD.updated_at + 1, CAST(unixepoch('subsec') * 1000 AS INTEGER)) WHERE id = NEW.id;
END;
