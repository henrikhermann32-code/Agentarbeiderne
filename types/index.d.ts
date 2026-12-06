export type ArbeiderStatus = 'jobber' | 'venter' | 'ferdig' | 'feilet' | 'stoppet'

/** En agent på byggeplassen. */
export type Arbeider = {
  /** Agentens id, slik agent.spawn svarte den. */
  id: string
  /** Agenttypen (Explore, Plan, general-purpose, ...). */
  type: string
  /** Agentkallets korte beskrivelse. */
  description: string
  /** Begynnelsen av oppgaven agenten fikk. */
  task: string
  /** Hvordan arbeideren ser ut (👷 med hudtone og kjønn). */
  figure: string
  /** Faget, etter agenttypen: Tømrer, Landmåler, Arkitekt, ... */
  role: string
  /** Nummer blant agentene av samme fag i denne økten. */
  number: number
  parentId?: string
  isBackground: boolean
  isWorkflow: boolean
  isTeammate: boolean
  startedAt: number
  endedAt?: number
  status: ArbeiderStatus
  tool?: string
  detail?: string
  lastTool?: string
  lastDetail?: string
  toolCount: number
  result?: string
}

export type HendelseType = 'start' | 'verktoy' | 'ferdig' | 'feilet' | 'stoppet'

/** En linje i byggedagboka. */
export type Hendelse = {
  at: number
  kind: HendelseType
  /** Arbeiderens id, eller 'leder' for Claude selv. */
  who: string
  /** Figur, verktøy og navn slik det skal vises. */
  label: string
  text: string
}

/** Tilstanden til byggeleder (Claude i hovedsamtalen). */
export type LederStatus = 'jobber' | 'venter' | 'pause'

/** Tall for hele byggeplassen i denne økten. */
export type Plass = {
  startedAt: number
  /** Alle verktøykall, Claudes egne og arbeidernes. */
  toolCalls: number
  leader: LederStatus
  leaderWaitingFor?: string
  leaderTool?: string
  leaderDetail?: string
  leaderCalls: number
  /** Krana: fra og til, 0 er ved masta og 1 ytterst på jibben; at er når den startet. */
  craneFrom: number
  craneTo: number
  craneAt: number
}

/** Det bakgrunnsscenen tegnes etter. Endres sjelden, så scenen tegnes sjelden på nytt. */
export type Scene = {
  floors: number
  crew: readonly { id: string; seed: number; title: string }[]
  isLeaderActive: boolean
  craneFrom: number
  craneTo: number
  craneAt: number
}

export type Fane = 'plass' | 'dagbok' | 'mannskap'

/** Dagskift følger lyst modus, nattskift mørkt, auto følger systemet. */
export type Skift = 'auto' | 'dag' | 'natt'

declare module 'claude-code' {
  interface PluginState {
    byggeplass: {
      agents: Shaped<Arbeider[]>
      log: Shaped<Hendelse[]>
      plass: Shaped<Plass>
      scene: Shaped<Scene>
      now: number
      tab: Fane
      selected: string
      shift: Skift
      /** Om panelet er åpnet av seg selv i denne økten; det skjer bare én gang. */
      opened: boolean
      /** Hvem som gjorde hvert verktøykall, etter tool_use_id: figur og navn. */
      calls: StateFamily<string>
    }
  }
}
