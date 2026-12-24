; Versions up to 0.9 shipped their own eay-core, which can outlive the app. The shared one is eay-gateway.exe.
; After the installation, because the old app is closed by then and cannot start it again.
!macro NSIS_HOOK_POSTINSTALL
  ${If} ${FileExists} "$INSTDIR\eay-core.exe"
    nsExec::ExecToLog 'taskkill /F /IM eay-core.exe'
    Sleep 500
    Delete "$INSTDIR\eay-core.exe"
  ${EndIf}
!macroend
