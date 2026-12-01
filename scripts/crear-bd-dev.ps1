# Crea el rol scc_app y las bases scc_dev y scc_test en el PostgreSQL local,
# y genera backend\.env con una contraseña aleatoria para scc_app.
# psql pedirá la contraseña del superusuario (postgres); este script no la guarda.
param(
    [string]$Psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe",
    [string]$Servidor = "localhost",
    [int]$Puerto = 5432,
    [string]$Superusuario = "postgres"
)
$ErrorActionPreference = "Stop"

$raiz = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $raiz "backend\.env"
if (Test-Path $envFile) {
    Write-Host "Ya existe backend\.env. Borralo si quieres generar una clave nueva." -ForegroundColor Yellow
    exit 1
}

$bytes = New-Object byte[] 24
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$clave = ([Convert]::ToBase64String($bytes)) -replace '[+/=]', ''

$sql = @"
DO `$`$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scc_app') THEN
    CREATE ROLE scc_app LOGIN PASSWORD '$clave';
  ELSE
    ALTER ROLE scc_app LOGIN PASSWORD '$clave';
  END IF;
END
`$`$;
SELECT 'CREATE DATABASE scc_dev OWNER scc_app ENCODING ''UTF8'''
  WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'scc_dev')\gexec
SELECT 'CREATE DATABASE scc_test OWNER scc_app ENCODING ''UTF8'''
  WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'scc_test')\gexec
"@

$utf8 = New-Object System.Text.UTF8Encoding($false)
$tmp = Join-Path $env:TEMP ("scc-bd-" + [guid]::NewGuid() + ".sql")
[IO.File]::WriteAllText($tmp, $sql, $utf8)
try {
    & $Psql -h $Servidor -p $Puerto -U $Superusuario -d postgres -v ON_ERROR_STOP=1 -f $tmp
    if ($LASTEXITCODE -ne 0) { throw "psql termino con error." }
} finally {
    Remove-Item $tmp -Force
}

$contenido = @"
SCC_DATABASE_URL=postgresql+psycopg://scc_app:$clave@${Servidor}:$Puerto/scc_dev
SCC_DATABASE_URL_TEST=postgresql+psycopg://scc_app:$clave@${Servidor}:$Puerto/scc_test
"@
[IO.File]::WriteAllText($envFile, $contenido, $utf8)
Write-Host "Listo: rol scc_app, bases scc_dev y scc_test, y backend\.env generado." -ForegroundColor Green
