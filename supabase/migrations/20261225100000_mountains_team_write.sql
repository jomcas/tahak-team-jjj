-- Admin Portal: allow authenticated team members to add, edit, and delete rows in
-- public.mountains (same RLS gate as destinations/trails/waypoints/reference_passages).
--
-- Additive only. Anonymous and non-team reads stay unchanged; anon gets no write grant.

grant insert, update, delete on public.mountains to authenticated;

create policy "Team members can add mountains" on public.mountains
  for insert to authenticated with check ((select public.is_team_member()));

create policy "Team members can edit mountains" on public.mountains
  for update to authenticated
  using ((select public.is_team_member()))
  with check ((select public.is_team_member()));

create policy "Team members can delete mountains" on public.mountains
  for delete to authenticated using ((select public.is_team_member()));
