# Runner pgTAP local (Windows/PowerShell).
# Equivalente funcional de supabase/tests/run-local.sh.
# Uso: pwsh -File scripts/run-pgtap.ps1 [-Filter 1*]
param(
  [string]$Filter = "*",
  [string]$Container = "supabase_db_taoxjkinvloceuoqewci"
)

# Native stderr do psql/docker não deve abortar o runner: cada arquivo é
# reportado individualmente e o resultado agregado decide PASS/FAIL.
$ErrorActionPreference = "Continue"

# UTF-8 no stdin/stdout do processo nativo. Sem isto, o PowerShell converte o
# texto para a codepage do console ao escrever no stdin do psql, e qualquer
# literal acentuado dentro de um teste chega corrompido ao banco — uma
# asserção que compara 'Logística' falha por encoding, não por dado errado.
# Descoberto no Track S, ao comparar nomes de organização com acento.
$prevOut = [Console]::OutputEncoding
$prevIn = [Console]::InputEncoding
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)

$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root "supabase\tests\database"

$files = Get-ChildItem -Path $dir -Filter "$Filter.sql" | Sort-Object Name
if ($files.Count -eq 0) {
  Write-Error "nenhum arquivo de teste encontrado para filtro '$Filter'"
  "files=0 plan=0 ran=0 not_ok=0 err=0"
  # Fail-closed: um filtro que não casa nenhum arquivo nunca deve ser lido como
  # sucesso silencioso. Sem isto, um typo no -Filter produz RESULT=PASS com
  # files=0, indistinguível de uma suíte executada e aprovada.
  "RESULT=FAIL"
  exit 1
}

$totalPlan = 0; $totalRan = 0; $totalNotOk = 0; $totalErr = 0

foreach ($f in $files) {
  $out = (Get-Content -Raw -Encoding UTF8 $f.FullName) |
    docker exec -i $Container psql -X -U postgres -d postgres -q -t -A 2>&1
  $text = ($out | Out-String) -split "`r?`n"

  $planLine = $text | Where-Object { $_ -match '^1\.\.(\d+)' } | Select-Object -First 1
  $plan = if ($planLine -match '^1\.\.(\d+)') { [int]$Matches[1] } else { 0 }
  $ran = ($text | Where-Object { $_ -match '^(ok|not ok) ' }).Count
  $notok = ($text | Where-Object { $_ -match '^not ok' }).Count
  $err = ($text | Where-Object { $_ -match '^(ERROR|psql:)' }).Count

  $flag = ""
  if ($plan -ne $ran) { $flag = "  <== PLAN MISMATCH" }
  "{0,-46} plan={1,-4} ran={2,-4} not_ok={3,-4} err={4}{5}" -f $f.Name, $plan, $ran, $notok, $err, $flag

  if ($notok -gt 0) { $text | Where-Object { $_ -match '^not ok' } | Select-Object -First 10 | ForEach-Object { "    $_" } }
  if ($err -gt 0) { $text | Where-Object { $_ -match '^(ERROR|psql:)' } | Select-Object -First 6 | ForEach-Object { "    $_" } }

  $totalPlan += $plan; $totalRan += $ran; $totalNotOk += $notok; $totalErr += $err
}

[Console]::OutputEncoding = $prevOut
[Console]::InputEncoding = $prevIn

"---"
"files=$($files.Count) plan=$totalPlan ran=$totalRan not_ok=$totalNotOk err=$totalErr"
if ($totalNotOk -gt 0 -or $totalErr -gt 0 -or $totalPlan -ne $totalRan) { "RESULT=FAIL"; exit 1 } else { "RESULT=PASS"; exit 0 }
