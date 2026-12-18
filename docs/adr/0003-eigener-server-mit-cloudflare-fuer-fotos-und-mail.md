# Eigener Server per Coolify, Postgres auf nexus, Fotos und E-Mail bei Cloudflare

Die App läuft als Docker-Container, den Coolify (Steuerung auf `netbird-coolify`) auf den Server „Webserver“ (`netbird-web`, 195.62.33.150) deployt. Sie ist unter `julskitchen.lunashare.app` erreichbar, das bestehende Wildcard-DNS von `lunashare.app` zeigt bereits dorthin. Die Daten liegen in einer eigenen Datenbank auf dem gemeinsamen Postgres-18-Server `nexus` (`netbird-db`), der nur über NetBird erreichbar ist (100.109.113.167:5432). Fotos liegen in Cloudflare R2, E-Mails gehen über Cloudflare Email Service per SMTP. So läuft die Seite auf der vorhandenen eigenen Infrastruktur wie die übrigen privaten Projekte. Ein voll serverloses Setup auf Cloudflare (Workers, D1) wurde verworfen. Für Fotos und Mail bleibt Cloudflare zuständig, damit der Server keine Dateien halten und keinen Mailversand betreiben muss.

## Consequences

- Der SMTP-Versand von Cloudflare ist Beta, setzt den Workers-Paid-Plan voraus und spricht nur Port 465 mit implizitem TLS.
- `lunashare.app` empfängt seine Mails über Proton Mail (MX, SPF, DMARC `p=quarantine`). Damit dieses Setup unberührt bleibt, verschickt die Seite von der eigenen Subdomain `julskitchen.lunashare.app` aus.
- Die öffentliche Foto-Domain muss eine Ebene unter `lunashare.app` liegen (`julskitchen-media.lunashare.app`). Das kostenlose Universal-SSL deckt nur eine Subdomain-Ebene ab.
- NetBird baut Peer-Verbindungen bei Bedarf auf. Die erste Datenbankverbindung nach einer Ruhephase kann deshalb fehlschlagen oder hängen, und die App muss Verbindungen neu versuchen.

_Decided 2026-12-18 · meyden92_
