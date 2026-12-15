# WhatsApp für einen persönlichen Dot

**[Auftrag für den Dot und Einrichtung auf Deutsch](../docs/PRIVATE_DOT_CONNECTION.md)** · [English](../docs/DOT_SETUP.en.md) · [Betrieb und Rechte](../docs/DOT_OPERATIONS.md)

Für einen persönlichen Dot nutze den offiziellen OpenAI Secure MCP Tunnel.
Der Client startet `private-mcp.mjs` über stdio auf dem WhatsApp-Rechner.
`private-setup.mjs` bindet das Konto. Ohne weitere Auswahl ist nur der Status
freigegeben. `private-tunnel.mjs` bereitet ein eigenes Profil vor und prüft
es vor dem Start. `service-files.mjs` erstellt die passenden Dienstdateien.
Für Linux und WSL2 gibt es den experimentellen Einstieg über `linux-host.mjs`.

## Separater HTTP-Entwicklungspilot

Die folgenden Abschnitte betreffen den separaten, lesenden HTTP-Adapter und
seine ausgehende Geräte-Bridge. Für den privaten Dot kannst du sie überspringen.
[Historischer Prüfstand](../docs/ONLINE_PILOT_ACCEPTANCE.md)

## Sofort ausführbare Demonstration

```sh
npm ci --prefix online --ignore-scripts --no-audit --no-fund
npm run online:test
npm run online:demo
```

Die Demo baut einen echten HTTP-/WebSocket-Verbindungsweg mit dem offiziellen
MCP-Client-SDK auf. Schlüssel und Zugangstoken entstehen nur im Arbeitsspeicher.
Ein synthetischer WhatsApp-Dienst zeigt Status, einen freigegebenen Chat und
Textverlauf. Ein zweiter Chat wird ausgefiltert; Versand ist gesperrt. Danach
werden beide Adapter beendet. Die Demo liest keine echten WhatsApp-Daten,
verbindet kein Konto und sendet keine Nachricht.

Ein gesonderter, ausdrücklich gestarteter Statusnachweis kann die komplette
lokale Adapterkette mit dem bereits laufenden WhatsApp-Dienst prüfen:

```sh
npm run online:status-probe
```

Hier sind keine Chats freigegeben. Nur `status` wird an den echten Daemon
übergeben; Kontodaten werden vor der Ausgabe entfernt. Gateway und Bridge
laufen kurz auf Loopback und werden beendet. Das prüft keinen öffentlichen
OAuth-Anbieter und keinen tatsächlichen Dot.

## Implementierte Grenzen

- Nur `whatsapp_status`, `whatsapp_list_chats`, `whatsapp_read_messages`.
- JWT-Signatur mit RS256/ES256, fester Issuer/JWKS-Konfiguration, passender
  Audience, Zeitclaims und Scope `whatsapp:read`. Tokenlebensdauer maximal zehn
  Minuten. Keine eigenen Loginseiten, Passwortsammlung oder OAuth-Tokenausgabe.
- Nutzer wird über den verifizierten OAuth-Subject beim konfigurierten Issuer
  einer aktiven Gerätebindung zugeordnet. Kein Gerät oder Nutzer aus Tool-Parametern.
- Chat-Allowlist auf Gateway und Gerät. Listen und Zähler enthalten nur
  freigegebene Chats, keine Nachrichtenvorschau. Textlesen bleibt im bestehenden
  30-Tage-Fenster und meldet unvollständige Historie.
- Gerät ist zusätzlich an den Fingerabdruck des eingerichteten WhatsApp-Kontos
  gebunden. Vor und nach Lesezugriffen wird das Konto geprüft. Ein Wechsel
  verwirft Ergebnisse und erfordert neue lokale Einrichtung.
- Geräte-Credential ist vom Benutzer-Token getrennt. Nur sein Hash steht im
  Gateway-Register; Socket-Secret und WhatsApp-Sitzung verlassen den Rechner nicht.
- Strikte Host-/Origin-Prüfung, geschlossene Parameter, Größen-/Parallelitäts-
  und Zeitlimits. Keine CORS-Freigabe, kein generischer Socket-/Shell-Zugriff,
  keine automatische Wiederholung oder spätere Wiedergabe alter Anfragen.
- Status unterscheidet Gateway, Bridge und WhatsApp. Fehlertexte enthalten
  keine Daemon-Ausnahmen, Kontodaten oder Token. Nachrichten bleiben Textdaten.
- Private UI-Aktionen sind an eine einzelne Sitzung und das gebundene Konto
  gebunden. App-Metadaten bleiben im UI; das Modell erhält nur ausdrücklich
  ausgewählte Inhalte. Bilder und Dateien werden nur nach einem Klick gelesen,
  sind auf 16 MiB begrenzt und werden nicht automatisch in den Modellkontext
  übertragen.

Das Gateway bindet ausschließlich an `127.0.0.1`. Für späteren öffentlichen
Betrieb muss ein ausdrücklich eingerichteter HTTPS-Reverse-Proxy den ursprünglichen
Host korrekt weiterreichen und WebSocket-Upgrades unterstützen. Ungeprüfte
Forwarded-Header werden nicht zur Authentifizierung oder Hostprüfung verwendet.

