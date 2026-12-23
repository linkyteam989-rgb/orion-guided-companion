CREATE TABLE public.task_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  task text NOT NULL,
  outcome text NOT NULL DEFAULT 'done',
  summary text NOT NULL DEFAULT '',
  steps integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX task_memories_user_created_idx ON public.task_memories (user_id, created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.task_memories TO authenticated;
GRANT ALL ON public.task_memories TO service_role;
ALTER TABLE public.task_memories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users read their own memories" ON public.task_memories
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) AND (select public.is_authorized()));
CREATE POLICY "Authorized users save their own memories" ON public.task_memories
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND (select public.is_authorized()));
CREATE POLICY "Authorized users delete their own memories" ON public.task_memories
  FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()) AND (select public.is_authorized()));