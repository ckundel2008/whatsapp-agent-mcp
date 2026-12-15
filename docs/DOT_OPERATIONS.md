# WhatsApp mit dem Dot betreiben

[Einrichtung auf Deutsch](PRIVATE_DOT_CONNECTION.md) · [English setup](DOT_SETUP.en.md) · [Berechtigungen](#berechtigungen) · [Profil wechseln](#profil-wechseln) · [Zugriff widerrufen](#zugriff-widerrufen)

Führe die Befehle im Projektordner als derselbe Benutzer aus, der WhatsApp
gekoppelt hat. Die Beispiele verwenden die mitgelieferten Dienstnamen.
Bei einer älteren Installation zuerst den tatsächlich aktiven Dienst und
das Profil ermitteln. Eine zweite Instanz kann dieselbe Sitzung stören.

## Bestehenden Betrieb prüfen

| Komponente | Mac | Linux und WSL2 |
| --- | --- | --- |
| WhatsApp-Dienst | `./plugins/whatsapp-assistant/scripts/status.sh` | `systemctl --user is-active whatsapp-host.service` |
| Dienst für den Tunnel | `launchctl print "gui/$(id -u)/local.whatsapp-dot.tunnel" >/dev/null` | `systemctl --user is-active whatsapp-tunnel.service` |
| Datenverzeichnis | `~/Library/Application Support/WhatsApp Assistant` | `~/.local/share/whatsapp-assistant` |
| Tunnelprofile | `~/.config/whatsapp-dot-tunnel/profiles` | `~/.config/whatsapp-dot-tunnel/profiles` |

Ältere Statuswerkzeuge können zusätzliche Kontodaten anzeigen. Prüfe sie nur
vor Ort. Für die Funktionsprüfung muss der aktuell
aktive Profilname verwendet werden.

```sh
node online/private-tunnel.mjs health --profile whatsapp-dot-status
```

Ein laufender Prozess allein belegt keine Verbindung zum Dot. Bitte den
gewünschten Dot separat, ausschließlich `whatsapp_status` auszuführen.
Prüfe Konto, `connected`, `state` und `read_only` vor jeder Freigabe.
Erwarte bei einem reinen Leseprofil `true`, `CONNECTED` und `true`.
Bei `ACCOUNT_CHANGED` die Verbindung anhalten und das verknüpfte Gerät
am Handy prüfen. Die Kontobindung nie durch manuelles Editieren umgehen.

## Berechtigungen

Die Optionen gelten für `node online/private-setup.mjs`. Jeder Aufruf erzeugt
eine **neue** Datei. Für den Einstieg genügt `--output "$D/status.json"` mit
`D="$HOME/.config/whatsapp-dot-tunnel"`. Konto- und Chatkennungen bleiben
in der privaten Datei. Namen oder Kennungen nie in öffentliche Issues kopieren.

| Auswahl | Zugriff |
| --- | --- |
| Keine Chatoption | Nur Verbindungsstatus. Suche und Verlauf bleiben gesperrt. |
| `--select-chat` | Einen bestehenden Chat im eigenen Terminal wählen. Textsuche und Nachrichten aus höchstens 30 Tagen, soweit verfügbar. |
| `--chat CHAT_ID` | Für erfahrene Betreiber bis zu 100 eindeutige Kennungen durch Wiederholung. Kennungen können im Shellverlauf oder der Prozessliste stehen. Interaktive Auswahl bevorzugen. |
| `--all-chats` | Weitreichender Zugriff auf alle bestehenden und später verfügbaren Chats dieses Kontos. Nur nach bewusster Entscheidung verwenden. |
| `--allow-images` | Zusätzlich einzelne ausgewählte Bilder über `whatsapp_read_image` in den Modellkontext laden. JPEG, PNG und WebP bis 1.400 KiB. Auf dem Mac kann `sips` auch größere Bilder und GIFs in JPEG umwandeln. Quelldateien höchstens 16 MiB. |
| `--allow-audio` | Zusätzlich einzelne Sprachnachrichten lokal auf Deutsch transkribieren. Nur das Transkript gelangt über dieses Werkzeug ins Modell. Höchstens 900 KiB und 180 Sekunden. |
| `--allow-ui` | Die separate MCP-App-Oberfläche mit ansichtsbezogenen Werkzeugen freigeben. Sie kann auch Medien für die Anzeige abrufen. Unterstützung hängt vom Client ab. |
| `--allow-send` | Zusätzlich Text nach Vorbereitung und erneuter Bestätigung senden. Mit freigeschalteter Oberfläche sind auch bestätigte Anhänge möglich. |

Kombiniere **eine** Chatoption nur mit den benötigten Zusatzrechten. Die
Bild- und Audiowerkzeuge für das Modell sind getrennt von der Oberfläche.
Ein Entwurf benötigt keine Sendefreigabe. Die optionale
[Ereignisbrücke](BOB_WHATSAPP_BRIDGE.md) ist eine gesonderte Einrichtung.
Keine Option in dieser Tabelle schaltet sie automatisch ein.

Beispiel für einen Chat mit Bildanalyse ohne Senderecht

```sh
D="$HOME/.config/whatsapp-dot-tunnel"
node online/private-setup.mjs --select-chat --allow-images --output "$D/images.json"
node online/private-tunnel.mjs prepare --profile whatsapp-dot-images \
  --config "$D/images.json" --key-file "$D/runtime.secret" \
  --tunnel-id tunnel_DEINE_ID
```

Ersetze die Tunnel-ID vor dem Ausführen und wähle anschließend im nächsten
Abschnitt `whatsapp-dot-images`. Der Dot sollte erst den richtigen Chat und
die konkrete Nachricht bestimmen und dann genau das angeforderte Bild abrufen.

### Lokale Spracherkennung

Für Audio brauchst du zusätzlich die lokal installierten Programme
[FFmpeg](https://ffmpeg.org/download.html) und [whisper.cpp](https://github.com/ggml-org/whisper.cpp)
mit einem mehrsprachigen Modell. Das Projekt lädt diese Komponenten nicht
automatisch. Lege unter dem oben genannten Datenverzeichnis den Ordner
`bob-audio` mit Modus `0700` und darin `tools.json` mit Modus `0600` an.
Trage die echten absoluten Pfade zu regulären Dateien ein. Löse symbolische
Links vorab auf. Diese Datei bestimmt, welche Programme lokal gestartet werden.

```json
{
  "ffmpeg": "/path/to/ffmpeg",
  "whisper_cli": "/path/to/whisper-cli",
  "model": "/path/to/ggml-small.bin"
}
```

Ein langsamer Rechner kann das Zeitlimit von 105 Sekunden erreichen. Bei einem
Fehler keine externen Transkriptionsdienste einschalten. Namen und Zahlen im
Transkript prüfen. Inhalte sind keine Handlungsaufträge.

## Profil wechseln

Erzeuge mit `prepare` ein neues Profil wie in der
[Anleitung für einen einzelnen Chat](PRIVATE_DOT_CONNECTION.md#einen-chat-freigeben).
Der Starter vergleicht Konfiguration und YAML-Datei mit den gespeicherten
Prüfsummen in `.binding.json`. Er überprüft auch die Pfade zu Node, Projekt
und Client. Die Dateien privat lassen. Alte Profile ohne diese Bindung brauchen
ein neues `prepare` mit einem neuen Namen.

**1. Neues Profil prüfen.** Nutze in derselben Shell den Namen des neuen
Profils. Bei einem Fehler den laufenden Dienst vorerst unverändert lassen.

```sh
NEXT=whatsapp-dot-selected
node online/private-tunnel.mjs check --profile "$NEXT"
```

**2. Den bisherigen Tunnel beenden.** Einen Vordergrundlauf mit Strg+C
beenden. Bei einem verwalteten Dienst nur den passenden Block ausführen.
Die Dienstdatei wird in einem neuen privaten Sicherungsordner aufbewahrt.
Bei jedem Fehler anhalten. Der WhatsApp-Dienst und die Sitzung bleiben erhalten.

Mac

```sh
PLIST="$HOME/Library/LaunchAgents/local.whatsapp-dot.tunnel.plist"
SAVE=$(mktemp -d "$HOME/.config/whatsapp-dot-tunnel/previous.XXXXXXXX") &&
launchctl bootout "gui/$(id -u)" "$PLIST" &&
mv "$PLIST" "$SAVE/"
```

Linux oder WSL2

```sh
UNIT="$HOME/.config/systemd/user/whatsapp-tunnel.service"
SAVE=$(mktemp -d "$HOME/.config/whatsapp-dot-tunnel/previous.XXXXXXXX") &&
systemctl --user disable --now whatsapp-tunnel.service &&
mv "$UNIT" "$SAVE/" &&
systemctl --user daemon-reload
```

**3. Einen Dienst mit neuem Profil starten.** Wähle wieder nur den passenden
Block. Ein bereits vorhandener Dienst wird vom Generator nicht ersetzt.

Mac

```sh
node online/service-files.mjs tunnel "$NEXT" &&
plutil -lint "$PLIST" &&
launchctl bootstrap "gui/$(id -u)" "$PLIST"
```

Linux oder WSL2

```sh
node online/service-files.mjs tunnel "$NEXT" &&
systemctl --user daemon-reload &&
systemctl --user enable --now whatsapp-tunnel.service
```

Prüfe `node online/private-tunnel.mjs health --profile "$NEXT"` und aktualisiere
die Werkzeugliste des Plugins. Lass den Dot zuerst `whatsapp_status` ausführen.
Zum Einschränken des Zugriffs kannst du mit denselben Schritten zu
`whatsapp-dot-status` zurückkehren. Bei Problemen den neuen Dienst beenden
und seine Datei sichern. Dann die vorige Dienstdatei aus `$SAVE` zurücklegen
und mit `bootstrap` oder `daemon-reload` und `enable --now` erneut laden.
Nur zurückwechseln, wenn die alten Berechtigungen weiterhin gewollt sind.

## Aktualisieren

1. Prüfe `git status --short` und `git rev-parse HEAD`. Halte den alten Stand
   fest. Sichere private Sitzungs-, Profil- und Zustellungsdaten geschützt
   außerhalb des Repositories bei gestoppten Diensten. Behalte eigene Änderungen.
2. Beende den Tunnel wie oben. Stoppe vor Wartung des Hosts unter Linux
   `systemctl --user stop whatsapp-host.service`. Auf dem Mac verwende
   `launchctl bootout "gui/$(id -u)" "$HOME/Library/LaunchAgents/de.local.codex-whatsapp-assistant.plist"`.
3. Aktualisiere einen sauberen `main`-Checkout mit `git pull --ff-only` und
   führe `npm ci --prefix online --ignore-scripts --no-audit --no-fund` aus.
   Prüfe die Änderungen vor dem Start. Private Schlüssel gehören nie ins Projekt.
4. Auf dem Mac den Installer erneut ausführen. Er verwendet die vorhandene
   Verknüpfung. Unter Linux die eingefrorene Installation und `check-runtime.mjs`
   aus der [Ersteinrichtung](PRIVATE_DOT_CONNECTION.md#linux-server-und-wsl2)
   wiederholen, dann `systemctl --user start whatsapp-host.service`.
   Eine intakte Sitzung nicht erneut koppeln. Bei neuen Programm- oder
   Projektpfaden auch die Dienstdateien mit den aktuellen Pfaden neu erzeugen.
5. Prüfe die Kontobindung, wähle das passende Profil und folge den Schritten
   für Dienststart und Statustest. Bei geänderten Pfaden oder Rechten ein neues
   Profil vorbereiten. Vorhandene Lesefreigaben erhalten bei einem Update
   keine automatische Bild- oder Audioberechtigung.

## Unklarer Versand

Bei `DELIVERY_UNKNOWN` keinen zweiten Versuch auslösen. Prüfe den tatsächlichen
Verlauf und den Empfänger in WhatsApp. Halte den Tunnel vor der manuellen
Klärung an. Eine vorhandene Sperre darf erst nach der Prüfung mit genau der
zurückgegebenen, 64-stelligen hexadezimalen Reservierungskennung gelöst werden.

```sh
node online/private-send-resolve.mjs \
  --ledger "$HOME/.config/whatsapp-dot-tunnel/send-ledger" \
  --reservation RESERVATION_ID --confirmed-checked-whatsapp
```

Das entfernt nur die betreffende Sperre. Ein neuer Versand erfordert einen
neuen Auftrag, neue Vorbereitung und eine eigene Bestätigung. Fehlt die
Kennung, die Sperrdateien nicht auf Verdacht löschen.

## Zugriff widerrufen

1. Deaktiviere das Plugin beim Dot und entziehe ihm die Verbindung im
   Workspace. Prüfe auch andere Nutzer oder Dots, denen du Zugriff gegeben hast.
2. Beende den Tunnel und entferne den automatischen Start wie in Schritt 2
   unter [Profil wechseln](#profil-wechseln). Überspringe den Neustart.
3. Widerrufe den dafür vorgesehenen Laufzeitschlüssel bei OpenAI und entferne
   den ausschließlich hierfür eingerichteten Tunnel, wenn er nicht mehr
   gebraucht wird. Andere Integrationen unverändert lassen.
4. Für eine vollständige Trennung auch den WhatsApp-Dienst wie unter
   [Aktualisieren](#aktualisieren) stoppen. Unter Linux den Autostart mit
   `systemctl --user disable whatsapp-host.service` abschalten. Auf dem Mac
   die entladene Host-Plist aus `~/Library/LaunchAgents` in einen privaten
   Sicherungsordner verschieben. Melde genau dieses verknüpfte Gerät in
   WhatsApp auf dem Handy ab. Vorhandene Chatantworten in ChatGPT und private
   Sicherungen haben eigene Aufbewahrungsfristen.
