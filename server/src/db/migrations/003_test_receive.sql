-- TEST DE RÉCEPTION (Pi Testnet uniquement) : l'application envoie quelques Test-Pi (A2U).
-- Retrait : supprimer ce fichier, src/modules/testReceive.js et les 3 lignes qui le branchent.
CREATE TABLE IF NOT EXISTS test_receive_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  open boolean NOT NULL DEFAULT true,
  max_slots int NOT NULL DEFAULT 5 CHECK (max_slots BETWEEN 1 AND 50)
);
INSERT INTO test_receive_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS test_receive_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pi_uid text NOT NULL,
  amount_pi numeric(20,7) NOT NULL CHECK (amount_pi > 0 AND amount_pi <= 1),
  payment_id text UNIQUE,
  txid text,
  status text NOT NULL DEFAULT 'reserve' CHECK (status IN ('reserve','envoi','envoye','complete','echoue','a_verifier')),
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- un seul envoi par compte tant que le statut n'est pas « echoue »
CREATE UNIQUE INDEX IF NOT EXISTS test_receive_one_per_user ON test_receive_claims (user_id) WHERE status <> 'echoue';
-- un seul envoi en cours sur toute l'application
CREATE UNIQUE INDEX IF NOT EXISTS test_receive_one_in_flight ON test_receive_claims ((true)) WHERE status IN ('reserve','envoi');

CREATE TABLE IF NOT EXISTS test_receive_events (
  id bigserial PRIMARY KEY,
  claim_id uuid REFERENCES test_receive_claims(id) ON DELETE CASCADE,
  step text NOT NULL,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE test_receive_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_receive_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_receive_events ENABLE ROW LEVEL SECURITY;

-- Réserve atomiquement une place. Erreurs : closed, already, full, busy.
CREATE OR REPLACE FUNCTION reserve_test_receive(p_user uuid, p_pi_uid text, p_amount numeric)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE s test_receive_settings; n int; cid uuid;
BEGIN
  SELECT * INTO s FROM test_receive_settings WHERE id = 1 FOR UPDATE;
  IF NOT s.open THEN RAISE EXCEPTION 'closed'; END IF;
  IF EXISTS (SELECT 1 FROM test_receive_claims WHERE user_id = p_user AND status <> 'echoue') THEN RAISE EXCEPTION 'already'; END IF;
  SELECT count(*) INTO n FROM test_receive_claims WHERE status <> 'echoue';
  IF n >= s.max_slots THEN RAISE EXCEPTION 'full'; END IF;
  IF EXISTS (SELECT 1 FROM test_receive_claims WHERE status IN ('reserve','envoi')) THEN RAISE EXCEPTION 'busy'; END IF;
  INSERT INTO test_receive_claims (user_id, pi_uid, amount_pi) VALUES (p_user, p_pi_uid, p_amount) RETURNING id INTO cid;
  INSERT INTO test_receive_events (claim_id, step) VALUES (cid, 'reserve');
  RETURN cid;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'busy';
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON test_receive_settings, test_receive_claims, test_receive_events FROM anon;
    REVOKE EXECUTE ON FUNCTION reserve_test_receive(uuid, text, numeric) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON test_receive_settings, test_receive_claims, test_receive_events FROM authenticated;
    REVOKE EXECUTE ON FUNCTION reserve_test_receive(uuid, text, numeric) FROM authenticated;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION reserve_test_receive(uuid, text, numeric) FROM PUBLIC;
