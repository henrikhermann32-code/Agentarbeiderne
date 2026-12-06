import type { ThemeSetArgs, ThemeSound } from 'claude-code'

import type { Skift } from '../types'
import { makeColors } from './make-colors.js'

// Betonggrått og signalfarger om dagen, asfalt og arbeidslys om natta.
const { theme, problems } = makeColors({
  label: 'Byggeplass',
  roles: { accent: '#e8710a', danger: '#c62828', success: '#2e7d32', warning: '#d9a400', pro: '#2f6db5' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#e2dfd8',
        'surface-1': '#e9e6e0',
        'surface-2': '#f2f0eb',
        'text-primary': '#1f1d1a',
        'text-secondary': '#45413b',
        'text-muted': '#5c574f',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#15171a',
        'surface-1': '#1c1f23',
        'surface-2': '#23272c',
        'surface-3': '#292d33',
        'text-primary': '#f1ede4',
        'text-secondary': '#cfc9bd',
        'text-muted': '#a9a397',
      },
    },
  },
})

/** Linjen som ville stoppet Desktop fra å tegne temaet, om noen. */
export const UNPAINTED = problems.find(line => line.startsWith("Desktop won't paint"))

export const SCENE_NAME = 'byggeplass'

// Lyden av en byggeplass langt unna: dyp maskinsurr og spredte hammerslag.
// Svak med vilje; den spiller først når du trykker på høyttaleren i tittellinja.
export const SOUND: ThemeSound = {
  ambience: {
    layers: [
      { wave: 'brown', drone: true, gain: 0.12, filter: { type: 'lowpass', hz: 260, to: 420 } },
      { wave: 'saw', drone: true, notes: [55], gain: 0.03, filter: { type: 'lowpass', hz: 140 }, tremolo: { hz: 0.15, depth: 0.5 } },
      { wave: 'white', scatter: 0.35, attack: 0.002, release: 0.06, gain: 0.07, filter: { type: 'bandpass', hz: 1400 }, pan: -0.4 },
      { wave: 'triangle', scatter: 0.12, notes: [196, 220, 247], attack: 0.002, release: 0.25, gain: 0.05, filter: { type: 'bandpass', hz: 900 }, pan: 0.5 },
    ],
    reverb: 0.35,
  },
  cues: {
    send: { layers: [{ wave: 'triangle', notes: ['G4'], attack: 0.005, release: 0.15, gain: 0.25 }] },
    tool: { layers: [{ wave: 'white', attack: 0.002, release: 0.04, gain: 0.12, filter: { type: 'bandpass', hz: 1800 } }] },
    compact: { layers: [{ wave: 'pink', attack: 0.05, release: 0.6, gain: 0.2, filter: { type: 'lowpass', hz: 400, to: 2200 } }] },
    done: { layers: [{ wave: 'bell', notes: ['C5', 'G5'], step: 0.14, release: 1.2, gain: 0.3 }], reverb: 0.3 },
    ask: { layers: [{ wave: 'bell', notes: ['A4', 'E5'], step: 0.1, release: 0.8, gain: 0.25 }] },
    error: { layers: [{ wave: 'square', notes: ['E3', 'C3'], step: 0.16, release: 0.25, gain: 0.15, filter: { type: 'lowpass', hz: 900 } }] },
    // Klikk på bakgrunnen slår på stål: lavt til venstre, høyt til høyre.
    click: { layers: [{ wave: 'bell', notes: ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5'], release: 0.7, gain: 0.25 }], reverb: 0.25 },
  },
}

// Arbeidsordre: gult skilt med sperrebånd øverst. Båndet gjentas bortover,
// og resten av skiltet er gult; teksten står under båndet.
const WORK_ORDER: NonNullable<NonNullable<ThemeSetArgs['style']>['UserMessage']> = {
  backgroundColor: '#f6c945',
  color: '#1d1a14',
  padding: 12,
  paddingTop: 22,
  shadow: { y: 2, blur: 6, color: '#0004' },
  fill: {
    vector: {
      viewBox: 40,
      slice: [10, 0, 0, 0],
      repeat: true,
      paths: [
        { d: 'M0 0H40V40H0Z', color: '#f6c945' },
        { d: 'M0 10L10 0H20L10 10ZM20 10L30 0H40L30 10Z', color: '#1d1a14' },
      ],
    },
  },
}

// Svarene står på blåkopi: et svakt rutenett som følger lyst og mørkt modus.
const BLUEPRINT: NonNullable<NonNullable<ThemeSetArgs['style']>['AssistantMessage']> = {
  backgroundColor: 'surface-1',
  radius: 6,
  padding: 14,
  fill: {
    vector: {
      viewBox: 24,
      size: [24, 24],
      repeat: true,
      paths: [{ d: 'M0 0.5H24M0.5 0V24', strokeWidth: 1, color: 'surface-2' }],
    },
  },
}

const STYLE: NonNullable<ThemeSetArgs['style']> = {
  Heading: { fontWeight: 'bold', letterSpacing: 0.5 },
  UserMessage: WORK_ORDER,
  AssistantMessage: BLUEPRINT,
  ToolUse: {
    fontFamily: ['mono'],
    backgroundColor: 'surface-2',
    borderColor: '#e8710a',
    borderWidth: 1,
    radius: 3,
    paddingX: 8,
  },
}

// En enklere stil uten tegninger, for en versjon som ikke tar imot fill.
const PLAIN_STYLE: NonNullable<ThemeSetArgs['style']> = {
  ...STYLE,
  UserMessage: { backgroundColor: '#f6c945', color: '#1d1a14', borderColor: '#1d1a14', borderWidth: 2, radius: 4, padding: 12 },
  AssistantMessage: { backgroundColor: 'surface-1', radius: 6, padding: 14 },
}

function scheme(shift: Skift): Pick<ThemeSetArgs, 'overrideColorScheme'> {
  if (shift === 'dag') {
    return { overrideColorScheme: 'light' }
  }
  if (shift === 'natt') {
    return { overrideColorScheme: 'dark' }
  }

  return {}
}

/** Temaene som prøves i rekkefølge: alt, enklere stil, uten lyd, uten stil, bare farger. */
export function looks(shift: Skift): readonly ThemeSetArgs[] {
  const base: ThemeSetArgs = { colors: theme, backdrop: { scene: SCENE_NAME }, ...scheme(shift) }

  return [
    { ...base, style: STYLE, sound: SOUND },
    { ...base, style: PLAIN_STYLE, sound: SOUND },
    { ...base, style: PLAIN_STYLE },
    base,
    { colors: theme, ...scheme(shift) },
  ]
}

export const SHIFT_TEXT: Readonly<Record<Skift, string>> = {
  auto: 'følger systemet',
  dag: 'dagskift (lyst)',
  natt: 'nattskift (mørkt)',
}
