param([string[]]$Targets=@('fabric:26.1','fabric:26.2','fabric:26.3','fabric:26.4','neoforge:26.1','neoforge:26.2','neoforge:26.3','neoforge:26.4'),[string]$World,[switch]$UiRetest,[switch]$Items264,[switch]$MeasureOpens,[switch]$FeatureRetest)
$ErrorActionPreference='Stop'
$Root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$Workspace=$null
for($Parent=[IO.Directory]::GetParent($Root); $null -ne $Parent; $Parent=$Parent.Parent){
    $Candidate=Join-Path $Parent.FullName 'Oriel-UI-Workspace'
    if(Test-Path -LiteralPath (Join-Path $Candidate 'tools/new-day.sh') -PathType Leaf){$Workspace=$Candidate;break}
    if($Parent.Name -eq 'Oriel-UI-Workspace' -and (Test-Path -LiteralPath (Join-Path $Parent.FullName 'tools/new-day.sh') -PathType Leaf)){$Workspace=$Parent.FullName;break}
}
if(!$Workspace){throw 'Cannot find Oriel-UI-Workspace'}
$Day=Get-Date -Format 'yyyy-MM-dd'
$Out=Join-Path $Workspace ('daily/'+$Day+'/logs/editor-smoke-'+(Get-Date -Format 'HHmmss'))
New-Item -ItemType Directory -Force $Out | Out-Null
if(!$World){$World=(Get-ChildItem ($Workspace+'/daily/*/run/editor-autotest-client/saves/Editor-release-test/level.dat') | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).Directory.FullName}
if(!(Test-Path -LiteralPath (Join-Path $World 'level.dat'))){throw 'Missing isolated baseline test world'}
$env:JAVA_HOME=Join-Path $env:USERPROFILE '.jdks/jdk-25.0.5+8'
$Results=@()
foreach($Target in $Targets){
    if($Target -notmatch '^(fabric|neoforge):26[.][1234]$'){throw ('Invalid target '+$Target)}
    $Name=$Target.Replace(':','-')
    $Evidence=Join-Path $Out $Name
    $Run=Join-Path $Workspace ('daily/'+$Day+'/scratch/editor-smoke/'+[guid]::NewGuid().ToString('N')+'/'+$Name)
    New-Item -ItemType Directory -Force $Evidence,(Join-Path $Run 'saves') | Out-Null
    Copy-Item -LiteralPath $World -Destination (Join-Path $Run 'saves/MatrixSmoke') -Recurse
    if($UiRetest){
        New-Item -ItemType File -Path (Join-Path $Run 'editor-ui-retest'),(Join-Path $Run 'editor-slot-retest') | Out-Null
        $DevAssets=Join-Path $Run 'editor-dev-assets'
        $DevScripts=Join-Path $DevAssets 'ui/js'
        New-Item -ItemType Directory -Force $DevScripts | Out-Null
        $SourceScripts=Join-Path $Root 'common/src/main/resources/assets/cadeditor/ui/js'
        foreach($Probe in @{ 'i18n-catalogs-en_us.js'='smokeCatalog'; 'history.js'='smokeFeature' }.GetEnumerator()){
            $Source=Join-Path $SourceScripts $Probe.Key
            $Destination=Join-Path $DevScripts $Probe.Key
            [IO.File]::WriteAllText($Destination,([IO.File]::ReadAllText($Source)+"`nvar $($Probe.Value) = 'before';`n"))
        }
        . (Join-Path $PSScriptRoot 'preview/dev-sources-config.ps1')
        Set-EditorDevSource -File (Join-Path $Run 'config/oriel/dev-sources.properties') -AssetsDirectory $DevAssets
    }
    if($Items264){New-Item -ItemType File -Path (Join-Path $Run 'editor-items-264') | Out-Null}
    if($FeatureRetest){New-Item -ItemType File -Path (Join-Path $Run 'editor-feature-retest') | Out-Null}
    [IO.File]::WriteAllLines((Join-Path $Run 'options.txt'),@('pauseOnLostFocus:false','fullscreen:false','overrideWidth:1280','overrideHeight:800','guiScale:2','narrator:0','soundCategory_master:0'),[Text.UTF8Encoding]::new($false))
    $Info=[Diagnostics.ProcessStartInfo]::new()
    $Info.FileName=$env:ComSpec
    $MeasureArg=if($MeasureOpens){' -PeditorSmokeMeasureOpens'}else{''}
    $Info.Arguments='/d /s /c ""'+(Join-Path $Root 'gradlew.bat')+'" --console=plain --max-workers=2 --no-problems-report -PmcTest=false "-PeditorSmokeRun='+$Run+'"'+$MeasureArg+' :'+$Target+':runClient"'
    $Info.WorkingDirectory=$Root;$Info.UseShellExecute=$false;$Info.CreateNoWindow=$true;$Info.WindowStyle='Hidden'
    $Info.RedirectStandardOutput=$true;$Info.RedirectStandardError=$true
    $Process=[Diagnostics.Process]::Start($Info)
    $Stdout=$Process.StandardOutput.ReadToEndAsync();$Stderr=$Process.StandardError.ReadToEndAsync()
    $TimedOut=$false
    $Deadline=[datetime]::UtcNow.AddMinutes(6)
    while(!$Process.WaitForExit(1000)){
        if([datetime]::UtcNow -gt $Deadline){$TimedOut=$true;break}
    }
    if($TimedOut){
        # Gradle's game may be a daemon child. Identify our unique run token in the Java args,
        # never kill a daemon, agent or unrelated client just because it shares a parent.
        $OwnedToken=Split-Path (Split-Path $Run -Parent) -Leaf
        Get-CimInstance Win32_Process -Filter "Name = 'java.exe' OR Name = 'javaw.exe'" | ForEach-Object {
            $Line=$_.CommandLine
            if($Line -match 'agent[.]jar|GradleDaemon|GradleWrapperMain'){return}
            foreach($Match in [regex]::Matches($Line,'"@([^"]+)"|@"([^"]+)"|@([^\s]+)')){
                $Arg=@($Match.Groups[1].Value,$Match.Groups[2].Value,$Match.Groups[3].Value) | Where-Object {$_} | Select-Object -First 1
                if(Test-Path -LiteralPath $Arg){$Line+=' '+(Get-Content -LiteralPath $Arg -Raw)}
            }
            if($Line.Contains($OwnedToken)){Stop-Process -Id $_.ProcessId}
        }
        if(!$Process.WaitForExit(20000)){$Process.Kill();$Process.WaitForExit()}

    }
    [IO.File]::WriteAllText((Join-Path $Evidence 'stdout.log'),$Stdout.GetAwaiter().GetResult())
    [IO.File]::WriteAllText((Join-Path $Evidence 'stderr.log'),$Stderr.GetAwaiter().GetResult())
    $ReceiptPath=Join-Path $Run 'matrix-smoke.json';$Receipt=$null
    if(Test-Path -LiteralPath $ReceiptPath){Copy-Item -LiteralPath $ReceiptPath -Destination $Evidence;$Receipt=Get-Content -LiteralPath $ReceiptPath -Raw | ConvertFrom-Json}
    $UiPass=!$UiRetest -or ($Receipt.slot_drag_and_undo -eq $true -and $Receipt.nested_cancel_commit_undo_redo -eq $true -and $Receipt.sign_server_equal -eq $true -and $Receipt.sign_reopen_equal -eq $true -and $Receipt.player_panel -eq $true -and $Receipt.entity_panel -eq $true -and $Receipt.dev_scripts_reloaded -eq $true -and $Receipt.locale_reloaded -eq $true)
    $ItemsPass=!$Items264 -or $Receipt.components_264 -eq $true
    if($FeatureRetest -and $Receipt.feature_panels -ne $true){$ItemsPass=$false}
    $MeasurePass=$true
    if($MeasureOpens){
        $Summaries=@(Select-String -LiteralPath (Join-Path $Evidence 'stdout.log') -Pattern '\[CAD-Editor-Perf\] page=cadeditor:ui/index.html status=ready scripts_start_ms=[\d.]+ boot_ms=[\d.]+ first_frame_callback_ms=[\d.]+ slow=\w+ stages_ms=\{[^}]+\}')
        $MeasurePass=$Receipt.first_open_idle_ticks -ge 120 -and $Receipt.reopen_idle_ticks -eq 20 -and $Summaries.Count -eq 2 -and $Receipt.page_precompile_complete -eq $true -and $Receipt.first_layout_stable -and $Receipt.second_layout_stable
        $Summaries | ForEach-Object { $_.Matches[0].Value } | Set-Content (Join-Path $Evidence 'perf.log')
    }
    $Result=[ordered]@{target=$Target;status=if(!$TimedOut -and $Process.ExitCode -eq 0 -and $Receipt.status -eq 'PASSED' -and $UiPass -and $ItemsPass -and $MeasurePass){'PASSED'}else{'FAILED'};exitCode=$Process.ExitCode;timeout=$TimedOut;uiRetest=[bool]$UiRetest;measured=[bool]$MeasureOpens;run=$Run;evidence=$Evidence}
    $Results+=$Result;$Results | ConvertTo-Json -Depth 8 | Set-Content (Join-Path $Out 'results.json')
    Write-Output ($Target+' '+$Result.status+' '+$Evidence)
}
if(@($Results | Where-Object {$_.status -ne 'PASSED'}).Count){exit 1}
