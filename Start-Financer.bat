@echo off
setlocal
title Financer Launcher
set "FINANCER_LAUNCHER=%~f0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "$raw = Get-Content -LiteralPath $env:FINANCER_LAUNCHER -Raw; if ($raw -match '(?ms)^.*?^#__FINANCER_PS_START__\r?\n') { & ([scriptblock]::Create($raw.Substring($Matches[0].Length))) } else { Write-Host 'Financer launcher script is damaged: PowerShell section not found.' -ForegroundColor Red; try { [void](Read-Host 'Press Enter to close') } catch { }; exit 2 }"
exit /b %ERRORLEVEL%
#__FINANCER_PS_START__
# Financer one-click launcher (embedded Windows PowerShell).
# Starts Docker Desktop, PostgreSQL, the backend and the frontend only when needed.
# It never reads or prints credentials, changes database data, edits project
# configuration, or stops unrelated processes.

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

$script:LauncherPath = $env:FINANCER_LAUNCHER
$script:Root = $null
if (-not [string]::IsNullOrWhiteSpace($script:LauncherPath)) {
    $script:Root = Split-Path -Parent $script:LauncherPath
}
$script:BackendDir = $null
if ($script:Root) {
    $script:BackendDir = Join-Path $script:Root 'backend'
}
$script:BackendHealthUrl = 'http://127.0.0.1:3001/api/v1/health'
$script:FrontendUrl = 'http://127.0.0.1:5173/'
$script:DockerCmd = $null

function Write-Banner {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor DarkCyan
    Write-Host "  Financer Launcher" -ForegroundColor Cyan
    Write-Host "  Local finance workspace startup" -ForegroundColor DarkGray
    Write-Host "============================================================" -ForegroundColor DarkCyan
}

function Write-Step {
    param([int]$Number, [string]$Text)
    Write-Host ""
    Write-Host ("[{0}/9] {1}" -f $Number, $Text) -ForegroundColor Cyan
}

function Write-Detail {
    param([string]$Text, [string]$Color = 'Gray')
    Write-Host ("       {0}" -f $Text) -ForegroundColor $Color
}

function Stop-WithError {
    param([string]$Message, [string]$Hint = '')
    Write-Host ""
    Write-Host ("ERROR: " + $Message) -ForegroundColor Red
    if (-not [string]::IsNullOrWhiteSpace($Hint)) {
        Write-Host ("What to do: " + $Hint) -ForegroundColor Yellow
    }
    Write-Host ""
    Write-Host "No processes were stopped and no database data was changed." -ForegroundColor DarkGray
    Write-Host "Press Enter to close this window..." -ForegroundColor DarkGray
    try { [void](Read-Host) } catch { }
    exit 1
}

function Invoke-LocalGet {
    param([string]$Uri, [int]$TimeoutSec = 2)
    $response = $null
    try {
        $response = Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec $TimeoutSec -ErrorAction Stop
        return [pscustomobject]@{
            Ok = $true
            StatusCode = [int]$response.StatusCode
            Content = [string]$response.Content
            ErrorMessage = ''
        }
    } catch {
        $errorMessage = $_.Exception.Message
        $statusCode = 0
        $content = ''
        try {
            if ($_.Exception.Response -ne $null) {
                $statusCode = [int]$_.Exception.Response.StatusCode
                $stream = $_.Exception.Response.GetResponseStream()
                if ($stream -ne $null) {
                    $reader = New-Object System.IO.StreamReader($stream)
                    $content = $reader.ReadToEnd()
                    $reader.Dispose()
                }
            }
        } catch { }
        return [pscustomobject]@{
            Ok = $false
            StatusCode = $statusCode
            Content = $content
            ErrorMessage = $errorMessage
        }
    } finally {
        if ($response -ne $null) {
            try { $response.Close() } catch { }
        }
    }
}

function Test-BackendHealth {
    $response = Invoke-LocalGet -Uri $script:BackendHealthUrl -TimeoutSec 2
    if (-not $response.Ok -or $response.StatusCode -ne 200) { return $false }
    try {
        $payload = $response.Content | ConvertFrom-Json
        if ($payload.success -ne $true -or $payload.data -eq $null) { return $false }
        return ($payload.data.status -eq 'ok' -and $payload.data.service -eq 'financer-backend')
    } catch {
        return $false
    }
}

