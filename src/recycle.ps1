# Sends one file to the Windows Recycle Bin. Keep this file ASCII: Windows PowerShell 5.1 reads it as ANSI.
#
#   VLC_SD_PATH  file to recycle
#   VLC_SD_MODE  "check": only tell whether the drive has a Recycle Bin; "recycle": do it
#
# Exit codes: 0 done, 10 file not found, 11 no Recycle Bin on this drive, 12 cancelled by the user,
#             13 file still in use, 1 anything else.

$ErrorActionPreference = 'Stop'

try {
    $path = $env:VLC_SD_PATH
    if ([string]::IsNullOrEmpty($path) -or -not [System.IO.File]::Exists($path)) { exit 10 }

    # Network and removable drives have no Recycle Bin: Windows would delete the file for good.
    $root = [System.IO.Path]::GetPathRoot($path)
    if ($root.StartsWith('\\')) { exit 11 }
    $drive = New-Object System.IO.DriveInfo($root)
    if ($drive.DriveType -ne [System.IO.DriveType]::Fixed) { exit 11 }

    if ($env:VLC_SD_MODE -eq 'check') { exit 0 }
    if ($env:VLC_SD_MODE -ne 'recycle') { exit 1 }

    # VLC needs a moment to close the file: wait until nobody has it open.
    $deadline = [DateTime]::UtcNow.AddSeconds(8)
    while ($true) {
        try {
            [System.IO.File]::Open($path, 'Open', 'Read', 'None').Dispose()
            break
        } catch {
            if ([DateTime]::UtcNow -gt $deadline) { exit 13 }
            Start-Sleep -Milliseconds 200
        }
    }

    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class VlcStreamDeckShell
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct SHFILEOPSTRUCT
    {
        public IntPtr hwnd;
        public uint wFunc;
        public string pFrom;
        public string pTo;
        public ushort fFlags;
        [MarshalAs(UnmanagedType.Bool)] public bool fAnyOperationsAborted;
        public IntPtr hNameMappings;
        public string lpszProgressTitle;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern int SHFileOperationW(ref SHFILEOPSTRUCT op);

    // Returns 0 when done, -1 when cancelled, the shell's error code otherwise.
    public static int Recycle(string path)
    {
        SHFILEOPSTRUCT op = new SHFILEOPSTRUCT();
        op.wFunc = 3;               // FO_DELETE
        op.pFrom = path + "\0";     // the list ends with two null characters
        // FOF_SILENT | FOF_NOCONFIRMATION | FOF_ALLOWUNDO | FOF_WANTNUKEWARNING
        // The last one makes Windows ask when the file can't go to the bin (too big, bin disabled).
        op.fFlags = 0x0004 | 0x0010 | 0x0040 | 0x4000;
        int result = SHFileOperationW(ref op);
        if (result == 0 && op.fAnyOperationsAborted) { return -1; }
        return result;
    }
}
'@

    $result = [VlcStreamDeckShell]::Recycle($path)
    if ($result -eq -1 -or $result -eq 1223) { exit 12 }
    if ($result -ne 0) { Write-Output "SHFileOperation returned $result"; exit 1 }
    if ([System.IO.File]::Exists($path)) { Write-Output 'The file is still there'; exit 1 }
    exit 0
} catch {
    Write-Output $_.Exception.Message
    exit 1
}
