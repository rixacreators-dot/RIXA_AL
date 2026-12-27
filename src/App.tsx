import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { supabaseConfigured } from './lib/supabase'
import {
  AppWindow, Bell, ChevronRight, CircleStop, Clock3, History, Home, Languages,
  Mic, MicOff, Search, Settings, ShieldCheck, Sparkles, Square,
  Volume2, X, Zap,
} from 'lucide-react'
import './index.css'

type Screen = 'home' | 'apps' | 'tasks' | 'history' | 'settings'
type VoiceState = 'idle' | 'listening' | 'processing' | 'working' | 'success' | 'error'

const apps = [
  { name: 'Microsoft Excel', status: 'Not detected', tone: 'muted', actions: 'Open · Read · Create', setup: 'Install Excel or Microsoft 365' },
  { name: 'Microsoft PowerPoint', status: 'Not detected', tone: 'muted', actions: 'Open · Create · Export', setup: 'Install PowerPoint or Microsoft 365' },
  { name: 'Adobe Photoshop', status: 'Not detected', tone: 'muted', actions: 'Open · Export', setup: 'Install Photoshop and enable automation' },
  { name: 'Adobe Premiere Pro', status: 'Not detected', tone: 'muted', actions: 'Open · Export', setup: 'Install Premiere Pro and enable automation' },
  { name: 'Unity', status: 'Not detected', tone: 'muted', actions: 'Open · Read project', setup: 'Install Unity Hub and a supported editor' },
  { name: 'CorelDRAW', status: 'Not detected', tone: 'muted', actions: 'Open · Export', setup: 'Install CorelDRAW and enable automation' },
]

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
  const [language, setLanguage] = useState<'en' | 'ta'>('en')
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [request, setRequest] = useState('')
  const [recognized, setRecognized] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [offline, setOffline] = useState(false)
  const [toast, setToast] = useState('')
  const recognitionRef = useRef<any>(null)
  const finalTranscriptRef = useRef('')
  const intentionalStopRef = useRef(false)
  const restartTimerRef = useRef<number | null>(null)
  const recognitionFailedRef = useRef(false)

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timeout)
  }, [toast])

  useEffect(() => () => {
    intentionalStopRef.current = true
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current)
    recognitionRef.current?.abort?.()
  }, [])

  const notify = (message: string) => setToast(message)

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
    setRecognized(text)
    setVoiceState('processing')
    window.setTimeout(() => setVoiceState('working'), 450)
  }

  const reviewAndRun = () => {
    setReviewOpen(false)
    setVoiceState('success')
    notify(language === 'ta' ? 'டெமோ திட்டம் திறந்து உள்ளது — எந்த app-லும் செயல் செய்யப்படவில்லை' : 'Demo plan ready — no app action was executed')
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
            aria-label={voiceState === 'listening'
              ? (language === 'ta' ? 'கேட்பதை நிறுத்து' : 'Stop listening')
              : (language === 'ta' ? 'குரல் உள்ளீட்டை தொடங்கு' : 'Start voice input')}
            className={`voice-orb ${voiceState}`}
            onClick={voiceState === 'listening' ? stopVoice : startVoice}
            whileTap={{ scale: 0.96 }}
          >
            <div className="orb-ring ring-one"/>
            <div className="orb-ring ring-two"/>
            {voiceState === 'listening' ? <MicOff size={36}/> : <Mic size={36}/>}
          </motion.button>
          <div className="voice-label">
            <strong>{voiceState === 'idle' ? (language === 'ta' ? 'நான் கேட்கிறேன்' : 'Tap to speak') :
              voiceState === 'listening' ? (language === 'ta' ? 'கேட்கிறது...' : 'Listening...') :
              voiceState === 'processing' ? (language === 'ta' ? 'புரிந்துகொள்ளப்படுகிறது...' : 'Understanding...') :
              voiceState === 'working' ? (language === 'ta' ? 'திட்டம் தயாராகிறது...' : 'Preparing plan...') :
              voiceState === 'success' ? (language === 'ta' ? 'திட்டம் தயார்' : 'Plan ready') :
              (language === 'ta' ? 'மீண்டும் முயலவும்' : 'Try again')}</strong>
            <span>{voiceState === 'idle'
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
          <div className="panel-head"><div><span>Installed apps</span><small>Live system scan not run</small></div><button onClick={() => setScreen('apps')}>Manage</button></div>
          <div className="app-status-list">
            {apps.slice(0, 4).map((app) => (
              <div className="app-status" key={app.name}><div className="app-icon">{app.name[0]}</div><div><strong>{app.name}</strong><span>{app.status}</span></div><StatusPill status="Setup" tone="muted"/></div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  )

  const renderApps = () => (
    <section className="page">
      <div className="page-heading"><div><span className="eyebrow">APP CONTROL</span><h2>Connected apps</h2></div><StatusPill status="Demo registry" tone="muted"/></div>
      <div className="search-row"><Search size={17}/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search apps..."/></div>
      <div className="apps-grid">
        {apps.filter(a => a.name.toLowerCase().includes(search.toLowerCase())).map((app) => (
          <article className="app-card glass" key={app.name}>
            <div className="app-card-head"><div className="large-app-icon">{app.name.split(' ').map(s => s[0]).join('').slice(0, 2)}</div><StatusPill status={app.status} tone="muted"/></div>
            <h3>{app.name}</h3>
            <p>Supported actions</p><b className="action-text">{app.actions}</b>
            <div className="setup-guide"><ShieldCheck size={15}/><span>{app.setup}</span></div>
            <button className="secondary-button" onClick={() => notify(`Setup guide: ${app.setup}`)}>Setup guide</button>
          </article>
        ))}
      </div>
    </section>
  )

  const renderTasks = () => (
    <section className="page">
      <div className="page-heading"><div><span className="eyebrow">EXECUTION QUEUE</span><h2>Tasks</h2></div><button className="secondary-button" onClick={() => notify('No active task to stop')}><CircleStop size={16}/> Stop all</button></div>
      <div className="task-layout">
        <article className="task-card glass">
          <div className="task-head"><StatusPill status="Review required" tone="warn"/><span>Demo · Just now</span></div>
          <h3>Create a monthly sales report</h3>
          <blockquote>“Open Excel and summarize this month's sales into a clear report.”</blockquote>
          <div className="steps">
            <h4>Proposed steps</h4>
            {['Detect Microsoft Excel installation', 'Open a selected workbook', 'Create summary sheet', 'Review output before export'].map((step, i) => <div className="step" key={step}><span>{i + 1}</span><p>{step}</p>{i === 0 ? <StatusPill status="Not run" tone="muted"/> : null}</div>)}
          </div>
          <div className="task-actions"><button className="secondary-button" onClick={() => notify('Demo task cancelled')}><X size={15}/> Cancel</button><button className="primary-button" onClick={() => setReviewOpen(true)}>Review plan</button></div>
        </article>
        <aside className="task-detail panel"><h3>Execution details</h3><dl><div><dt>Target app</dt><dd>Microsoft Excel</dd></div><div><dt>Folder access</dt><dd>Not selected</dd></div><div><dt>Expected result</dt><dd>Summary workbook</dd></div><div><dt>Undo support</dt><dd>Connector dependent</dd></div></dl></aside>
      </div>
    </section>
  )

  const renderHistory = () => (
    <section className="page">
      <div className="page-heading"><div><span className="eyebrow">LOCAL STORAGE</span><h2>Task history</h2></div></div>
      <div className="search-row"><Search size={17}/><input placeholder="Search requests, apps, or status..."/></div>
      <div className="history-table glass">
        <div className="table-head"><span>Request</span><span>App</span><span>Date</span><span>Status</span><span></span></div>
        {[
          ['Create a monthly sales report','Excel','Today, 09:42','Demo'],
          ['Export presentation slides','PowerPoint','Yesterday','Demo'],
          ['Open project workspace','Unity','Yesterday','Demo'],
        ].map((row) => <div className="table-row" key={row[0]}><strong>{row[0]}</strong><span>{row[1]}</span><span>{row[2]}</span><StatusPill status={row[3]} tone="muted"/><button aria-label="More options"><ChevronRight size={16}/></button></div>)}
      </div>
    </section>
  )

  const renderSettings = () => (
    <section className="page">
      <div className="page-heading"><div><span className="eyebrow">PREFERENCES</span><h2>Settings</h2></div></div>
      <div className="settings-layout">
        <aside className="settings-nav panel">{['Language & region','Voice input','Local AI','Privacy','Folders','Preferences'].map((item, i) => <button className={i === 0 ? 'active' : ''} key={item}>{item}<ChevronRight size={15}/></button>)}</aside>
        <div className="settings-content">
          <section className="settings-card glass"><h3><Languages size={18}/> Language & region</h3><p>Choose the language used for labels and speech recognition.</p><div className="segmented"><button className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>English</button><button className={language === 'ta' ? 'active' : ''} onClick={() => setLanguage('ta')}>தமிழ்</button></div></section>
          <section className="settings-card glass"><h3><Mic size={18}/> Voice input</h3><p>Web Speech API is used first. No raw audio is saved by default.</p><label className="toggle-row"><span><strong>Microphone access</strong><small>Use browser speech recognition</small></span><input type="checkbox" defaultChecked/><i/></label></section>
          <section className="settings-card glass"><h3><ShieldCheck size={18}/> Privacy & storage</h3><p>Your data stays on this device unless you enable a sync connector.</p><label className="toggle-row"><span><strong>Supabase connection</strong><small>{supabaseConfigured ? 'Configured · sync disabled' : 'Not configured'}</small></span><input type="checkbox" checked={false} readOnly/><i/></label><label className="toggle-row"><span><strong>Save task history</strong><small>Stored locally</small></span><input type="checkbox" defaultChecked/><i/></label></section>
          <section className="settings-card glass"><h3><Zap size={18}/> Offline integrations</h3><p>Optional setup for local, no-API-key assistance.</p><button className="setup-row" onClick={() => setOffline(!offline)}><span><strong>Ollama</strong><small>{offline ? 'Demo status: offline' : 'Not connected · setup required'}</small></span><ChevronRight size={16}/></button><button className="setup-row" onClick={() => notify('whisper.cpp setup guide is not included in this demo')}><span><strong>whisper.cpp</strong><small>Optional offline speech engine</small></span><ChevronRight size={16}/></button></section>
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
        <header className="topbar"><div className="breadcrumb"><span>RIXA AL</span><ChevronRight size={14}/><b>{nav.find(n => n.id === screen)?.label}</b></div><div className="top-actions"><StatusPill status="Local mode" tone="good"/><button className="icon-button" aria-label="Mute"><Volume2 size={17}/></button></div></header>
        <div className="content">
          {screen === 'home' && renderHome()}
          {screen === 'apps' && renderApps()}
          {screen === 'tasks' && renderTasks()}
          {screen === 'history' && renderHistory()}
          {screen === 'settings' && renderSettings()}
        </div>
      </main>
      {reviewOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setReviewOpen(false)}><motion.div className="review-modal" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} role="dialog" aria-modal="true" aria-labelledby="review-title"><div className="modal-icon"><ShieldCheck size={22}/></div><h2 id="review-title">Review before running</h2><p>This plan may create or overwrite files. RIXA AL will not execute it until you approve the target app and folder access.</p><div className="review-summary"><div><span>Target</span><b>Microsoft Excel</b></div><div><span>Access</span><b>Folder not selected</b></div><div><span>Action</span><b>Demo plan only</b></div></div><div className="modal-actions"><button className="secondary-button" onClick={() => setReviewOpen(false)}>Cancel</button><button className="primary-button" onClick={reviewAndRun}>Approve demo run</button></div></motion.div></div>}
      {toast && <motion.div className="toast" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>{toast}</motion.div>}
    </div>
  )
}

export default App
