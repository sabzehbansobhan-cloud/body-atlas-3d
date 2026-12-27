import { useMemo, useState } from 'react'
import { useAtlas, index } from '../store.js'
import { SYSTEMS, REGIONS } from '../data.js'
import { BODIES, BODY_IDS } from '../bodies.js'
import Icon from './Icon.jsx'
import { REPO, IMLISTACK } from '../links.js'
import { fa } from '../fa.js'
import { ORGANS } from '../organs.js'

function storedFolds() {
  try {
    return JSON.parse(localStorage.getItem('atlas-folds')) ?? {}
  } catch {
    return {}
  }
}

/** A sidebar group whose header folds it away; the folded state is remembered per browser. */
function Group({ id, title, folds, setFolds, aside, children }) {
  const open = !folds[id]
  const toggle = () => {
    const next = { ...folds, [id]: open }
    setFolds(next)
    try { localStorage.setItem('atlas-folds', JSON.stringify(next)) } catch {}
  }
  return (
    <div className={`nav-group ${open ? 'is-open' : ''}`}>
      <div className="nav-label">
        <button className="fold" onClick={toggle} aria-expanded={open}>
          <Icon name="chevDown" size={14} className="fold-chev" />
          {title}
        </button>
        {open && aside}
      </div>
      {open && children}
    </div>
  )
}

function OpacityRow({ system, value }) {
  const setOpacity = useAtlas((s) => s.setOpacity)
  return (
    <label className="opacity-row" style={{ '--c': system.color }}>
      <span className="sr-only">{fa(system.name)} شفافیت</span>
      <input type="range" min="0" max="1" step="0.05" value={value}
        onChange={(e) => setOpacity(system.id, Number(e.target.value))}
        style={{ '--p': `${value * 100}%` }} />
      <span className="opacity-val">{Math.round(value * 100)}%</span>
    </label>
  )
}

/** Male / female reference body. Switching reloads the scene with the other atlas. */
function BodySwitch() {
  const body = useAtlas((s) => s.body)
  const viewMode = useAtlas((s) => s.viewMode)
  const setBody = useAtlas((s) => s.setBody)
  const setViewMode = useAtlas((s) => s.setViewMode)
  return (
    <div className="body-switch" role="radiogroup" aria-label="بخش‌های اطلس">
      <button role="radio" aria-checked={viewMode === 'body' && body === 'male'} className={viewMode === 'body' && body === 'male' ? 'is-on' : ''} onClick={() => { setViewMode('body'); setBody('male') }}>مرد</button>
      <button role="radio" aria-checked={viewMode === 'body' && body === 'female'} className={viewMode === 'body' && body === 'female' ? 'is-on' : ''} onClick={() => { setViewMode('body'); setBody('female') }}>زن</button>
      <button role="radio" aria-checked={viewMode === 'organs'} className={viewMode === 'organs' ? 'is-on' : ''} aria-label="دستگاه‌ها و اندام‌ها" onClick={() => setViewMode('organs')}>اندام‌ها</button>
    </div>
  )
}

