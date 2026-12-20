# JulsKitchen

Die persönliche Rezepte-Website der **Autorin**: Sie veröffentlicht ihre Rezepte, Besucher lesen und bewerten sie.

## Language

**Autorin**:
Ein **Konto** mit dem Recht, **Rezepte**, Katalog, Seiten und **Mitglieder** zu verwalten; allen voran Jul. Es kann mehrere geben: Eine Autorin macht ein **Mitglied** zur Autorin oder stuft eine andere zurück, nie sich selbst. Eine Autorin gibt keine **Bewertungen** ab.
_Avoid_: Admin, Betreiberin, User

**Besucher**:
Jede Person, die die Seite aufruft, mit oder ohne **Konto**; liest **Rezepte**.
_Avoid_: Nutzer, User, Gast, Kunde

**Mitglied**:
Ein **Besucher** mit eigenem **Konto**; nur Mitglieder geben **Bewertungen** ab. Führt wie die **Autorin** eine **Merkliste**, **Notizen** und eine **Einkaufsliste**. Veröffentlicht selbst keine **Rezepte**.
_Avoid_: Nutzer, User, Abonnent, Follower

**Konto**:
Der Zugang eines **Mitglieds** oder der **Autorin**, bestehend aus bestätigter E-Mail-Adresse, Passwort und **Benutzername**.
_Avoid_: Account, Profil, Login

**Einladung**:
Ein **Konto**, das eine **Autorin** für eine E-Mail-Adresse anlegt, noch ohne Passwort; die eingeladene Person legt es über den Link in der Mail fest und bestätigt damit die Adresse. Unangenommen verfällt sie wie jedes unbestätigte Konto nach 7 Tagen.
_Avoid_: Invite, Freischaltung

**Rezept**:
Ein von der **Autorin** verfasstes Gericht samt Anleitung, das auf der Seite veröffentlicht wird; besteht aus **Zutatengruppen** mit **Rezeptzutaten** für eine **Grundportionenzahl** und aus **Zubereitungsschritten**, gehört zu einer **Kategorie** und trägt beliebig viele **Tags**.
_Avoid_: Eintrag, Post, Beitrag

**Zubereitungsschritt**:
Ein nummerierter Arbeitsschritt eines **Rezepts**, optional mit eigenem Foto.
_Avoid_: Anleitung, Step, Arbeitsschritt

**Kategorie**:
Die Art des Gerichts, etwa „Hauptgericht“ oder „Dessert“; jedes **Rezept** hat genau eine.
_Avoid_: Rubrik, Gang, Typ

**Kategoriebild**:
Das quadratisch zugeschnittene Bild einer **Kategorie**, das auf der Startseite ihren Kreis füllt; ohne Kategoriebild bleibt der Kreis leer. Höchstens eines pro Kategorie, ein neues ersetzt das alte.
_Avoid_: Kategorie-Icon, Kategoriefoto

**Tag**:
Ein frei vergebenes Merkmal eines **Rezepts**, etwa „vegetarisch“ oder „schnell“; ein Rezept kann beliebig viele haben.
_Avoid_: Label, Schlagwort, Kategorie

**Nährwerte**:
Energie, Eiweiß, Fett und Kohlenhydrate pro Portion eines **Rezepts**, berechnet aus den **Rezeptzutaten** und den Nährwerten ihrer **Zutaten**.
_Avoid_: Nährstoffe, Makros, Kalorien

**Bewertung**:
Das Urteil eines **Mitglieds** über ein einzelnes **Rezept**: 1 bis 5 Sterne, ohne Text. Pro Mitglied und Rezept gibt es höchstens eine.
_Avoid_: Rating, Review, Vote, Kommentar

**Durchschnittsbewertung**:
Der Mittelwert aller **Bewertungen** eines **Rezepts**, zusammen mit ihrer Anzahl.
_Avoid_: Score, Gesamtnote

## Zutaten