function Test-Frontend {
    $response = Invoke-LocalGet -Uri $script:FrontendUrl -TimeoutSec 2
    if (-not $response.Ok -or $response.StatusCode -lt 200 -or $response.StatusCode -ge 400) { return $false }
    return ($response.Content -match '(?is)<title>\s*Financer')
}

function Get-PortOwner {
    param([int]$Port)
    $ownerPid = 0
    try {
        $listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop | Select-Object -First 1
        if ($listener -ne $null) { $ownerPid = [int]$listener.OwningProcess }
    } catch {
        $ownerPid = 0
    }
    if ($ownerPid -eq 0) {
        try {
            $netstatLines = & netstat.exe -ano -p tcp 2>$null
            foreach ($line in $netstatLines) {
                if ([string]$line -match ("^\s*TCP\s+\S+:{0}\s+\S+\s+LISTENING\s+(\d+)\s*$" -f $Port)) {
                    $ownerPid = [int]$Matches[1]
                    break
                }
            }
        } catch {
            $ownerPid = 0
        }
    }
    if ($ownerPid -eq 0) { return $null }
    $process = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue
    $processName = 'unknown'
    if ($process -ne $null) { $processName = $process.ProcessName }
    return [pscustomobject]@{ ProcessId = $ownerPid; ProcessName = $processName }
}

function Stop-PortConflict {
    param([int]$Port, [string]$ServiceName)
    $owner = Get-PortOwner -Port $Port
    if ($owner -ne $null) {
        Stop-WithError -Message ("Port {0} is already in use by {1} (PID {2}), which is not a healthy Financer {3}." -f $Port, $owner.ProcessName, $owner.ProcessId, $ServiceName) -Hint ("Close that program or free port {0}, then run Start-Financer.bat again. This launcher never stops other processes." -f $Port)
    }
    Stop-WithError -Message ("Port {0} is already in use, but it did not respond as a healthy Financer {1}." -f $Port, $ServiceName) -Hint ("Free port {0}, then run Start-Financer.bat again. This launcher never stops other processes." -f $Port)
}

function Test-DockerEngine {
    $output = & $script:DockerCmd info --format '{{.ServerVersion}}' 2>$null
    if ($LASTEXITCODE -ne 0) { return $false }
    $versionText = (($output | Out-String).Trim())
    return (-not [string]::IsNullOrWhiteSpace($versionText))
}

