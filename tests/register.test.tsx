import type { AgentInfo, On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { craneNow, craneTargetFromClick, EMPTY_PLASS, EMPTY_SCENE } from '../hooks/data'
import { buildScene } from '../hooks/scene'

const SURFACES = ['desktop', 'terminal', 'vscode', 'mobile'] as const

const PANE = {
  plugin: 'byggeplass',
  component: 'Pane',
  requestId: 'byggeplass',
  props: {
    title: 'Byggeplass',
    isFocused: false,
    bodyColumns: 50,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const BAND_PROPS = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: true,
  maxRows: 3,
  bodyColumns: 80,
  scroll: { offset: 0, bodyRows: 3 },
  view: {},
} as const

const BACKDROP = {
  plugin: 'byggeplass',
  component: 'Backdrop',
  requestId: 'r1',
  surface: 'desktop',
  props: { scene: 'byggeplass', plugin: 'byggeplass', glass: { blur: 16, opacity: 0.6 } },
} as const

const SPAWN = {
  tool_use_id: 't1',
  prompt: 'Finn alle IfcWall i modellen og tell dem',
  description: 'Finn vegger',
  subagentType: 'Explore',
  provider: { plugin: 'engine', tier: 'core' },
  parentModel: 'm',
  background: false,
  fork: false,
} as const

const CMD = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const

type Spy = { looks: unknown[]; toasts: string[]; views: unknown[]; statuses: (string | undefined)[]; opens: number }

// Det som står under modden: motoren, slik testen spiller den.
function engine(on: On): Spy {
  const spy: Spy = { looks: [], toasts: [], views: [], statuses: [], opens: 0 }
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => {
    spy.opens += 1

    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', (_, e) => {
    spy.looks.push(e)

    return { value: { isDrawn: true, requestId: 'r1' } }
  })
  on('ui.toast', (_, e) => {
    spy.toasts.push(String(e.text))

    return { value: undefined }
  })
  on('ui.status', (_, e) => {
    spy.statuses.push(e.text)

    return { value: undefined }
  })
  on('ui.view', (_, e) => {
    spy.views.push(e)

    return { value: {} }
  })
  on('agent.spawn', () => ({ model: 'm', agentId: 'a1' }))
  on('agent.list', () => ({
    // Bare feltene modden leser.
    value: [{ id: 'a1', type: 'Explore', description: 'Finn vegger', status: 'running' }] as unknown as AgentInfo[],
  }))
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.state', (_, e) => ({ status: e.status }))

  return spy
}

test('temaet settes ved oppstart, med scene, stil og lyd', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const spy = engine(on)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(spy.looks).toHaveLength(1)
  expect(spy.looks[0]).toMatchObject({
    backdrop: { scene: 'byggeplass' },
    style: { UserMessage: { backgroundColor: '#f6c945' } },
    sound: { cues: { click: { layers: [{ wave: 'bell' }] } } },
  })
})

test('scenen tegnes som levende SVG, og bygget vokser med verktøykallene', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const spy = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const before = await $.ui.mount(BACKDROP)
  expect(String((await before.find({ type: 'Svg' }))?.props.alt)).toContain('0 etasjer')
  await before.unmount()

  await $.agent.spawn(SPAWN)
  // Første etasje etter 5 kall, andre etter 10 til (15 i alt).
  for (let i = 0; i < 15; i++) {
    await $.tool.call({ tool: 'Read', file_path: `/x/fil${i}.py`, agentId: 'a1' })
  }
  expect(spy.toasts).toContain('🏗️ Etasje 1 er reist')
  expect(spy.toasts).toContain('🏗️ Etasje 2 er reist')

  const after = await $.ui.mount(BACKDROP)
  const svg = await after.find({ type: 'Svg' })
  expect(String(svg?.props.alt)).toContain('2 etasjer, én arbeider på dekkene')
  expect(String(svg?.props.source)).toContain('<title>Landmåler 1 (Explore)</title>')
  await after.unmount()
})

