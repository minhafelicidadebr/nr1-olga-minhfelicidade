#!/usr/bin/env bash
# Validação local rápida da suíte pgTAP (auxiliar; não substitui `supabase test db`).
# Uso: bash supabase/tests/run-local.sh
set -u
DB=supabase_db_taoxjkinvloceuoqewci
cd "$(dirname "$0")/../.." || exit 1

total_plan=0
total_ran=0
total_notok=0

for f in supabase/tests/database/*.sql; do
  out=$(docker exec -i "$DB" psql -U postgres -d postgres -q -t -A < "$f" 2>&1)
  plan=$(printf '%s\n' "$out" | grep -oE '^1\.\.[0-9]+' | head -1 | sed 's/^1\.\.//')
  plan=${plan:-0}
  ran=$(printf '%s\n' "$out" | grep -cE '^(ok|not ok) ')
  notok=$(printf '%s\n' "$out" | grep -cE '^not ok')
  err=$(printf '%s\n' "$out" | grep -cE '^ERROR')

  flag=""
  [ "$plan" != "$ran" ] && flag=" <== PLAN MISMATCH"

  printf '%-40s plan=%-4s ran=%-4s not_ok=%-4s err=%s%s\n' \
    "$(basename "$f")" "$plan" "$ran" "$notok" "$err" "$flag"

  if [ "$notok" != "0" ]; then
    printf '%s\n' "$out" | grep -E '^not ok' | head -8 | sed 's/^/    /'
  fi
  if [ "$err" != "0" ]; then
    printf '%s\n' "$out" | grep -E '^ERROR' | head -4 | sed 's/^/    /'
  fi

  total_plan=$((total_plan + plan))
  total_ran=$((total_ran + ran))
  total_notok=$((total_notok + notok))
done

echo "---"
echo "files=$(ls -1 supabase/tests/database/*.sql | wc -l) plan=$total_plan ran=$total_ran not_ok=$total_notok"

# Gate: qualquer asserção falha, ou plan divergente de ran, reprova.
if [ "$total_notok" != "0" ] || [ "$total_plan" != "$total_ran" ]; then
  echo "RESULT=FAIL"
  exit 1
fi
echo "RESULT=PASS"
