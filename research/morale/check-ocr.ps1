# Optional synthetic label test under Windows PowerShell 5.1 with .NET Framework 4.8.
# Do not build or run the form, player, chooser or screen capture methods.
param([ValidateRange(-1,2)][int]$ConflictFont = -1, [switch]$BelowNormal)
$ErrorActionPreference = 'Stop'
if ($BelowNormal) { [Diagnostics.Process]::GetCurrentProcess().PriorityClass = 'BelowNormal' }
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$watch = Join-Path $root 'Sound\Brothers\CompanyWatch.cs'
$bytes = [IO.File]::ReadAllBytes($watch)
$sha = [Security.Cryptography.SHA256]::Create()
try { $hash = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '') }
finally { $sha.Dispose() }
if ($hash -ne '6B86358004A76FD419E0DD8551078F0630370E2B407EEA0363E4E90F6A96606B') {
    throw 'Review the changed detector source before testing it.'
}
$source = [Text.Encoding]::UTF8.GetString($bytes)
$labels = [regex]::Match($source, 'static readonly string\[\] Labels=[^;]+;').Value
$start = $source.IndexOf('static int Detect(')
$stop = $source.IndexOf('async void Scan(')
if (-not $labels -or $start -lt 0 -or $stop -le $start) { throw 'Source layout changed.' }
$methods = $labels + [Environment]::NewLine + $source.Substring($start, $stop - $start)
if ($methods -match 'extern|DllImport|user32|SoundPlayer|CopyFromScreen|File\.|Process\.|Cursor\.|System\.Net|Main\(') {
    throw 'Unexpected dependency in silent test.'
}
$methods = $methods.Replace('return Detect(String.Join', 'return Compare(String.Join')
if (-not $methods.Contains('return Compare(String.Join')) { throw 'OCR result site changed.' }
$study = if ($ConflictFont -lt 0) { 'LabelStudy' } else { 'ConflictStudy' }
$test = [IO.File]::ReadAllText((Join-Path $PSScriptRoot ($study + '.cs'))).Replace('/* OBSERVER_METHODS */', $methods)
$guard = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'LabelGuard.cs'))
$sources = @($test, $guard)
if ($ConflictFont -ge 0) {
    $sources += [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'ConflictGuard.cs'))
}
$kit = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Windows Kits\10\UnionMetadata'
$api = Get-ChildItem -LiteralPath $kit -Directory -Filter '10.*' | Sort-Object Name -Descending | Select-Object -First 1
$rt = Get-ChildItem -LiteralPath "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime.WindowsRuntime" -Recurse -Filter 'System.Runtime.WindowsRuntime.dll' | Select-Object -First 1
$facade = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8\Facades'
$libs = @((Join-Path $api.FullName 'Windows.winmd'), $rt.FullName, "$facade\System.Runtime.dll",
          "$facade\System.Runtime.InteropServices.WindowsRuntime.dll", 'System.Drawing.dll', 'System.Core.dll', 'System.dll')
# Pass WinMD metadata to the compiler. Add-Type tries to load it as a DLL.
$compiler = New-Object Microsoft.CSharp.CSharpCodeProvider
$settings = New-Object System.CodeDom.Compiler.CompilerParameters
$settings.GenerateInMemory = $true
$settings.CoreAssemblyFileName = [object].Assembly.Location
$settings.CompilerOptions = '/platform:x64'
foreach ($lib in $libs) { [void]$settings.ReferencedAssemblies.Add($lib) }
try { $build = $compiler.CompileAssemblyFromSource($settings, [string[]]$sources) }
finally { $compiler.Dispose() }
if ($build.Errors.HasErrors) { throw (($build.Errors | ForEach-Object { $_.ToString() }) -join [Environment]::NewLine) }
$type = $build.CompiledAssembly.GetType($study, $true)
$run = if ($ConflictFont -lt 0) { $type::Run() } else { $type::Run($ConflictFont) }
if (-not $run.Wait(90000)) { throw 'Synthetic label checks timed out.' }
$run.Result
