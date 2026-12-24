CREATE TABLE public.user_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  person text NOT NULL,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_memories_owner_person_idx ON public.user_memories (user_id, person, created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.user_memories TO authenticated;
GRANT ALL ON public.user_memories TO service_role;
ALTER TABLE public.user_memories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users read their own user memories" ON public.user_memories
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) AND (select public.is_authorized()));
CREATE POLICY "Authorized users save their own user memories" ON public.user_memories
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND (select public.is_authorized()));
CREATE POLICY "Authorized users delete their own user memories" ON public.user_memories
  FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()) AND (select public.is_authorized()));