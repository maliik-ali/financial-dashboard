-- Matches the harden_functions change already applied on project nyfzjpqrghpukeohsqwi.
-- Safe to re-run: ALTER FUNCTION sets the same search_path again, and REVOKE is a no-op
-- when the privilege is already gone.
--
-- set_updated_at had a mutable search_path. handle_new_user is SECURITY DEFINER and
-- must not be callable by anon or authenticated; the auth.users trigger still runs it
-- as the function owner.

alter function public.set_updated_at() set search_path = public;

revoke execute on function public.handle_new_user() from public;
revoke execute on function public.handle_new_user() from anon;
revoke execute on function public.handle_new_user() from authenticated;
