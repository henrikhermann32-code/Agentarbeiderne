// Bakgrunnen: en levende byggeplass. Bygget vokser med arbeidet, de ekte arbeiderne
// står på dekkene, byggelederen ved brakka, og krana kjører dit du klikker.
// Midten og bunnen holdes rolige der teksten og meldingsfeltet står.
// Alt står i ro i grunnmarkupen; animasjonene flytter bare fra hvileposisjonen, og
// fasen regnes ut av klokka, så en ny tegning fortsetter der den forrige var.
import type { Scene } from '../types'
import { CRANE_MOVE_MS } from './data'

const GROUND = 930
const FLOOR_H = 60
const COLUMNS = [60, 170, 280, 388]
const VESTS = ['#e8710a', '#f2b600', '#9acd32', '#ff8c1a', '#3a86d4']
const HATS = ['#f2b600', '#ffffff', '#e23b2e', '#3a86d4', '#f2b600', '#ff8c1a']
// Trallen er tegnet ved x 1250; 0 langs jibben er masta (1440), 1 er ytterst (930).
const TROLLEY_X = 1250

function safe(text: string): string {
  return text.replace(/[&<>"']/g, '')
}

function phase(nowMs: number, periodS: number, offsetS = 0): string {
  return `-${(((nowMs / 1000 + offsetS) % periodS) + periodS) % periodS}s`
}

function trolleyShift(t: number): number {
  return Math.round(1440 - t * 510 - TROLLEY_X)
}

function worker(x: number, feet: number, vest: string, hat: string, cls: string, title: string): string {
  return `<g class="${cls}"><title>${safe(title)}</title>` +
    `<circle cx="${x}" cy="${feet - 37}" r="7" fill="${hat}"/>` +
    `<rect x="${x - 7}" y="${feet - 31}" width="14" height="19" rx="3" fill="${vest}"/>` +
    `<rect x="${x - 7}" y="${feet - 23}" width="14" height="3" fill="#e9e9e9" opacity="0.8"/>` +
    `<rect x="${x - 6}" y="${feet - 12}" width="12" height="12" class="legs"/></g>`
}

export function buildScene(scene: Scene, nowMs: number): string {
  const floors = Math.max(0, scene.floors)
  const topY = GROUND - FLOOR_H * Math.max(1, floors)
  const css: string[] = []
  const parts: string[] = []

  // Bygget: grunnmur, dekker, søyler og vinduer.
  parts.push(`<rect x="50" y="${GROUND - 12}" width="370" height="12" class="slab"/>`)
  for (let i = 1; i <= floors; i++) {
    parts.push(`<rect x="60" y="${GROUND - FLOOR_H * i}" width="350" height="10" class="slab"/>`)
  }
  const colTop = floors > 0 ? topY - 30 : GROUND - 40
  for (const x of COLUMNS) {
    parts.push(`<rect x="${x}" y="${colTop}" width="20" height="${GROUND - colTop}" class="con"/>`)
    parts.push(`<path d="M${x + 5} ${colTop}V${colTop - 22}M${x + 15} ${colTop}V${colTop - 22}" class="rebar"/>`)
  }
  const windows: string[] = []
  for (let i = 1; i < floors; i++) {
    const y = GROUND - FLOOR_H * i + 18
    for (const x of [95, 205, 315]) {
      windows.push(`<rect x="${x}" y="${y}" width="50" height="30" class="win"/>`)
    }
  }
  if (windows.length > 0) {
    parts.push(`<g class="glow">${windows.join('')}</g>`)
  }

  // Stillaset følger bygget opp, med nett over de øverste etasjene.
  const scaffoldTop = Math.min(GROUND - 80, topY - 40)
  const poles: string[] = [`M420 ${GROUND}V${scaffoldTop}`, `M470 ${GROUND}V${scaffoldTop}`]
  for (let y = GROUND - 50; y >= scaffoldTop; y -= 50) {
    poles.push(`M420 ${y}H470`)
    if ((GROUND - y) % 100 === 50) {
      poles.push(`M420 ${y + 50}L470 ${y}`)
    }
  }
  parts.push(`<path class="pole" d="${poles.join('')}"/>`)
  const netH = Math.min(220, GROUND - scaffoldTop - 40)
  if (netH > 0) {
    parts.push(`<rect x="416" y="${scaffoldTop}" width="58" height="${netH}" class="net"/>`)
  }

  // Arbeiderne: én for hver agent i arbeid, fordelt på dekkene.
  scene.crew.forEach((member, k) => {
    const floor = floors > 0 ? 1 + (k % floors) : 0
    const feet = floor > 0 ? GROUND - FLOOR_H * floor : GROUND - 12
    const x = 82 + (member.seed % 120)
    const dist = 90 + (member.seed % 7) * 25
    const dir = member.seed % 2 === 0 ? 1 : -1
    const shift = Math.max(-x + 70, Math.min(390 - x, dir * dist))
    const period = 12 + (member.seed % 11)
    const vest = VESTS[member.seed % VESTS.length] ?? '#e8710a'
    const hat = HATS[(member.seed >>> 3) % HATS.length] ?? '#f2b600'
    css.push(`.w${k}{animation:w${k} ${period}s ease-in-out infinite alternate;animation-delay:${phase(nowMs, 2 * period, member.seed % 50)}}`)
    css.push(`@keyframes w${k}{from{transform:translateX(0)}to{transform:translateX(${shift}px)}}`)
    parts.push(worker(x, feet, vest, hat, `w${k}`, member.title))
  })

  // Brakka og byggelederen med hvit hjelm.
  const hut =
    `<rect x="490" y="872" width="110" height="58" rx="3" class="hut"/>` +
    `<rect x="498" y="884" width="34" height="20" rx="2" class="win"/>` +
    `<rect x="560" y="886" width="22" height="44" class="door"/>` +
    `<rect x="490" y="866" width="110" height="8" class="hutroof"/>`
  css.push(scene.isLeaderActive
    ? `.lead{animation:lead 9s ease-in-out infinite alternate;animation-delay:${phase(nowMs, 18)}}`
    : '.lead{animation:none}')
  css.push('@keyframes lead{from{transform:translateX(0)}to{transform:translateX(-120px)}}')
  const leader = worker(630, GROUND, '#e8710a', '#ffffff', 'lead', scene.isLeaderActive ? 'Byggeleder (Claude) i arbeid' : 'Byggeleder (Claude) tar en pause')

  // Krana: kjører selv til du klikker, deretter dit du klikket.
  let trolleyCss: string
  if (scene.craneAt === 0) {
    trolleyCss = `.trolley{animation:trolley 46s ease-in-out infinite alternate;animation-delay:${phase(nowMs, 92)}}`
  } else {
    const from = trolleyShift(scene.craneFrom)
    const to = trolleyShift(scene.craneTo)
    const since = nowMs - scene.craneAt
    trolleyCss = since < CRANE_MOVE_MS
      ? `.trolley{animation:move ${CRANE_MOVE_MS / 1000}s ease-in-out forwards;animation-delay:-${Math.max(0, since) / 1000}s}` +
        `@keyframes move{from{transform:translateX(${from}px)}to{transform:translateX(${to}px)}}`
      : `.trolley{transform:translateX(${to}px)}`
  }
  css.push(trolleyCss)

  const style = `
.s1{stop-color:#bcd6e6}.s2{stop-color:#e9eef0}
.sun{fill:#fff6d8;opacity:0.9}
.cloud{fill:#ffffff;opacity:0.75;animation:drift 160s linear infinite;animation-delay:${phase(nowMs, 160)}}
.cloud2{animation-duration:220s;animation-delay:${phase(nowMs, 220, 90)}}
.star{fill:#ffffff;opacity:0}
.city{fill:#9fb0bb;opacity:0.45}
.ground{fill:#b8b1a4}
.gravel{fill:#9c9486}
.con{fill:#b9b5ac}
.slab{fill:#a7a399}
.rebar{stroke:#8a5a3c;stroke-width:2;fill:none}
.pole{stroke:#7d848c;stroke-width:4;fill:none}
.net{fill:#e8710a;opacity:0.28}
.win{fill:#8ea6b5;opacity:0.35}
.hut{fill:#e8710a}
.hutroof{fill:#c4511c}
.door{fill:#3d4248}
.lat{stroke:#f2b600;stroke-width:5;fill:none}
.crane{fill:#f2b600}
.tie{stroke:#6b6f75;stroke-width:3;fill:none}
.cab{fill:#3d4248}
.wt{fill:#7a7f86}
.cable{stroke:#4a4f55;stroke-width:3}
.beam{fill:#c4511c}
.legs{fill:#3d4248}
.beacon{fill:#e23b2e;animation:beacon 2.4s ease-in-out infinite;animation-delay:${phase(nowMs, 2.4)}}
.flood{fill:#ffd27a;opacity:0}
.stripe{fill:#f2b600}
.stripe2{fill:#2b2b2b}
.hoist{animation:hoist 23s ease-in-out infinite alternate;animation-delay:${phase(nowMs, 46)};transform-origin:1250px 196px}
.lift{animation:lift 23s ease-in-out infinite alternate;animation-delay:${phase(nowMs, 46)}}
.sway{animation:sway 7s ease-in-out infinite alternate;animation-delay:${phase(nowMs, 14)};transform-origin:1250px 196px}
.glow{animation:glow 6s ease-in-out infinite alternate;animation-delay:${phase(nowMs, 12)}}
${css.join('\n')}
@keyframes drift{from{transform:translateX(-400px)}to{transform:translateX(2000px)}}
@keyframes trolley{from{transform:translateX(0)}to{transform:translateX(-300px)}}
@keyframes hoist{from{transform:scaleY(1)}to{transform:scaleY(0.62)}}
@keyframes lift{from{transform:translateY(0)}to{transform:translateY(-104px)}}
@keyframes sway{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}
@keyframes beacon{0%{opacity:0.3}50%{opacity:1}100%{opacity:0.3}}
@keyframes glow{from{opacity:0.55}to{opacity:0.9}}
@media (max-aspect-ratio: 3/2){.bld{transform:translateX(90px)}.crn{transform:translateX(-40px)}}
@media (max-aspect-ratio: 13/10){.bld{transform:translateX(170px)}.crn{transform:translateX(-120px)}}
@media (max-aspect-ratio: 11/10){.bld{transform:translateX(270px)}.crn{transform:translateX(-220px)}}
@media (max-aspect-ratio: 9/10){.bld{transform:translateX(370px)}.crn{transform:translateX(-300px)}}
@media (prefers-color-scheme: dark){
.s1{stop-color:#0b111b}.s2{stop-color:#1b2433}
.sun{fill:#e9e4d4;opacity:0.85}
.cloud{fill:#3a4558;opacity:0.35}
.star{opacity:0.7}
.city{fill:#2a3444;opacity:0.8}
.ground{fill:#26282b}
.gravel{fill:#1f2123}
.con{fill:#5d5a55}
.slab{fill:#4e4b47}
.pole{stroke:#5c636b}
.net{opacity:0.22}
.win{fill:#ffcf70;opacity:0.7}
.hut{fill:#b8560a}
.lat{stroke:#d9a300}
.crane{fill:#d9a300}
.tie{stroke:#4a4f55}
.cab{fill:#20242a}
.flood{opacity:0.13}
}`

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice">
<style>${style}</style>
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s1"/><stop offset="1" class="s2"/></linearGradient>
<pattern id="hz" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="20" height="40" class="stripe"/><rect x="20" width="20" height="40" class="stripe2"/></pattern>
</defs>
<rect width="1600" height="1000" fill="url(#sky)"/>
<circle cx="640" cy="120" r="42" class="sun"/>
<g><circle cx="560" cy="90" r="2" class="star"/><circle cx="720" cy="160" r="1.6" class="star"/><circle cx="880" cy="70" r="2" class="star"/><circle cx="1040" cy="130" r="1.5" class="star"/><circle cx="420" cy="220" r="1.4" class="star"/><circle cx="1180" cy="60" r="1.8" class="star"/><circle cx="640" cy="300" r="1.3" class="star"/><circle cx="960" cy="250" r="1.5" class="star"/></g>
<g class="cloud"><ellipse cx="300" cy="120" rx="90" ry="26"/><ellipse cx="350" cy="104" rx="60" ry="26"/><ellipse cx="250" cy="112" rx="50" ry="20"/></g>
<g class="cloud cloud2"><ellipse cx="200" cy="260" rx="110" ry="24"/><ellipse cx="260" cy="244" rx="64" ry="24"/></g>
<path class="city" d="M0 930V860H60V820H110V870H170V800H230V850H300V880H380V840H440V900H520V870H600V905H700V880H800V900H900V870H980V890H1060V850H1120V880H1200V830H1260V870H1340V845H1400V880H1480V860H1600V930Z"/>
<rect y="925" width="1600" height="75" class="ground"/>
<rect y="925" width="1600" height="8" class="gravel"/>
<g class="bld">
<polygon class="flood" points="${700},${Math.max(300, topY)} 120,930 680,930"/>
<rect x="696" y="${Math.max(300, topY)}" width="8" height="${GROUND - Math.max(300, topY)}" class="cab"/>
<rect x="680" y="${Math.max(300, topY) - 12}" width="40" height="14" rx="3" class="cab"/>
${parts.join('\n')}
${hut}
${leader}
<rect x="40" y="904" width="440" height="22" fill="url(#hz)"/>
<rect x="60" y="926" width="8" height="6" class="cab"/><rect x="300" y="926" width="8" height="6" class="cab"/>
</g>
<g class="crn">
<polygon class="flood" points="1450,200 1230,930 1570,930"/>
<path class="lat" d="M1430 930V200M1470 930V200M1430 930L1470 890L1430 850L1470 810L1430 770L1470 730L1430 690L1470 650L1430 610L1470 570L1430 530L1470 490L1430 450L1470 410L1430 370L1470 330L1430 290L1470 250L1430 210"/>
<rect x="1418" y="924" width="64" height="10" class="cab"/>
<path class="lat" d="M1470 176H900M1470 196H900M1470 176L1440 196L1410 176L1380 196L1350 176L1320 196L1290 176L1260 196L1230 176L1200 196L1170 176L1140 196L1110 176L1080 196L1050 176L1020 196L990 176L960 196L930 176L900 196"/>
<path class="lat" d="M1470 176H1570M1470 196H1570"/>
<rect x="1522" y="196" width="46" height="44" class="wt"/>
<path class="crane" d="M1440 176L1450 100L1460 176Z"/>
<path class="tie" d="M1450 104L900 176M1450 104L1570 176"/>
<rect x="1424" y="198" width="52" height="34" rx="4" class="cab"/>
<rect x="1432" y="204" width="20" height="14" rx="2" class="win"/>
<circle cx="1450" cy="98" r="7" class="beacon"/>
<g class="trolley">
<rect x="1234" y="194" width="32" height="10" rx="2" class="cab"/>
<g class="sway">
<g class="hoist"><line x1="1250" y1="204" x2="1250" y2="470" class="cable"/></g>
<g class="lift">
<path d="M1250 470L1196 500M1250 470L1304 500" class="tie"/>
<rect x="1180" y="500" width="140" height="14" class="beam"/>
<rect x="1186" y="514" width="128" height="12" class="beam" opacity="0.85"/>
</g>
</g>
</g>
</g>
</svg>`
}
