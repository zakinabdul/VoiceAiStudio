#!/usr/bin/env bash
# No host ports, live credentials, or connections to external services.
set -euo pipefail
cd "$(dirname "$0")/.."
container=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16)
trap 'docker stop "$container" >/dev/null' EXIT
for attempt in {1..30}; do
  if docker exec "$container" pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1; then break; fi
  sleep 1
done
sql() {
  docker exec -i "$container" psql -q -U postgres -v ON_ERROR_STOP=1 "$@"
}
cat supabase/tests/pilot-bootstrap.sql supabase/migrations/*.sql supabase/tests/pilot.sql supabase/tests/call-intake.sql | sql
workers=()
for n in {1..8}; do
  sql -c "set role service_role; select fixture_delivery('race$n','Clinic',
    '{\"provider_call_id\":\"race\",\"category\":\"service_enquiry\",\"follow_up_required\":true}');" </dev/null >/dev/null &
  workers+=("$!")
done
for pid in "${workers[@]}"; do wait "$pid"; done
sql <<'SQL'
do $$
begin
 assert (select count(*)=4 from calls);
 assert (select count(*)=4 from leads);
 assert (select count(*)=4 from follow_up_tasks);
 assert (select max(total_calls)=3 from customers);
 assert (select count(*)=13 from webhook_events where processing_status='processed');
end $$;
SQL
echo 'Passed rollback, replay, isolation, privacy, late updates and eight concurrent writes.'