function Find-DockerDesktop {
    $running = Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue | Where-Object {
        $_.Path -and ($_.Path -notmatch '\\frontend\\') -and (Test-Path -LiteralPath $_.Path)
    } | Select-Object -First 1
    if ($running -ne $null) { return $running.Path }

    $candidates = @()
    if ($env:ProgramFiles) { $candidates += (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe') }
    if (${env:ProgramFiles(x86)}) { $candidates += (Join-Path ${env:ProgramFiles(x86)} 'Docker\Docker\Docker Desktop.exe') }
    if ($env:LOCALAPPDATA) {
        $candidates += (Join-Path $env:LOCALAPPDATA 'Docker\Docker Desktop.exe')
        $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe')
        $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\Docker\Docker\Docker Desktop.exe')
    }
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
    }

    $registryKeys = @(
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Docker Desktop.exe',
        'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Docker Desktop.exe'
    )
    foreach ($key in $registryKeys) {
        try {
            $item = Get-Item -LiteralPath $key -ErrorAction Stop
            $value = $item.GetValue('')
            if ($value -and (Test-Path -LiteralPath $value)) { return $value }
        } catch { }
    }
    return $null
}

function Ensure-DockerEngine {
    Write-Step 1 "Checking Docker Engine..."
    if (Test-DockerEngine) {
        Write-Detail "Docker Engine is already running." 'Green'
        Write-Step 2 "Waiting for Docker Engine to be ready..."
        Write-Detail "Docker Engine is ready. No wait needed." 'Green'
        return
    }

    $desktopRunning = @(Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue).Count -gt 0
    if (-not $desktopRunning) {
        $dockerDesktop = Find-DockerDesktop
        if (-not $dockerDesktop) {
            Stop-WithError -Message "Docker Desktop was not found on this PC." -Hint "Install Docker Desktop, start it once, and run Start-Financer.bat again."
        }
        Write-Detail "Docker Engine is not running. Starting Docker Desktop..." 'Yellow'
        try {
            Start-Process -FilePath $dockerDesktop -WorkingDirectory (Split-Path -Parent $dockerDesktop) | Out-Null
        } catch {
            Stop-WithError -Message ("Docker Desktop could not be started: " + $_.Exception.Message) -Hint "Open Docker Desktop manually, resolve any prompts, and run Start-Financer.bat again."
        }
    } else {
        Write-Detail "Docker Desktop is open, but Docker Engine is not ready yet. Waiting for it..." 'Yellow'
    }

    Write-Step 2 "Waiting for Docker Engine to be ready..."
    $timeoutSec = 180
    $startedAt = Get-Date
    $nextNotice = 15
    while ($true) {
        if (Test-DockerEngine) {
            Write-Detail "Docker Engine is ready." 'Green'
            return
        }
        $elapsed = [int]((Get-Date) - $startedAt).TotalSeconds
        if ($elapsed -ge $timeoutSec) {
            Stop-WithError -Message ("Docker Engine did not become ready within {0} seconds." -f $timeoutSec) -Hint "Open Docker Desktop and resolve any prompts or errors, then run Start-Financer.bat again."
        }
        if ($elapsed -ge $nextNotice) {
            Write-Detail ("Still waiting for Docker Engine... ({0}s)" -f $elapsed) 'DarkGray'
            $nextNotice += 15
        }
        Start-Sleep -Seconds 2
    }
}

function Start-VisibleTerminal {
    param([string]$Title, [string]$WorkingDirectory, [string]$Command)
    $cmdExe = $env:ComSpec
    if (-not $cmdExe -or -not (Test-Path -LiteralPath $cmdExe)) { $cmdExe = 'cmd.exe' }
    $titleAndCommand = 'title {0} && {1} & title {0}' -f $Title, $Command
    $conhostExe = Join-Path $env:SystemRoot 'System32\conhost.exe'
    if (Test-Path -LiteralPath $conhostExe) {
        # Launching conhost explicitly guarantees a separate visible window
        # even when Windows Terminal is set as the default terminal.
        Start-Process -FilePath $conhostExe -WorkingDirectory $WorkingDirectory -ArgumentList $cmdExe, '/k', $titleAndCommand | Out-Null
    } else {
        Start-Process -FilePath $cmdExe -WorkingDirectory $WorkingDirectory -ArgumentList '/k', $titleAndCommand | Out-Null
    }
}

function Invoke-ComposeUp {
    Write-Step 3 "Starting the database container (docker compose up -d)..."
    $null = & $script:DockerCmd compose up -d 2>&1
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
        Stop-WithError -Message ("'docker compose up -d' failed with exit code {0}." -f $exitCode) -Hint "Check that Docker Desktop is running and that the project root .env defines POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB. Run 'docker compose up -d' manually from the project root to see the full error."
    }
    Write-Detail "Docker Compose is up to date. An existing database container is reused." 'Green'
}

function Wait-ForPostgresHealthy {
    Write-Step 4 "Waiting for PostgreSQL to become healthy..."
    $timeoutSec = 120
    $startedAt = Get-Date
    $nextNotice = 15
    $lastState = 'container not found yet'
    while ($true) {
        $cidRaw = & $script:DockerCmd compose ps -a -q postgres 2>$null
        $psCode = $LASTEXITCODE
        $cid = ''
        if ($psCode -eq 0) {
            $cid = (($cidRaw | Select-Object -First 1) | Out-String).Trim()
        }
        if ($cid) {
            $infoRaw = & $script:DockerCmd inspect --format '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' $cid 2>$null
            $inspectCode = $LASTEXITCODE
            if ($inspectCode -eq 0) {
                $info = (($infoRaw | Select-Object -First 1) | Out-String).Trim()
                $parts = @($info -split '\|', 2)
                $state = $parts[0]
                $health = 'none'
                if ($parts.Count -gt 1) { $health = $parts[1] }
                $lastState = "{0} / health: {1}" -f $state, $health
                if ($state -eq 'running' -and $health -eq 'healthy') {
                    Write-Detail "PostgreSQL is healthy." 'Green'
                    return
                }
                if ($state -eq 'exited' -or $state -eq 'dead' -or $health -eq 'unhealthy') {
                    Stop-WithError -Message ("The PostgreSQL container stopped or became unhealthy ({0})." -f $lastState) -Hint "From the project root, run 'docker compose logs postgres' to see the database error. The launcher did not reset, migrate, restore or delete any data."
                }
            }
        }
        $elapsed = [int]((Get-Date) - $startedAt).TotalSeconds
        if ($elapsed -ge $timeoutSec) {
            Stop-WithError -Message ("PostgreSQL did not become healthy within {0} seconds (last state: {1})." -f $timeoutSec, $lastState) -Hint "From the project root, run 'docker compose ps' and 'docker compose logs postgres' to investigate, then try again."
        }
        if ($elapsed -ge $nextNotice) {
            Write-Detail ("Still waiting for PostgreSQL... ({0}s, {1})" -f $elapsed, $lastState) 'DarkGray'
            $nextNotice += 15
        }
        Start-Sleep -Seconds 2
    }
}

