' Lanza recolector-pc.cmd sin abrir ninguna ventana.
Set sh = CreateObject("WScript.Shell")
carpeta = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "cmd /c """ & carpeta & "\recolector-pc.cmd""", 0, True