export default function Sidebar() {
  const ready = useAtlas((s) => s.ready)
  const viewMode = useAtlas((s) => s.viewMode)
  const galleryOrgan = useAtlas((s) => s.galleryOrgan)
  const visible = useAtlas((s) => s.visible)
  const focusSystem = useAtlas((s) => s.focusSystem)
  const region = useAtlas((s) => s.region)
  const selection = useAtlas((s) => s.selection)
  const quiz = useAtlas((s) => s.quiz)
  const opacityOpen = useAtlas((s) => s.opacityOpen)
  const layerOpacity = useAtlas((s) => s.layerOpacity)
  const { toggleSystem, showSystem, showAll, showRegion, openOrgan, startQuiz, toggleOpacityOpen, resetOpacity, setGalleryOrgan } = useAtlas.getState()
  const [folds, setFolds] = useState(storedFolds)

  const counts = useMemo(() => {
    const c = {}
    for (const p of index.parts.values()) c[p.system] = (c[p.system] ?? 0) + 1
    return c
  }, [ready])

  const homeActive = !focusSystem && !region && !selection && !quiz
  const featuredActive = selection?.kind === 'organ' && selection.organKey === 'heart'
  const faded = Object.values(layerOpacity).some((v) => v < 1)

  return (
    <aside className="sidebar">
      <a className="brand" href="#" onClick={(e) => { e.preventDefault(); showAll() }}>
        اطلس بدن
      </a>
      <BodySwitch />
      {viewMode === 'organs' && <nav className="side-nav organ-catalog-nav" aria-label="دستگاه‌ها و اندام‌ها">
        <div className="nav-scroll">
          {Object.entries(ORGANS).map(([key, organ]) => (
            <button key={key} className={'nav-row system-row ' + (galleryOrgan === key ? 'is-active' : '')} onClick={() => setGalleryOrgan(key)}>
              <span className="swatch" />
              <span className="nav-text"><span className="nav-title">{fa(organ.title)}</span><span className="nav-sub">{organ.latin}</span></span>
            </button>
          ))}
        </div>
      </nav>}
      <nav className="side-nav" aria-label="Body systems and regions" style={{ display: viewMode === "body" ? undefined : "none" }}>
        <button className={`nav-row ${homeActive ? 'is-active' : ''}`} onClick={showAll}>
          <Icon name="home" />
          <span className="nav-text"><span className="nav-title">کل بدن</span></span>
        </button>
        <button className={`nav-row ${featuredActive ? 'is-active' : ''}`} onClick={() => openOrgan('heart')}>
          <Icon name="star" />
          <span className="nav-text"><span className="nav-title">منتخب‌ها</span></span>
        </button>
        <button className={`nav-row ${quiz ? 'is-active' : ''}`} onClick={startQuiz} disabled={!ready}>
          <Icon name="target" />
          <span className="nav-text"><span className="nav-title">آزمون آناتومی</span></span>
        </button>
        <div className="nav-scroll">
          <Group id="regions" title="Regions" folds={folds} setFolds={setFolds}>
            <div className="region-grid">
              {REGIONS.map((r) => (
                <button key={r.id} className={`region-btn ${region === r.id ? 'is-active' : ''}`} disabled={!ready}
                  onClick={() => showRegion(r.id)} aria-pressed={region === r.id}>
                  <Icon name={r.icon} size={18} />
                  <span>{fa(r.name)}</span>
                </button>
              ))}
            </div>
          </Group>
          <Group id="systems" title="Systems" folds={folds} setFolds={setFolds}
            aside={
              <span className="nav-aside">
                {faded && opacityOpen && (
                  <button className="mini-btn is-icon" onClick={resetOpacity} aria-label="Reset opacity" data-tip="Reset all to 100%">
                    <Icon name="rotL" size={13} />
                  </button>
                )}
                <button className={`mini-btn ${opacityOpen ? 'is-on' : ''}`} onClick={toggleOpacityOpen} aria-pressed={opacityOpen}
                  data-tip="Fade each layer">
                  <Icon name="sliders" size={14} /> Opacity
                </button>
              </span>
            }>
            {/* Only the systems this body has; while it loads, everything but the pregnancy set. */}
            {SYSTEMS.filter((s) => (ready ? counts[s.id] : s.id !== 'pregnancy')).map((s) => {
              const on = visible.has(s.id)
              return (
                <div key={s.id} className={`system-wrap ${on ? '' : 'is-off'}`}>
                  <div className={`nav-row system-row ${focusSystem === s.id ? 'is-active' : ''}`}>
                    <button className="system-main" onClick={() => showSystem(s.id)}>
                      <span className="swatch" style={{ '--c': s.color, opacity: on ? Math.max(0.25, layerOpacity[s.id] ?? 1) : undefined }} />
                      <span className="nav-text">
                        <span className="nav-title">{fa(s.name)}</span>
                        <span className="nav-sub">{counts[s.id] ? `${counts[s.id]} ساختار` : '—'}</span>
                      </span>
                    </button>
                    <button className="eye" onClick={() => toggleSystem(s.id)}
                      aria-label={`${on ? 'Hide' : 'Show'} ${s.name}`} title={on ? 'Hide layer' : 'Show layer'}>
                      <Icon name={on ? 'eye' : 'eyeOff'} size={17} />
                    </button>
                  </div>
                  {opacityOpen && on && <OpacityRow system={s} value={layerOpacity[s.id] ?? 1} />}
                </div>
              )
            })}
          </Group>
        </div>
      </nav>

      <div className="feature-card" style={{ display: viewMode === "body" ? undefined : "none" }}>
        <div className="eyebrow">ساختار منتخب</div>
        <div className="feature-art" aria-hidden="true">
          <svg viewBox="0 0 120 80">
            <path d="M60 70C30 50 18 36 18 24a16 16 0 0 1 30-8c4 6 8 6 12 0a16 16 0 0 1 30 8c0 12-12 26-30 46z"
              fill="#b9605a" opacity=".9" />
            <path d="M48 14c4-8 8-10 12-10M70 12c2-6 6-9 10-9" stroke="#8f3f3a" strokeWidth="3" fill="none" strokeLinecap="round" />
          </svg>
        </div>
        <h3>ضربانی که هرگز متوقف نمی‌شود.</h3>
        <p>چهار حفره، دو مسیر گردش خون و حدود ۱۰۰ هزار ضربان در روز.</p>
        <button className="link-btn" disabled={!ready} onClick={() => openOrgan('heart')}>
          کاوش قلب <Icon name="arrow" size={16} />
        </button>
      </div>

      <footer className="side-foot">
        <a href={IMLISTACK} target="_blank" rel="noreferrer">An <b>ImliStack</b> project · more at imlistack.com ↗</a>
        <a href={REPO} target="_blank" rel="noreferrer" aria-label="Source code on GitHub"><Icon name="github" size={16} /></a>
      </footer>
    </aside>
  )
}
