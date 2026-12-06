// Faste data og rene hjelpefunksjoner. Ingen kall på $ her.
import type { Arbeider, ArbeiderStatus, Hendelse, Plass, Scene } from '../types'

export const KEEP_DONE = 8
export const KEEP_LOG = 60
/** Etasje n krever n ganger så mange verktøykall: 5, så 10, så 15 … Toppen nås etter 390. */
export const CALLS_PER_FLOOR = 5
export const MAX_FLOORS = 12
/** Så mange arbeidere tegnes i bakgrunnsscenen. */
export const MAX_CREW_IN_SCENE = 8
export const CRANE_MOVE_MS = 5000

// Arbeiderne ser forskjellige ut, så to av samme fag kan skilles fra hverandre.
export const FIGURES: readonly string[] = [
  '👷',
  '👷‍♀️',
  '👷‍♂️',
  '👷🏻',
  '👷🏽‍♀️',
  '👷🏾',
  '👷🏼‍♂️',
  '👷🏿‍♀️',
  '👷🏽',
  '👷🏻‍♀️',
  '👷🏿',
  '👷🏾‍♂️',
]

export const LEADER_FIGURE = '⛑️'
export const LEADER_NAME = 'Byggeleder'

// Fag for de andre agenttypene, valgt fast ut fra navnet.
const ROLES: readonly string[] = [
  'Murer',
  'Elektriker',
  'Rørlegger',
  'Betongarbeider',
  'Kranfører',
  'Stillasbygger',
  'Maler',
  'Sveiser',
  'Blikkenslager',
  'Maskinfører',
  'Snekker',
  'Taktekker',
]

// Faste fag for de vanligste typene, så du kjenner dem igjen.
const FIXED_ROLE: Readonly<Record<string, string>> = {
  'general-purpose': 'Tømrer',
  Explore: 'Landmåler',
  Plan: 'Arkitekt',
  'claude-code-guide': 'Bas',
  'web-fetch': 'Sjåfør',
  fork: 'Lærling',
  teammate: 'Formann',
}

// Verktøyet arbeideren holder, etter hva agenten gjør.
export const TOOL_ICON: Readonly<Record<string, string>> = {
  Bash: '🔨',
  Read: '📐',
  Grep: '🔦',
  Glob: '🔦',
  Edit: '🧱',
  Write: '🧱',
  NotebookEdit: '🧱',
  WebFetch: '🚚',
  WebSearch: '🚚',
  Agent: '📣',
  Task: '📣',
  Skill: '🧰',
  TodoWrite: '📋',
  TaskCreate: '📋',
  TaskUpdate: '📋',
}

/** Forklaringen som står i Mannskap-fanen. */
export const TOOL_LEGEND: readonly (readonly [string, string])[] = [
  ['🔨', 'kjører kommandoer'],
  ['📐', 'leser filer'],
  ['🔦', 'søker'],
  ['🧱', 'skriver og endrer'],
  ['🚚', 'henter fra nettet'],
  ['📣', 'kaller inn flere arbeidere'],
  ['🧰', 'bruker en ferdighet'],
  ['📋', 'oppdaterer arbeidslista'],
  ['🔧', 'annet verktøy'],
  ['🦺', 'klar, mellom to verktøy'],
  ['☕', 'pause'],
]

const VERB: Readonly<Record<string, string>> = {
  Bash: 'Kjører',
  Read: 'Leser',
  Write: 'Skriver',
  Edit: 'Endrer',
  NotebookEdit: 'Endrer',
  Grep: 'Søker etter',
  Glob: 'Finner filer',
  WebFetch: 'Henter',
  WebSearch: 'Søker på nettet',
  Agent: 'Kaller inn en arbeider',
  Task: 'Kaller inn en arbeider',
  Skill: 'Bruker ferdighet',
  TodoWrite: 'Oppdaterer arbeidslista',
  TaskCreate: 'Lager oppgave',
  TaskUpdate: 'Oppdaterer oppgave',
}

export const STATUS_TEXT: Readonly<Record<ArbeiderStatus, string>> = {
  jobber: 'i arbeid',
  venter: 'pause',
  ferdig: 'ferdig',
  feilet: 'feilet',
  stoppet: 'stoppet',
}

export const STATUS_MARK: Readonly<Record<ArbeiderStatus, string>> = {
  jobber: '',
  venter: '☕',
  ferdig: '✅',
  feilet: '❌',
  stoppet: '🚧',
}

