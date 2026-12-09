-- Lets a signed-in user delete their own account from the settings page.
-- security definer because only the auth admin role can delete from auth.users;
-- the function deletes exactly one row, the caller's, and nothing else.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  -- With two-factor on, a session that hasn't passed it can't delete the account.
  if exists (
    select 1 from auth.mfa_factors
    where user_id = auth.uid() and status = 'verified'
  ) and coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'two-factor verification required' using errcode = '28000';
  end if;

  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
