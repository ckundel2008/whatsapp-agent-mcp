# WhatsApp Assistant für Dot und Codex

Mit deinem Dot kannst du gezielt Nachrichten aus einem freigegebenen
WhatsApp-Chat zusammenfassen oder eine Antwort entwerfen lassen. WhatsApp Web
läuft auf deinem eigenen Rechner. Für den Zugriff vom Handy bleibt dieser
Rechner eingeschaltet und mit dem Internet verbunden.

**[Einrichtung für Mac, Linux-Server und Windows mit WSL2](PRIVATE_DOT_CONNECTION.md)** · [Lokales Codex-Plugin](../plugins/whatsapp-assistant/README.md) · [English](../README.md)

## Diesen Text an deinen Dot schicken

```text
Richte mir WhatsApp für diesen Dot ein. Nutze das Projekt
https://github.com/ckundel2008/whatsapp-agent-mcp und folge
docs/PRIVATE_DOT_CONNECTION.md auf dem aktuellen main-Stand.

Prüfe zuerst, auf welchen meiner Rechner du zugreifen kannst. Nutze den
vereinbarten Mac, Linux-Server oder Windows-PC mit WSL2. Wenn dir Zugriff
oder die Zielauswahl fehlt, sage mir genau, was ich einmalig tun muss.
Prüfe im Projekt mit npm run dot:check vorhandene Dienste und Profile.
Erhalte bestehende Sitzungen.
Richte WhatsApp Web und den offiziellen OpenAI Secure MCP Tunnel als
Benutzerdienste ein. Öffne keinen öffentlichen Port. Lass mich QR-Code,
Anmeldung und Schlüssel privat am Gerät erledigen. Frage nie im Chat danach.

Starte nur mit dem Verbindungsstatus. Keine Chats, Medien, Nachrichten,
Automatiken oder Versand freigeben. Verbinde das private Plugin im richtigen
ChatGPT-Workspace mit diesem Dot. Prüfe nach dem Dienststart die
Tunnelbereitschaft und rufe hier wirklich whatsapp_status auf. Melde,
was funktioniert, was noch fehlt und wie ich die Verbindung wieder stoppe.
```

## So geht es danach weiter

1. **Verbindung prüfen.** „Prüfe mit `whatsapp_status` nur, ob WhatsApp verbunden ist.“
2. **Einen Chat auswählen.** Nutze die [lokale Auswahl](PRIVATE_DOT_CONNECTION.md#einen-chat-freigeben). Im ersten Profil sind alle Chats gesperrt.
3. **Lesen.** „Fasse die letzten fünf Nachrichten aus dem freigegebenen Chat zusammen. Nenne offene Fragen und sag mir, wenn etwas fehlt. Sende nichts.“
4. **Entwerfen.** „Formuliere daraus eine kurze Antwort und zeige sie mir nur hier.“ Dafür genügt Lesezugriff.

Der Verlauf ist auf höchstens 30 Tage begrenzt. Bilder, lokale
Audiotranskription, Oberfläche und bestätigter Versand sind eigene Optionen.
Ausgewählte Inhalte können in den KI-Kontext gelangen. OpenWA ist eine
inoffizielle Anbindung an WhatsApp Web. Änderungen bei WhatsApp können den
Betrieb stören oder zu Kontoeinschränkungen führen.

[Datenschutz](../plugins/whatsapp-assistant/docs/PRIVACY.md) · [Kompatibilität](COMPATIBILITY.md) · [Prüfstand](VALIDATION.md) · [Support](../plugins/whatsapp-assistant/docs/SUPPORT.md)
