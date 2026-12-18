-- Livraison, frais de devis, programmation de prestation, marketing

-- Retire les anciennes contraintes CHECK concernées (noms générés automatiquement)
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
     WHERE contype = 'c' AND (
       (conrelid = 'orders'::regclass AND pg_get_constraintdef(oid) LIKE '%pending_payment%') OR
       (conrelid = 'quotes'::regclass AND pg_get_constraintdef(oid) LIKE '%quote_sent%') OR
       (conrelid = 'payments'::regclass AND pg_get_constraintdef(oid) LIKE '%kind%'))
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
  END LOOP;
END $$;

ALTER TABLE orders
  ADD COLUMN delivery jsonb,
  ADD COLUMN scheduled_for date,
  ADD COLUMN schedule_note text NOT NULL DEFAULT '',
  ADD CONSTRAINT orders_status_check CHECK (status IN ('pending_payment','confirmed','in_production','ready','shipped','completed','cancelled'));

ALTER TABLE quotes
  ADD COLUMN fee_pi numeric(18,7) NOT NULL DEFAULT 0,
  ADD CONSTRAINT quotes_status_check CHECK (status IN
    ('pending_fee','new','under_review','quote_sent','quote_accepted','quote_refused','order_confirmed','in_production','completed','delivered','cancelled'));

ALTER TABLE payments
  ADD COLUMN quote_id uuid REFERENCES quotes(id) ON DELETE SET NULL,
  ADD CONSTRAINT payments_kind_check CHECK (kind IN ('order','enrollment','quote_fee')),
  ADD CONSTRAINT payments_target_check CHECK (
    (kind = 'order' AND order_id IS NOT NULL) OR (kind = 'enrollment' AND enrollment_id IS NOT NULL) OR
    (kind = 'quote_fee' AND quote_id IS NOT NULL) OR (order_id IS NULL AND enrollment_id IS NULL AND quote_id IS NULL));
CREATE UNIQUE INDEX payments_one_open_quote ON payments (quote_id) WHERE status IN ('created','approved');

CREATE TABLE promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'promo' CHECK (kind IN ('carousel','promo','news')),
  images jsonb NOT NULL DEFAULT '[]',
  link text,
  cta_label text NOT NULL DEFAULT '',
  sort_order int NOT NULL DEFAULT 0,
  ends_at timestamptz,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE promotions ENABLE ROW LEVEL SECURITY;
