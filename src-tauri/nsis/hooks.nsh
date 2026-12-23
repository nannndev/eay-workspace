; Versions up to 0.9 shipped their own eay-core. If it is still running the file stays until the next update.
!macro NSIS_HOOK_POSTINSTALL
  Delete "$INSTDIR\eay-core.exe"
!macroend
