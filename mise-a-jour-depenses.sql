-- Book It : mise à jour pour le suivi des dépenses
-- À coller une seule fois dans Supabase > SQL Editor > New query, puis « Run ».
-- Sans danger : rien n'est effacé, et vous pouvez l'exécuter de nouveau au besoin.

-- 1. Les dépenses sont enregistrées avec les autres entrées
alter table public.entrees drop constraint if exists entrees_cat_check;
alter table public.entrees add constraint entrees_cat_check check (cat in ('recues','envoyees','selections','depenses'));

-- 2. Reçus : espace de stockage privé « recus », un dossier par compte
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recus', 'recus', false, 15728640, array['image/jpeg','image/png','image/webp','image/heic','image/heif','image/gif','application/pdf'])
on conflict (id) do nothing;

drop policy if exists "reçus : lire les siens"     on storage.objects;
drop policy if exists "reçus : ajouter les siens"  on storage.objects;
drop policy if exists "reçus : modifier les siens" on storage.objects;
drop policy if exists "reçus : effacer les siens"  on storage.objects;
create policy "reçus : lire les siens"     on storage.objects for select to authenticated using (bucket_id = 'recus' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "reçus : ajouter les siens"  on storage.objects for insert to authenticated with check (bucket_id = 'recus' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "reçus : modifier les siens" on storage.objects for update to authenticated using (bucket_id = 'recus' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "reçus : effacer les siens"  on storage.objects for delete to authenticated using (bucket_id = 'recus' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 3. Vérification : la liste doit afficher « recus »
select id as "Espace de stockage" from storage.buckets where id = 'recus';