function Start-BackendIfNeeded {
    Write-Step 5 "Checking the backend (npm run dev in backend)..."
    if (Test-BackendHealth) {
        Write-Detail "Backend is already running at http://127.0.0.1:3001. Reusing it." 'Green'
        return
    }

    $owner = Get-PortOwner -Port 3001
    if ($owner -ne $null) {
        Stop-PortConflict -Port 3001 -ServiceName 'backend'
    }

    $tsxPath = Join-Path $script:BackendDir 'node_modules\.bin\tsx.cmd'
    if (-not (Test-Path -LiteralPath $tsxPath)) {
        Stop-WithError -Message "Backend dependencies are not installed." -Hint "Open a terminal in the backend folder, run 'npm install', then run Start-Financer.bat again."
    }
    $envPath = Join-Path $script:BackendDir '.env'
    if (-not (Test-Path -LiteralPath $envPath) -and [string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
        Stop-WithError -Message "The backend configuration file 'backend\.env' was not found." -Hint "Copy 'backend\.env.example' to 'backend\.env', fill in your local values, and run Start-Financer.bat again. Do not share that file."
    }

    Write-Detail "Backend is not running. Opening a separate visible terminal for it..." 'Yellow'
    try {
        Start-VisibleTerminal -Title 'Financer Backend' -WorkingDirectory $script:BackendDir -Command 'npm run dev'
    } catch {
        Stop-WithError -Message ("The backend terminal could not be started: " + $_.Exception.Message) -Hint "Open a terminal in the backend folder and run 'npm run dev' manually to see the error."
    }
}

function Wait-ForBackendHealthy {
    Write-Step 6 "Waiting for the backend health check..."
    $timeoutSec = 120
    $startedAt = Get-Date
    $nextNotice = 10
    while ($true) {
        if (Test-BackendHealth) {
            Write-Detail ("Backend health check passed: {0}" -f $script:BackendHealthUrl) 'Green'
            return
        }
        $elapsed = [int]((Get-Date) - $startedAt).TotalSeconds
        if ($elapsed -ge $timeoutSec) {
            Stop-WithError -Message ("The backend did not become healthy within {0} seconds." -f $timeoutSec) -Hint "Check the backend terminal window opened by this launcher for errors (for example, invalid backend\.env settings or a database connection problem). Fix the issue, then run Start-Financer.bat again."
        }
        if ($elapsed -ge $nextNotice) {
            Write-Detail ("Still waiting for the backend health check... ({0}s)" -f $elapsed) 'DarkGray'
            $nextNotice += 10
        }
        Start-Sleep -Seconds 1
    }
}

function Start-FrontendIfNeeded {
    Write-Step 7 "Checking the frontend (npm run dev in the project root)..."
    if (Test-Frontend) {
        Write-Detail "Frontend is already running at http://127.0.0.1:5173. Reusing it." 'Green'
        return
    }

    $owner = Get-PortOwner -Port 5173
    if ($owner -ne $null) {
        Stop-PortConflict -Port 5173 -ServiceName 'frontend'
    }

    $vitePath = Join-Path $script:Root 'node_modules\.bin\vite.cmd'
    if (-not (Test-Path -LiteralPath $vitePath)) {
        Stop-WithError -Message "Frontend dependencies are not installed." -Hint "Open a terminal in the project root, run 'npm install', then run Start-Financer.bat again."
    }

    Write-Detail "Frontend is not running. Opening a separate visible terminal for it..." 'Yellow'
    try {
        Start-VisibleTerminal -Title 'Financer Frontend' -WorkingDirectory $script:Root -Command 'npm run dev'
    } catch {
        Stop-WithError -Message ("The frontend terminal could not be started: " + $_.Exception.Message) -Hint "Open a terminal in the project root and run 'npm run dev' manually to see the error."
    }
}

function Wait-ForFrontend {
    Write-Step 8 "Waiting for the frontend to respond..."
    $timeoutSec = 60
    $startedAt = Get-Date
    $nextNotice = 10
    while ($true) {
        if (Test-Frontend) {
            Write-Detail "Frontend is ready: http://127.0.0.1:5173" 'Green'
            return
        }
        $elapsed = [int]((Get-Date) - $startedAt).TotalSeconds
        if ($elapsed -ge $timeoutSec) {
            Stop-WithError -Message ("The frontend did not respond at http://127.0.0.1:5173 within {0} seconds." -f $timeoutSec) -Hint "Check the frontend terminal window opened by this launcher for errors, fix the issue, then run Start-Financer.bat again."
        }
        if ($elapsed -ge $nextNotice) {
            Write-Detail ("Still waiting for the frontend... ({0}s)" -f $elapsed) 'DarkGray'
            $nextNotice += 10
        }
        Start-Sleep -Seconds 1
    }
}

function Open-Financer {
    Write-Step 9 "Opening Financer in your default browser..."
    try {
        Start-Process -FilePath $script:FrontendUrl | Out-Null
        Write-Detail "Browser launch requested." 'Green'
    } catch {
        Write-Detail ("Could not open the browser automatically: " + $_.Exception.Message) 'Yellow'
        Write-Detail "Open this address manually: http://127.0.0.1:5173" 'Yellow'
    }
}

function Show-Summary {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host "  Financer is running" -ForegroundColor Green
    Write-Host "  App:     http://127.0.0.1:5173" -ForegroundColor White
    Write-Host "  Backend: http://127.0.0.1:3001/api/v1/health" -ForegroundColor White
    Write-Host ""
    Write-Host "  Backend and frontend stay open in their own terminals." -ForegroundColor DarkGray
    Write-Host "  Closing this launcher window does not stop them." -ForegroundColor DarkGray
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host ""
}

function Invoke-Main {
    Write-Banner
    if (-not $script:LauncherPath -or -not (Test-Path -LiteralPath $script:LauncherPath)) {
        Stop-WithError -Message "The launcher could not determine its own location." -Hint "Place Start-Financer.bat in the Financer project root and run it from there."
    }

    $requiredFiles = @(
        (Join-Path $script:Root 'package.json'),
        (Join-Path $script:Root 'docker-compose.yml'),
        (Join-Path $script:BackendDir 'package.json')
    )
    foreach ($file in $requiredFiles) {
        if (-not (Test-Path -LiteralPath $file)) {
            Stop-WithError -Message ("Start-Financer.bat must stay in the Financer project root (missing: {0})." -f (Split-Path -Leaf $file)) -Hint "Move Start-Financer.bat back to the project root next to package.json and docker-compose.yml."
        }
    }

    try {
        Set-Location -LiteralPath $script:Root -ErrorAction Stop
    } catch {
        Stop-WithError -Message ("The project folder could not be opened: " + $_.Exception.Message) -Hint "Check that the Financer project folder is accessible, then try again."
    }

    $nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($nodeCmd -eq $null -or $npmCmd -eq $null) {
        Stop-WithError -Message "Node.js and npm were not found on PATH." -Hint "Install Node.js 22.12 or newer, reopen the launcher, and try again."
    }

    $dockerCommand = Get-Command docker.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($dockerCommand -eq $null) {
        $dockerCommand = Get-Command docker -ErrorAction SilentlyContinue | Select-Object -First 1
    }
    if ($dockerCommand -eq $null) {
        Stop-WithError -Message "The Docker CLI ('docker') was not found on PATH." -Hint "Install Docker Desktop and reopen the launcher, or add Docker's bin folder to PATH, then try again."
    }
    $script:DockerCmd = $dockerCommand.Source
    if (-not $script:DockerCmd) { $script:DockerCmd = $dockerCommand.Definition }

    Ensure-DockerEngine
    Invoke-ComposeUp
    Wait-ForPostgresHealthy
    Start-BackendIfNeeded
    Wait-ForBackendHealthy
    Start-FrontendIfNeeded
    Wait-ForFrontend
    Open-Financer
    Show-Summary
    Start-Sleep -Seconds 2
}

trap {
    $failureMessage = $_.Exception.Message
    Stop-WithError -Message ("Unexpected launcher error: " + $failureMessage) -Hint "Review the error above, fix the problem, and run Start-Financer.bat again."
}

Invoke-Main
exit 0
