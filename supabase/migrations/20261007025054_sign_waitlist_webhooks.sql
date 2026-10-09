-- Supabase manages pg_net table permissions; the prior GRANT/REVOKE is not
-- effective for postgres on this hosted version. Sign each body with a short
-- validity window instead of putting a reusable secret in network headers.
create or replace function waitlist_private.process_notifications()
returns void language plpgsql security invoker set search_path = '' as $$
declare
  item record;
  response_body jsonb;
  webhook_secret text;
  http_request_id bigint;
  signed_at text;
begin
  -- Also protects against a manual invocation overlapping cron.
  if not pg_try_advisory_xact_lock(873902156) then return; end if;

  -- Record responses before pg_net's six-hour retention window expires.
  for item in
    select q.*, r.status_code, r.content, r.error_msg
    from waitlist_private.notification_outbox q
    left join net._http_response r on r.id = q.request_id
    where q.status = 'sending'
      and (r.id is not null or q.last_attempt_at < now() - interval '2 minutes')
    for update of q
  loop
    response_body := null;
    if item.status_code = 200 then
      begin
        response_body := item.content::jsonb;
      exception when others then
        response_body := null;
      end;
    end if;

    if response_body->>'ok' = 'true'
       and response_body->>'id' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      update waitlist_private.notification_outbox
      set status = 'sent', sent_at = now(), provider_id = (response_body->>'id')::uuid,
          last_error = null
      where waitlist_id = item.waitlist_id;
    else
      update waitlist_private.notification_outbox
      set status = case
            when item.attempts >= 10 or item.first_attempt_at < now() - interval '23 hours'
              or (item.status_code between 400 and 499 and item.status_code not in (408, 409, 429))
            then 'failed' else 'pending' end,
          last_error = case when item.status_code is null then 'Request timed out or response unavailable'
                            else 'HTTP ' || item.status_code::text end,
          next_attempt_at = now() + make_interval(mins => least(60, power(2, item.attempts - 1)::int))
      where waitlist_id = item.waitlist_id;
    end if;
  end loop;

  -- Do not resend ambiguous requests after Resend's 24-hour deduplication TTL.
  update waitlist_private.notification_outbox
  set status = 'failed', last_error = 'Retry window expired; inspect Resend before retrying'
  where status = 'pending' and first_attempt_at < now() - interval '23 hours';

  select decrypted_secret into webhook_secret from vault.decrypted_secrets
  where name = 'waitlist_webhook_secret';
  if webhook_secret is null then return; end if;

  -- One email per minute keeps this low-volume form below provider rate limits.
  for item in
    select * from waitlist_private.notification_outbox
    where status = 'pending' and next_attempt_at <= now()
    order by next_attempt_at, created_at limit 1 for update skip locked
  loop
    signed_at := floor(extract(epoch from clock_timestamp()))::bigint::text;
    http_request_id := net.http_post(
      url := 'https://www.borsaauto.com/api/waitlist-notification',
      body := item.payload,
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'x-waitlist-timestamp', signed_at,
                                    'x-waitlist-signature', encode(extensions.hmac(
                                      signed_at || '.' || item.payload::text, webhook_secret, 'sha256'), 'hex')),
      timeout_milliseconds := 20000
    );
    update waitlist_private.notification_outbox
    set status = 'sending', attempts = attempts + 1, request_id = http_request_id,
        first_attempt_at = coalesce(first_attempt_at, now()), last_attempt_at = now()
    where waitlist_id = item.waitlist_id;
  end loop;
end;
$$;
revoke all on function waitlist_private.process_notifications() from public, anon, authenticated;
