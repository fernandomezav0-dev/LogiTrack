param(
    [string]$BaseApk = "",
    [string]$OutputApk = "",
    [string]$Apktool = "",
    [string]$SignerScript = "",
    [string]$UberJar = ""
)

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

if (-not $Apktool) {
    if ($env:APKTOOL_PATH) {
        $Apktool = $env:APKTOOL_PATH
    } else {
        $cmd = Get-Command apktool -ErrorAction SilentlyContinue
        if ($cmd) { $Apktool = $cmd.Source }
    }
}
if (-not $SignerScript -and $env:APK_SIGNER_SCRIPT) {
    $SignerScript = $env:APK_SIGNER_SCRIPT
}
if (-not $UberJar -and $env:UBER_APK_SIGNER_JAR) {
    $UberJar = $env:UBER_APK_SIGNER_JAR
}

if (-not $BaseApk -and $env:LOGITRACK_BASE_APK) {
    $BaseApk = $env:LOGITRACK_BASE_APK
}
if (-not $BaseApk) {
    $candidate = Join-Path $repoRoot "Docs\LogiTrack-1.0.1.apk"
    if (Test-Path $candidate) {
        $BaseApk = $candidate
    }
}

if (-not $BaseApk -or -not (Test-Path $BaseApk)) {
    throw "No se encontro LogiTrack-1.0.1.apk. Pasa -BaseApk, define LOGITRACK_BASE_APK o colocalo en Docs\LogiTrack-1.0.1.apk."
}

if (-not $OutputApk) {
    $OutputApk = Join-Path $repoRoot "entregables\apk\LogiTrack-2.0.0-signed.apk"
}

$requiredTools = @(
    @{ Name = "Apktool (-Apktool o APKTOOL_PATH)"; Path = $Apktool },
    @{ Name = "Script de firma (-SignerScript o APK_SIGNER_SCRIPT)"; Path = $SignerScript },
    @{ Name = "uber-apk-signer (-UberJar o UBER_APK_SIGNER_JAR)"; Path = $UberJar }
)
foreach ($tool in $requiredTools) {
    if (-not $tool.Path -or -not (Test-Path $tool.Path)) {
        throw "Herramienta requerida no encontrada: $($tool.Name)."
    }
}

$tmpRoot = Join-Path $repoRoot "apps\mobile\build-tmp"
$workDir = Join-Path $tmpRoot "apk-work"
$signDir = Join-Path $tmpRoot "signed"
$unsignedApk = Join-Path $tmpRoot "LogiTrack-2.0.0-unsigned.apk"

if (Test-Path $workDir) { Remove-Item -Recurse -Force $workDir }
if (Test-Path $signDir) { Remove-Item -Recurse -Force $signDir }
if (Test-Path $unsignedApk) { Remove-Item -Force $unsignedApk }

New-Item -ItemType Directory -Force -Path $tmpRoot | Out-Null
New-Item -ItemType Directory -Force -Path $signDir | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $OutputApk) | Out-Null

Write-Host "[1/6] Decodificando APK base: $BaseApk"
& $apktool d -f -o $workDir $BaseApk
if ($LASTEXITCODE -ne 0) { throw "Fallo apktool decode (exit $LASTEXITCODE)." }

Write-Host "[2/6] Parcheando AndroidManifest.xml (INTERNET y ACCESS_NETWORK_STATE)"
$manifestPath = Join-Path $workDir "AndroidManifest.xml"
$manifest = Get-Content -Path $manifestPath -Raw -Encoding UTF8
$perms = ""
if ($manifest -notmatch 'android\.permission\.INTERNET') {
    $perms += "    <uses-permission android:name=`"android.permission.INTERNET`"/>`r`n"
}
if ($manifest -notmatch 'android\.permission\.ACCESS_NETWORK_STATE') {
    $perms += "    <uses-permission android:name=`"android.permission.ACCESS_NETWORK_STATE`"/>`r`n"
}
if ($perms) {
    $manifest = $manifest -replace '(\s*<application\b)', "`r`n$perms`$1"
    [System.IO.File]::WriteAllText($manifestPath, $manifest, [System.Text.UTF8Encoding]::new($false))
}

