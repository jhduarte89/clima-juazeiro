param(
  [string]$SdkRoot = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { "$env:LOCALAPPDATA\Android\Sdk" }),
  [string]$JdkHome = $env:JAVA_HOME,
  [string]$OutputApk = ".\Clima-Juazeiro-v2.5.1-Dengue.apk",
  [string]$KeystorePath = $env:CLIMA_KEYSTORE_PATH,
  [string]$KeyAlias = $(if ($env:CLIMA_KEY_ALIAS) { $env:CLIMA_KEY_ALIAS } else { "juazeiro" }),
  [string]$KeystorePass = $env:CLIMA_KEYSTORE_PASS,
  [string]$KeyPass = $env:CLIMA_KEY_PASS,
  [int]$VersionCode = 10,
  [string]$VersionName = "2.5.1"
)

$ErrorActionPreference = "Stop"

function Get-ShortPath([string]$p) {
  if (-not $p -or -not (Test-Path $p)) { return $p }
  $res = (cmd.exe /c "for %I in (`"$p`") do @echo %~sI").Trim()
  if ($res) { return $res }
  return $p
}

if (-not $JdkHome -or -not (Test-Path $JdkHome)) {
  throw "Defina JAVA_HOME ou informe -JdkHome apontando para um JDK 11+."
}
if (-not (Test-Path $SdkRoot)) {
  throw "Defina ANDROID_HOME ou informe -SdkRoot apontando para o Android SDK."
}

$projFull = Split-Path -Parent $MyInvocation.MyCommand.Path
$proj = Get-ShortPath $projFull
$SdkRoot = Get-ShortPath $SdkRoot
$JdkHome = Get-ShortPath $JdkHome

$outFull = [System.IO.Path]::GetFullPath($OutputApk)
$outDir = Split-Path -Parent $outFull
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
$OutputApkShort = Join-Path (Get-ShortPath $outDir) (Split-Path -Leaf $outFull)

$buildTools = Join-Path $SdkRoot "build-tools\35.0.0"
$androidJar = Join-Path $SdkRoot "platforms\android-35\android.jar"
$aapt2 = Join-Path $buildTools "aapt2.exe"
$d8 = Join-Path $buildTools "d8.bat"
$zipalign = Join-Path $buildTools "zipalign.exe"
$apksigner = Join-Path $buildTools "apksigner.bat"
$javac = Join-Path $JdkHome "bin\javac.exe"

$env:JAVA_HOME = $JdkHome
$env:PATH = "$JdkHome\bin;$env:PATH"

$buildDir = Join-Path $proj "build"
if (Test-Path $buildDir) { Remove-Item -Recurse -Force $buildDir }
New-Item -ItemType Directory -Path "$buildDir\res_flat", "$buildDir\gen", "$buildDir\classes", "$buildDir\dex" -Force | Out-Null

Write-Output "[1/6] Compiling resources with aapt2..."
& $aapt2 compile --dir "$proj\res" -o "$buildDir\res_flat\resources.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

Write-Output "[2/6] Linking resources & assets with aapt2..."
& $aapt2 link `
  -I $androidJar `
  --manifest "$proj\AndroidManifest.xml" `
  --java "$buildDir\gen" `
  -A "$proj\assets" `
  -0 mp4 `
  --min-sdk-version 24 `
  --target-sdk-version 35 `
  --version-code $VersionCode `
  --version-name $VersionName `
  -o "$buildDir\unaligned.apk" `
  "$buildDir\res_flat\resources.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Output "[3/6] Compiling Java sources with javac..."
$javaFiles = @(
  (Get-ChildItem -Path "$proj\src" -Recurse -Filter "*.java" | Select-Object -ExpandProperty FullName),
  (Get-ChildItem -Path "$buildDir\gen" -Recurse -Filter "*.java" | Select-Object -ExpandProperty FullName)
) | ForEach-Object { $_ }
& $javac -Xlint:deprecation -encoding UTF-8 -source 11 -target 11 -classpath $androidJar -d "$buildDir\classes" @javaFiles
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

Write-Output "[4/6] Converting bytecode to DEX with d8..."
$classFiles = Get-ChildItem -Path "$buildDir\classes" -Recurse -Filter "*.class" | Select-Object -ExpandProperty FullName
& $d8 --release --min-api 24 --lib $androidJar --output "$buildDir\dex" @classFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

Write-Output "[5/6] Packaging DEX & aligning APK..."
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open("$buildDir\unaligned.apk", [System.IO.Compression.ZipArchiveMode]::Update)
foreach ($dex in (Get-ChildItem -Path "$buildDir\dex" -Filter "classes*.dex")) {
  $existing = $zip.GetEntry($dex.Name)
  if ($existing) { $existing.Delete() }
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $dex.FullName, $dex.Name, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
}
$zip.Dispose()

& $zipalign -f -p 4 "$buildDir\unaligned.apk" "$buildDir\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

Write-Output "[6/6] Signing & verifying APK..."
if (-not $KeystorePath -or -not (Test-Path $KeystorePath)) {
  throw "Informe -KeystorePath (ou CLIMA_KEYSTORE_PATH) para assinar o APK. O APK alinhado sem assinatura está em $buildDir\aligned.apk"
}
if (-not $KeystorePass) { throw "Informe -KeystorePass ou CLIMA_KEYSTORE_PASS." }
if (-not $KeyPass) { $KeyPass = $KeystorePass }

$ksShort = Get-ShortPath $KeystorePath
& $apksigner sign `
  --ks $ksShort --ks-key-alias $KeyAlias --ks-pass "pass:$KeystorePass" --key-pass "pass:$KeyPass" `
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true `
  --out $OutputApkShort "$buildDir\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "apksigner sign failed" }

& $apksigner verify --verbose $OutputApkShort
if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed" }

$item = Get-Item $outFull
$sha256 = (Get-FileHash $outFull -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Output "=== BUILD SUCCESS ==="
Write-Output "APK: $($item.FullName) ($($item.Length) bytes)"
Write-Output "SHA-256: $sha256"
