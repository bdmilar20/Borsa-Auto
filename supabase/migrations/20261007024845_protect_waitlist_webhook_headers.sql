-- pg_net was absent before the preceding waitlist migration, with no other
-- network users or queued requests. Its new tables grant PUBLIC all privileges
-- by default. Restrict only those new tables before storing any webhook secret.
-- Preserve postgres access for the invoker-mode worker and pg_net functions.
grant select, insert, update, delete on net.http_request_queue, net._http_response to postgres;
revoke all on net.http_request_queue, net._http_response from public, anon, authenticated;