export const WAITING_TEXT: Readonly<Record<string, string>> = {
  'permission prompt': 'venter på at du godkjenner',
  'input needed': 'venter på svar fra deg',
  'dialog open': 'venter på en dialog',
  'goal proposal': 'venter på at du ser på målet',
  'sandbox request': 'venter på tilgang',
  'worker request': 'venter på en forespørsel',
}

export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }

  return h >>> 0
}

export function roleFor(type: string): string {
  return FIXED_ROLE[type] ?? ROLES[hash(type) % ROLES.length] ?? 'Tømrer'
}

export function figureFor(id: string): string {
  return FIGURES[hash(id) % FIGURES.length] ?? '👷'
}

export function clip(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim()

  return one.length > max ? `${one.slice(0, max - 1)}…` : one
}

function toolName(tool: string): string {
  if (tool.startsWith('mcp__')) {
    const [, server = '', name = tool] = tool.split('__')

    return `${name} (${server})`
  }

  return tool
}

export function summarize(tool: string, args: Record<string, unknown>): string {
  const pick = (key: string): string | undefined => {
    const value = args[key]

    return typeof value === 'string' && value.length > 0 ? value : undefined
  }
  const base = (path?: string): string | undefined =>
    path?.split('/').filter(Boolean).pop()

  let text: string | undefined
  switch (tool) {
    case 'Bash':
      text = pick('description') ?? pick('command')
      break
    case 'Read':
    case 'Write':
    case 'Edit':
      text = base(pick('file_path'))
      break
    case 'NotebookEdit':
      text = base(pick('notebook_path'))
      break
    case 'Grep':
    case 'Glob':
      text = pick('pattern')
      break
    case 'WebFetch':
      text = pick('url')
      break
    case 'WebSearch':
      text = pick('query')
      break
    case 'Agent':
    case 'Task':
      text = pick('description')
      break
    case 'Skill':
      text = pick('skill')
      break
    default:
      for (const [key, value] of Object.entries(args)) {
        if (key !== 'tool' && key !== 'tool_use_id' && key !== 'agentId' && typeof value === 'string' && value.length > 0) {
          text = value
          break
        }
      }
  }

  return clip(text ?? '', 160)
}

export function doing(tool: string | undefined, detail: string | undefined): string {
  if (!tool) {
    return ''
  }
  const verb = VERB[tool] ?? `Bruker ${toolName(tool)}`

  return detail ? `${verb} ${detail}` : verb
}

export function toolIcon(tool: string | undefined): string {
  return tool ? (TOOL_ICON[tool] ?? '🔧') : '🦺'
}

export function iconFor(worker: Arbeider): string {
  if (worker.status === 'venter') {
    return '☕'
  }
  if (worker.status !== 'jobber') {
    return '🦺'
  }

  return toolIcon(worker.tool)
}

export function nameOf(worker: Arbeider): string {
  return `${worker.role} ${worker.number}`
}

export function elapsed(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) {
    return `${s} s`
  }
  const m = Math.floor(s / 60)
  if (m < 60) {
    return `${m} min ${s % 60} s`
  }

  return `${Math.floor(m / 60)} t ${m % 60} min`
}

export function clock(ms: number): string {
  const d = new Date(ms)
  const two = (n: number): string => String(n).padStart(2, '0')

  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}

/** Verktøykall som trengs for de n første etasjene til sammen. */
export function callsForFloors(n: number): number {
  return (CALLS_PER_FLOOR * n * (n + 1)) / 2
}

export function floorsOf(toolCalls: number): number {
  let n = 0
  while (n < MAX_FLOORS && callsForFloors(n + 1) <= toolCalls) {
    n += 1
  }

  return n
}

/** Hvor langt det er kommet med neste etasje. */
export function floorProgress(toolCalls: number): { done: number; need: number; isTop: boolean } {
  const n = floorsOf(toolCalls)
  if (n >= MAX_FLOORS) {
    return { done: 1, need: 1, isTop: true }
  }

  return { done: toolCalls - callsForFloors(n), need: CALLS_PER_FLOOR * (n + 1), isTop: false }
}

export function bricks(toolCount: number): string {
  const n = Math.ceil(toolCount / 3)
  if (n === 0) {
    return 'grunnmuren er ikke støpt ennå'
  }

  return n > 8 ? `${'🧱'.repeat(8)} +${n - 8}` : '🧱'.repeat(n)
}

export function isActive(worker: Arbeider): boolean {
  return worker.status === 'jobber' || worker.status === 'venter'
}