test('klikk på bakgrunnen sender krana dit, og den kjører mykt fram', () => {
  // Masta står ved x 1440 av 1600, jibben ender ved 930.
  expect(craneTargetFromClick(0.9)).toBe(0)
  expect(craneTargetFromClick(0.58125)).toBe(1)
  expect(craneTargetFromClick(0.75)).toBe(0.47)

  const plass = { ...EMPTY_PLASS, craneFrom: 0.2, craneTo: 0.8, craneAt: 1_000 }
  expect(craneNow(plass, 1_000)).toBe(0.2)
  expect(craneNow(plass, 3_500)).toBeGreaterThan(0.49)
  expect(craneNow(plass, 3_500)).toBeLessThan(0.51)
  expect(craneNow(plass, 60_000)).toBe(0.8)

  const moving = buildScene({ ...EMPTY_SCENE, craneFrom: 0.2, craneTo: 0.8, craneAt: 1_000 }, 2_000)
  expect(moving).toContain('@keyframes move')
  const parked = buildScene({ ...EMPTY_SCENE, craneFrom: 0.2, craneTo: 0.8, craneAt: 1_000 }, 60_000)
  expect(parked).not.toContain('@keyframes move')
  expect(parked).toContain('.trolley{transform:translateX(-218px)}')
})

test('en agent vises som byggeplassarbeider på alle flater', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)
  await $.tool.call({ tool: 'Grep', pattern: 'IfcWall', agentId: 'a1' })
  await clock.advance(5_000)

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await ui.find({ type: 'Text', text: /^I arbeid \(1\)$/ }))?.text).toBe('I arbeid (1)')
    // Landmåleren går langs stillaset mens den jobber, og raden er en knapp.
    const row = await ui.find({ type: 'Button', key: 'velg-a1' })
    expect(row?.text).toMatch(/^═*👷\S*🦺═* Landmåler 1 · Explore$/)
    expect((await ui.find({ type: 'Text', text: /^ 5 s$/ }))?.text).toBe(' 5 s')
    expect((await ui.find({ type: 'Text', text: /Sist:/ }))?.text).toBe('Sist: Søker etter IfcWall')
    expect((await ui.find({ type: 'Button', key: 'fane-dagbok' }))?.props.label).toBe('Byggedagbok')
    await ui.unmount()
  }
})

test('klikk på en arbeider gir detaljer, og Se arbeidet åpner agentens logg', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const spy = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)
  await $.tool.call({ tool: 'Grep', pattern: 'IfcWall', agentId: 'a1' })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await $.ui.press({ plugin: 'byggeplass', key: 'velg-a1' })

  expect((await ui.find({ type: 'Text', text: /^Siste arbeid$/ }))?.text).toBe('Siste arbeid')
  expect((await ui.find({ type: 'Text', text: /^\d\d:\d\d:\d\d Søker etter IfcWall$/ }))).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^Bygget:/ }))?.text).toBe('Bygget: 🧱')

  await $.ui.press({ plugin: 'byggeplass', key: 'se-arbeidet' })
  expect(spy.views).toEqual([expect.objectContaining({ agentId: 'a1' })])

  await $.ui.press({ plugin: 'byggeplass', key: 'tilbake' })
  expect(await ui.find({ type: 'Text', text: /^Siste arbeid$/ })).toBeUndefined()
  await ui.unmount()
})

test('fanene viser byggedagbok og mannskap', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)
  await $.tool.call({ tool: 'Bash', description: 'Kjør bygget', command: 'python -I x.py', agentId: 'a1' })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  await $.ui.press({ plugin: 'byggeplass', key: 'fane-dagbok' })
  expect((await ui.find({ type: 'Text', text: /møtte opp: Finn vegger/ }))?.text).toMatch(/Landmåler 1 møtte opp: Finn vegger$/)
  expect((await ui.find({ type: 'Text', text: /Kjører Kjør bygget/ }))?.text).toMatch(/🔨 Landmåler 1 Kjører Kjør bygget$/)

  await $.ui.press({ plugin: 'byggeplass', key: 'fane-mannskap' })
  expect((await ui.find({ type: 'Text', text: /Landmåler/ }))?.text).toMatch(/Landmåler · 1 arbeider \(1 i arbeid\) · 1 kall/)
  expect((await ui.find({ type: 'Text', text: /kjører kommandoer/ }))?.text).toBe('🔨 kjører kommandoer')

  await $.ui.press({ plugin: 'byggeplass', key: 'fane-plass' })
  expect((await ui.find({ type: 'Text', text: /^I arbeid \(1\)$/ }))).toBeDefined()
  await ui.unmount()
})

