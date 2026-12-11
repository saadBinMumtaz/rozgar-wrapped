CREATE TABLE wrapped_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz DEFAULT now(),
  display_name text,
  role text,
  dream_role text,
  applications int,
  interviews int,
  rejections int,
  offers int,
  hardest_month text,
  peak_month text,
  top_skill text,
  story_text text,
  persona text,
  narrative jsonb,
  is_public boolean DEFAULT true
);