export function spanOf(worker: Arbeider, now: number): string {
  const end = worker.endedAt ?? (isActive(worker) ? Math.max(now, worker.startedAt) : worker.startedAt)

  return elapsed(end - worker.startedAt)
}

export function trim(list: readonly Arbeider[]): Arbeider[] {
  const done = list.filter(worker => !isActive(worker))
  const drop = new Set(
    done.slice(0, Math.max(0, done.length - KEEP_DONE)).map(worker => worker.id),
  )

  return list.filter(worker => !drop.has(worker.id))
}

export function pushLog(log: readonly Hendelse[], entry: Hendelse): Hendelse[] {
  return [...log, entry].slice(-KEEP_LOG)
}

export function lanePos(frame: number, seed: number, length: number): number {
  if (length <= 0) {
    return 0
  }
  const period = 2 * length
  const k = (frame + seed) % period

  return k <= length ? k : period - k
}

export const EMPTY_PLASS: Plass = {
  startedAt: 0,
  toolCalls: 0,
  leader: 'pause',
  leaderCalls: 0,
  craneFrom: 0,
  craneTo: 0,
  craneAt: 0,
}

export const EMPTY_SCENE: Scene = {
  floors: 0,
  crew: [],
  isLeaderActive: false,
  craneFrom: 0,
  craneTo: 0,
  craneAt: 0,
}

/** Det scenen trenger, regnet ut av arbeiderne og plassen. */
export function sceneOf(agents: readonly Arbeider[], plass: Plass): Scene {
  return {
    floors: floorsOf(plass.toolCalls),
    crew: agents
      .filter(isActive)
      .slice(0, MAX_CREW_IN_SCENE)
      .map(worker => ({ id: worker.id, seed: hash(worker.id), title: `${nameOf(worker)} (${worker.type})` })),
    isLeaderActive: plass.leader === 'jobber',
    craneFrom: plass.craneFrom,
    craneTo: plass.craneTo,
    craneAt: plass.craneAt,
  }
}

export function sameScene(a: Scene, b: Scene): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Hvor krana står nå, 0 til 1 langs jibben. */
export function craneNow(plass: Plass, now: number): number {
  if (plass.craneAt === 0) {
    return 0.5
  }
  const t = Math.min(1, Math.max(0, (now - plass.craneAt) / CRANE_MOVE_MS))
  const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2

  return plass.craneFrom + (plass.craneTo - plass.craneFrom) * eased
}

/** Gjør et klikk på bakgrunnen om til et mål langs jibben, 0 ved masta og 1 ytterst. */
export function craneTargetFromClick(x: number): number {
  // Scenen er 1600 bred; jibben går fra x 1440 (masta) til 930 (ytterst).
  const sceneX = x * 1600
  const t = (1440 - sceneX) / (1440 - 930)

  return Math.min(1, Math.max(0, Math.round(t * 100) / 100))
}

/** Rapporten /dagsrapport skriver. */
export function report(agents: readonly Arbeider[], plass: Plass, log: readonly Hendelse[], now: number): string {
  const floors = floorsOf(plass.toolCalls)
  const active = agents.filter(isActive)
  const done = agents.filter(worker => worker.status === 'ferdig')
  const failed = agents.filter(worker => worker.status === 'feilet' || worker.status === 'stoppet')
  const lines: string[] = [
    '🏗️ Dagsrapport fra byggeplassen',
    '',
    `Etasjer: ${floors} av ${MAX_FLOORS} (${plass.toolCalls} verktøykall; hver etasje krever ${CALLS_PER_FLOOR} flere enn den forrige)`,
    `I gang: ${plass.startedAt > 0 ? elapsed(now - plass.startedAt) : 'ukjent'}`,
    `${LEADER_NAME} (Claude): ${plass.leaderCalls} verktøykall`,
    `Arbeidere: ${active.length} i arbeid · ${done.length} ferdig · ${failed.length} feilet eller stoppet (de siste ${KEEP_DONE} ferdige vises)`,
  ]
  const byRole = new Map<string, { count: number; calls: number; ms: number }>()
  for (const worker of agents) {
    const row = byRole.get(worker.role) ?? { count: 0, calls: 0, ms: 0 }
    row.count += 1
    row.calls += worker.toolCount
    row.ms += (worker.endedAt ?? now) - worker.startedAt
    byRole.set(worker.role, row)
  }
  if (byRole.size > 0) {
    lines.push('', 'Per fag:')
    for (const [role, row] of [...byRole.entries()].sort((a, b) => b[1].calls - a[1].calls)) {
      lines.push(`- ${role}: ${row.count} ${row.count === 1 ? 'arbeider' : 'arbeidere'} · ${row.calls} verktøykall · ${elapsed(row.ms)}`)
    }
  }
  const recent = log.slice(-8).reverse()
  if (recent.length > 0) {
    lines.push('', 'Siste i byggedagboka:')
    for (const entry of recent) {
      lines.push(`- ${clock(entry.at)} ${entry.label}: ${entry.text}`)
    }
  }

  return lines.join('\n')
}

