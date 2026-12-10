-- Suivi des auditions : base de données Supabase
-- À coller une seule fois dans Supabase > SQL Editor > New query, puis « Run ».
-- Chaque personne ne voit et ne modifie que ses propres lignes (Row Level Security).

-- 1. Profil : une ligne par compte
create table if not exists public.profils (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Entrées : projets reçus, candidatures et rôles obtenus
create table if not exists public.entrees (
  user_id    uuid not null references auth.users(id) on delete cascade default auth.uid(),
  id         text not null,
  cat        text not null check (cat in ('recues','envoyees','selections')),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists entrees_user_idx on public.entrees(user_id);

-- 3. Sécurité : chacun ses données
alter table public.profils enable row level security;
alter table public.entrees enable row level security;

drop policy if exists "profil : lire le sien"     on public.profils;
drop policy if exists "profil : créer le sien"    on public.profils;
drop policy if exists "profil : modifier le sien" on public.profils;
drop policy if exists "profil : effacer le sien"  on public.profils;
create policy "profil : lire le sien"     on public.profils for select to authenticated using ((select auth.uid()) = user_id);
create policy "profil : créer le sien"    on public.profils for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "profil : modifier le sien" on public.profils for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "profil : effacer le sien"  on public.profils for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "entrées : lire les siennes"     on public.entrees;
drop policy if exists "entrées : créer les siennes"    on public.entrees;
drop policy if exists "entrées : modifier les siennes" on public.entrees;
drop policy if exists "entrées : effacer les siennes"  on public.entrees;
create policy "entrées : lire les siennes"     on public.entrees for select to authenticated using ((select auth.uid()) = user_id);
create policy "entrées : créer les siennes"    on public.entrees for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "entrées : modifier les siennes" on public.entrees for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "entrées : effacer les siennes"  on public.entrees for delete to authenticated using ((select auth.uid()) = user_id);

-- 4. Permettre à chacun de supprimer son propre compte (et toutes ses données)
create or replace function public.supprimer_mon_compte()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Non connecté';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.supprimer_mon_compte() from public, anon;
grant execute on function public.supprimer_mon_compte() to authenticated;

-- 5. Accès de l'application aux tables (les règles ci-dessus limitent chacun à ses propres lignes)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profils, public.entrees to authenticated;

-- 6. Vérification : la liste doit afficher « entrees » et « profils »
select table_name as "Tables créées" from information_schema.tables
where table_schema = 'public' and table_name in ('profils', 'entrees') order by table_name;