Write-Host "[3/6] Actualizando versionCode=3 y versionName=2.0.0 en apktool.yml"
$ymlPath = Join-Path $workDir "apktool.yml"
$yml = Get-Content -Path $ymlPath -Raw -Encoding UTF8
$yml = [regex]::Replace($yml, '(?m)^(\s*versionCode:\s*)\d+', '${1}3')
$yml = [regex]::Replace($yml, '(?m)^(\s*versionName:\s*).*$', '${1}2.0.0')
[System.IO.File]::WriteAllText($ymlPath, $yml, [System.Text.UTF8Encoding]::new($false))

Write-Host "[4/6] Parcheando MainActivity`$1.smali (tile pass-through y enlaces externos)"
$smaliPath = Join-Path $workDir "smali\com\logitrack\mobile\MainActivity`$1.smali"
if (-not (Test-Path $smaliPath)) {
    throw "No se encontro MainActivity`$1.smali en $smaliPath"
}

$patchedSmali = @'
.class Lcom/logitrack/mobile/MainActivity$1;
.super Landroidx/webkit/WebViewClientCompat;
.source "MainActivity.java"


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/logitrack/mobile/MainActivity;->onCreate(Landroid/os/Bundle;)V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic this$0:Lcom/logitrack/mobile/MainActivity;

.field final synthetic val$loader:Landroidx/webkit/WebViewAssetLoader;


# direct methods
.method constructor <init>(Lcom/logitrack/mobile/MainActivity;Landroidx/webkit/WebViewAssetLoader;)V
    .locals 0

    .line 56
    iput-object p1, p0, Lcom/logitrack/mobile/MainActivity$1;->this$0:Lcom/logitrack/mobile/MainActivity;

    iput-object p2, p0, Lcom/logitrack/mobile/MainActivity$1;->val$loader:Landroidx/webkit/WebViewAssetLoader;

    invoke-direct {p0}, Landroidx/webkit/WebViewClientCompat;-><init>()V

    return-void
.end method


# virtual methods
.method public shouldInterceptRequest(Landroid/webkit/WebView;Landroid/webkit/WebResourceRequest;)Landroid/webkit/WebResourceResponse;
    .locals 1

    .line 58
    iget-object v0, p0, Lcom/logitrack/mobile/MainActivity$1;->val$loader:Landroidx/webkit/WebViewAssetLoader;

    invoke-interface {p2}, Landroid/webkit/WebResourceRequest;->getUrl()Landroid/net/Uri;

    move-result-object p1

    invoke-virtual {v0, p1}, Landroidx/webkit/WebViewAssetLoader;->shouldInterceptRequest(Landroid/net/Uri;)Landroid/webkit/WebResourceResponse;

    move-result-object v0

    return-object v0
.end method