test('byggelederen er Claude: venter, jobber og bruker verktøy', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Byggeleder/ }))?.text).toBe('⛑️⏳ Byggeleder (Claude) · venter på at du godkjenner')

  await $.session.state({ status: 'busy' })
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/ifc.py', old_string: 'a', new_string: 'b' })
  expect((await ui.find({ type: 'Text', text: /Byggeleder/ }))?.text).toBe('⛑️🦺 Byggeleder (Claude) · i arbeid')

  await $.session.state({ status: 'idle' })
  expect((await ui.find({ type: 'Text', text: /Byggeleder/ }))?.text).toBe('⛑️☕ Byggeleder (Claude) · pause')
  await ui.unmount()
})

test('båndet viser mannskapet og en knapp som åpner panelet', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const spy = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)

  const ui = await $.ui.mount({ plugin: 'byggeplass', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: BAND_PROPS })

  expect((await ui.find({ type: 'Text' }))?.text).toMatch(/^🚧 1 arbeider · 🏗️ 0 etasjer: 👷\S*🦺 $/)
  expect((await ui.find({ type: 'Button', key: 'vis-plassen' }))?.props.label).toBe('Vis')
  expect(spy.statuses.at(-1)).toBe('🏗️ 1 i arbeid · 0 etasjer')
  await ui.unmount()
})

test('en ferdig arbeider gir varsel, dagbok og står under Ferdig arbeid', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const spy = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)
  await clock.advance(2_000)
  await $.turn.complete({ answer: 'Fant 12 vegger', durationMs: 2_000, isAborted: false, turnId: 'x', agentId: 'a1', reason: 'answer' })

  expect(spy.toasts).toContain('✅ Landmåler 1 ferdig etter 2 s og 0 verktøykall')
  expect(spy.statuses.at(-1)).toBeUndefined()

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /^Ferdig arbeid$/ }))?.text).toBe('Ferdig arbeid')
  expect((await ui.find({ type: 'Button', key: 'velg-a1' }))?.text).toMatch(/^👷\S*🦺 ✅ Landmåler 1 · Explore$/)

  await $.ui.press({ plugin: 'byggeplass', key: 'velg-a1' })
  expect((await ui.find({ type: 'Text', text: /^Fant 12 vegger$/ }))?.text).toBe('Fant 12 vegger')
  await ui.unmount()
})

test('/dagsrapport og /skift', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const spy = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)
  await $.tool.call({ tool: 'Read', file_path: '/x/a.py', agentId: 'a1' })

  const rapport = await $.command.run({ ...CMD, command: 'dagsrapport', args: '' })
  expect(rapport.text).toContain('🏗️ Dagsrapport fra byggeplassen')
  expect(rapport.text).toContain('- Landmåler: 1 arbeider · 1 verktøykall')

  const natt = await $.command.run({ ...CMD, command: 'skift', args: 'natt' })
  expect(natt.text).toBe('Skift: nattskift (mørkt).')
  expect(spy.looks.at(-1)).toMatchObject({ overrideColorScheme: 'dark' })

  const neste = await $.command.run({ ...CMD, command: 'skift', args: '' })
  expect(neste.text).toBe('Skift: følger systemet.')
})

test('som liten widget vises bare arbeiderne', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({ ...SPAWN, subagentType: 'general-purpose' })

  const ui = await $.ui.mount({
    ...PANE,
    surface: 'desktop',
    props: { ...PANE.props, placement: 'widget', anchoredEdges: ['bottom', 'right'] },
  })

  expect((await ui.find({ type: 'Text', text: /i arbeid$/ }))?.text).toMatch(/^🏗️ 👷\S*🦺 1 i arbeid$/)
  await ui.unmount()
})

test('en verdi lagret av en eldre versjon gir tom byggeplass', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  on('state.get', () => ({ value: { value: [{ id: 'gammel' }], version: 1 } }))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect((await ui.find({ type: 'Text', text: /Ingen arbeidere/ }))?.text).toBe(
    'Ingen arbeidere på stillaset. De møter opp her når Claude starter en agent.',
  )
  await ui.unmount()
})

