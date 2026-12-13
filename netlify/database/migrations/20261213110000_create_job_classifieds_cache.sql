CREATE TABLE IF NOT EXISTS job_classifieds_cache (
  id text PRIMARY KEY,
  source text NOT NULL,
  listings jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