## Vorbereitung für ein eigenes Gerät

Erst den etablierten OAuth-Anbieter konfigurieren: Discovery, Authorization Code
mit PKCE/S256, passender Resource-/Audience-Wert und Scope `whatsapp:read`.
Die OpenAI-Clientregistrierung beziehungsweise exakte Redirect-URI muss zu diesem
Anbieter passen. Dafür fehlen noch bestätigte Domain und Anbieterauswahl.
[Offizielle Authentifizierungsanforderungen](https://developers.openai.com/plugins/build/auth)

Der Pilot stellt nur den **Resource Server** bereit. Die vollständige OAuth-
Anmeldung ist deshalb noch kein abgenommener Nutzungsweg. Der Identitätsanbieter
muss kurze signierte Zugriffstoken für genau diesen Resource Server ausgeben.

Einrichtung derzeit über den lokalen Betreiber, keine öffentliche Pairing-API:
Eine private Eingabedatei mit Modus 0600 außerhalb des Veröffentlichungspakets
anlegen, zum Beispiel unter dem ignorierten Verzeichnis `.release-local/online-private/`.
Die Werte hier sind Beispiele und ersetzen keinen erreichbaren OAuth-Anbieter:

```json
{
  "publicUrl": "https://whatsapp.example.org",
  "issuer": "https://auth.example.org",
  "jwksUrl": "https://auth.example.org/jwks",
  "port": 8877,
  "subject": "EXACT_OAUTH_SUBJECT",
  "allowedChatIds": []
}
```

`publicUrl` ist der kanonische OAuth-Resource-Wert ohne `/mcp`. Für reine lokale
Entwicklung kann er `http://127.0.0.1:8877` lauten. Alle anderen HTTP-Adressen
werden abgewiesen. `issuer` und `jwksUrl` müssen echte HTTPS-Adressen sein.
Ein leeres Chat-Array erlaubt Status und eine leere Chatliste, keine Historie.

```sh
node online/provision.mjs PRIVATE_INPUT NEW_GATEWAY_CONFIG NEW_BRIDGE_CONFIG
node online/gateway.mjs --config NEW_GATEWAY_CONFIG
node online/bridge.mjs --config NEW_BRIDGE_CONFIG
```

Die Ausgabe-Dateien werden ausschließlich neu mit Modus 0600 erstellt. Bereits
vorhandene Dateien werden nicht überschrieben; schlägt die zweite Dateianlage
fehl, wird die in diesem Aufruf reservierte erste zurückgenommen. Keine Tokens
werden auf dem Terminal ausgegeben. Die Konfigurationen gehören nicht in Git,
Issues, Chats, Videos oder Release-Archive.

Für ausdrücklich ausgewählte technische Chat-IDs `allowedChatIds` lokal setzen
und bei der Provisionierung zusätzlich `--bind-existing-account` übergeben.
Dann wird nur das bereits verbundene Konto geprüft und sein Fingerabdruck lokal
gebunden. Der Befehl startet keinen WhatsApp-Dienst, liest keine Nachrichten und
verbindet kein neues Konto. Die Konfiguration gilt für genau dieses Gerät/Konto.
Für den ersten privaten Pilot nicht pauschal alle Chats freigeben.

Bei Änderung oder Widerruf: Bridge und Gateway ausdrücklich beenden, private
Register/Allowlist anpassen und neue Credential-Dateien erstellen; danach
bewusst neu starten. Es gibt in dieser Etappe noch keine Verwaltungsoberfläche
oder laufende Token-Introspektion. Bearer-Token werden spätestens nach ihrer
maximal zehnminütigen Laufzeit ungültig. Ein gestohlenes Geräte-Credential muss
zusätzlich durch Austausch des Hashes und Neustart widerrufen werden.

## Persönlicher Dot und HTTP-Pilot

Für den persönlichen Dot gelten [Einrichtung und Statustest](../docs/PRIVATE_DOT_CONNECTION.md).
Rechnerzugriff während der Einrichtung und Plugin-Zugriff für die spätere
Abfrage sind getrennte Berechtigungen. Die frühere
[Pilot-Abnahme](../docs/ONLINE_PILOT_ACCEPTANCE.md) beschreibt den damaligen
Testumfang. Die HTTP-Demo belegt keine Abnahme im persönlichen Dot.

## Weitere Etappen

Offen sind öffentliche Pairing-/Kontoeinrichtung, native Host-Abnahme und
angemeldete Weboberfläche für den Remote-Pfad, dauerhafte Verwaltung und Widerruf,
Ereignisabonnements mit MCP 2.0 `2026-07-28`, menschliche Versandfreigabe,
Betrieb sowie öffentliche Einreichung. Der aktuelle Server bewirbt keine Events
oder native UI ohne explizites `allowUi`. Keine lokale Benutzer-Sitzung wird
automatisch hochgeladen.

Gezielt gelesene Inhalte würden über Gateway und OpenAI verarbeitet. TLS schützt
die Transportstrecken; das Gateway kann angefragte Inhalte lesen. Die vorhandenen
Datenschutzunterlagen gelten deshalb noch nicht als finale Datenschutzinformation
für einen öffentlichen Online-Betrieb.
[Gesamter Plan](../docs/ONLINE_DOTS_PLAN.md)
