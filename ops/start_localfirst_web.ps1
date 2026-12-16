# UpexNote Web localhost launcher (no VPS, no secret migration).
# Reuses the existing Local First worker and its Windows Credential Manager.
# The account database is durable in LOCALAPPDATA; binds only to 127.0.0.1.
$ErrorActionPreference = 'Stop'
$root='C:\Dev\upexnote-web\services\api'
$worker='C:\Dev\upexnote\services\worker'
$db=Join-Path $env:LOCALAPPDATA 'UpexNote\Web\local_web.sqlite3'
$python=Join-Path $root '.venv\Scripts\python.exe'
$workerPython=Join-Path $worker '.venv\Scripts\python.exe'
if(!(Test-Path -LiteralPath $db -PathType Leaf)){throw 'Local Web database not found'}
if(!(Test-Path -LiteralPath $python -PathType Leaf)){throw 'Web Python environment not found'}
if(!(Test-Path -LiteralPath $workerPython -PathType Leaf)){throw 'Local First Python environment not found'}
$listener=Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
if($listener){throw 'Port 8001 already occupied. Verify existing API before starting another.'}
$env:DATABASE_URL='sqlite+pysqlite:///'+$db.Replace('\','/')
# Login sessions expire on process restart; all accounts, documents and notes remain.
$env:SESSION_SECRET='dev-session-'+[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')
$env:APP_ENV='development'
$env:COOKIE_SECURE='false'
$env:UPEXNOTE_LOCALFIRST_BRIDGE='true'
$env:UPEXNOTE_LOCALFIRST_WORKER_ROOT=$worker
$env:UPEXNOTE_LOCALFIRST_PYTHON=$workerPython
$stdout=Join-Path $env:TEMP 'upexnote-localfirst-web-api.stdout.log'
$stderr=Join-Path $env:TEMP 'upexnote-localfirst-web-api.stderr.log'
try {
  $proc=Start-Process -FilePath $python -ArgumentList @('-m','uvicorn','app.main:app',
    '--host','127.0.0.1','--port','8001') -WorkingDirectory $root -PassThru -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr
} finally {
  Remove-Item Env:SESSION_SECRET -ErrorAction SilentlyContinue
  Remove-Item Env:UPEXNOTE_LOCALFIRST_BRIDGE -ErrorAction SilentlyContinue
  Remove-Item Env:UPEXNOTE_LOCALFIRST_WORKER_ROOT -ErrorAction SilentlyContinue
  Remove-Item Env:UPEXNOTE_LOCALFIRST_PYTHON -ErrorAction SilentlyContinue
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
}
$ready=$false
for($i=0;$i -lt 16;$i++){
  Start-Sleep -Milliseconds 350
  try {$response=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8001/api/v1/health' -TimeoutSec 2;if($response.StatusCode -eq 200){$ready=$true;break}}catch{}
}
if(!$ready){throw 'Local Web API did not become healthy; see local diagnostic file'}
'LOCALFIRST_API_PID='+$proc.Id
'LOCALFIRST_API_READY=True'
'LOCAL_BIND=127.0.0.1:8001'
'LOCAL_DATABASE_DURABLE=True'
'WINDOWS_CREDENTIAL_BRIDGE_CONFIGURED=True'
