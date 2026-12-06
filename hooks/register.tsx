import { atom, memberOf, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Arbeider, ArbeiderStatus, Fane, Hendelse, HendelseType, LederStatus, Plass } from '../types'

type Slutt = Extract<ArbeiderStatus, 'ferdig' | 'feilet' | 'stoppet'>
import {
  EMPTY_PLASS,
  EMPTY_SCENE,
  LEADER_FIGURE,
  LEADER_NAME,
  MAX_FLOORS,
  STATUS_MARK,
  STATUS_TEXT,
  TOOL_LEGEND,
  WAITING_TEXT,
  besideText,
  brickBar,
  bricks,
  clip,
  clock,
  craneNow,
  craneTargetFromClick,
  doing,
  elapsed,
  figureFor,
  floorProgress,
  floorsOf,
  hash,
  iconFor,
  isActive,
  lanePos,
  nameOf,
  pushLog,
  report,
  roleFor,
  sameScene,
  sceneOf,
  spanOf,
  summarize,
  toolCard,
  toolIcon,
  trim,
} from './data'
import { SCENE_NAME, SHIFT_TEXT, UNPAINTED, looks } from './look'
import { buildScene } from './scene'

const PLUGIN = 'byggeplass'
const PANE = 'byggeplass'
const TITLE = 'Byggeplass'
const FRAME_MS = 500
// Hvor mange bilder mellom hver gang listen sjekkes mot $.agent.list().
const CHECK_EVERY = 10

// Bytt taggen når feltene endres: da leses det en eldre versjon lagret som tomt.
const agents = atom({ plugin: 'byggeplass', key: 'agents' } as const, [], { shape: 'arbeider-3' })
const log = atom({ plugin: 'byggeplass', key: 'log' } as const, [], { shape: 'hendelse-1' })
const plass = atom({ plugin: 'byggeplass', key: 'plass' } as const, EMPTY_PLASS, { shape: 'plass-1' })
const scene = atom({ plugin: 'byggeplass', key: 'scene' } as const, EMPTY_SCENE, { shape: 'scene-1' })
const now = atom({ plugin: 'byggeplass', key: 'now' } as const, 0)
const tab = atom({ plugin: 'byggeplass', key: 'tab' } as const, 'plass')
const selected = atom({ plugin: 'byggeplass', key: 'selected' } as const, '')
const shift = atom({ plugin: 'byggeplass', key: 'shift' } as const, 'auto')
const opened = atom({ plugin: 'byggeplass', key: 'opened' } as const, false)
// Hvem som gjorde hvert verktøykall, så byggekortet i samtalen kan si det.
const CALLS = { plugin: 'byggeplass', key: 'calls' } as const

// Det som følger samtalen: en gjenopptatt økt får byggeplassen tilbake som den var.
function saveAgents($: EngineInterface, fn: (list: Arbeider[]) => Arbeider[]) {
  return update($, agents, fn, { lasts: 'transcript' })
}

function savePlass($: EngineInterface, fn: (p: Plass) => Plass) {
  return update($, plass, fn, { lasts: 'transcript' })
}

function saveLog($: EngineInterface, fn: (list: Hendelse[]) => Hendelse[]) {
  return update($, log, fn, { lasts: 'transcript' })
}

async function mark($: EngineInterface, id: string, fn: (worker: Arbeider) => Arbeider): Promise<boolean> {
  const list = await read($, agents)
  if (!list.some(worker => worker.id === id)) {
    return false
  }
  await saveAgents($, current => current.map(worker => (worker.id === id ? fn(worker) : worker)))

  return true
}

async function addLog($: EngineInterface, kind: HendelseType, who: string, label: string, text: string): Promise<void> {
  const at = await $.clock.now()
  const entry: Hendelse = { at, kind, who, label, text: clip(text, 160) }
  await saveLog($, list => pushLog(list, entry))
}

