# Glamorous-Trainer

Web-App für das Tanztraining: Lied hochladen, Abschnitte (Zeitpunkt + Bezeichnung) markieren und mit einem Tipp dorthin springen.
Läuft auf iPhone, Android und PC, kostenlos und ohne App Store.

Alle Lieder und Abschnitte werden **nur lokal auf dem jeweiligen Gerät** gespeichert (im Browser-Speicher). Es gibt keinen Server und kein Konto.

## Lokal am PC testen

`lokal-starten.bat` doppelklicken (benötigt Python). Der Browser öffnet sich mit `http://localhost:8000`.

Bedienung am PC:

| Aktion | Maus / Tastatur |
|---|---|
| Zu Abschnitt springen | Klick auf Abschnitt, `↑`/`↓`, Ziffern `1`–`9` |
| Play / Pause | Play-Knopf oder `Leertaste` |
| Spulen | Auf die Zeitleiste klicken/ziehen, `←`/`→` (5 s), mit `Shift` 1 s |
| Neuer Abschnitt / neues Lied | Plus-Knopf oder `N` |
| Umbenennen, Löschen, Zeitpunkt verschieben | Rechtsklick oder `⋯` beim Überfahren mit der Maus |
| Zurück zur Liedauswahl | `Esc` |

## Auf GitHub Pages veröffentlichen

1. Neues Repository auf GitHub anlegen (z. B. `glamorous-trainer`).
2. Diese Dateien hochladen: `index.html`, `styles.css`, `app.js`, `sw.js`, `manifest.webmanifest` und den Ordner `icons/`.
3. Im Repository: **Settings → Pages → Branch: `main` / Ordner `/ (root)` → Save**.
4. Nach ca. 1 Minute ist die App erreichbar unter `https://<dein-name>.github.io/glamorous-trainer/`.

## Auf dem iPhone installieren

1. Link in **Safari** öffnen.
2. **Teilen**-Symbol → **„Zum Home-Bildschirm“** → **Hinzufügen**.
3. Ab jetzt die App immer über das Icon auf dem Home-Bildschirm öffnen. Sie läuft dann im Vollbild und auch offline.

Wichtig: Die App auf dem Home-Bildschirm und Safari haben **getrennte Speicher**. Lieder deshalb immer in der installierten App hochladen.

Bedienung per Touch:

- **Abschnitt antippen**: zur Stelle springen (spielt erst nach Tipp auf Play)
- **Blaue Linie**: Finger auf die Zeitleiste legen und verschieben
- **Nach links wischen** oder **gedrückt halten**: Optionen (Zeitpunkt auf aktuelle Position setzen, Umbenennen, Löschen)

## Updates

Nach Änderungen an der App: Dateien auf GitHub ersetzen und in `sw.js` die Versionsnummer in `CACHE = 'glamorous-trainer-v1'` erhöhen (v2, v3 …).
Die Geräte holen sich die neue Version beim nächsten Öffnen mit Internet. Die gespeicherten Lieder bleiben dabei erhalten.
