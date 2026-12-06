# Byggeplass

En mod for Claude Code som gjør økten om til en byggeplass. Agentene Claude starter er arbeidere på stillaset, Claude selv er byggeleder, og bygget i bakgrunnen vokser én etasje for hvert femte verktøykall.

## Installer

I terminalen, i en Claude Code-økt:

```
/plugin install byggeplass --marketplace henrikhermann32-code/Agentarbeiderne
```

Svar `y` når den spør om du vil legge til markedsplassen, og velg brukernivå (user), så gjelder modden i alle øktene dine.

Fra et skall:

```
claude plugin install byggeplass --marketplace henrikhermann32-code/Agentarbeiderne
```

I Desktop-appen, der `/plugin` ikke virker: klikk + ved siden av meldingsfeltet, velg Plugins, legg til markedsplassen `henrikhermann32-code/Agentarbeiderne` med Add marketplace, og trykk Add plugin.

## Hva du får

- **Panelet «Byggeplass»** med tre faner:
  - *Plassen*: byggelederen (Claude) med status og arbeiderne på stillaset. Klikk på en arbeider for oppdrag, siste handlinger og det den leverte. «Se arbeidet» åpner agentens egen samtale.
  - *Byggedagbok*: alt som har skjedd, med klokkeslett.
  - *Mannskap*: tall per fag og hva verktøyikonene betyr.
- **Arbeidere med fag** etter agenttypen: Tømrer (general-purpose), Landmåler (Explore), Arkitekt (Plan), Bas (claude-code-guide), Sjåfør (web-fetch), Lærling (fork). Andre typer får et fast fag ut fra navnet. Verktøyet i hånda viser hva de gjør: 🔨 kommando, 📐 leser, 🔦 søker, 🧱 skriver, 🚚 henter fra nettet, ☕ pause.
- **Byggekort under hvert verktøykall** i samtalen: hvem som gjorde det, hva det var, murstein for linjene som ble lagt til og fjernet, og status.
- **Et lite bygg ved meldingsfeltet**, et varselbånd over det mens noen jobber, en linje i statuslinja og varsler når en etasje er reist eller en arbeider er ferdig.
- **Tema i Desktop og mobilappen**: levende bakgrunn med tårnkran og et bygg som vokser, arbeiderne på dekkene og byggelederen ved brakka. Klikk på himmelen bak samtalen, så kjører krana dit. Meldingene dine er gule arbeidsordre med sperrebånd, og svarene står på blåkopi.
- **Lyd** når du slår den på med høyttaleren i tittellinja: dempet maskinsurr og spredte hammerslag, og bjeller når Claude er ferdig.

## Kommandoer

- `/byggeplass` åpner panelet.
- `/dagsrapport` skriver en rapport fra byggeplassen.
- `/skift dag`, `/skift natt` eller `/skift auto` bytter mellom lyst, mørkt og systemets valg.

## Hvor det virker

Panelet, båndet, byggekortene, statuslinja og kommandoene virker i terminalen, Desktop, VS Code og mobilappen. Cellen ved meldingsfeltet vises i Desktops Code-fane og i terminalen i fullskjerm. Bakgrunnen, fargene, meldingsstilen og lyden tegnes bare i Desktop og mobilappen.

## Utvikling

```
claude plugin validate .
claude plugin test .
```
