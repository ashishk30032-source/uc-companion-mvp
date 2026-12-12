import React, { useState } from 'react'
import {
  Activity,
  Calendar,
  CheckCircle2,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Wrench,
} from 'lucide-react'

const API_BASE = ''

const QUICK_PROMPTS = [
  'My kitchen cabinet hinge screw came loose—should I book a carpenter?',
  'Bathroom glass has chalky white hard-water stains, which UC service fixes this?',
  'My kitchen sink is draining slowly—UC plumber or society watchman?',
  'When should I next service my AC or kitchen chimney?',
]

const TOOL_LABELS = {
  diy_quick_fix: { name: 'DIY Quick Fix (No Booking Needed)', badge: 'green' },
  package_matcher: { name: 'UC Service & Package Matcher', badge: 'amber' },
  home_care_planner: { name: '90-Day Home Care Planner', badge: 'green' },
  uc_vs_local_advisor: { name: 'UC vs. Local Advisor', badge: 'amber' },
}

export default function App() {
  const [activeTab, setActiveTab] = useState('triage')
  const [lastService, setLastService] = useState('AC Foam-Jet Service')
  const [city, setCity] = useState('Bangalore')
  const [householdType, setHouseholdType] = useState('Working Couple / Nuclear Family')
  const [techNote, setTechNote] = useState('')

  // Chat state
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [feedbackGiven, setFeedbackGiven] = useState({})

  // Timeline state
  const [timeline, setTimeline] = useState(null)
  const [timelineLoading, setTimelineLoading] = useState(false)

  // Metrics state
  const [metrics, setMetrics] = useState(null)
  const [error, setError] = useState('')

  async function handleSend(promptText) {
    const text = (promptText ?? input).trim()
    if (!text || chatLoading) return
    setError('')
    const userMsg = { role: 'user', content: text }
    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)
    if (!promptText) setInput('')
    setChatLoading(true)

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          last_service: lastService,
          city,
          household_type: householdType,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Companion failed')
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply, meta: data }])
    } catch (e) {
      setError(e.message)
    } finally {
      setChatLoading(false)
    }
  }

  async function handleGenerateTimeline() {
    setError('')
    setTimelineLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/timeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          last_service: lastService,
          city,
          household_type: householdType,
          tech_note: techNote,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Timeline generation failed')
      setTimeline(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setTimelineLoading(false)
    }
  }

  async function sendFeedback(idx, helpful, overNudge) {
    setFeedbackGiven((prev) => ({ ...prev, [idx]: overNudge ? 'over_nudge' : 'helpful' }))
    await fetch(`${API_BASE}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ helpful, over_nudge: overNudge }),
    }).catch(() => {})
  }

  async function loadMetrics() {
    try {
      const res = await fetch(`${API_BASE}/api/metrics`)
      setMetrics(await res.json())
    } catch {
      // ignore
    }
  }

  return (
    <div className="container">
      <header className="topbar">
        <div>
          <h1>Urban Company — Home Care &amp; Triage Companion</h1>
          <p>
            Customer-side AI assistant for post-service care, instant issue triage &amp; zero-spam guidance
          </p>
        </div>
        <div className="tabs">
          <button
            className={`tab-btn ${activeTab === 'triage' ? 'active' : ''}`}
            onClick={() => setActiveTab('triage')}
          >
            <MessageSquare size={15} /> 1. Issue Triage AI
          </button>
          <button
            className={`tab-btn ${activeTab === 'timeline' ? 'active' : ''}`}
            onClick={() => setActiveTab('timeline')}
          >
            <Calendar size={15} /> 2. 90-Day Care Plan
          </button>
          <button
            className={`tab-btn ${activeTab === 'metrics' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('metrics')
              loadMetrics()
            }}
          >
            <Activity size={15} /> 3. Agent Guardrails
          </button>
        </div>
      </header>

      {error && (
        <div style={{ background: '#ffe4e6', color: '#9f1239', padding: '8px 12px', borderRadius: '8px' }}>
          {error}
        </div>
      )}

      {activeTab !== 'metrics' && (
        <div className="layout-2col">
          {/* LEFT: CUSTOMER CONTEXT */}
          <div className="card">
            <h2>Your Last Completed Booking</h2>
            <p className="helper">
              Enter what you last booked (no login or account scraping required).
            </p>
            <label>Completed Service</label>
            <select value={lastService} onChange={(e) => setLastService(e.target.value)}>
              <option>AC Foam-Jet Service</option>
              <option>Bathroom Deep Cleaning</option>
              <option>Kitchen &amp; Chimney Cleaning</option>
              <option>Plumbing Leak / Tap Repair</option>
              <option>Salon &amp; Grooming at Home</option>
              <option>Pest Control (Cockroach / Gel)</option>
              <option>Washing Machine / RO Service</option>
            </select>

            <label>City</label>
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option>Bangalore</option>
              <option>Mumbai</option>
              <option>Delhi NCR</option>
              <option>Pune</option>
              <option>Hyderabad</option>
              <option>Tier-2 City</option>
            </select>

            <label>Household Type</label>
            <select value={householdType} onChange={(e) => setHouseholdType(e.target.value)}>
              <option>Working Couple / Nuclear Family</option>
              <option>Bachelor / Flatmates</option>
              <option>Family with Elderly / Kids</option>
            </select>

            <label>Technician Note (Optional)</label>
            <textarea
              rows={2}
              placeholder="e.g., Technician said inlet pipe is old or kitchen needs 45-day follow-up"
              value={techNote}
              onChange={(e) => setTechNote(e.target.value)}
            />

            <div style={{ marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid #e2e8f0' }}>
              <span className="pill green">
                <ShieldCheck size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Zero discounts · Never books on your behalf
              </span>
            </div>
          </div>

          {/* RIGHT: TRIAGE CHAT OR 90-DAY CARE PLAN */}
          {activeTab === 'triage' ? (
            <div className="card">
              <h2>"Should I Book UC, Call Local, or DIY?"</h2>
              <p className="helper">
                Describe any home issue. The AI picks the right tool—giving free DIY steps when no booking is needed, or matching the exact UC service when specialized work helps.
              </p>

              <div className="chips">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="chip"
                    disabled={chatLoading}
                    onClick={() => handleSend(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="chat-feed">
                {messages.length === 0 ? (
                  <div style={{ margin: 'auto', textAlign: 'center', color: '#64748b', maxWidth: '380px' }}>
                    <Wrench size={22} style={{ marginBottom: '6px' }} />
                    <div>
                      Try a scenario above (like the <strong>loose cabinet screw</strong> vs.{' '}
                      <strong>hard-water bathroom stains</strong>) to see how the agent avoids over-nudging.
                    </div>
                  </div>
                ) : (
                  messages.map((m, idx) => (
                    <div key={idx} className={`msg ${m.role === 'user' ? 'user' : 'ai'}`}>
                      <div>{m.content}</div>
                      {m.meta && (
                        <div className={`action-card ${m.meta.booking_nudged ? '' : 'diy'}`}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                            <strong>{m.meta.card_title}</strong>
                            <span className={`pill ${TOOL_LABELS[m.meta.tool_used]?.badge || ''}`}>
                              {TOOL_LABELS[m.meta.tool_used]?.name || m.meta.tool_used}
                            </span>
                          </div>
                          <ul style={{ margin: '0 0 6px', paddingLeft: '18px', fontSize: '12.5px' }}>
                            {(m.meta.card_bullets || []).map((b, bi) => (
                              <li key={bi}>{b}</li>
                            ))}
                          </ul>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '11.5px', color: '#64748b' }}>
                            <span>
                              {m.meta.booking_nudged
                                ? `Suggested UC Category: ${m.meta.uc_category_suggestion || 'Matched Service'}`
                                : '✓ No paid booking recommended (DIY / Free)'}
                            </span>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                type="button"
                                className="chip"
                                style={{ padding: '2px 8px', background: feedbackGiven[idx] === 'helpful' ? '#dcfce7' : '#fff' }}
                                onClick={() => sendFeedback(idx, true, false)}
                              >
                                <ThumbsUp size={11} /> Helpful
                              </button>
                              <button
                                type="button"
                                className="chip"
                                style={{ padding: '2px 8px', background: feedbackGiven[idx] === 'over_nudge' ? '#ffe4e6' : '#fff' }}
                                onClick={() => sendFeedback(idx, false, true)}
                              >
                                <ThumbsDown size={11} /> Unneeded nudge
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  style={{ margin: 0, flex: 1 }}
                  placeholder="Describe a home issue or question..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={chatLoading || !input.trim()}
                  onClick={() => handleSend()}
                >
                  <Send size={14} /> {chatLoading ? 'Thinking…' : 'Ask'}
                </button>
              </div>
            </div>
          ) : (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                <div>
                  <h2>Your 90-Day Post-Service Home Care Plan</h2>
                  <p className="helper" style={{ margin: 0 }}>
                    Only genuinely relevant upkeep—no generic promo spam.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={timelineLoading}
                  onClick={handleGenerateTimeline}
                >
                  <Sparkles size={14} /> {timelineLoading ? 'Building Plan…' : 'Generate 90-Day Plan'}
                </button>
              </div>

              {!timeline ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px dashed #cbd5e1', borderRadius: '8px', padding: '24px', color: '#64748b' }}>
                  Click <strong>Generate 90-Day Plan</strong> to build a personalized care schedule for your{' '}
                  {lastService}.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <p style={{ margin: 0, fontWeight: 500 }}>{timeline.summary}</p>
                  {(timeline.tasks || []).map((t, i) => (
                    <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px', background: '#f8fafc' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <strong>{t.window_label}: {t.title}</strong>
                        <span className={`pill ${t.action_type.includes('DIY') ? 'green' : 'amber'}`}>
                          {t.action_type}
                        </span>
                      </div>
                      <p className="helper" style={{ margin: '0 0 4px' }}>{t.why_now}</p>
                      {t.uc_service_hint && (
                        <div style={{ fontSize: '12px', color: '#0f766e', fontWeight: 600 }}>
                          <CheckCircle2 size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                          Relevant UC Service: {t.uc_service_hint}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'metrics' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="grid-4">
            <div className="stat-card">
              <div className="stat-label">Total Triage Turns</div>
              <div className="stat-value">{metrics?.total_turns ?? 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Non-Pushy DIY Rate</div>
              <div className="stat-value" style={{ color: '#0f766e' }}>
                {metrics?.non_pushy_diy_rate_pct ?? 0}%
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Helpful Votes</div>
              <div className="stat-value">{metrics?.feedback_helpful ?? 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Over-Nudge Flags</div>
              <div className="stat-value" style={{ color: '#be123c' }}>
                {metrics?.feedback_over_nudge ?? 0}
              </div>
            </div>
          </div>

          <div className="card">
            <h3>Agent Tool-Choice Distribution (Live Session)</h3>
            <p className="helper">
              Verifies that the agent selects <code>diy_quick_fix</code> for minor issues instead of pushing paid bookings.
            </p>
            <div className="grid-4">
              {Object.entries(metrics?.tool_counts || {}).map(([tool, count]) => (
                <div key={tool} style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px' }}>
                  <div style={{ fontWeight: 600, fontSize: '12.5px' }}>{TOOL_LABELS[tool]?.name || tool}</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, marginTop: '4px' }}>{count}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