**Zutat**:
Ein Lebensmittel im gemeinsamen, von der **Autorin** gepflegten Katalog, auf das sich **Rezepte** beziehen, etwa „Weizenmehl“; gehört zu genau einer **Abteilung** und kennt ihre **Umrechnungen** und ihre Nährwerte pro 100 g.
_Avoid_: Produkt, Artikel, Lebensmittel

**Zutatengruppe**:
Ein benannter Abschnitt der **Rezeptzutaten** eines **Rezepts**, etwa „Für den Teig“; ein Rezept ohne Unterteilung hat genau eine unbenannte.
_Avoid_: Zutatenblock, Komponente

**Rezeptzutat**:
Eine Zeile in einem **Rezept**: eine **Zutat** mit Menge und **Einheit**, etwa „200 g Weizenmehl“; die Menge darf fehlen („Salz nach Geschmack“).
_Avoid_: Zutatenzeile, Position

**Einheit**:
Das Maß einer Menge, etwa g, ml, EL, Stück oder Prise.
_Avoid_: Maßeinheit, Unit

**Umrechnung**:
Der zutatenabhängige Faktor zwischen zwei **Einheiten**, etwa „1 EL Weizenmehl = 8 g“; Umrechnungen innerhalb von Gewicht oder Volumen gelten für jede **Zutat**.
_Avoid_: Dichte, Konvertierung

**Abteilung**:
Der Bereich im Supermarkt, in dem eine **Zutat** liegt, etwa „Obst & Gemüse“ oder „Kühlregal“; ordnet die **Einkaufsliste**.
_Avoid_: Kategorie, Regal, Gang

**Grundportionenzahl**:
Die Portionenzahl, für die die Mengen eines **Rezepts** angegeben sind; Grundlage für das Umrechnen auf andere Portionenzahlen.
_Avoid_: Standardportionen, Servings

## Persönliches eines Kontos

**Benutzername**:
Der Name, unter dem die Seite ein **Konto** zeigt, statt seiner E-Mail-Adresse; angemeldet wird weiter mit der E-Mail-Adresse. 3–24 Zeichen aus Buchstaben, Ziffern, Punkt, Unterstrich und Bindestrich, eindeutig ohne Rücksicht auf Groß- und Kleinschreibung. Wird bei der Registrierung gewählt, von einem Konto ohne Benutzernamen (etwa nach einer **Einladung**) vor allem anderen nach der Anmeldung; danach nicht mehr änderbar.
_Avoid_: Username, Nickname, Anzeigename

**Profilbild**:
Das runde, quadratisch zugeschnittene Foto eines **Kontos** (**Mitglied** oder **Autorin**); ohne Profilbild steht der erste Buchstabe des **Benutzernamens**. Höchstens eines pro Konto, ein neues ersetzt das alte.
_Avoid_: Avatar, Profilfoto, Benutzerbild

**Status**:
Ein selbst geschriebener kurzer Text (bis 80 Zeichen, Emojis erlaubt) eines **Kontos**, etwa „👩‍🍳 Backe gerade Käsekuchen“; optional, höchstens einer pro Konto.
_Avoid_: Statusmeldung, Bio, Stimmung

**Merkliste**:
Die **Rezepte**, die sich ein **Konto** (**Mitglied** oder **Autorin**) zum Nachkochen vorgemerkt hat.
_Avoid_: Favoriten, Lesezeichen, Sammlung

**Notiz**:
Ein privater Freitext eines **Kontos** (**Mitglied** oder **Autorin**) zu einem **Rezept**, nur für dieses Konto sichtbar; höchstens eine pro Konto und Rezept.
_Avoid_: Kommentar, Anmerkung

**Einkaufsliste**:
Die abhakbare, nach **Abteilungen** geordnete Liste, in der ein **Konto** (**Mitglied** oder **Autorin**) die **Rezeptzutaten** gewählter **Rezepte** seiner **Merkliste** zusammengerechnet sammelt, ergänzt um eigene Einträge.
_Avoid_: Zutatenliste, Warenkorb
