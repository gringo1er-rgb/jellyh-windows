; Installeur JellyH Windows — NSIS 3, installation par utilisateur (pas d'admin).
!include "MUI2.nsh"

!define APPNAME "JellyH"
!define VERSION "0.1.3"

!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\JellyH"

Name "${APPNAME}"
OutFile "out\JellyH-Windows-${VERSION}-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\JellyH"
InstallDirRegKey HKCU "${REGKEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

Section "${APPNAME}"
  SetOutPath "$INSTDIR"
  File /oname=jellyh.exe "out\JellyH-windows-x64.exe"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  WriteRegStr HKCU "${REGKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${REGKEY}" "Publisher" "Hervé Del Aguila"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\jellyh.exe"
  WriteRegStr HKCU "${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1

  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\jellyh.exe" "" "$INSTDIR\jellyh.exe" 0
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\jellyh.exe" "" "$INSTDIR\jellyh.exe" 0
SectionEnd

Section "Uninstall"
  Delete "$INSTDIR\jellyh.exe"
  Delete "$INSTDIR\uninstall.exe"
  Delete "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk"
  RMDir "$SMPROGRAMS\${APPNAME}"
  Delete "$DESKTOP\${APPNAME}.lnk"
  DeleteRegKey HKCU "${REGKEY}"
  RMDir "$INSTDIR"
SectionEnd
