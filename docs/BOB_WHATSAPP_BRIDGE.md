# Optionale Ereignisbrücke für einen privaten Chat

Für einen persönlichen Dot reichen das [Standardprofil und der Tunnel](PRIVATE_DOT_CONNECTION.md).
Die hier beschriebene Erweiterung „Bob“ ist **standardmäßig ausgeschaltet**.
Sie ist nur für Betreiber gedacht, die eine Ereignisverarbeitung mit eigenem
WhatsApp-Ziel ausdrücklich einrichten wollen. Sie benötigt Unterstützung
für Ereignisabonnements im jeweiligen Client. Eine erfolgreiche Statusabfrage
belegt diese Unterstützung nicht.

## Vor der Aktivierung

Die Brücke kann eigene Nachrichten an einen HTTPS-Webhook übertragen und
eine Antwort auf ein zugestelltes Ereignis ohne interaktive Einzelbestätigung
zurückschicken. Die optionale Benachrichtigungsfunktion kann auf gesonderten
Auftrag selbst Nachrichten an das festgelegte Ziel schicken. Wer nur lesen
oder Entwürfe erstellen möchte, lässt alle folgenden Felder weg.

Verwende ein eigenes, privates, an das Konto gebundenes Profil mit genau
einem ausdrücklich freigegebenen Chat. `allowSending: true` wird benötigt.
Das aktiviert auch die normalen Werkzeuge für vorbereiteten und bestätigten
Textversand. Erstelle die Konfiguration lokal vor `prepare`. Der öffentliche
Quellcode enthält keine Voreinstellung für ein persönliches Ziel.

| Einstellung | Bedeutung |
| --- | --- |
| `bobMode: "self"` und `bobChatId` | Nur der eigene Selbstchat. Er muss beim aktuellen Konto als eigener Chat bestätigt werden. Neue eigene Texte mit dem Wort „Bob“ am Anfang können ein Ereignis auslösen. |
| `bobMode: "group"`, `bobChatId` und `bobActivatedAt` | Nur eine eigens eingerichtete Gruppe, deren einziges nachgewiesenes Mitglied das angemeldete Konto ist. Aktivierungszeit als Unix-Zeit in Millisekunden. Neue eigene, unzitierte Texte nach der Aktivierung können Ereignisse auslösen. |
| `allowBobNotifications: true` | Optionales `whatsapp_bob_notify`. Es benötigt eine stabile `notification_id` pro Auftrag und Text, ohne freien Empfänger. |
| `allowBobVoice: true` und `bobVoiceSince` | Nur im Gruppenmodus. Neue eigene Sprachnotizen nach der angegebenen Unix-Zeit in Millisekunden können nach [lokaler Transkription](DOT_OPERATIONS.md#lokale-spracherkennung) als Ereignis übertragen werden. |

Im Gruppenmodus braucht zusätzlich der **lokale WhatsApp-Dienst** eine
private Datei `bob-group.json` mit Modus `0600` in seinem
[Datenverzeichnis](DOT_OPERATIONS.md#bestehenden-betrieb-prüfen). Ihr einziges
Feld `bobChatId` muss dieselbe echte Gruppenkennung enthalten. Den Dienst
nach einer Änderung kontrolliert neu starten. Ohne diese Bindung oder bei
unklarem Mitgliederbestand bleibt der Gruppenweg gesperrt. Niemals eine
gemeinsam genutzte Gruppe auswählen.

## Abonnement und Antworten

1. Werkzeuge und Ereignisse im vorgesehenen privaten Plugin neu laden.
   `events/list` liefert nur bei konfigurierter Brücke das Schema für
   `whatsapp.bob_message`. Das Ereignisschema enthält die gebundene Kennung.
2. Nur im vorgesehenen Client das Ereignis für dieses Ziel abonnieren.
   Das Ziel muss die Prüfanforderung korrekt beantworten. Callback-Adresse
   und Signaturschlüssel bleiben privat. Ohne `ttlMs` gilt ein Tag, endliche
   Laufzeiten sind auf einen Tag begrenzt. Ein ausdrücklich gesetztes
   `ttlMs: null` bleibt bis zum Widerruf aktiv.
3. Das System berücksichtigt neue passende Nachrichten ab Abonnement.
   Eine erfolgreiche HTTP-Annahme bestätigt nur die Übergabe. Für die
   Funktionsprüfung muss der gewünschte Client das Ereignis tatsächlich
   verarbeiten. Testnachrichten nur nach gesondertem Auftrag senden.
4. `whatsapp_bob_reply` akzeptiert die konkrete zugestellte `message_id` und
   einen Antworttext. Bereits bestätigte Ausgaben werden nicht erneut gesendet.
   Im Gruppenmodus werden Ziel, Mitgliedschaft und Zitat geprüft. Der Status
   des Markierens als ungelesen ist getrennt vom Versandstatus.
5. Über `events/unsubscribe` widerrufen. Dafür muss WhatsApp nicht online sein.
   Danach die Brücke durch ein frisches Standardprofil ohne Bob-Felder ersetzen.
   Allgemeine Sendefreigaben bei Bedarf ebenfalls entfernen.

## Migration und Fehlerfälle

Unter `~/.config/whatsapp-dot-tunnel` liegen private Abonnements, Schlüssel,
Ereignisprotokolle, Antwortreservierungen und gegebenenfalls Transkripte.
Diese Daten können Nachrichten und Kennungen enthalten. Weder in Git
übernehmen noch an einen Agenten oder ein öffentliches Ticket weiterleiten.

Version 0.4.0 trennt Ereigniszustand nach Konto und Ziel. Alte ungebundene
`bob-state.json`-Dateien bleiben erhalten. Sie werden nicht automatisch
übernommen. Beende alte Prozesse, sichere den Zustand privat und prüfe
offene Zustellungen in WhatsApp. Lege die lokale Gruppenbindung bei Bedarf
neu an und richte das Abonnement im gewünschten Client erneut ein.
Überschreibe keine Versandjournale. Bei `DELIVERY_UNKNOWN` nicht wiederholen.

Für die Fehlersuche zuerst Host und Tunnel prüfen, dann Abonnement, Laufzeit,
tatsächliche Webhook-Annahme und Verarbeitung im Client getrennt betrachten.
Eine unterbrochene Zustellung eines Ereignisses kann begrenzt erneut versucht
werden. Das ist keine Erlaubnis, eine WhatsApp-Nachricht erneut zu senden.
Ein zusätzlicher Gruppenprozess wird durch eine lokale Sperre verhindert.

Synthetische Prüfung ohne WhatsApp-Verbindung

```sh
node --test online/tests/bob-*.test.mjs online/tests/private-mcp.test.mjs
```
