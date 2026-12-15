; Custom NSIS installer hook for The Brain Project.
; Writes the language chosen in the installer language selector (1066 = vi-VN, else en-US)
; to %APPDATA%\the-brain-project\install-lang.txt so the app launches in that exact language.
!macro customInstall
  CreateDirectory "$APPDATA\the-brain-project"
  ${If} $LANGUAGE == 1066
    FileOpen $0 "$APPDATA\the-brain-project\install-lang.txt" w
    FileWrite $0 "vi"
    FileClose $0
  ${Else}
    FileOpen $0 "$APPDATA\the-brain-project\install-lang.txt" w
    FileWrite $0 "en"
    FileClose $0
  ${EndIf}
!macroend