/** Byggekortet under et verktøykall i samtalen. */
export type Kort = { icon: string; text: string; added: number; removed: number }

function lineCount(value: unknown): number {
  return typeof value === 'string' && value.length > 0 ? value.split('\n').length : 0
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function fileOf(value: unknown): string {
  return str(value)?.split('/').filter(Boolean).pop() ?? 'fil'
}

function hostOf(value: unknown): string {
  try {
    return new URL(str(value) ?? '').host || 'nettet'
  } catch {
    return 'nettet'
  }
}

export function toolCard(tool: string, input: unknown): Kort {
  const args = (input !== null && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const card = (icon: string, text: string, added = 0, removed = 0): Kort => ({ icon, text: clip(text, 120), added, removed })
  switch (tool) {
    case 'Edit':
      return card('🧱', `Murer om ${fileOf(args.file_path)}`, lineCount(args.new_string), lineCount(args.old_string))
    case 'Write':
      return card('🧱', `Reiser ny vegg: ${fileOf(args.file_path)}`, lineCount(args.content))
    case 'NotebookEdit':
      return card('🧱', `Murer om ${fileOf(args.notebook_path)}`, lineCount(args.new_source))
    case 'Read': {
      const from = typeof args.offset === 'number' ? args.offset : undefined
      const count = typeof args.limit === 'number' ? args.limit : undefined
      const span = from !== undefined && count !== undefined ? ` · linje ${from}–${from + count}` : ''

      return card('📐', `Leser tegning: ${fileOf(args.file_path)}${span}`)
    }
    case 'Bash':
      return card('🔨', `Maskinen kjører: ${str(args.description) ?? str(args.command) ?? 'kommando'}`)
    case 'Grep':
      return card('🔦', `Leter etter «${str(args.pattern) ?? ''}»${str(args.path) ? ` i ${fileOf(args.path)}` : ''}`)
    case 'Glob':
      return card('🔦', `Finner filer: ${str(args.pattern) ?? ''}`)
    case 'WebFetch':
      return card('🚚', `Henter materialer fra ${hostOf(args.url)}`)
    case 'WebSearch':
      return card('🚚', `Søker etter materialer: «${str(args.query) ?? ''}»`)
    case 'Agent':
    case 'Task':
      return card('📣', `Kaller inn en ${roleFor(str(args.subagent_type) ?? 'general-purpose').toLowerCase()}: ${str(args.description) ?? ''}`)
    case 'Skill':
      return card('🧰', `Henter verktøykassa: ${str(args.skill) ?? ''}`)
    case 'TodoWrite':
    case 'TaskCreate':
    case 'TaskUpdate':
      return card('📋', 'Oppdaterer arbeidslista')
    default:
      return card(toolIcon(tool), doing(tool, summarize(tool, args)))
  }
}

/** Murstein for linjene som ble lagt til og fjernet: høyst 16 til sammen. */
export function brickBar(added: number, removed: number): { add: string; remove: string } {
  const total = added + removed
  if (total === 0) {
    return { add: '', remove: '' }
  }
  const room = Math.min(16, total)
  const add = added === 0 ? 0 : Math.max(1, Math.round((room * added) / total))
  const remove = removed === 0 ? 0 : Math.max(1, room - add)

  return { add: '▰'.repeat(add), remove: '▰'.repeat(remove) }
}

/** Bygget i cellen ved meldingsfeltet: etasjer, fremdrift og mannskap. */
export function besideText(toolCalls: number, figures: readonly string[]): { head: string; bar: string; crew: string } {
  const progress = floorProgress(toolCalls)
  const filled = progress.isTop ? CALLS_PER_FLOOR : Math.floor((CALLS_PER_FLOOR * progress.done) / progress.need)
  const shown = figures.slice(0, 3).join('')

  return {
    head: `🏗️${floorsOf(toolCalls)}`,
    bar: '▰'.repeat(filled) + '▱'.repeat(CALLS_PER_FLOOR - filled),
    crew: figures.length > 3 ? `${shown}+${figures.length - 3}` : shown,
  }
}