test('byggekortet under et verktøykall viser hvem, hva og murstein for linjene', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)
  const input = { file_path: '/repo/src/ifc.py', old_string: 'a\nb', new_string: 'a\nb\nc\nd' }
  await $.tool.call({ tool: 'Edit', tool_use_id: 'tu1', agentId: 'a1', ...input })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({
      plugin: 'byggeplass',
      component: 'ToolUse',
      requestId: 'tu1',
      surface,
      props: { tool_use_id: 'tu1', tool: 'Edit', input, isRunning: false, isErrored: false, isInterrupted: false },
    })
    const line = await ui.find({ type: 'Text', text: /Murer om/ })
    expect(line?.text).toMatch(/^👷\S* Landmåler 1 · 🧱 Murer om ifc\.py ▰+▰+ \+4 −2 ✅$/)
    await ui.unmount()
  }
})

test('byggekortet viser at en kommando kjører, og hvem som kalles inn', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', tool_use_id: 'tu2', command: 'pytest', description: 'Kjør testene' })

  const running = await $.ui.mount({
    plugin: 'byggeplass',
    component: 'ToolUse',
    requestId: 'tu2',
    surface: 'desktop',
    props: { tool_use_id: 'tu2', tool: 'Bash', input: { command: 'pytest', description: 'Kjør testene' }, isRunning: true, isErrored: false, isInterrupted: false },
  })
  expect((await running.find({ type: 'Text', text: /Maskinen kjører/ }))?.text).toBe('⛑️ Byggeleder · 🔨 Maskinen kjører: Kjør testene ⏳')
  await running.unmount()

  const call = await $.ui.mount({
    plugin: 'byggeplass',
    component: 'ToolUse',
    requestId: 'tu3',
    surface: 'desktop',
    props: { tool_use_id: 'tu3', tool: 'Agent', input: { subagent_type: 'Explore', description: 'Finn vegger' }, isRunning: false, isErrored: true, isInterrupted: false },
  })
  expect((await call.find({ type: 'Text', text: /Kaller inn/ }))?.text).toBe('📣 Kaller inn en landmåler: Finn vegger ❌')
  await call.unmount()
})

test('cellen ved meldingsfeltet viser etasjer, fremdrift og mannskap', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)
  for (let i = 0; i < 7; i++) {
    await $.tool.call({ tool: 'Read', file_path: `/x/f${i}.py`, agentId: 'a1' })
  }

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({
      plugin: 'byggeplass',
      component: 'BesidePrompt',
      requestId: 'beside',
      surface,
      props: { maxColumns: 30, floatRows: 10, floatColumns: 80, isWorking: true, view: {} },
    })
    // 7 kall: første etasje (5) er reist, og 2 av 10 er gjort på den andre.
    expect((await ui.find({ type: 'Text' }))?.text).toMatch(/^🏗️1 ▰▱▱▱▱ 👷\S*$/)
    await ui.unmount()
  }
})

test('meldingene får sperrebånd og blåkopi', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const spy = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(spy.looks[0]).toMatchObject({
    style: {
      UserMessage: { fill: { vector: { slice: [10, 0, 0, 0], repeat: true } } },
      AssistantMessage: { backgroundColor: 'surface-1', fill: { vector: { size: [24, 24], repeat: true } } },
    },
  })
})

test('panelet åpner seg ikke ved oppstart, bare første gang en arbeider møter opp', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const spy = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(spy.opens).toBe(0)

  await $.agent.spawn(SPAWN)
  expect(spy.opens).toBe(1)

  await $.agent.spawn({ ...SPAWN, tool_use_id: 't2' })
  expect(spy.opens).toBe(1)
})

test('byggeplassen følger samtalen, så en gjenopptatt økt får den tilbake', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  engine(on)
  const kept: string[] = []
  on('state.set', ($$, e, next) => {
    if (e.lasts === 'transcript') {
      kept.push(e.key)
    }

    return next(e)
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn(SPAWN)
  await $.tool.call({ tool: 'Read', file_path: '/x/a.py', agentId: 'a1' })

  expect(kept).toContain('agents')
  expect(kept).toContain('plass')
  expect(kept).toContain('log')
  expect(kept).not.toContain('calls')
})
