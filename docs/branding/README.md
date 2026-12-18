# Branding: JulsKitchen

## Logo

`logo.png`: Panda mit rosa Schleife, der eine Erdbeere isst, im runden anthrazitfarbenen Emblem mit Lila-Ring (2048 × 2048, transparenter Hintergrund). Erzeugt mit fal.ai (google/nano-banana-3), Entwurf 3 aus `logo-entwuerfe/`. Für Favicon und App-Icons werden daraus verkleinerte Fassungen abgeleitet.

## Farben

Die Seite ist ausschließlich dunkel. Jede Farbe existiert genau einmal als Design-Token (CSS-Variable). Komponenten verwenden nur die semantischen Tokens und nie Hex-Werte, damit eine Farbänderung an einer einzigen Stelle passiert.

| Token | Wert | Verwendung |
| :-- | :-- | :-- |
| `--color-bg` | `#18161B` | Seitenhintergrund |
| `--color-surface` | `#232027` | Karten, Flächen |
| `--color-surface-raised` | `#2E2A33` | Hervorgehobene Flächen, Hover |
| `--color-border` | `#3A3540` | Linien, Rahmen |
| `--color-text` | `#F3EEF4` | Fließtext |
| `--color-text-muted` | `#B5ACB8` | Nebentext |
| `--color-primary` | `#F49AC1` | Rosa (Schleife): Hauptakzent, Überschriften, Buttons |
| `--color-secondary` | `#B79CF2` | Lila: zweiter Akzent, Links, Fokus |
| `--color-strawberry` | `#E5484D` | Erdbeerrot: Sterne, Warnungen, Löschen |
| `--color-leaf` | `#6CC48A` | Blattgrün: abgehakt, Erfolg |

## Schriften

Selbst gehostet über Fontsource. Es gibt keine Requests an Google Fonts (DSGVO).

- **Überschriften:** Fraunces mit den Achsen `SOFT 100` und `WONK 1`, Gewicht um 600
- **Fließtext und Oberfläche:** M PLUS Rounded 1c, 400 und 500

Auch die Schriften sind Tokens (`--font-heading`, `--font-body`).
