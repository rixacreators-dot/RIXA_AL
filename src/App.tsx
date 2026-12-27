import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import type { User } from '@supabase/supabase-js'
import {
  completeMagicLink,
  sendMagicLink,
  supabase,
  supabaseConfigured,
  syncTaskHistory,
} from './lib/supabase'
import type { LocalTaskHistory } from './lib/supabase'
import { appCatalog, createTaskProposal } from './lib/taskPlanner.mjs'
import type { TaskProposal } from './lib/taskPlanner.mjs'
import {
  AppWindow, Bell, ChevronRight, CircleStop, Clock3, History, Home, Languages, RefreshCw,
  Mic, MicOff, Search, Settings, ShieldCheck, Sparkles, Square,
  Volume2, X, Zap,
} from 'lucide-react'
import './index.css'

type Screen = 'home' | 'apps' | 'tasks' | 'history' | 'settings'
type VoiceState = 'idle' | 'listening' | 'processing' | 'working' | 'success' | 'error'
type DesktopShell = 'browser' | 'electron' | 'pyside6'
const HISTORY_STORAGE_KEY = 'rixa.taskHistory.v1'
const HISTORY_SYNC_CONSENT_KEY = 'rixa.historySyncConsent.v1'

function detectDesktopShell(): DesktopShell {
  if (window.rixa) return 'electron'
  if (window.rixaHostInfo?.shell === 'pyside6'
    || new URLSearchParams(window.location.search).get('shell') === 'pyside6') return 'pyside6'
  return 'browser'
}

function readLocalHistory(): LocalTaskHistory[] {
  try {
    const stored = window.localStorage.getItem(HISTORY_STORAGE_KEY)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every((item) =>
      item && typeof item.id === 'string'
      && typeof item.request === 'string'
      && typeof item.appName === 'string'
      && typeof item.status === 'string'
      && typeof item.createdAt === 'string',
    )) throw new Error('Saved task history has an invalid format')
    return parsed
  } catch (error) {
    console.error('Unable to read local task history', error)
    return []
  }
}

const nav = [
  { id: 'home' as Screen, label: 'Home', icon: Home },
  { id: 'apps' as Screen, label: 'Apps', icon: AppWindow },
  { id: 'tasks' as Screen, label: 'Tasks', icon: Zap },
  { id: 'history' as Screen, label: 'History', icon: History },
  { id: 'settings' as Screen, label: 'Settings', icon: Settings },
]

function StatusPill({ status, tone = 'good' }: { status: string; tone?: 'good' | 'muted' | 'warn' }) {
  return <span className={`status-pill ${tone}`}><i />{status}</span>
}

