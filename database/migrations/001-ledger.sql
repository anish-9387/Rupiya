CREATE TABLE merchants (
  id uuid PRIMARY KEY, token_hash text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customers (
  merchant uuid NOT NULL REFERENCES merchants ON DELETE CASCADE,
  id uuid NOT NULL, name text NOT NULL, detail text NOT NULL, PRIMARY KEY (merchant,id)
);
CREATE TABLE proposals (
  merchant uuid NOT NULL REFERENCES merchants ON DELETE CASCADE,
  id uuid NOT NULL, transcript text NOT NULL, payload jsonb NOT NULL,
  balance_before bigint, confirmed boolean NOT NULL DEFAULT false, PRIMARY KEY(merchant,id)
);
CREATE TABLE transactions (
  merchant uuid NOT NULL REFERENCES merchants ON DELETE CASCADE, id uuid NOT NULL,
  customer uuid, proposal uuid, position integer NOT NULL DEFAULT 0,
  kind text NOT NULL CHECK(kind IN ('credit','payment','sale','expense')),
  paise bigint NOT NULL CHECK(paise BETWEEN 1 AND 9999999999),
  method text CHECK(method IN ('cash','upi')), currency text NOT NULL DEFAULT 'INR' CHECK(currency='INR'),
  occurred timestamptz NOT NULL DEFAULT now(), reference text, actor text NOT NULL,
  reverses uuid, reason text, PRIMARY KEY(merchant,id),
  UNIQUE(merchant,proposal,position), UNIQUE(merchant,reverses),
  FOREIGN KEY(merchant,customer) REFERENCES customers,
  FOREIGN KEY(merchant,proposal) REFERENCES proposals,
  FOREIGN KEY(merchant,reverses) REFERENCES transactions,
  CHECK ((kind='credit' AND method IS NULL) OR (kind<>'credit' AND method IS NOT NULL)),
  CHECK (kind NOT IN ('credit','payment') OR customer IS NOT NULL),
  CHECK (reverses IS NULL OR length(trim(reason))>0)
);
CREATE INDEX transactions_time ON transactions(merchant,occurred DESC);
CREATE TABLE statement_rows (
  merchant uuid NOT NULL REFERENCES merchants ON DELETE CASCADE, id uuid NOT NULL,
  original jsonb NOT NULL, PRIMARY KEY(merchant,id)
);
CREATE TABLE decisions (
  merchant uuid NOT NULL, id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  row_id uuid NOT NULL, payment uuid, action text NOT NULL CHECK(action IN ('link','reject')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(merchant,row_id) REFERENCES statement_rows ON DELETE CASCADE,
  FOREIGN KEY(merchant,payment) REFERENCES transactions ON DELETE CASCADE
);
CREATE TABLE audit_events (
  merchant uuid NOT NULL REFERENCES merchants ON DELETE CASCADE, id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event text NOT NULL, subject uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
