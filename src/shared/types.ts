export interface Settings {
  accent: string            // hex, e.g. #62C43A
  ramMb: number
  jvmArgs: string
  width: number
  height: number
  fullscreen: boolean
  gameDir: string
  performanceFlags: boolean // tuned JVM flags for smoother frame times
  autoUpdate: boolean       // install new versions automatically when the launcher starts
  highPerfGpu: boolean      // Windows: ask for the fast GPU on dual-GPU laptops
  closeOnLaunch: boolean
  selectedAccount: string | null
  profile: string
  showGameLog: boolean      // open the live game log window when the game launches
  bgMode: 'smooth' | 'low' | 'off'
  timeOfDay: 'cycle' | 'day' | 'sunset' | 'night'
  selectedServer: string | null
  // --- launcher ---
  openOnStartup: boolean
  startupMode: 'tray' | 'window'
  instantLaunch: boolean
  fpsMods: boolean
  discordRpc: boolean
  language: 'en' | 'ur' | 'es' | 'fr' | 'de' | 'pt-BR' | 'ru' | 'zh-CN' | 'ja' | 'ko' | 'ar' | 'hi' | 'tr' | 'id' | 'it' | 'nl' | 'pl' | 'bn' | 'fa' | 'vi'
  sendErrorReports: boolean
  uiScale: number            // percent, 50..100
  animations: boolean
  graphicsRenderer: 'auto' | 'gpu' | 'software'
  backgroundFps: 15 | 24 | 30 | 60
  // --- game ---
  java8: string; java17: string; java21: string; java25: string   // custom runtime paths ('' = managed)
  javaOverride: { j8: boolean; j17: boolean; j21: boolean; j25: boolean }
  prelaunchHook: string
  postExitHook: string
  wrapperHook: string
  envVars: string            // KEY=VALUE separated by ; or newline
  consoleOnLaunch: 'off' | 'primary' | 'secondary'
  onGameStart: 'keep' | 'minimize' | 'close'
}

export interface PublicAccount {
  id: string
  type: 'msa' | 'offline'
  name: string
  uuid: string
}

export interface DeviceCodeInfo { userCode: string; verificationUri: string }

export type LoaderKind = 'vanilla' | 'fabric'

export interface Profile {
  id: string
  name: string
  mcVersion: string
  loader: LoaderKind
  loaderVersion?: string
  ramMb?: number             // overrides the global memory setting
  jvmArgs?: string           // overrides the global JVM arguments
  color: string
  lastPlayed?: string
  playSeconds?: number
  quickServer?: string
  pinned?: boolean
}

export interface McVersionInfo { id: string; type: 'release' | 'snapshot'; releaseTime: string; fabric: boolean }

export type ProjectType = 'mod' | 'modpack' | 'resourcepack' | 'shader'
export interface BrowseHit { id: string; slug: string; title: string; description: string; icon: string | null; downloads: number; author: string }
export interface InstalledItem { id: string; title: string; type: ProjectType; file: string; version: string; dep?: boolean; manual?: boolean; enabled?: boolean; icon?: string }
export interface PlanNote { level: 'info' | 'warn' | 'danger'; text: string }
export interface PlanDep { id: string; title: string; icon: string | null; status: 'installed' | 'disabled' | 'missing'; optional: boolean; note: string | null }
export interface ModPlan {
  project: { id: string; title: string; icon: string | null; slug: string }
  version: { id: string; number: string; name: string; type: string; date: string; file: string | null; size: number | null }
  installed: { version: string; versionId?: string } | null
  direction: 'new' | 'same' | 'upgrade' | 'downgrade' | 'unknown'
  deps: PlanDep[]; warnings: PlanNote[]; needsReview: boolean
}
export interface ModVersion { id: string; number: string; name: string; type: string; date: string; downloads: number }
export interface CrashFix { id: string; action: string; label: string; detail: string; recommended: boolean; params: Record<string, unknown> }
export interface CrashDiagnosis { id: string; title: string; severity: 'high' | 'medium' | 'low'; summary: string; evidence: string[]; fixes: CrashFix[]; manual: string[] }
export interface CrashAnalysis { profileId: string; profileName: string; diagnoses: CrashDiagnosis[]; report: string | null; crashed: boolean }
export interface SetupStatus { javaMajor: number | null; javaReady: boolean; gameReady: boolean }
export interface MigrateResult { updated: string[]; failed: { title: string; reason: string }[] }
export interface WorldEntry { name: string; modified: number }
export interface AnyWorld { profileId: string; profileName: string; mcVersion: string; name: string; size: number; modified: number; icon: string | null }

