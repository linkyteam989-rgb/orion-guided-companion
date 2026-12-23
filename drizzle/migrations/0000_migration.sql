create extension if not exists vector with schema extensions;

create table public.allowed_emails (
  email text primary key,
  note text,
  created_at timestamptz not null default now()
);
grant all on public.allowed_emails to service_role;
alter table public.allowed_emails enable row level security;

create or replace function public.is_authorized()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.allowed_emails a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke execute on function public.is_authorized() from public, anon;
grant execute on function public.is_authorized() to authenticated, service_role;

create table public.knowledge_docs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source text not null default 'upload',
  char_count integer not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
grant select, insert, delete on public.knowledge_docs to authenticated;
grant all on public.knowledge_docs to service_role;
alter table public.knowledge_docs enable row level security;
create policy "Authorized users read docs" on public.knowledge_docs for select to authenticated using ((select public.is_authorized()));
create policy "Authorized users add docs" on public.knowledge_docs for insert to authenticated with check ((select public.is_authorized()));
create policy "Authorized users delete docs" on public.knowledge_docs for delete to authenticated using ((select public.is_authorized()));

create table public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  doc_id uuid not null references public.knowledge_docs(id) on delete cascade,
  position integer not null,
  heading text not null default '',
  content text not null,
  embedding extensions.vector(3072)
);
create index knowledge_chunks_doc_id_idx on public.knowledge_chunks (doc_id, position);
grant select, insert, delete on public.knowledge_chunks to authenticated;
grant all on public.knowledge_chunks to service_role;
alter table public.knowledge_chunks enable row level security;
create policy "Authorized users read chunks" on public.knowledge_chunks for select to authenticated using ((select public.is_authorized()));
create policy "Authorized users add chunks" on public.knowledge_chunks for insert to authenticated with check ((select public.is_authorized()));
create policy "Authorized users delete chunks" on public.knowledge_chunks for delete to authenticated using ((select public.is_authorized()));

create or replace function public.match_knowledge(query_embedding extensions.vector(3072), match_count integer default 6)
returns table (id uuid, doc_id uuid, heading text, content text, similarity double precision)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select c.id, c.doc_id, c.heading, c.content, 1 - (c.embedding <=> query_embedding) as similarity
  from public.knowledge_chunks c
  where c.embedding is not null
  order by c.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 12);
$$;
revoke execute on function public.match_knowledge(extensions.vector, integer) from public, anon;
grant execute on function public.match_knowledge(extensions.vector, integer) to authenticated, service_role;

insert into public.allowed_emails (email, note) values ('linkyteam989@gmail.com', 'Linky, creador de Orión');