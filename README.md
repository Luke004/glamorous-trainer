# Glamorous-Trainer

Web-App für das Tanztraining: Lied hochladen, Abschnitte (Zeitpunkt + Bezeichnung) markieren und mit einem Tipp dorthin springen.
Läuft auf iPhone, Android und PC, kostenlos und ohne App Store.

Alle Lieder und Abschnitte werden **nur lokal auf dem jeweiligen Gerät** gespeichert (im Browser-Speicher). Es gibt keinen Server und kein Konto.

Bedienung am PC:

| Aktion | Maus / Tastatur |
|---|---|
| Zu Abschnitt springen | Klick auf Abschnitt, `↑`/`↓`, Ziffern `1`–`9` |
| Play / Pause | Play-Knopf oder `Leertaste` |
| Spulen | Auf die Zeitleiste klicken/ziehen, `←`/`→` (5 s), mit `Shift` 1 s |
| Neuer Abschnitt / neues Lied | Plus-Knopf oder `N` |
| Umbenennen, Löschen, Zeitpunkt verschieben | Rechtsklick oder `⋯` beim Überfahren mit der Maus |
| Zurück zur Liedauswahl | `Esc` |

## Auf dem iPhone installieren

1. Link in **Safari** öffnen.
2. **Teilen**-Symbol → **„Zum Home-Bildschirm“** → **Hinzufügen**.
3. Ab jetzt die App immer über das Icon auf dem Home-Bildschirm öffnen. Sie läuft dann im Vollbild und auch offline.

Wichtig: Die App auf dem Home-Bildschirm und Safari haben **getrennte Speicher**. Lieder deshalb immer in der installierten App hochladen.

Bedienung per Touch:

- **Abschnitt antippen**: zur Stelle springen (spielt erst nach Tipp auf Play)
- **Blaue Linie**: Finger auf die Zeitleiste legen und verschieben
- **Nach links wischen** oder **gedrückt halten**: Optionen (Zeitpunkt auf aktuelle Position setzen, Umbenennen, Löschen)

## Abschnitte sichern und teilen (Export / Import)

Im Menü eines Liedes (gedrückt halten / Rechtsklick / `⋯`, oder Wischen → „Mehr“):

- **Abschnitte exportieren**: Erstellt eine kleine Datei `<Titel> - Abschnitte.json` mit allen Zeitpunkten und Bezeichnungen (ohne Musik).
  iPhone: Teilen-Menü öffnet sich (z. B. WhatsApp oder „In Dateien sichern“). PC: Datei wird heruntergeladen.
- **Abschnitte importieren**: Datei auswählen. Hat das Lied schon Abschnitte, kann man **Ergänzen** (doppelte werden übersprungen) oder **Ersetzen** wählen.

So gibst du deine Abschnitte an die Gruppe weiter: MP3 + Export-Datei schicken → jedes Mitglied legt das Lied an und importiert die Abschnitte.
Die Zeitpunkte passen nur, wenn alle **dieselbe Audiodatei** verwenden.

## Wann Daten verloren gehen

Daten werden gelöscht, wenn man die App vom Home-Bildschirm entfernt oder die Website-Daten des Browsers löscht (nicht beim reinen Cache-Leeren).
Originale MP3s aufheben und ab und zu die Abschnitte exportieren.