export type LaunchStage = 'idle' | 'account' | 'java' | 'mods' | 'game' | 'starting' | 'running' | 'error' | 'assets'
export interface LaunchState {
  profileId: string
  stage: LaunchStage
  label: string
  progress: number | null   // 0..1, null = indeterminate
  detail?: string
  error?: string
}



export interface SystemInfo {
  customMsApp: boolean; totalMemMb: number; platform: string; defaultGameDir: string; appVersion: string }

export interface UpdateCheck { current: string; latest: string | null; updated: boolean; error?: string }

// ---------- hosted servers ----------
export type ServerKind = 'paper' | 'vanilla' | 'fabric'
export type ServerState = 'stopped' | 'starting' | 'running' | 'stopping'
export interface HostedServer {
  id: string; name: string; kind: ServerKind; mcVersion: string; ramMb: number; port: number; jvmArgs: string
  /** Set when the server's files are in a shared folder instead of the launcher's own folder. */
  dir?: string
}
export interface ServerStatusMsg { id: string; state: ServerState; label?: string; progress?: number | null; error?: string }
export interface ServerMetrics { cpuPercent: number | null; ramBytes: number | null; ramLimitBytes: number; storageBytes: number; diskFreeBytes: number; uptimeSeconds: number }
export interface FileEntry { name: string; dir: boolean; size: number }
export interface BackupEntry { name: string; size: number; time: string }
export interface SkinInfo { dataUrl: string; slim: boolean }

export interface NewsEntry { version: string; type: string; title: string; date: string; text: string; image: string }

/** The Discord account signed in to the Discord desktop app on this PC (read from Discord itself, no login window). */
export interface DiscordUser { id: string; username: string; globalName: string | null; avatar: string | null }

/** What the launcher has recorded for one account: launches, how long the game took to open, and how long each session lasted. */
export interface AccountStats {
  since: number
  launches: number
  /** Milliseconds from pressing Play to the game being up, newest last (the last 30). */
  launchMs: number[]
  fastest: number | null
  sessions: number
  sessionSec: number
  longestSec: number
  lastLaunch: number
  /** Launches per Minecraft version. */
  byVersion: Record<string, number>
  /** Seconds played per local day (YYYY-MM-DD), the last 21 days that had a session. */
  days: Record<string, number>
}

/** A video the clip recorder saved. `trimStart`/`trimEnd` (seconds) are the part the player chose to keep; the file itself is never cut. */
export interface Clip { id: string; title: string; path: string; size: number; modified: number; trimStart: number | null; trimEnd: number | null }
export interface ClipList { dir: string; clips: Clip[] }

/** What a person may do on a shared server. The owner always may do everything. */
export interface SharePerms { start: boolean; stop: boolean; restart: boolean; console: boolean; commands: boolean; files: boolean; backups: boolean }
export interface ShareMember { uid: string; name: string; status: string; perms: SharePerms; joined: number }
export interface ShareRequest { uid: string; name: string; at: number }
export interface ShareStatus {
  shared: boolean
  membership?: 'owner' | 'member' | 'pending' | 'none'
  isOwner?: boolean
  me?: { uid: string; name: string }
  perms?: SharePerms
  owner?: { uid: string; name: string }
  name?: string
  members?: ShareMember[]
  requests?: ShareRequest[]
  /** Who runs the server right now (on their PC), if anyone. */
  lock?: { holder: string; uid: string; live: boolean; mine: boolean; since: number } | null
  /** True while this PC waits for another PC to give the server up, to start it here. */
  waiting?: boolean
  folder?: string
}
