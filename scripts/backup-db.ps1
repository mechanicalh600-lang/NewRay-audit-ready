# بکاپ PostgreSQL — Task Scheduler روزانه
# Usage: .\scripts\backup-db.ps1
param(
  [string]$PgHost = "127.0.0.1",
  [string]$PostgresUser = "postgres",
  [string]$DbName = "newray",
  [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path $PSScriptRoot -Parent
if (-not $OutDir) { $OutDir = Join-Path $Root "backups" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

if (-not $env:POSTGRES_PASSWORD) {
  $envLocal = Join-Path $Root ".env.local"
  if (Test-Path $envLocal) {
    Get-Content $envLocal | ForEach-Object {
      if ($_ -match '^\s*POSTGRES_PASSWORD\s*=\s*(.+)\s*$') {
        $env:POSTGRES_PASSWORD = $Matches[1].Trim().Trim('"').Trim("'")
      }
    }
  }
}
if (-not $env:POSTGRES_PASSWORD) { throw "POSTGRES_PASSWORD required" }
$env:PGPASSWORD = $env:POSTGRES_PASSWORD

$pgDump = "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe"
if (-not (Test-Path $pgDump)) { $pgDump = "pg_dump" }

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $OutDir "newray-$stamp.sql.gz"

& $pgDump -h $PgHost -U $PostgresUser -d $DbName --no-owner --no-privileges | gzip > $outFile
Write-Host "Backup: $outFile"

# نگه‌داشتن ۱۴ روز آخر
Get-ChildItem $OutDir -Filter "newray-*.sql.gz" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip 14 |
  Remove-Item -Force
