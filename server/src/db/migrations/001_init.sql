-- Atelier Pi : schéma initial
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pi_uid text UNIQUE NOT NULL,
  username text NOT NULL,
  display_name text,
  email text,
  phone text,
  city text,
  role text NOT NULL DEFAULT 'client' CHECK (role IN ('client','trainer','admin')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login timestamptz
);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('product','course')),
  slug text NOT NULL,
  name text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  UNIQUE (type, slug)
);

CREATE TABLE uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  mime text NOT NULL,
  size int NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  description text NOT NULL DEFAULT '',
  program text NOT NULL DEFAULT '',
  level text NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner','intermediate','advanced')),
  duration text NOT NULL DEFAULT '',
  price_pi numeric(18,7) NOT NULL DEFAULT 0 CHECK (price_pi >= 0),
  location text NOT NULL DEFAULT '',
  trainer_id uuid REFERENCES users(id) ON DELETE SET NULL,
  trainer_name text NOT NULL DEFAULT '',
  seats int NOT NULL DEFAULT 10 CHECK (seats >= 0),
  conditions text NOT NULL DEFAULT '',
  images jsonb NOT NULL DEFAULT '[]',
  video_url text,
  materials jsonb NOT NULL DEFAULT '[]',
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  description text NOT NULL DEFAULT '',
  characteristics text NOT NULL DEFAULT '',
  price_pi numeric(18,7) NOT NULL CHECK (price_pi > 0),
  availability text NOT NULL DEFAULT 'in_stock' CHECK (availability IN ('in_stock','made_to_order')),
  stock_qty int NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  lead_time_days int,
  images jsonb NOT NULL DEFAULT '[]',
  seller_name text NOT NULL DEFAULT '',
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  images jsonb NOT NULL DEFAULT '[]',
  published boolean NOT NULL DEFAULT false,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE favorites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_id uuid REFERENCES services(id) ON DELETE SET NULL,
  service_title text NOT NULL,
  description text NOT NULL,
  quantity int NOT NULL DEFAULT 1 CHECK (quantity > 0),
  dimensions text NOT NULL DEFAULT '',
  colors text NOT NULL DEFAULT '',
  material text NOT NULL DEFAULT '',
  deadline text NOT NULL DEFAULT '',
  budget_pi numeric(18,7),
  images jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'new' CHECK (status IN
    ('new','under_review','quote_sent','quote_accepted','quote_refused','order_confirmed','in_production','completed','delivered','cancelled')),
  price_pi numeric(18,7),
  lead_time_days int,
  conditions text NOT NULL DEFAULT '',
  deposit_percent int NOT NULL DEFAULT 100 CHECK (deposit_percent BETWEEN 1 AND 100),
  revision_requested boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number serial,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('products','quote')),
  quote_id uuid UNIQUE REFERENCES quotes(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending_payment' CHECK (status IN
    ('pending_payment','confirmed','in_production','ready','completed','cancelled')),
  total_pi numeric(18,7) NOT NULL CHECK (total_pi > 0),
  deposit_pi numeric(18,7) NOT NULL CHECK (deposit_pi > 0),
  paid_pi numeric(18,7) NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  stock_reserved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (deposit_pi <= total_pi)
);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  name text NOT NULL,
  unit_price_pi numeric(18,7) NOT NULL,
  qty int NOT NULL CHECK (qty > 0),
  availability text NOT NULL
);

CREATE TABLE enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN
    ('pending_payment','pending','confirmed','rejected','cancelled')),
  amount_pi numeric(18,7) NOT NULL DEFAULT 0,
  message text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- une seule inscription active par utilisateur et formation
CREATE UNIQUE INDEX enrollments_one_active ON enrollments (user_id, course_id)
  WHERE status IN ('pending_payment','pending','confirmed');

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('order','enrollment')),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  enrollment_id uuid REFERENCES enrollments(id) ON DELETE SET NULL,
  amount_pi numeric(18,7) NOT NULL CHECK (amount_pi > 0),
  memo text NOT NULL DEFAULT '',
  pi_payment_id text UNIQUE,
  txid text UNIQUE,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','approved','completed','cancelled','failed')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  completed_at timestamptz,
  CHECK ((kind = 'order' AND order_id IS NOT NULL) OR (kind = 'enrollment' AND enrollment_id IS NOT NULL) OR (order_id IS NULL AND enrollment_id IS NULL))
);
-- un seul paiement ouvert à la fois par commande / inscription
CREATE UNIQUE INDEX payments_one_open_order ON payments (order_id) WHERE status IN ('created','approved');
CREATE UNIQUE INDEX payments_one_open_enrollment ON payments (enrollment_id) WHERE status IN ('created','approved');

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid REFERENCES quotes(id) ON DELETE CASCADE,
  order_id uuid REFERENCES orders(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((quote_id IS NOT NULL) <> (order_id IS NOT NULL))
);
CREATE INDEX messages_quote ON messages (quote_id, created_at);
CREATE INDEX messages_order ON messages (order_id, created_at);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user ON notifications (user_id, read, created_at DESC);

CREATE TABLE testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author text NOT NULL,
  text text NOT NULL,
  rating int NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  user_id uuid,
  action text NOT NULL,
  entity text,
  entity_id text,
  meta jsonb,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Supabase : RLS activée sans politique, seul le serveur (clé service / connexion directe) accède aux données
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
