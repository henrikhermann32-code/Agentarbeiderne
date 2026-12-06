<div align="center">

# 🏗️ Agentarbeiderne

**Claude Code som byggeplass.**
Agentene er arbeidere på stillaset, Claude er byggeleder, og bygget vokser mens dere jobber.

![Byggeplassen: tårnkran som løfter stålbjelker, et bygg under oppføring med arbeidere på dekkene og byggelederen ved brakka](docs/byggeplass.svg)

<sub>Scenen over er den samme som tegnes bak samtalen i Desktop. Den følger lyst og mørkt modus.</sub>

</div>

## Kom i gang

**Desktop-appen:** klikk **+** ved meldingsfeltet → **Plugins** → **Add marketplace** → skriv `henrikhermann32-code/Agentarbeiderne` → **Add plugin**. Åpne en ny økt.

**Terminalen**, i en Claude Code-økt:

```
/plugin install byggeplass --marketplace henrikhermann32-code/Agentarbeiderne
```

Svar `y` på markedsplassen og velg **user**, så er byggeplassen med i alle øktene dine.

**Fra et skall:**

```
claude plugin install byggeplass --marketplace henrikhermann32-code/Agentarbeiderne
```

## Hva du får

### 🌆 Byggeplassen bak samtalen (Desktop og mobil)

- Bygget vokser fra grunnmur til 12 etasjer. Hver etasje krever litt flere verktøykall enn den forrige, så toppen nås etter en lang arbeidsdag.
- Hver agent som jobber står som en arbeider med hjelm og refleksvest på dekkene. Hold pekeren over en, så ser du hvem det er.
- Byggelederen (Claude) står ved brakka med hvit hjelm og går fram og tilbake når den jobber.
- **Klikk på himmelen, så kjører krana dit.** Med lyden på slår du samtidig på stål: lavt til venstre, høyt til høyre.
- Om natta er det stjerner, opplyste vinduer og lyskastere.

### 📋 Panelet «Byggeplass»

Åpner seg første gang en agent starter, og ellers med `/byggeplass`. I terminalen ser det omtrent slik ut:

```
▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚▚
🏗️ Byggeplass                 4 etasjer · 63 kall · 12 min
Etasje 5 ▕██████████░░░░░░░░▏ 12 kall igjen
[ Plassen ]  [ Byggedagbok ]  [ Mannskap ]

⛑️🔨 Byggeleder (Claude) · Kjører Kjør testene

I arbeid (2)
═══👷🔦═════════ Landmåler 1 · Explore            18 s
   Søker etter IfcWall
═════════👷‍♀️🧱═══ Tømrer 1 · general-purpose       41 s
   Endrer ifc.py

Ferdig arbeid
👷🏽🦺 ✅ Arkitekt 1 · Plan                         1 min 4 s
```

- **Plassen:** byggelederen og arbeiderne. Klikk på en arbeider for oppdraget, de siste handlingene og det den leverte. **Se arbeidet** åpner agentens egen samtale, og **Til hovedsamtalen** tar deg tilbake.
- **Byggedagbok:** alt som har skjedd, med klokkeslett.
- **Mannskap:** tall per fag og hva verktøyene betyr.
- Hold pekeren over en arbeider for et raskt kort. Hurtigtastene `1` `2` `3` bytter fane.

### 🧱 Byggekort i samtalen

Under hvert verktøykall står det hvem som gjorde det, hva det var og hvordan det gikk:

```
Edit(src/ifc.py)
  👷 Landmåler 1 · 🧱 Murer om ifc.py ▰▰▰▰▰▰▰▰▰▰▰▰ +4 −2 ✅
Bash(pytest)
  ⛑️ Byggeleder · 🔨 Maskinen kjører: Kjør testene ⏳
Agent(Finn vegger)
  ⛑️ Byggeleder · 📣 Kaller inn en landmåler: Finn vegger ✅
```

Grønn murstein er linjer lagt til, rød er linjer fjernet.

### 🚧 Rundt meldingsfeltet

- Ved siden av meldingsfeltet står et lite bygg med etasjer, fremdrift og mannskap: `🏗️4 ▰▰▰▱▱ 👷👷‍♀️`
- Over meldingsfeltet står et varselbånd mens noen jobber, med en **Vis**-knapp: `🚧 2 arbeidere · 🏗️ 4 etasjer: 👷🔦 👷‍♀️🧱`
- Statuslinja viser `🏗️ 2 i arbeid · 4 etasjer`.
- Varsler kommer når en etasje er reist og når en arbeider er ferdig.

### 🎨 Utseende og lyd (Desktop)

- Betonggrått og signaloransje om dagen, asfalt og arbeidslys om natta.
- Meldingene dine er gule arbeidsordre med sperrebånd. Svarene står på blåkopi med rutenett.
- Lyden starter når du trykker på høyttaleren i tittellinja: dempet maskinsurr og spredte hammerslag langt unna, korte lyder når Claude bruker et verktøy og en bjelle når den er ferdig.

## Mannskapet

| Agenttype | Fag |
|---|---|
| general-purpose | Tømrer |
| Explore | Landmåler |
| Plan | Arkitekt |
| claude-code-guide | Bas |
| web-fetch | Sjåfør |
| fork | Lærling |
| lagkamerat | Formann |
| alle andre | et fast fag ut fra navnet: Murer, Elektriker, Rørlegger, Kranfører … |

Arbeiderne har ulik hudtone og kjønn, så to med samme fag kan skilles fra hverandre.

## Verktøyene

| | Betyr |
|---|---|
| 🔨 | kjører kommandoer |
| 📐 | leser filer |
| 🔦 | søker |
| 🧱 | skriver og endrer |
| 🚚 | henter fra nettet |
| 📣 | kaller inn flere arbeidere |
| 🧰 | bruker en ferdighet |
| 📋 | oppdaterer arbeidslista |
| 🦺 | klar, mellom to verktøy |
| ☕ | pause |

## Kommandoer

| Kommando | Gjør |
|---|---|
| `/byggeplass` | åpner panelet |
| `/dagsrapport` | skriver en rapport: etasjer, arbeidere per fag og siste hendelser |
| `/skift dag` · `/skift natt` · `/skift auto` | lyst, mørkt eller systemets valg (uten ord: neste) |

## Hvor det virker

| | Terminal | Desktop | VS Code | Mobil |
|---|:-:|:-:|:-:|:-:|
| Panel, byggekort, bånd, statuslinje, kommandoer | ✅ | ✅ | ✅ | ✅ |
| Bygget ved meldingsfeltet | i fullskjerm | Code-fanen | | |
| Bakgrunn, farger, meldingsstil | | ✅ | | ✅ |
| Lyd | | ✅ | | |

Alle slags agenter vises: vanlige, i bakgrunnen, i arbeidsflyter og lagkamerater.

Byggeplassen følger samtalen: gjenopptar du en økt, står arbeiderne, bygget og byggedagboka der de var.

## Slå av

Åpne `/plugin` i terminalen, eller Plugins-menyen i Desktop, og slå av eller fjern **byggeplass**.

## Lisens

MIT. Se [LICENSE](LICENSE). Endringene står i [ENDRINGSLOGG.md](ENDRINGSLOGG.md).

## Utvikling

```
claude plugin validate .
claude plugin test .
```

Koden ligger i `hooks/`: `register.tsx` har hendelsene og tegningen, `scene.ts` bakgrunnen, `look.ts` farger, stil og lyd, og `data.ts` fag, verktøy og tekster. Typene for tilstanden står i `types/index.d.ts`.
