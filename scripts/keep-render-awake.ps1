# Piccolo "keep-alive" per Render free tier.
# Pinga l'endpoint /api/health del tuo servizio. Se chiamato ogni 5-10 minuti
# tramite Task Scheduler di Windows, impedisce a Render di mandare in sleep l'app.

param(
    [string]$Url = "https://jdm-concessionario.onrender.com/api/health"
)

$log = Join-Path $PSScriptRoot "keep-alive.log"

try {
    $res = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 60
    $line = "{0}  OK  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $res.StatusCode
} catch {
    $line = "{0}  ERR {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $_.Exception.Message
}

Add-Content -Path $log -Value $line