// Skriver scenen bare når noe den viser er endret, så bakgrunnen tegnes sjelden på nytt.
async function syncScene($: EngineInterface): Promise<void> {
  const next = sceneOf(await read($, agents), await read($, plass))
  if (!sameScene(next, await read($, scene))) {
    await update($, scene, () => next)
  }
}

async function refreshStatus($: EngineInterface): Promise<void> {
  const active = (await read($, agents)).filter(isActive).length
  const floors = floorsOf((await read($, plass)).toolCalls)
  $.ui.status(active > 0 ? `🏗️ ${active} i arbeid · ${floors} etasjer` : undefined)
}

// Ett verktøykall til på byggeplassen. Hver femte gir en ny etasje.
async function bumpCalls($: EngineInterface, isLeader: boolean): Promise<void> {
  const before = (await read($, plass)).toolCalls
  await savePlass($, p => ({
    ...p,
    toolCalls: p.toolCalls + 1,
    leaderCalls: p.leaderCalls + (isLeader ? 1 : 0),
  }))
  const floors = floorsOf(before + 1)
  if (floors > floorsOf(before)) {
    $.ui.toast(floors === MAX_FLOORS ? `🎉 Bygget er reist: ${MAX_FLOORS} etasjer!` : `🏗️ Etasje ${floors} er reist`)
    await syncScene($)
    await refreshStatus($)
  }
}

// Retter opp agenter som ble avsluttet uten at modden hørte det, for eksempel
// under en omlasting. Agenter i arbeidsflyter står ikke i $.agent.list().
async function reconcile($: EngineInterface): Promise<void> {
  const list = await read($, agents)
  if (!list.some(worker => isActive(worker) && !worker.isWorkflow)) {
    return
  }
  const known = new Map((await $.agent.list()).map(info => [info.id, info.status]))
  const t = await $.clock.now()
  await saveAgents($, current =>
    current.map(worker => {
      if (!isActive(worker) || worker.isWorkflow) {
        return worker
      }
      const status = known.get(worker.id)
      if (status === 'running' || status === 'pending') {
        return worker.status === 'jobber' ? worker : { ...worker, status: 'jobber' }
      }
      if (status === 'waiting' || status === 'idle') {
        return worker.status === 'venter' ? worker : { ...worker, status: 'venter' }
      }
      const ended: ArbeiderStatus = status === 'failed' ? 'feilet' : status === 'killed' ? 'stoppet' : 'ferdig'

      return { ...worker, status: ended, endedAt: worker.endedAt ?? t, tool: undefined, detail: undefined }
    }),
  )
  await syncScene($)
  await refreshStatus($)
}

let frames = 0

// Ett bilde i animasjonen: flytter klokka fram mens noen arbeider er i sving.
async function tick($: EngineInterface): Promise<void> {
  frames += 1
  if (!(await read($, agents)).some(isActive)) {
    return
  }
  const t = await $.clock.now()
  await update($, now, () => t)
  if (frames % CHECK_EVERY === 0) {
    await reconcile($)
  }
}

// Setter temaet. En versjon som ikke tar imot lyd, stil eller scene får det den tar imot.
async function setLook($: EngineInterface): Promise<void> {
  if (UNPAINTED !== undefined) {
    $.ui.toast(UNPAINTED)
  }
  for (const look of looks(await read($, shift))) {
    try {
      const set = await $.theme.set(look)
      if (!set.isDrawn) {
        $.ui.log(`Byggeplass-temaet tegnes ikke her: ${set.reason}`)
      }

      return
    } catch (error) {
      $.ui.log(`Byggeplass-temaet ble avvist, prøver enklere: ${String(error)}`)
    }
  }
}