function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const [desktopShell, setDesktopShell] = useState<DesktopShell>(detectDesktopShell)
  const [language, setLanguage] = useState<'en' | 'ta'>('en')
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [request, setRequest] = useState('')
  const [recognized, setRecognized] = useState('')
  const [taskProposal, setTaskProposal] = useState<TaskProposal | null>(null)
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')
  const [installedApps, setInstalledApps] = useState<DetectedApp[]>([])
  const [appsScanned, setAppsScanned] = useState(false)
  const [appsLoading, setAppsLoading] = useState(false)
  const [appScanError, setAppScanError] = useState('')
  const [launchingAppId, setLaunchingAppId] = useState('')
  const [sceneCreating, setSceneCreating] = useState(false)
  const [scenePlanning, setScenePlanning] = useState(false)
  const [ollamaChecking, setOllamaChecking] = useState(false)
  const [ollamaModels, setOllamaModels] = useState<string[]>([])
  const [ollamaStatus, setOllamaStatus] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [email, setEmail] = useState('')
  const [magicLinkSent, setMagicLinkSent] = useState(false)
  const [authBusy, setAuthBusy] = useState(false)
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncConsentUserId, setSyncConsentUserId] = useState(
    () => window.localStorage.getItem(HISTORY_SYNC_CONSENT_KEY) ?? '',
  )
  const syncEnabled = Boolean(user && syncConsentUserId === user.id)
  const [historyItems, setHistoryItems] = useState<LocalTaskHistory[]>(readLocalHistory)
  const [historySearch, setHistorySearch] = useState('')
  const recognitionRef = useRef<any>(null)
  const finalTranscriptRef = useRef('')
  const intentionalStopRef = useRef(false)
  const restartTimerRef = useRef<number | null>(null)
  const recognitionFailedRef = useRef(false)

  const notify = (message: string) => setToast(message)

  useEffect(() => {
    const handleHostReady = () => setDesktopShell(detectDesktopShell())
    window.addEventListener('rixa-host-ready', handleHostReady)
    handleHostReady()
    return () => window.removeEventListener('rixa-host-ready', handleHostReady)
  }, [])

  const refreshApps = async () => {
    if (!window.rixa) {
      notify('Live app detection is available in the Windows desktop app.')
      return
    }
    setAppsLoading(true)
    setAppScanError('')
    try {
      setInstalledApps(await window.rixa.scanApps())
      setAppsScanned(true)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'App scan failed'
      setAppScanError(message)
      notify(`App scan failed: ${message}`)
    } finally {
      setAppsLoading(false)
    }
  }

  useEffect(() => {
    const desktopApi = window.rixa
    if (!desktopApi) return
    let active = true
    void desktopApi.scanApps().then((result) => {
      if (!active) return
      setInstalledApps(result)
      setAppsScanned(true)
    }).catch((error: unknown) => {
      if (!active) return
      const message = error instanceof Error ? error.message : 'App scan failed'
      setAppScanError(message)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timeout)
  }, [toast])

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) notify(`Could not restore Supabase session: ${error.message}`)
      else setUser(data.session?.user ?? null)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })
    const removeAuthCallback = window.rixa?.onAuthCallback((url) => {
      void completeMagicLink(url).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'The sign-in link could not be verified'
        notify(`Sign-in failed: ${message}`)
      })
    })
    return () => {
      active = false
      subscription.unsubscribe()
      removeAuthCallback?.()
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyItems))
    } catch (error) {
      console.error('Unable to save local task history', error)
    }
  }, [historyItems])

  useEffect(() => () => {
    intentionalStopRef.current = true
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current)
    recognitionRef.current?.abort?.()
  }, [])

  const requestMagicLink = async () => {
    if (desktopShell === 'pyside6') {
      notify('Supabase sign-in is not connected to the PySide6 shell yet. Use the Electron app for cloud sync.')
      return
    }
    const address = email.trim()
    if (!address || !supabase) {
      notify(supabase ? 'Enter your email address first' : 'Supabase is not configured')
      return
    }
    setAuthBusy(true)
    try {
      const redirectTo = window.rixa ? 'rixaal://auth/callback' : window.location.origin
      await sendMagicLink(address, redirectTo)
      setMagicLinkSent(true)
      notify('Sign-in link sent. Open it on this device to sign in.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not send sign-in link'
      notify(`Sign-in failed: ${message}`)
    } finally {
      setAuthBusy(false)
    }
  }

  const signOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) notify(`Sign-out failed: ${error.message}`)
  }

  const setHistorySyncConsent = (enabled: boolean) => {
    if (enabled && !user) {
      notify('Sign in before enabling history sync')
      return
    }
    try {
      const consentUserId = enabled ? user?.id ?? '' : ''
      window.localStorage.setItem(HISTORY_SYNC_CONSENT_KEY, consentUserId)
      setSyncConsentUserId(consentUserId)
    } catch (error) {
      console.error('Unable to save history sync preference', error)
      notify('Could not save the sync preference')
    }
  }

  const syncHistory = async () => {
    if (desktopShell === 'pyside6') {
      notify('Cloud history sync is not connected to the PySide6 shell yet.')
      return
    }
    if (!user || !syncEnabled) {
      notify('Sign in and enable history sync before syncing')
      return
    }
    if (!supabase) {
      notify('Supabase is not configured')
      return
    }
    setSyncBusy(true)
    try {
      const remoteHistory = await syncTaskHistory(user.id, historyItems)
      const merged = new Map(historyItems.map((item) => [item.id, item]))
      remoteHistory.forEach((item) => merged.set(item.id, item))
      setHistoryItems([...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
      notify(remoteHistory.length
        ? `Synced ${remoteHistory.length} request${remoteHistory.length === 1 ? '' : 's'}`
        : 'No task history to sync yet')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not sync task history'
      notify(`Sync failed: ${message}`)
    } finally {
      setSyncBusy(false)
    }
  }

  const launchApp = async (appId: string, historyId?: string) => {
    const app = appCatalog.find((item) => item.id === appId)
    if (!app || !window.rixa) {
      notify('App launch is available only through the Windows desktop app.')
      return
    }
    setLaunchingAppId(appId)
    try {
      const result = await window.rixa.launchApp(appId)
      if (!result.ok) {
        notify(result.message)
        return
      }
      setTaskProposal((proposal) => {
        if (!proposal || proposal.id !== historyId) return proposal
        return { ...proposal, launchRequested: true }
      })
      if (historyId) {
        setHistoryItems((items) => items.map((item) => item.id === historyId
          ? { ...item, appName: app.name, status: 'Launch requested' }
          : item))
      }
      notify(`${app.name}: ${result.message}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'App launch request failed'
      notify(`Could not open ${app.name}: ${message}`)
    } finally {
      setLaunchingAppId('')
    }
  }

  const createBlenderHomeScene = async (historyId: string) => {
    if (!window.rixa) {
      notify('Blender scene generation requires the Windows desktop app.')
      return
    }
    setSceneCreating(true)
    try {
      const result = await window.rixa.createBlenderHomeScene()
      if (result.cancelled) {
        notify('Scene creation cancelled. No file was created.')
        return
      }
      if (!result.ok) {
        notify(result.message)
        return
      }
      setTaskProposal((proposal) => proposal?.id === historyId
        ? { ...proposal, sceneCreated: true, resultFileName: result.fileName }
        : proposal)
      setHistoryItems((items) => items.map((item) => item.id === historyId
        ? { ...item, appName: 'Blender', status: `Scene created: ${result.fileName ?? '.blend'}` }
        : item))
      setVoiceState('success')
      notify(result.message)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Blender scene generation failed'
      notify(`Could not create Blender scene: ${message}`)
    } finally {
      setSceneCreating(false)
    }
  }

  const checkOllama = async () => {
    if (!window.rixa) {
      setOllamaStatus('Ollama integration requires the Windows desktop app.')
      return
    }
    setOllamaChecking(true)
    try {
      const result = await window.rixa.ollamaModels()
      setOllamaModels(result.models)
      setOllamaStatus(result.ok
        ? result.models.length
          ? `Connected · ${result.models.join(', ')}`
          : 'Connected, but no local model is installed.'
        : result.message ?? 'Could not connect to Ollama.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not check Ollama.'
      setOllamaStatus(message)
      notify(message)
    } finally {
      setOllamaChecking(false)
    }
  }

  const planBlenderScene = async (historyId: string) => {
    const proposal = taskProposal
    if (!proposal || proposal.id !== historyId || !window.rixa) {
      notify('Local scene planning is available in the Windows desktop app.')
      return
    }
    setScenePlanning(true)
    try {
      const scenePlan = await window.rixa.planBlenderScene(proposal.request)
      setTaskProposal((current) => current?.id === historyId ? { ...current, scenePlan } : current)
      setVoiceState('success')
      notify(`Local plan ready: ${scenePlan.objects.length} scene objects to review.`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Local scene planning failed.'
      notify(`Could not plan Blender scene: ${message}`)
    } finally {
      setScenePlanning(false)
    }
  }

  const createBlenderScene = async (historyId: string) => {
    const scenePlan = taskProposal?.id === historyId ? taskProposal.scenePlan : undefined
    if (!scenePlan || !window.rixa) {
      notify('Create a local scene plan first in the Windows desktop app.')
      return
    }
    setSceneCreating(true)
    try {
      const result = await window.rixa.createBlenderScene(scenePlan)
      if (result.cancelled) {
        notify('Scene creation cancelled. No file was created.')
        return
      }
      if (!result.ok) {
        notify(result.message)
        return
      }
      setTaskProposal((proposal) => proposal?.id === historyId
        ? { ...proposal, sceneCreated: true, resultFileName: result.fileName }
        : proposal)
      setHistoryItems((items) => items.map((item) => item.id === historyId
        ? { ...item, appName: 'Blender', status: `Scene created: ${result.fileName ?? '.blend'}` }
        : item))
      setVoiceState('success')
      notify(result.message)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Blender scene generation failed.'
      notify(`Could not create Blender scene: ${message}`)
    } finally {
      setSceneCreating(false)
    }
  }

  const stopVoice = () => {
    intentionalStopRef.current = true
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }
    recognitionRef.current?.stop?.()
    recognitionRef.current = null
    if (finalTranscriptRef.current.trim()) {
      setRequest(finalTranscriptRef.current.trim())
      setRecognized(finalTranscriptRef.current.trim())
      setVoiceState('processing')
    } else {
      setVoiceState('idle')
    }
  }

  const startVoice = () => {
    if (desktopShell === 'pyside6') {
      setVoiceState('error')
      notify('Voice services are still being migrated. Type your request for now.')
      return
    }
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) {
      setVoiceState('error')
      notify(language === 'ta' ? 'இந்த உலாவியில் குரல் கண்டறிதல் கிடைக்கவில்லை' : 'Voice recognition is unavailable in this browser')
      return
    }
    intentionalStopRef.current = false
    recognitionFailedRef.current = false
    const recognition = new SpeechRecognition()
    recognition.lang = language === 'ta' ? 'ta-IN' : 'en-US'
    recognition.interimResults = true
    recognition.continuous = true
    recognition.maxAlternatives = 1
    finalTranscriptRef.current = ''
    setRecognized('')
    setRequest('')
    recognition.onstart = () => setVoiceState('listening')
    recognition.onresult = (event: any) => {
      let finalText = ''
      let interimText = ''
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i]
        if (result.isFinal) finalText += result[0].transcript
        else interimText += result[0].transcript
      }
      const text = (finalText + interimText).trim()
      finalTranscriptRef.current = text
      setRecognized(text)
      setRequest(text)
    }
    recognition.onend = () => {
      if (intentionalStopRef.current || recognitionFailedRef.current || recognitionRef.current !== recognition) return
      setVoiceState('listening')
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current)
      restartTimerRef.current = window.setTimeout(() => {
        if (intentionalStopRef.current || recognitionRef.current !== recognition) return
        try {
          recognition.start()
        } catch {
          setVoiceState('error')
        }
      }, 250)
    }
    recognition.onerror = (event: any) => {
      if (intentionalStopRef.current) return
      if (event.error === 'no-speech' || event.error === 'aborted') {
        setVoiceState('listening')
        return
      }
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        intentionalStopRef.current = true
        recognitionRef.current = null
        setVoiceState('error')
        notify(language === 'ta' ? 'மைக்ரோபோன் அணுகல் அனுமதிக்கப்படவில்லை' : 'Microphone permission was denied')
        return
      }
      recognitionFailedRef.current = true
      recognitionRef.current = null
      setVoiceState('error')
      notify(language === 'ta' ? 'குரல் கண்டறிதலில் சிக்கல் ஏற்பட்டது' : 'Voice recognition encountered an error')
    }
    recognitionRef.current = recognition
    recognition.start()
  }

  const submitRequest = () => {
    const text = request.trim()
    if (!text) return notify(language === 'ta' ? 'கோரிக்கையை எழுதவும்' : 'Enter a request first')
    const id = crypto.randomUUID()
    const proposal = createTaskProposal(text, id)
    setRecognized(text)
    setHistoryItems((items) => [{
      id,
      request: text,
      appName: proposal.appId
        ? appCatalog.find((item) => item.id === proposal.appId)?.name ?? 'Not selected'
        : 'Not selected',
      status: 'Request received',
      createdAt: new Date().toISOString(),
    }, ...items])
    setTaskProposal(proposal)
    setScreen('tasks')
    setVoiceState('processing')
    window.setTimeout(() => setVoiceState('working'), 450)
  }

  const renderHome = () => (
    <div className="home-grid">
      <section className="hero-panel glass">
        <div className="hero-copy">
          <span className="eyebrow"><Sparkles size={13}/> RIXA AL · LOCAL ASSISTANT</span>
          <h1>{language === 'ta' ? 'வணக்கம், சத்யா' : 'Good morning, Satya'} <span>👋</span></h1>
          <p>{language === 'ta' ? 'இன்று எதைச் செய்யலாம்?' : 'What would you like to do today?'}</p>
        </div>

        <div className="orb-wrap">
          <motion.button
            aria-label={desktopShell === 'pyside6'
              ? 'Voice input is not available in this migration phase'
              : voiceState === 'listening'
                ? (language === 'ta' ? 'கேட்பதை நிறுத்து' : 'Stop listening')
                : (language === 'ta' ? 'குரல் உள்ளீட்டை தொடங்கு' : 'Start voice input')}
            className={`voice-orb ${voiceState}`}
            disabled={desktopShell === 'pyside6'}
            onClick={voiceState === 'listening' ? stopVoice : startVoice}
            whileTap={{ scale: 0.96 }}
          >
            <div className="orb-ring ring-one"/>
            <div className="orb-ring ring-two"/>
            {voiceState === 'listening' ? <MicOff size={36}/> : <Mic size={36}/>}
          </motion.button>
          <div className="voice-label">
            <strong>{desktopShell === 'pyside6' ? 'Voice setup pending' : voiceState === 'idle' ? (language === 'ta' ? 'நான் கேட்கிறேன்' : 'Tap to speak') :
              voiceState === 'listening' ? (language === 'ta' ? 'கேட்கிறது...' : 'Listening...') :
              voiceState === 'processing' ? (language === 'ta' ? 'புரிந்துகொள்ளப்படுகிறது...' : 'Understanding...') :
              voiceState === 'working' ? (language === 'ta' ? 'திட்டம் தயாராகிறது...' : 'Preparing plan...') :
              voiceState === 'success' ? (language === 'ta' ? 'திட்டம் தயார்' : 'Plan ready') :
              (language === 'ta' ? 'மீண்டும் முயலவும்' : 'Try again')}</strong>
            <span>{desktopShell === 'pyside6' ? 'Type a request for now'
              : voiceState === 'idle'
                ? (language === 'ta' ? 'தமிழ் அல்லது English' : 'English or Tamil')
              : voiceState === 'listening'
                ? (language === 'ta' ? 'உங்கள் கோரிக்கையை சொல்லுங்கள்' : 'Say your request')
                : 'RIXA AL'}</span>
            {voiceState === 'listening' && (
              <button className="stop-listening" type="button" onClick={stopVoice}>
                <CircleStop size={13}/> {language === 'ta' ? 'கேட்பதை நிறுத்து' : 'Stop listening'}
              </button>
            )}
          </div>
        </div>

        {recognized && <div className="recognized"><span>{language === 'ta' ? 'கண்டறிந்தவை' : 'Recognized'}</span><b>{recognized}</b></div>}

        <div className="request-box">
          <input
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitRequest()}
            placeholder={language === 'ta' ? 'அல்லது உங்கள் கோரிக்கையை எழுதுங்கள்...' : 'Or type a request...'}
            aria-label="Text request"
          />
          <button className="send-button" onClick={submitRequest} aria-label="Submit request">
            <ChevronRight size={20}/>
          </button>
        </div>
      </section>

      <aside className="right-stack">
        <section className="panel activity-panel">
          <div className="panel-head"><div><span>Recent activity</span><small>Demo data</small></div><button onClick={() => setScreen('history')}>View all</button></div>
          <div className="activity-list">
            <div className="activity-item"><div className="activity-icon cyan"><Clock3 size={16}/></div><div><strong>Create monthly report</strong><span>Excel · 12 min ago</span></div><StatusPill status="Demo" tone="muted"/></div>
            <div className="activity-item"><div className="activity-icon violet"><Square size={15}/></div><div><strong>Export presentation slides</strong><span>PowerPoint · Yesterday</span></div><StatusPill status="Demo" tone="muted"/></div>
            <div className="activity-item"><div className="activity-icon amber"><AppWindow size={16}/></div><div><strong>Open project workspace</strong><span>Unity · Yesterday</span></div><StatusPill status="Demo" tone="muted"/></div>
          </div>
        </section>

        <section className="panel apps-panel">
          <div className="panel-head"><div><span>Installed apps</span><small>{!window.rixa ? desktopShell === 'pyside6' ? 'Connector migration pending' : 'Windows desktop scan required' : appScanError ? 'Scan failed' : appsLoading || !appsScanned ? 'Scanning installed apps...' : 'Windows scan complete'}</small></div><button onClick={() => setScreen('apps')}>Manage</button></div>
          <div className="app-status-list">
            {appCatalog.slice(0, 4).map((app) => {
              const detected = installedApps.find((item) => item.id === app.id)
              const label = !window.rixa
                ? desktopShell === 'pyside6' ? 'Connector migration pending' : 'Desktop app required'
                : appScanError
                  ? 'Scan failed'
                  : appsLoading || !appsScanned
                    ? 'Scanning...'
                    : detected?.installed ? 'Installed' : 'Not detected'
              return (
                <div className="app-status" key={app.id}>
                  <div className="app-icon">{app.name[0]}</div>
                  <div><strong>{app.name}</strong><span>{label}</span></div>
                  <StatusPill status={detected?.installed ? 'Launch' : '—'} tone={detected?.installed ? 'good' : 'muted'}/>
                </div>
              )
            })}
          </div>
        </section>
      </aside>
    </div>
  )

  const renderApps = () => (
    <section className="page">
      <div className="page-heading">
        <div><span className="eyebrow">WINDOWS CONNECTORS</span><h2>Installed apps</h2></div>
        <button className="secondary-button" disabled={appsLoading || !window.rixa} onClick={() => void refreshApps()}>
          <RefreshCw size={15}/> {appsLoading ? 'Scanning...' : 'Rescan apps'}
        </button>
      </div>
      <p className="connector-note">Live detection checks known Windows install paths and App Paths registry entries. Supported action today: open the app only.</p>
      {!window.rixa && desktopShell === 'browser' && <div className="sync-notice">Live app detection and launch work in the installed Windows desktop app, not this browser preview.</div>}
      {!window.rixa && desktopShell === 'pyside6' && <div className="sync-notice">PySide6 desktop shell connected. Existing app actions remain in the Electron shell until they are migrated and verified.</div>}
      {appScanError && <div className="sync-notice">App scan error: {appScanError}</div>}
      <div className="search-row"><Search size={17}/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search apps..."/></div>
      <div className="apps-grid">
        {appCatalog.filter((item) => item.name.toLowerCase().includes(search.toLowerCase())).map((app) => {
          const detected = installedApps.find((item) => item.id === app.id)
          const isInstalled = detected?.installed ?? false
          const status = !window.rixa
            ? 'Desktop only'
            : appScanError
              ? 'Scan error'
              : appsLoading || !appsScanned
                ? 'Scanning'
                : isInstalled ? 'Installed' : 'Not detected'
          return (
          <article className="app-card glass" key={app.id}>
            <div className="app-card-head"><div className="large-app-icon">{app.name.split(' ').map(s => s[0]).join('').slice(0, 2)}</div><StatusPill status={status} tone={isInstalled ? 'good' : 'muted'}/></div>
            <h3>{app.name}</h3>
            <p>Verified supported action</p><b className="action-text">{isInstalled ? (app.id === 'blender' ? 'Open app · Create starter home scene' : 'Open app') : 'Not available until detected'}</b>
            <div className="setup-guide"><ShieldCheck size={15}/><span>{isInstalled ? 'Executable detected on this PC.' : detected?.supported === false ? detected.setup : app.setup}</span></div>
            <button
              className={isInstalled ? 'primary-button' : 'secondary-button'}
              disabled={!isInstalled || launchingAppId === app.id}
              onClick={() => void launchApp(app.id)}
            >
              {launchingAppId === app.id ? 'Requesting...' : isInstalled ? 'Open app' : 'Not available'}
            </button>
          </article>
            )
        })}
      </div>
    </section>
  )

  const renderTasks = () => {
    if (!taskProposal) {
      return (
        <section className="page">
          <div className="page-heading"><div><span className="eyebrow">ACTION PLANNER</span><h2>Tasks</h2></div></div>
          <div className="empty-tasks glass"><Zap size={22}/><h3>No pending request</h3><p>Speak or type a request on Home. RIXA AL will show only actions it can verify and safely run.</p><button className="secondary-button" onClick={() => setScreen('home')}>Go to Home</button></div>
        </section>
      )
    }

    const target = appCatalog.find((item) => item.id === taskProposal.appId)
    const detected = installedApps.find((item) => item.id === taskProposal.appId)
    const canLaunch = taskProposal.mode === 'launch' && Boolean(detected?.installed) && Boolean(window.rixa)
    const canCreateScene = (taskProposal.mode === 'create-blender-home'
      || (taskProposal.mode === 'create-blender-scene' && Boolean(taskProposal.scenePlan)))
      && Boolean(detected?.installed)
      && Boolean(window.rixa)
    const actionCompleted = Boolean(taskProposal.launchRequested || taskProposal.sceneCreated)
    const actionAvailable = canLaunch || canCreateScene
    const appScanPending = Boolean(window.rixa) && !appsScanned && !appScanError
    const planStatus = taskProposal.sceneCreated
      ? 'Scene created'
      : taskProposal.launchRequested
        ? 'Launch requested'
        : taskProposal.mode === 'create-blender-scene' && taskProposal.scenePlan
          ? 'Plan ready'
          : taskProposal.mode === 'create-blender-scene' && !window.rixa
              ? desktopShell === 'pyside6' ? 'Connector migration pending' : 'Desktop required'
        : actionAvailable ? 'Ready to run' : appScanPending ? 'Checking app' : 'Not executable'

    return (
      <section className="page">
        <div className="page-heading"><div><span className="eyebrow">ACTION PLANNER</span><h2>Review request</h2></div><StatusPill status={planStatus} tone={actionAvailable || actionCompleted ? 'good' : 'warn'}/></div>
        <div className="task-layout">
          <article className="task-card glass">
            <div className="task-head"><StatusPill status={taskProposal.mode === 'create-blender-home' ? 'Blender scene preset' : taskProposal.mode === 'create-blender-scene' ? 'Local AI scene plan' : taskProposal.mode === 'launch' ? 'Allowlisted action' : 'Unsupported action'} tone={taskProposal.mode !== 'unsupported' ? 'good' : 'warn'}/><span>Request · just now</span></div>
            <h3>{taskProposal.mode === 'create-blender-home'
              ? 'Create a starter home scene'
              : taskProposal.mode === 'create-blender-scene'
                ? taskProposal.scenePlan?.title ?? 'Plan a Blender scene'
                : target ? target.name : 'Request received'}</h3>
            <blockquote>{taskProposal.request}</blockquote>
            <div className="steps">
              <h4>Plan</h4>
              {taskProposal.mode === 'create-blender-home' ? (
                <>
                  <div className="step"><span>1</span><p>Choose where to save the .blend project</p><StatusPill status="Review" tone="warn"/></div>
                  <div className="step"><span>2</span><p>Build a starter house with procedural materials and textures</p></div>
                  <div className="step"><span>3</span><p>Add lighting and camera, save, then verify the project file</p></div>
                </>
              ) : taskProposal.mode === 'create-blender-scene' ? (
                <>
                  <div className="step"><span>1</span><p>Ask the local Ollama model for a constrained scene plan</p><StatusPill status="Local only" tone="muted"/></div>
                  <div className="step"><span>2</span><p>{taskProposal.scenePlan ? `Review ${taskProposal.scenePlan.objects.length} validated scene objects` : 'Review the proposed shapes and colors before creation'}</p></div>
                  <div className="step"><span>3</span><p>Choose a save location; create and verify the .blend project</p></div>
                </>
              ) : (
                <>
                  <div className="step"><span>1</span><p>{target ? `Match request to ${target.name}` : 'Check supported app actions'}</p><StatusPill status="Ready" tone="good"/></div>
                  <div className="step"><span>2</span><p>{taskProposal.mode === 'launch' ? (detected?.installed ? 'Confirm installed executable' : 'App is not detected on this PC') : 'No approved connector action is available'}</p></div>
                  <div className="step"><span>3</span><p>{taskProposal.mode === 'launch' ? 'Send a launch request to Windows' : 'No app action will be executed'}</p></div>
                </>
              )}
            </div>
            <div className={`task-explanation ${actionAvailable || actionCompleted ? 'available' : ''}`}>
              {taskProposal.sceneCreated
                ? `Created ${taskProposal.resultFileName ?? 'the Blender project'}. Open it in Blender to inspect the scene.`
                : taskProposal.launchRequested
                  ? 'Windows accepted the launch request. This confirms the request was sent, not that the app finished opening.'
                  : taskProposal.mode === 'create-blender-scene' && !window.rixa
                    ? 'Use the Windows desktop app. The browser preview cannot access local Ollama or Blender.'
                    : taskProposal.mode === 'create-blender-scene' && !taskProposal.scenePlan
                      ? 'Plan this request with Ollama running locally. No Blender action happens until you review the plan and choose a save location.'
                      : taskProposal.mode === 'create-blender-scene' && !detected?.installed
                        ? detected?.setup ?? 'Install Blender before creating the scene.'
                        : taskProposal.mode === 'create-blender-scene'
                          ? 'Review the generated scene objects, then choose a save location to create the .blend file.'
                  : !window.rixa
                    ? desktopShell === 'pyside6'
                      ? 'The PySide6 shell is active. Existing app actions remain in the Electron shell until they are migrated.'
                      : 'Use the Windows desktop app to scan installed applications and run this connector.'
                    : appScanPending
                      ? 'Checking whether Blender is installed...'
                      : appScanError
                        ? `App scan failed: ${appScanError}`
                    : target && !detected?.installed
                      ? detected?.setup ?? target.setup
                      : taskProposal.explanation}
            </div>
            {taskProposal.mode === 'create-blender-scene' && taskProposal.scenePlan && (
              <div className="steps">
                <h4>Proposed objects · {taskProposal.scenePlan.objects.length}</h4>
                {taskProposal.scenePlan.objects.map((item, index) => (
                  <div className="step" key={`${item.name}-${index}`}>
                      <span>{index + 1}</span>
                      <p>{item.name} · {item.shape}</p>
                      <StatusPill status={`Roughness ${item.roughness}`} tone="muted"/>
                  </div>
                ))}
                <div className="step"><span>+</span><p>One camera and one area light</p></div>
              </div>
            )}
            <div className="task-actions">
              <button className="secondary-button" disabled={sceneCreating || scenePlanning} onClick={() => { setTaskProposal(null); setScreen('home') }}><X size={15}/> Cancel</button>
              {taskProposal.mode === 'launch' && <button className="primary-button" disabled={!canLaunch || launchingAppId === taskProposal.appId || taskProposal.launchRequested} onClick={() => taskProposal.appId && void launchApp(taskProposal.appId, taskProposal.id)}>
                {launchingAppId === taskProposal.appId ? 'Opening...' : taskProposal.launchRequested ? 'Launch requested' : `Open ${target?.name ?? 'app'}`}
              </button>}
              {taskProposal.mode === 'create-blender-home' && <button className="primary-button" disabled={!canCreateScene || sceneCreating || taskProposal.sceneCreated} onClick={() => void createBlenderHomeScene(taskProposal.id)}>
                {sceneCreating ? 'Creating scene...' : taskProposal.sceneCreated ? 'Scene created' : 'Choose location & create .blend'}
              </button>}
              {taskProposal.mode === 'create-blender-scene' && !taskProposal.scenePlan && <button className="primary-button" disabled={!window.rixa || scenePlanning} onClick={() => void planBlenderScene(taskProposal.id)}>
                {scenePlanning ? 'Planning locally...' : 'Plan with local AI'}
              </button>}
              {taskProposal.mode === 'create-blender-scene' && taskProposal.scenePlan && <button className="primary-button" disabled={!canCreateScene || sceneCreating || taskProposal.sceneCreated} onClick={() => void createBlenderScene(taskProposal.id)}>
                {sceneCreating ? 'Creating scene...' : taskProposal.sceneCreated ? 'Scene created' : 'Choose location & create .blend'}
              </button>}
            </div>
          </article>
          <aside className="task-detail panel"><h3>Execution limits</h3><dl>
            <div><dt>Target app</dt><dd>{target?.name ?? 'None matched'}</dd></div>
            <div><dt>Installed status</dt><dd>{!window.rixa ? 'Windows desktop app required' : detected?.installed ? 'Detected' : detected?.supported === false ? 'Windows desktop required' : appScanError ? 'Scan failed' : appsScanned ? 'Not detected' : 'Scanning...'}</dd></div>
            <div><dt>Supported action</dt><dd>{taskProposal.mode === 'launch' ? 'Open app only' : taskProposal.mode === 'create-blender-home' ? 'Generate starter .blend scene' : taskProposal.mode === 'create-blender-scene' ? 'Generate scenes from validated primitive shapes' : 'None for this request'}</dd></div>
            <div><dt>File changes</dt><dd>{taskProposal.mode === 'create-blender-home' || taskProposal.mode === 'create-blender-scene' ? 'Creates a new file only after you choose a save location' : 'Not supported; nothing changed'}</dd></div>
          </dl></aside>
        </div>
      </section>
    )
  }

  const renderHistory = () => {
    const visibleHistory = historyItems.filter((item) =>
      `${item.request} ${item.appName} ${item.status}`.toLowerCase().includes(historySearch.toLowerCase()),
    )
    return (
      <section className="page">
        <div className="page-heading"><div><span className="eyebrow">LOCAL STORAGE</span><h2>Task history</h2></div></div>
        <div className="search-row"><Search size={17}/><input value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} placeholder="Search requests, apps, or status..."/></div>
        <div className="history-table glass">
          <div className="table-head"><span>Request</span><span>App</span><span>Date</span><span>Status</span><span></span></div>
          {visibleHistory.map((item) => (
            <div className="table-row" key={item.id}>
              <strong>{item.request}</strong><span>{item.appName}</span>
              <span>{new Date(item.createdAt).toLocaleString()}</span>
              <StatusPill status={item.status} tone="muted"/><span/>
            </div>
          ))}
          {[
            ['Create a monthly sales report','Excel','Today, 09:42','Demo'],
            ['Export presentation slides','PowerPoint','Yesterday','Demo'],
            ['Open project workspace','Unity','Yesterday','Demo'],
          ].filter((row) => row.join(' ').toLowerCase().includes(historySearch.toLowerCase()))
            .map((row) => <div className="table-row" key={row[0]}><strong>{row[0]}</strong><span>{row[1]}</span><span>{row[2]}</span><StatusPill status={row[3]} tone="muted"/><span/></div>)}
          {visibleHistory.length === 0 && <div className="history-empty">No saved requests match your search. Demo rows are examples only.</div>}
        </div>
      </section>
    )
  }

  const renderSettings = () => (
    <section className="page">
      <div className="page-heading"><div><span className="eyebrow">PREFERENCES</span><h2>Settings</h2></div></div>
      <div className="settings-layout">
        <aside className="settings-nav panel">{['Language & region','Voice input','Local AI','Privacy','Folders','Preferences'].map((item, i) => <button className={i === 0 ? 'active' : ''} key={item}>{item}<ChevronRight size={15}/></button>)}</aside>
        <div className="settings-content">
          <section className="settings-card glass"><h3><Languages size={18}/> Language & region</h3><p>Choose the language used for labels and speech recognition.</p><div className="segmented"><button className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>English</button><button className={language === 'ta' ? 'active' : ''} onClick={() => setLanguage('ta')}>தமிழ்</button></div></section>
          <section className="settings-card glass"><h3><Mic size={18}/> Voice input</h3><p>Web Speech API is used first. No raw audio is saved by default.</p><label className="toggle-row"><span><strong>Microphone access</strong><small>Use browser speech recognition</small></span><input type="checkbox" defaultChecked/><i/></label></section>
          <section className="settings-card glass">
            <h3><ShieldCheck size={18}/> Supabase cloud sync</h3>
            <p>Sign in with an email link. Demo history is never uploaded; only requests you submit are eligible for manual sync.</p>
            {desktopShell === 'pyside6' && <div className="sync-notice">Cloud sign-in is not migrated to the PySide6 shell yet. Use the Electron desktop app for sign-in and sync.</div>}
            {!supabaseConfigured ? <div className="sync-notice">Add the Supabase URL and publishable key in .env.local, then restart the app.</div> : user ? (
              <div className="account-row"><span><strong>Signed in</strong><small>{user.email}</small></span><button className="secondary-button" onClick={() => void signOut()}>Sign out</button></div>
            ) : (
              <div className="magic-link-form">
                <label htmlFor="sync-email">Email address</label>
                <div><input id="sync-email" type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setMagicLinkSent(false) }} placeholder="you@example.com"/><button className="secondary-button" disabled={authBusy || desktopShell === 'pyside6'} onClick={() => void requestMagicLink()}>{authBusy ? 'Sending...' : 'Send sign-in link'}</button></div>
                {magicLinkSent && <small>Check your email and open the link on this device.</small>}
              </div>
            )}
            <label className="toggle-row sync-consent"><span><strong>Allow task-history sync</strong><small>Shares submitted request text with your signed-in Supabase account only when you press Sync.</small></span><input type="checkbox" checked={syncEnabled} disabled={!user || desktopShell === 'pyside6'} onChange={(event) => setHistorySyncConsent(event.target.checked)}/><i/></label>
            <button className="primary-button sync-button" disabled={!user || !syncEnabled || syncBusy || desktopShell === 'pyside6'} onClick={() => void syncHistory()}>{syncBusy ? 'Syncing...' : 'Sync local request history'}</button>
            {!user && <small className="sync-footnote">Sign in first. SQL migration and the `rixaal://auth/callback` redirect must be configured in Supabase.</small>}
          </section>
          <section className="settings-card glass"><h3><ShieldCheck size={18}/> Privacy & storage</h3><p>Task history is stored on this device. Cloud sync requires sign-in and your explicit opt-in.</p><label className="toggle-row"><span><strong>Save task history</strong><small>Stored locally</small></span><input type="checkbox" defaultChecked/><i/></label></section>
          <section className="settings-card glass">
            <h3><Sparkles size={18}/> Local AI · Ollama</h3>
            <p>Blender scene plans are generated on this computer. RIXA sends the request only to the local Ollama service.</p>
            <div className="sync-notice">{ollamaStatus || (ollamaModels.length
              ? `Available models: ${ollamaModels.join(', ')}`
              : 'Not checked yet. Check the local Ollama connection.')}</div>
            <button className="secondary-button" disabled={!window.rixa || ollamaChecking} onClick={() => void checkOllama()}>
              {ollamaChecking ? 'Checking...' : 'Check Ollama connection'}
            </button>
            <small className="sync-footnote">If Ollama is not installed, install it, then run <code>ollama pull qwen2.5:3b</code>. Keep Ollama running while planning.</small>
            <button className="setup-row" onClick={() => notify('whisper.cpp setup is optional; browser speech input remains available.')}><span><strong>whisper.cpp</strong><small>Optional offline speech engine</small></span><ChevronRight size={16}/></button>
          </section>
        </div>
      </div>
    </section>
  )

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Sparkles size={18}/></div><div><strong>RIXA</strong><span>AL</span></div></div>
        <nav>{nav.map(({ id, label, icon: Icon }) => <button key={id} className={screen === id ? 'active' : ''} onClick={() => setScreen(id)}><Icon size={18}/><span>{label}</span></button>)}</nav>
        <div className="sidebar-bottom"><button aria-label="Notifications"><Bell size={18}/><i/></button><div className="avatar">S</div></div>
      </aside>
      <main>
        <header className="topbar"><div className="breadcrumb"><span>RIXA AL</span><ChevronRight size={14}/><b>{nav.find(n => n.id === screen)?.label}</b></div><div className="top-actions"><StatusPill status={window.rixa ? 'Windows desktop' : desktopShell === 'pyside6' ? 'PySide6 desktop' : 'Browser preview'} tone={desktopShell === 'browser' ? 'muted' : 'good'}/><button className="icon-button" aria-label="Mute"><Volume2 size={17}/></button></div></header>
        <div className="content">
          {screen === 'home' && renderHome()}
          {screen === 'apps' && renderApps()}
          {screen === 'tasks' && renderTasks()}
          {screen === 'history' && renderHistory()}
          {screen === 'settings' && renderSettings()}
        </div>
      </main>
      {toast && <motion.div className="toast" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>{toast}</motion.div>}
    </div>
  )
}

export default App