.method public shouldOverrideUrlLoading(Landroid/webkit/WebView;Landroid/webkit/WebResourceRequest;)Z
    .locals 4

    .line 63
    invoke-interface {p2}, Landroid/webkit/WebResourceRequest;->getUrl()Landroid/net/Uri;

    move-result-object v0

    if-nez v0, :cond_has_uri

    const/4 v1, 0x1

    return v1

    :cond_has_uri
    invoke-virtual {v0}, Landroid/net/Uri;->getScheme()Ljava/lang/String;

    move-result-object v1

    invoke-virtual {v0}, Landroid/net/Uri;->getHost()Ljava/lang/String;

    move-result-object v2

    const-string v3, "appassets.androidplatform.net"

    invoke-virtual {v3, v2}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v2

    if-eqz v2, :cond_external

    const-string v3, "https"

    invoke-virtual {v3, v1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v2

    if-eqz v2, :cond_external

    const/4 v2, 0x0

    return v2

    :cond_external
    const-string v2, "https"

    invoke-virtual {v2, v1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v2

    if-nez v2, :cond_launch

    const-string v2, "http"

    invoke-virtual {v2, v1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v2

    if-nez v2, :cond_launch

    const-string v2, "geo"

    invoke-virtual {v2, v1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v2

    if-nez v2, :cond_launch

    const-string v2, "tel"

    invoke-virtual {v2, v1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v2

    if-eqz v2, :cond_done

    :cond_launch
    :try_start_0
    new-instance v1, Landroid/content/Intent;

    const-string v2, "android.intent.action.VIEW"

    invoke-direct {v1, v2, v0}, Landroid/content/Intent;-><init>(Ljava/lang/String;Landroid/net/Uri;)V

    iget-object v2, p0, Lcom/logitrack/mobile/MainActivity$1;->this$0:Lcom/logitrack/mobile/MainActivity;

    invoke-virtual {v2, v1}, Lcom/logitrack/mobile/MainActivity;->startActivity(Landroid/content/Intent;)V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0

    :catch_0
    :cond_done
    const/4 v0, 0x1

    return v0
.end method
'@

[System.IO.File]::WriteAllText($smaliPath, $patchedSmali, [System.Text.UTF8Encoding]::new($false))

Write-Host "[5/6] Empaquetando apps/mobile/assets y shared/{core,vendor/leaflet,tiles}"
$assetsDest = Join-Path $workDir "assets"
$preservedIcon = Join-Path $tmpRoot "icon-backup.png"
if (Test-Path (Join-Path $assetsDest "icon.png")) {
    Copy-Item (Join-Path $assetsDest "icon.png") $preservedIcon -Force
}

if (Test-Path $assetsDest) { Remove-Item -Recurse -Force $assetsDest }
New-Item -ItemType Directory -Force -Path $assetsDest | Out-Null

Copy-Item -Path (Join-Path $repoRoot "apps\mobile\assets\*") -Destination $assetsDest -Recurse -Force
if ((Test-Path $preservedIcon) -and -not (Test-Path (Join-Path $assetsDest "icon.png"))) {
    Copy-Item $preservedIcon (Join-Path $assetsDest "icon.png") -Force
}

New-Item -ItemType Directory -Force -Path (Join-Path $assetsDest "core") | Out-Null
Copy-Item -Path (Join-Path $repoRoot "shared\core\*") -Destination (Join-Path $assetsDest "core") -Recurse -Force

New-Item -ItemType Directory -Force -Path (Join-Path $assetsDest "vendor\leaflet") | Out-Null
Copy-Item -Path (Join-Path $repoRoot "shared\vendor\leaflet\*") -Destination (Join-Path $assetsDest "vendor\leaflet") -Recurse -Force

New-Item -ItemType Directory -Force -Path (Join-Path $assetsDest "tiles") | Out-Null
Copy-Item -Path (Join-Path $repoRoot "shared\tiles\*") -Destination (Join-Path $assetsDest "tiles") -Recurse -Force

Write-Host "[6/6] Recompilando y firmando APK v2.0.0..."
& $apktool b -o $unsignedApk $workDir
if ($LASTEXITCODE -ne 0) { throw "Fallo apktool build (exit $LASTEXITCODE)." }

& powershell -ExecutionPolicy Bypass -File $signerScript $unsignedApk -OutDir $signDir
if ($LASTEXITCODE -ne 0) { throw "Fallo firmar-apk.ps1 (exit $LASTEXITCODE)." }

$signedCandidate = Get-ChildItem -Path $signDir -Filter "*-signed.apk" | Select-Object -First 1
if (-not $signedCandidate) {
    throw "No se encontro el APK firmado en $signDir"
}

Copy-Item -Path $signedCandidate.FullName -Destination $OutputApk -Force

Write-Host "Verificando firma con uber-apk-signer --onlyVerify..."
& java -jar $uberJar --onlyVerify -a $OutputApk
if ($LASTEXITCODE -ne 0) { throw "Fallo verificacion de firma (exit $LASTEXITCODE)." }

$sizeMB = [Math]::Round((Get-Item $OutputApk).Length / 1MB, 2)
Write-Host "APK v2.0.0 generado y verificado: $OutputApk ($sizeMB MB)"