async function finish($: EngineInterface, id: string, status: Slutt, answer: string): Promise<void> {
  const t = await $.clock.now()
  const isKnown = await mark($, id, worker => ({
    ...worker,
    status,
    endedAt: t,
    tool: undefined,
    detail: undefined,
    result: answer ? clip(answer, 600) : worker.result,
  }))
  if (!isKnown) {
    return
  }
  const worker = (await read($, agents)).find(one => one.id === id)
  if (worker) {
    const label = `${worker.figure}${STATUS_MARK[status]} ${nameOf(worker)}`
    const text =
      status === 'ferdig'
        ? `ferdig etter ${spanOf(worker, t)} og ${worker.toolCount} verktøykall`
        : status === 'feilet'
          ? 'feilet'
          : 'ble stoppet'
    await addLog($, status, id, label, text)
    $.ui.toast(`${STATUS_MARK[status]} ${nameOf(worker)} ${text}`)
  }
  await saveAgents($, list => trim(list))
  await update($, now, () => t)
  await syncScene($)
  await refreshStatus($)
}

export const register: Register = on => {
  let timer: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    const t = await $.clock.now()
    await savePlass($, p => (p.startedAt > 0 ? p : { ...p, startedAt: t }))
    await setLook($)
    await $.command.register({ name: 'byggeplass', description: 'Vis byggeplassen med agentene som arbeidere' })
    await $.command.register({ name: 'dagsrapport', description: 'Skriv dagsrapport fra byggeplassen' })
    await $.command.register({ name: 'skift', description: 'Bytt skift: dag, natt eller auto (uten ord: neste)' })
    await reconcile($)
    await syncScene($)
    await refreshStatus($)
    timer?.cancel()
    timer = $.clock.every(FRAME_MS, () => {
      void tick($).catch(() => undefined)
    })

    return next(e)
  })

  on('command.run', { command: 'byggeplass' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'Byggeplassen er åpnet.' }
  })

  on('command.run', { command: 'dagsrapport' }, async $ => {
    const t = await $.clock.now()

    return { text: report(await read($, agents), await read($, plass), await read($, log), t) }
  })

  on('command.run', { command: 'skift' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    const order = ['auto', 'dag', 'natt'] as const
    const current = await read($, shift)
    const chosen =
      word === 'dag' || word === 'natt' || word === 'auto'
        ? word
        : (order[(order.indexOf(current) + 1) % order.length] ?? 'auto')
    await update($, shift, () => chosen, { lasts: 'transcript' })
    await setLook($)

    return { text: `Skift: ${SHIFT_TEXT[chosen]}.` }
  })

  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    const id = 'agentId' in result ? result.agentId : undefined
    if (!id) {
      return result
    }
    const t = await $.clock.now()
    let isNew = false
    await saveAgents($, list => {
      if (list.some(worker => worker.id === id)) {
        isNew = false

        return list.map(worker => (worker.id === id ? { ...worker, status: 'jobber', startedAt: t, endedAt: undefined } : worker))
      }
      isNew = true
      const role = roleFor(e.isTeammate === true && e.subagentType === 'teammate' ? 'teammate' : e.subagentType)
      const number = 1 + list.filter(worker => worker.role === role).reduce((max, worker) => Math.max(max, worker.number), 0)
      const worker: Arbeider = {
        id,
        type: e.subagentType,
        description: clip(e.description, 120),
        task: clip(e.prompt, 600),
        figure: figureFor(id),
        role,
        number,
        parentId: e.parentAgentId,
        isBackground: e.background,
        isWorkflow: e.workflow !== undefined,
        isTeammate: e.isTeammate === true,
        startedAt: t,
        status: 'jobber',
        toolCount: 0,
      }

      return trim([...list, worker])
    })
    const worker = (await read($, agents)).find(one => one.id === id)
    if (worker) {
      await addLog($, 'start', id, `${worker.figure} ${nameOf(worker)}`, isNew ? `møtte opp: ${worker.description || worker.type}` : 'tok opp arbeidet igjen')
    }
    await update($, now, () => t)
    await syncScene($)
    await refreshStatus($)
    if (!(await read($, opened))) {
      await update($, opened, () => true, { lasts: 'transcript' })
      void $.ui.open({ id: PANE, title: TITLE })
    }

    return result
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId) {
      await mark($, e.agentId, worker => (worker.status === 'jobber' ? worker : { ...worker, status: 'jobber', endedAt: undefined }))
    }

    return next(e)
  })

  // Byggelederen er Claude i hovedsamtalen: i arbeid, venter på deg, eller pause.
  on('session.state', async ($, e, next) => {
    const leader: LederStatus = e.status === 'busy' ? 'jobber' : e.status === 'waiting' ? 'venter' : 'pause'
    await savePlass($, p => ({
      ...p,
      leader,
      leaderWaitingFor: e.waitingFor,
      leaderTool: leader === 'pause' ? undefined : p.leaderTool,
      leaderDetail: leader === 'pause' ? undefined : p.leaderDetail,
    }))
    await syncScene($)

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const args = e as unknown as Record<string, unknown>
    const tool = String(args.tool ?? '')
    const detail = summarize(tool, args)
    const id = e.agentId

    if (!id) {
      await savePlass($, p => ({ ...p, leader: 'jobber' as const, leaderTool: tool, leaderDetail: detail }))
      if (e.tool_use_id) {
        await update($, { ...CALLS, id: e.tool_use_id }, () => `${LEADER_FIGURE} ${LEADER_NAME}`)
      }
      await addLog($, 'verktoy', 'leder', `${LEADER_FIGURE}${toolIcon(tool)} ${LEADER_NAME}`, doing(tool, detail))
      await bumpCalls($, true)
      try {
        return await next(e)
      } finally {
        await savePlass($, p => (p.leaderTool === tool && p.leaderDetail === detail ? { ...p, leaderTool: undefined, leaderDetail: undefined } : p))
      }
    }

    const isKnown = await mark($, id, worker => ({ ...worker, status: 'jobber', tool, detail, toolCount: worker.toolCount + 1 }))
    if (!isKnown) {
      return next(e)
    }
    const worker = (await read($, agents)).find(one => one.id === id)
    if (worker) {
      await addLog($, 'verktoy', id, `${worker.figure}${toolIcon(tool)} ${nameOf(worker)}`, doing(tool, detail))
      if (e.tool_use_id) {
        await update($, { ...CALLS, id: e.tool_use_id }, () => `${worker.figure} ${nameOf(worker)}`)
      }
    }
    await bumpCalls($, false)
    try {
      return await next(e)
    } finally {
      await mark($, id, one =>
        one.tool === tool && one.detail === detail
          ? { ...one, tool: undefined, detail: undefined, lastTool: tool, lastDetail: detail }
          : { ...one, lastTool: tool, lastDetail: detail },
      )
    }
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId) {
      const status: Slutt = e.isAborted ? 'stoppet' : e.reason === 'error' || e.reason === 'refusal' ? 'feilet' : 'ferdig'
      await finish($, e.agentId, status, e.answer)
    }

    return result
  })

  // Klikk på bakgrunnen: krana kjører dit.
  on('ui.pointer', async ($, e, next) => {
    if (e.scene === SCENE_NAME) {
      const t = await $.clock.now()
      const target = craneTargetFromClick(e.x)
      await savePlass($, p => ({ ...p, craneFrom: craneNow(p, t), craneTo: target, craneAt: t }))
      await syncScene($)
    }

    return next(e)
  })

  // Bakgrunnen i Desktop og mobilappen: bygget, arbeiderne og krana.
  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.plugin !== PLUGIN || e.props.scene !== SCENE_NAME) {
      return next(e)
    }
    const { Svg } = $.ui.resolve(e)
    const state = await read($, scene)
    const t = await $.clock.now()
    const crew = state.crew.length === 0 ? 'ingen arbeidere' : state.crew.length === 1 ? 'én arbeider' : `${state.crew.length} arbeidere`

    return (
      <Svg
        source={buildScene(state, t)}
        alt={`En byggeplass med tårnkran og et bygg på ${state.floors} etasjer, ${crew} på dekkene og byggelederen ved brakka`}
        isInteractive
      />
    )
  })

  // Byggekort under hvert verktøykall i samtalen: hvem, hva, murstein for linjene og status.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const row = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    const input = 'input' in e.props ? e.props.input : undefined
    const card = toolCard(e.props.tool, input)
    const who = await read($, memberOf(CALLS, e))
    const isRunning = 'isRunning' in e.props && e.props.isRunning
    const isInterrupted = 'isInterrupted' in e.props && e.props.isInterrupted
    const chip = isRunning ? '⏳' : isInterrupted ? '🚧' : e.props.isErrored ? '❌' : '✅'
    const bar = brickBar(card.added, card.removed)

    return (
      <Box flexDirection="column">
        {row}
        <Box paddingLeft={2}>
          <Text wrap="truncate-end">
            {who !== undefined && who.length > 0 && <Text dimColor>{who} · </Text>}
            {card.icon} {card.text}
            {bar.add.length > 0 && <Text color="success"> {bar.add}</Text>}
            {bar.remove.length > 0 && <Text color="error">{bar.add.length > 0 ? '' : ' '}{bar.remove}</Text>}
            {card.added + card.removed > 0 && (
              <Text dimColor>
                {' '}
                +{card.added} −{card.removed}
              </Text>
            )}{' '}
            {chip}
          </Text>
        </Box>
      </Box>
    )
  })

  // Et lite bygg ved siden av meldingsfeltet: etasjer, fremdrift og mannskap.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.props.maxColumns < 6) {
      return next(e)
    }
    const { Text } = $.ui.resolve(e)
    const p = await read($, plass)
    const figures = (await read($, agents)).filter(isActive).map(worker => worker.figure)
    const cell = besideText(p.toolCalls, figures)
    const isWide = e.props.maxColumns >= 18

    return (
      <Text>
        {cell.head}
        {isWide && <Text color="warning"> {cell.bar}</Text>}
        {isWide && cell.crew.length > 0 && ` ${cell.crew}`}
      </Text>
    )
  })

  // Varselbånd over meldingsfeltet mens noen arbeider.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }
    const active = (await read($, agents)).filter(isActive)
    if (active.length === 0) {
      return next(e)
    }
    const { Box, Button, Text } = $.ui.resolve(e)
    const floors = floorsOf((await read($, plass)).toolCalls)
    const crew = active.map(worker => `${worker.figure}${iconFor(worker)}`).join(' ')

    return (
      <Box flexDirection="row">
        <Text wrap="truncate-end">
          🚧 {active.length === 1 ? '1 arbeider' : `${active.length} arbeidere`} · 🏗️ {floors} etasjer: {crew}{' '}
        </Text>
        <Button key="vis-plassen" label="Vis" onPress={() => $.ui.open({ id: PANE, title: TITLE, focus: true })} />
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Progress, Text } = $.ui.resolve(e)
    const list = await read($, agents)
    const p = await read($, plass)
    const t = Math.max(await read($, now), 0)
    const wall = await $.clock.now()
    const current: Fane = await read($, tab)
    const chosen = await read($, selected)
    const entries = await read($, log)
    const viewing = e.props.view?.agentId
    const frame = Math.floor(t / FRAME_MS)
    const width = Math.max(16, e.props.bodyColumns)
    const active = list.filter(isActive)
    const done = list.filter(worker => !isActive(worker)).reverse()
    const floors = floorsOf(p.toolCalls)
    const isScene = e.surface === 'desktop' || e.surface === 'mobile'

    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="row">
          {active.length === 0 ? (
            <Text dimColor>🏗️ {floors} etasjer · stille</Text>
          ) : (
            <Text>
              🏗️ {active.map(worker => `${worker.figure}${iconFor(worker)}`).join(' ')}{' '}
              <Text dimColor>{active.length} i arbeid</Text>
            </Text>
          )}
        </Box>
      )
    }

    const hazard = '▚'.repeat(Math.min(width, 40))
    const lane = Math.min(12, Math.max(0, width - 34))
    const leaderIcon = p.leader === 'jobber' ? toolIcon(p.leaderTool) : p.leader === 'venter' ? '⏳' : '☕'
    const leaderText =
      p.leader === 'jobber'
        ? doing(p.leaderTool, p.leaderDetail) || 'i arbeid'
        : p.leader === 'venter'
          ? (WAITING_TEXT[p.leaderWaitingFor ?? ''] ?? 'venter på deg')
          : 'pause'

    const choose = (id: string) => () => update($, selected, () => id)
    const setTab = (name: Fane) => async () => {
      await update($, tab, () => name)
      await update($, selected, () => '')
    }
    const view = (agentId?: string) => async () => {
      const shown = await $.ui.view(agentId ? { agentId } : {})
      if (shown.deny !== undefined) {
        $.ui.toast(`Kan ikke vise arbeidet: ${shown.deny}`)
      }
    }

    const card = (worker: Arbeider) => {
      const nowText = doing(worker.tool, worker.detail)
      const lastText = doing(worker.lastTool, worker.lastDetail)

      return (
        <Box flexDirection="column" display="none" hover={{ display: 'flex' }} marginLeft={2} paddingX={1} borderStyle="round" borderColor="warning">
          <Text bold>
            {worker.figure}
            {iconFor(worker)} {nameOf(worker)} · {worker.type}
          </Text>
          {worker.description.length > 0 && <Text>Oppdrag: {worker.description}</Text>}
          {nowText.length > 0 && <Text>Nå: {nowText}</Text>}
          {nowText.length === 0 && lastText.length > 0 && <Text>Sist: {lastText}</Text>}
          <Text dimColor>
            Status: {STATUS_TEXT[worker.status]} · {spanOf(worker, t)} · {worker.toolCount} verktøykall
          </Text>
          <Text dimColor>Klikk for mer</Text>
        </Box>
      )
    }

    const row = (worker: Arbeider) => {
      const isOn = isActive(worker)
      const walking = worker.status === 'jobber'
      const pos = walking ? lanePos(frame, hash(worker.id) % (2 * Math.max(1, lane)), lane) : 0
      const line = isOn ? doing(worker.tool, worker.detail) || doing(worker.lastTool, worker.lastDetail) || worker.description : worker.description
      const isViewed = viewing === worker.id

      return (
        <Box key={worker.id} flexDirection="column" marginBottom={isOn ? 1 : 0}>
          <Box flexDirection="row" justifyContent="space-between">
            <Button key={`velg-${worker.id}`} plain dimColor={!isOn} onPress={choose(worker.id)} hover={{ color: 'warning' }}>
              {lane > 0 && isOn ? '═'.repeat(pos) : ''}
              {worker.figure}
              {iconFor(worker)}
              {lane > 0 && isOn ? '═'.repeat(lane - pos) : ''}
              {!isOn ? ` ${STATUS_MARK[worker.status]}` : ''} {nameOf(worker)}
              <Text dimColor>
                {' '}
                · {worker.type}
                {worker.status === 'venter' ? ' · pause' : ''}
                {isViewed ? ' · 👁' : ''}
              </Text>
            </Button>
            <Text dimColor> {spanOf(worker, t)}</Text>
          </Box>
          {isOn && line.length > 0 && (
            <Text dimColor wrap="truncate-end">
              {'   '}
              {line}
            </Text>
          )}
          {card(worker)}
        </Box>
      )
    }

    const detail = (worker: Arbeider) => {
      const nowText = doing(worker.tool, worker.detail)
      const lastText = doing(worker.lastTool, worker.lastDetail)
      const mine = entries.filter(entry => entry.who === worker.id).slice(-8).reverse()

      return (
        <Box flexDirection="column" borderStyle="round" borderColor="warning" paddingX={1} marginTop={1}>
          <Text bold>
            {worker.figure}
            {iconFor(worker)} {nameOf(worker)} · {worker.type}
          </Text>
          <Text dimColor>
            Status: {STATUS_TEXT[worker.status]} · {spanOf(worker, t)} · {worker.toolCount} verktøykall
            {worker.isBackground ? ' · i bakgrunnen' : ''}
            {worker.isWorkflow ? ' · arbeidsflyt' : ''}
            {worker.isTeammate ? ' · lagkamerat' : ''}
          </Text>
          {worker.description.length > 0 && <Text>Oppdrag: {worker.description}</Text>}
          {worker.task.length > 0 && (
            <Text dimColor maxLines={6}>
              {worker.task}
            </Text>
          )}
          {nowText.length > 0 && <Text>Nå: {nowText}</Text>}
          {nowText.length === 0 && lastText.length > 0 && <Text>Sist: {lastText}</Text>}
          <Text>Bygget: {bricks(worker.toolCount)}</Text>
          {mine.length > 0 && (
            <Box flexDirection="column" marginTop={1}>
              <Text bold>Siste arbeid</Text>
              {mine.map(entry => (
                <Text wrap="truncate-end">
                  <Text dimColor>{clock(entry.at)}</Text> {entry.text}
                </Text>
              ))}
            </Box>
          )}
          {worker.result !== undefined && worker.result.length > 0 && (
            <Box flexDirection="column" marginTop={1}>
              <Text bold>Overlevert</Text>
              <Text dimColor maxLines={8}>
                {worker.result}
              </Text>
            </Box>
          )}
          <Box flexDirection="row" gap={1} marginTop={1}>
            {!worker.isWorkflow && viewing !== worker.id && (
              <Button key="se-arbeidet" label="Se arbeidet" hotkey="s" variant="primary" onPress={view(worker.id)} />
            )}
            {viewing !== undefined && <Button key="hovedsamtale" label="Til hovedsamtalen" hotkey="h" onPress={view()} />}
            <Button key="tilbake" label="Tilbake" hotkey="b" onPress={choose('')} />
          </Box>
        </Box>
      )
    }

    const plassen = () => {
      const picked = chosen ? list.find(worker => worker.id === chosen) : undefined
      if (picked) {
        return detail(picked)
      }

      return (
        <Box flexDirection="column">
          <Box flexDirection="row" justifyContent="space-between" marginTop={1}>
            <Text wrap="truncate-end">
              {LEADER_FIGURE}
              {leaderIcon} <Text bold>{LEADER_NAME}</Text> <Text dimColor>(Claude) · {leaderText}</Text>
            </Text>
            {viewing !== undefined && <Button key="hovedsamtale" label="Til hovedsamtalen" hotkey="h" onPress={view()} />}
          </Box>
          {active.length === 0 ? (
            <Box marginTop={1}>
              <Text dimColor>Ingen arbeidere på stillaset. De møter opp her når Claude starter en agent.</Text>
            </Box>
          ) : (
            <Box marginTop={1} flexDirection="column">
              <Text bold>I arbeid ({active.length})</Text>
              {active.map(row)}
            </Box>
          )}
          {done.length > 0 && (
            <Box flexDirection="column" marginTop={1}>
              <Text dimColor>Ferdig arbeid</Text>
              {done.map(row)}
            </Box>
          )}
          <Box marginTop={1} flexDirection="column">
            {list.length > 0 && <Text dimColor>Klikk på en arbeider for detaljer, eller hold pekeren over for et kort.</Text>}
            {isScene && <Text dimColor>Klikk på himmelen bak samtalen, så kjører krana dit.</Text>}
          </Box>
        </Box>
      )
    }

    const dagbok = () => {
      const room = Math.max(5, (e.props.scroll.bodyRows || 24) - 10)
      const shown = entries.slice(-room).reverse()

      return (
        <Box flexDirection="column" marginTop={1}>
          {shown.length === 0 ? (
            <Text dimColor>Byggedagboka er tom ennå.</Text>
          ) : (
            shown.map(entry => (
              <Text wrap="truncate-end">
                <Text dimColor>{clock(entry.at)}</Text> {entry.label} <Text dimColor>{entry.text}</Text>
              </Text>
            ))
          )}
          {entries.length > 0 && (
            <Box marginTop={1}>
              <Button key="tom-dagbok" label="Tøm dagboka" onPress={() => saveLog($, () => [])} />
            </Box>
          )}
        </Box>
      )
    }

    const mannskap = () => {
      const byRole = new Map<string, { figure: string; count: number; calls: number; ms: number; active: number }>()
      for (const worker of list) {
        const one = byRole.get(worker.role) ?? { figure: worker.figure, count: 0, calls: 0, ms: 0, active: 0 }
        one.count += 1
        one.calls += worker.toolCount
        one.ms += (worker.endedAt ?? Math.max(t, worker.startedAt)) - worker.startedAt
        one.active += isActive(worker) ? 1 : 0
        byRole.set(worker.role, one)
      }
      const rows = [...byRole.entries()].sort((a, b) => b[1].calls - a[1].calls)

      return (
        <Box flexDirection="column" marginTop={1}>
          <Text>
            {LEADER_FIGURE} <Text bold>{LEADER_NAME}</Text> <Text dimColor>(Claude) · {p.leaderCalls} verktøykall</Text>
          </Text>
          {rows.length === 0 && <Text dimColor>Ingen arbeidere har møtt opp ennå.</Text>}
          {rows.map(([role, one]) => (
            <Text wrap="truncate-end">
              {one.figure} <Text bold>{role}</Text>{' '}
              <Text dimColor>
                · {one.count} {one.count === 1 ? 'arbeider' : 'arbeidere'}
                {one.active > 0 ? ` (${one.active} i arbeid)` : ''} · {one.calls} kall · {elapsed(one.ms)}
              </Text>
            </Text>
          ))}
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Verktøyene</Text>
            {TOOL_LEGEND.map(([icon, text]) => (
              <Text dimColor>
                {icon} {text}
              </Text>
            ))}
          </Box>
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Kommandoer</Text>
            <Text dimColor>/byggeplass åpner panelet · /dagsrapport skriver rapport · /skift dag, natt eller auto</Text>
          </Box>
        </Box>
      )
    }

    const progress = floorProgress(p.toolCalls)
    const isTop = progress.isTop
    const left = progress.need - progress.done

    return (
      <Box flexDirection="column">
        <Text color="warning">{hazard}</Text>
        <Box flexDirection="row" justifyContent="space-between">
          <Text bold>🏗️ Byggeplass</Text>
          <Text dimColor>
            {floors} etasjer · {p.toolCalls} kall{p.startedAt > 0 ? ` · ${elapsed(wall - p.startedAt)}` : ''}
          </Text>
        </Box>
        <Progress
          label={isTop ? 'Bygget er reist' : `Etasje ${floors + 1}`}
          value={progress.done}
          max={progress.need}
          valueText={isTop ? 'ferdig' : `${left} kall igjen`}
          color="warning"
        />
        <Box flexDirection="row" gap={1} marginTop={1}>
          <Button key="fane-plass" label="Plassen" hotkey="1" variant={current === 'plass' ? 'primary' : 'secondary'} onPress={setTab('plass')} />
          <Button key="fane-dagbok" label="Byggedagbok" hotkey="2" variant={current === 'dagbok' ? 'primary' : 'secondary'} onPress={setTab('dagbok')} />
          <Button key="fane-mannskap" label="Mannskap" hotkey="3" variant={current === 'mannskap' ? 'primary' : 'secondary'} onPress={setTab('mannskap')} />
        </Box>
        {current === 'dagbok' ? dagbok() : current === 'mannskap' ? mannskap() : plassen()}
        <Text color="warning">{hazard}</Text>
      </Box>
    )
  })
}
