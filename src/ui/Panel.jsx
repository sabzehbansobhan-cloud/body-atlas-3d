import { useMemo } from 'react'
import { useAtlas, index, selectionBounds, systemBlurb, partsOfConcepts, pinOf } from '../store.js'
import { SYSTEMS, SYSTEM_BY_ID, REGION_BY_ID, pretty } from '../data.js'
import { BODIES } from '../bodies.js'
import { fa } from '../fa.js'
import { ORGANS } from '../organs.js'
import { MOTION, REDUCED } from '../motion.js'
import Icon from './Icon.jsx'

function Facts({ rows }) {
  return (
    <section className="block">
      <h2>اطلاعات کلیدی</h2>
      <dl className="facts">
        {rows.map(([icon, k, v]) => (
          <div className="fact" key={k}>
            <Icon name={icon} size={19} />
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function sizeLabel(partIds) {
  const [min, max] = selectionBounds(partIds)
  const d = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) * 100
  return d >= 10 ? `≈ ${Math.round(d)} cm` : `≈ ${d.toFixed(1)} cm`
}

// BodyParts3D says "Left femur"; the female set also writes "eye L" and "cerebral aqueduct (left)".
function sideOf(name) {
  if (/^left\b/i.test(name) || /\sL$|\(left\)$/.test(name)) return 'Left'
  if (/^right\b/i.test(name) || /\sR$|\(right\)$/.test(name)) return 'Right'
  return 'Midline / both'
}

const millions = (n) => `${(n / 1e6).toFixed(2)} million`

function Overview() {
  const ready = useAtlas((s) => s.ready)
  const body = BODIES[useAtlas((s) => s.body)]
  const m = ready ? index.meta : null
  const n = (v) => (m ? v.toLocaleString('en') : '…')
  return (
    <>
      <div className="eyebrow">{body.eyebrow}</div>
      <h1 className="title">بدن انسان</h1>
      <div className="tags"><span>اطلس سه‌بعدی</span><span>{m ? `${m.systems} دستگاه` : body.label}</span><span>رایگان و آزاد</span></div>
      <p className="lede">
        یک اطلس تعاملی کالبدشناسی که در مرورگر اجرا می‌شود. بدن را بچرخانید و لایه‌های هر دستگاه را جداگانه بررسی کنید
        و با انتخاب هر ساختار، مانند استخوان، رگ یا عصب، جایگاه آن را بررسی کنید.
      </p>
      {body.note && <p className="note">{body.note}</p>}
      <Facts rows={[
        ['cube', 'ساختارها', n(m?.parts)],
        ['layers', 'دستگاه‌ها', n(m?.systems)],
        ['spark', 'نام‌های ثبت‌شده', n(m?.concepts)],
        ['ruler', 'تعداد مثلث‌ها', m ? millions(m.triangles) : '…'],
        ['link', 'منبع', body.source],
      ]} />
      <section className="block">
        <h2>روش کار با اطلس</h2>
        <ul className="howto">
          <li>برای چرخاندن مدل بکشید · برای بزرگ‌نمایی اسکرول کنید · برای جابه‌جایی با دکمه راست بکشید</li>
          <li>برای بررسی، روی یک ساختار کلیک کنید</li>
          <li>Use the <Icon name="eye" size={15} /> toggles to show or hide systems, or از گزینه <b>شفافیت</b> برای کم‌رنگ‌کردن آن‌ها استفاده کنید</li>
          <li>Pick a یک <b>ناحیه</b> را برای بررسی جداگانه سر، تنه یا اندام‌ها انتخاب کنید</li>
          <li><Icon name="explode" size={15} /> گزینه <b>تفکیک</b> اجزا را از هم فاصله می‌دهد؛ <Icon name="tag" size={15} /> pins labels</li>
        </ul>
      </section>
    </>
  )
}

function SystemView({ id }) {
  const s = SYSTEM_BY_ID[id]
  const ready = useAtlas((st) => st.ready)
  const body = useAtlas((st) => st.body)
  const count = useMemo(() => [...index.parts.values()].filter((p) => p.system === id).length, [id, ready])
  const examples = useMemo(() => {
    const names = new Set()
    for (const p of index.parts.values()) {
      if (p.system !== id) continue
      names.add(p.name.replace(/^(left|right) /i, ''))
      if (names.size >= 8) break
    }
    return [...names]
  }, [id, ready])
  const selectConcept = useAtlas.getState().selectConcept
  return (
    <>
      <div className="eyebrow">{s.latin}</div>
      <h1 className="title">{fa(s.name)}</h1>
      <div className="tags"><span>دستگاه بدن</span><span>{count} ساختار</span></div>
      <p className="lede">{systemBlurb(id, body)}</p>
      <section className="block">
        <h2>از این موارد شروع کنید</h2>
        <div className="chips">
          {examples.map((n) => (
            <button key={n} className="chip" onClick={() => {
              const c = index.concepts.get(n.toLowerCase())
              if (c) selectConcept(n)
              else {
                const p = [...index.parts.values()].find((x) => x.name.toLowerCase().endsWith(n.toLowerCase()))
                if (p) useAtlas.getState().selectPart(p.id)
              }
            }}>{fa(pretty(n))}</button>
          ))}
        </div>
      </section>
    </>
  )
}

const REGION_STARTS = {
  head: ['skull', 'brain', 'mandible', 'left eyeball', 'hyoid bone'],
  trunk: ['heart', 'right lung', 'liver', 'stomach', 'rib cage', 'right kidney', 'uterus'],
  upper: ['humerus', 'radius', 'ulna', 'scapula', 'clavicle'],
  lower: ['femur', 'tibia', 'patella', 'fibula', 'calcaneus'],
}

function RegionView({ id }) {
  const r = REGION_BY_ID[id]
  const ready = useAtlas((s) => s.ready)
  const { selectConcept, showAll } = useAtlas.getState()
  const bySystem = useMemo(() => {
    const c = {}
    for (const pid of index.regionParts.get(id) ?? []) {
      const sys = index.parts.get(pid).system
      c[sys] = (c[sys] ?? 0) + 1
    }
    return SYSTEMS.filter((s) => c[s.id]).map((s) => [s, c[s.id]]).sort((a, b) => b[1] - a[1])
  }, [id, ready])
  const total = bySystem.reduce((n, [, k]) => n + k, 0)
  const top = bySystem[0]?.[1] ?? 1
  const starts = REGION_STARTS[id].filter((n) => partsOfConcepts([n]).length)
  return (
    <>
      <div className="eyebrow-row">
        <div className="eyebrow">{r.latin}</div>
        <button className="icon-btn ghost" onClick={showAll} aria-label="Back to the whole body" title="Whole body">
          <Icon name="close" size={17} />
        </button>
      </div>
      <h1 className="title">{fa(r.name)}</h1>
      <div className="tags"><span>Body region</span><span>{total.toLocaleString()} structures</span></div>
      <p className="lede">{fa(r.blurb)}</p>
      {starts.length > 0 && (
        <section className="block">
          <h2>از این موارد شروع کنید</h2>
          <div className="chips">
            {starts.map((n) => <button key={n} className="chip" onClick={() => selectConcept(n)}>{fa(pretty(n))}</button>)}
          </div>
        </section>
      )}
      <section className="block">
        <h2>بر اساس دستگاه</h2>
        <ul className="bars">
          {bySystem.map(([s, k]) => (
            <li key={s.id} style={{ '--c': s.color }}>
              <span className="bar-name">{fa(s.name)}</span>
              <span className="bar-track"><span style={{ transform: `scaleX(${k / top})` }} /></span>
              <span className="bar-val">{k}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function SelectionView({ sel }) {
  const { selectConcept, clearSelection, toggleIsolate, togglePin } = useAtlas.getState()
  const isolate = useAtlas((s) => s.isolate)
  const pinKey = pinOf(sel).key
  const pinned = useAtlas((s) => s.pins.some((p) => p.key === pinKey))
  const system = SYSTEM_BY_ID[sel.system]
  const first = index.parts.get(sel.partIds[0])
  const f = sel.featured

  const partOf = useMemo(() => {
    if (sel.kind !== 'part') return []
    return (index.partConcepts.get(sel.partIds[0]) ?? [])
      .filter((c) => c.name.toLowerCase() !== sel.name.toLowerCase() && c.elements.length > 1)
      .slice(0, 6)
  }, [sel])

  const facts = f
    ? [...f.facts, ['ruler', 'اندازه مدل', sizeLabel(sel.partIds)]]
    : [
        ['layers', 'دستگاه', fa(system?.name ?? sel.system)],
        ['pin', 'ناحیه', first ? fa(REGION_BY_ID[index.partRegion.get(first.id)].name) : '—'],
        ['side', 'سمت', fa(sideOf(sel.name))],
        ['ruler', 'اندازه مدل', sizeLabel(sel.partIds)],
        ['cube', 'اجزای هندسی', sel.partIds.length.toLocaleString()],
      ]

  return (
    <>
      <div className="eyebrow-row">
        <div className="eyebrow">{f ? f.latin : fa(system?.name)}</div>
        <span className="eyebrow-actions">
          <button className={`icon-btn ghost ${pinned ? 'is-on' : ''}`} onClick={() => togglePin(sel)} aria-pressed={pinned}
            aria-label={pinned ? 'Unpin label' : 'Pin a label on the body'} title={pinned ? 'Unpin label' : 'Pin label'}>
            <Icon name="tag" size={17} />
          </button>
          <button className="icon-btn ghost" onClick={clearSelection} aria-label="Clear selection" title="Clear">
            <Icon name="close" size={17} />
          </button>
        </span>
      </div>
      <h1 className={`title ${sel.name.length > 22 ? 'is-long' : ''}`}>{fa(sel.name)}</h1>
      <div className="tags">
        {(f?.tags ?? [system?.name, sel.kind === 'concept' ? 'Group' : 'Structure']).map((t) => <span key={t}>{fa(t)}</span>)}
      </div>
      <p className="lede">{fa(f ? f.text : systemBlurb(sel.system))}</p>
      <Facts rows={facts} />
      {partOf.length > 0 && (
        <section className="block">
          <h2>بخشی از</h2>
          <div className="chips">
            {partOf.map((c) => (
              <button key={c.id} className="chip" onClick={() => selectConcept(c.name)}>{fa(pretty(c.name))}</button>
            ))}
          </div>
        </section>
      )}
      <button className={`detail-card ${isolate ? 'is-on' : ''}`} onClick={toggleIsolate}>
        <span className="detail-swatch" style={{ '--c': system?.color ?? '#b9605a' }} />
        <span className="detail-text">
          <b>{isolate ? 'Back to full body' : 'Close-up detail'}</b>
          <small>{isolate ? 'Bring every visible layer back around this structure.' : 'Isolate this structure and study it on its own from every angle.'}</small>
        </span>
        <Icon name="chevron" size={18} />
      </button>
    </>
  )
}

function OrganGalleryPanel() {
  const key = useAtlas((s) => s.galleryOrgan)
  const selected = useAtlas((s) => s.galleryStructure)
  const ready = useAtlas((s) => s.galleryReady)
  const error = useAtlas((s) => s.galleryError)
  const organ = key ? ORGANS[key] : null
  const { setGalleryOrgan, setGalleryStructure } = useAtlas.getState()
  if (!organ) return (
    <>
      <div className="eyebrow">بخش سوم اطلس</div>
      <h1 className="title is-long">دستگاه‌ها و اندام‌ها</h1>
      <p className="lede">یک اندام را از فهرست انتخاب کنید تا مدل مستقل سه‌بعدی آن نمایش داده شود.</p>
    </>
  )
  const groups = new Map()
  for (const item of organ.model.structures) {
    if (!groups.has(item.group)) groups.set(item.group, [])
    groups.get(item.group).push(item)
  }
  const structure = organ.model.structures.find((item) => item.id === selected)
  return (
    <>
      <div className="eyebrow-row">
        <button className="back-btn" onClick={() => setGalleryOrgan(null)} aria-label="بازگشت به فهرست اندام‌ها">
          <Icon name="arrow" size={15} className="flip" /> فهرست اندام‌ها
        </button>
        <div className="eyebrow">{organ.latin}</div>
      </div>
      <h1 className="title">{fa(organ.title)}</h1>
      <div className="tags">{organ.tags.map((tag) => <span key={tag}>{fa(tag)}</span>)}</div>
      <p className="lede">{fa(organ.text)}</p>
      {structure && <div className="structure-card" key={structure.id} style={{ '--c': structure.color }}>
        <div className="eyebrow">{fa(structure.group)}</div>
        <h3><span className="chip-dot" />{fa(structure.label)}</h3>
        <p>{fa(structure.description)}</p>
      </div>}
      {error && <p className="organ-error">{error}</p>}
      <section className="block">
        <h2>ساختارهای مدل</h2>
        <p className="hint">{ready ? 'روی مدل یا نام هر ساختار بزنید تا برجسته شود.' : 'در حال بارگذاری مدل سه‌بعدی…'}</p>
        {[...groups].map(([group, list]) => <div className="group" key={group}>
          <div className="group-name">{fa(group)}</div>
          <div className="chips">{list.map((item) => <button key={item.id}
            className={`chip struct ${item.id === selected ? 'is-on' : ''}`}
            style={{ '--c': item.color }} disabled={!ready} aria-pressed={item.id === selected}
            onClick={() => setGalleryStructure(item.id)}><span className="chip-dot" />{fa(item.label)}</button>)}</div>
        </div>)}
      </section>
      <Facts rows={organ.facts} />
      <p className="credit">مدل سه‌بعدی: <a href={organ.model.attribution.source} target="_blank" rel="noreferrer">{organ.model.attribution.credit}</a></p>
    </>
  )
}

function OrganPanel({ sel }) {
  const organ = ORGANS[sel.organKey]
  const model = organ.model
  const structureId = useAtlas((s) => s.structureId)
  const phase = useAtlas((s) => s.organPhase)
  const organError = useAtlas((s) => s.organError)
  const { clearSelection, selectStructure } = useAtlas.getState()

  const groups = useMemo(() => {
    const byGroup = new Map()
    for (const s of model.structures) {
      if (!byGroup.has(s.group)) byGroup.set(s.group, [])
      byGroup.get(s.group).push(s)
    }
    return [...byGroup]
  }, [model])
  const structure = model.structures.find((s) => s.id === structureId)
  const ready = phase === 'detail'

  return (
    <>
      <div className="eyebrow-row">
        <button className="back-btn" onClick={clearSelection} aria-label="Back to the whole body">
          <Icon name="arrow" size={15} className="flip" /> Body
        </button>
        <div className="eyebrow">{organ.latin}</div>
      </div>
      <h1 className="title">{fa(organ.title)}</h1>
      <div className="tags">{organ.tags.map((t) => <span key={t}>{fa(t)}</span>)}</div>
      <p className="lede">{fa(organ.text)}</p>
      {structure && (
        <div className="structure-card" key={structure.id} style={{ '--c': structure.color }}>
          <div className="eyebrow">{fa(structure.group)}</div>
          <h3><span className="chip-dot" />{fa(structure.label)}</h3>
          <p>{fa(structure.description)}</p>
        </div>
      )}
      {organError && <p className="organ-error">{organError}</p>}
      <section className="block">
        <h2>ساختارها</h2>
        <p className="hint">{ready ? 'روی مدل یا یکی از نام‌های زیر کلیک کنید.' : 'در حال جداکردن اندام از بدن…'}</p>
        {groups.map(([group, list]) => (
          <div className="group" key={group}>
            <div className="group-name">{group}</div>
            <div className="chips">
              {list.map((s) => (
                <button key={s.id} className={`chip struct ${s.id === structureId ? 'is-on' : ''}`}
                  style={{ '--c': s.color }} disabled={!ready} aria-pressed={s.id === structureId}
                  onClick={() => selectStructure(s.id)}>
                  <span className="chip-dot" />{s.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <Facts rows={organ.facts} />
      <p className="credit">
        3D model: <a href={model.attribution.source} target="_blank" rel="noreferrer">{model.attribution.credit}</a>
        {' '}· prepared by OrganUI
      </p>
    </>
  )
}

function QuizPanel({ quiz }) {
  const { nextQuiz, endQuiz, startQuiz } = useAtlas.getState()
  const round = quiz.rounds[quiz.i]
  const total = quiz.rounds.length
  if (quiz.state === 'done') {
    const score = quiz.score
    const verdict = score >= total - 1 ? 'Anatomist’s eye.' : score >= total / 2 ? 'Solid work.' : 'A good start.'
    return (
      <>
        <div className="eyebrow">Quiz · finished</div>
        <h1 className="title">{verdict}</h1>
        <div className="quiz-score"><b>{score % 1 ? score.toFixed(1) : score}</b><span>/ {total}</span></div>
        <p className="lede">A first-try find scores a point, a second-try find half. Every round starts from the whole body.</p>
        <div className="quiz-actions">
          <button className="btn is-primary" onClick={startQuiz}>Play again</button>
          <button className="btn" onClick={endQuiz}>Back to the atlas</button>
        </div>
      </>
    )
  }
  const found = quiz.state === 'right' || quiz.state === 'reveal'
  return (
    <>
      <div className="eyebrow-row">
        <div className="eyebrow">Quiz · {quiz.i + 1} of {total}</div>
        <button className="icon-btn ghost" onClick={endQuiz} aria-label="End quiz" title="End quiz"><Icon name="close" size={17} /></button>
      </div>
      <div className="quiz-progress" aria-hidden="true"><span style={{ transform: `scaleX(${(quiz.i + (found ? 1 : 0)) / total})` }} /></div>
      <h1 className="title">Find the {round.title.toLowerCase()}</h1>
      <div className="tags">
        <span>{SYSTEM_BY_ID[round.system]?.latin}</span>
        <span>Score {quiz.score % 1 ? quiz.score.toFixed(1) : quiz.score}</span>
      </div>
      <p className="lede">Click it on the body. Drag to turn the body, scroll to come closer.</p>
      {quiz.state === 'wrong' && (
        <div className="quiz-note is-wrong" role="status">
          <b>Not quite{quiz.picked ? ` — that’s the ${quiz.picked.toLowerCase()}` : ''}.</b>
          <span>Hint: {round.hint}</span>
        </div>
      )}
      {quiz.state === 'right' && (
        <div className="quiz-note is-right" role="status"><b>Found it.</b><span>{round.hint}</span></div>
      )}
      {quiz.state === 'reveal' && (
        <div className="quiz-note" role="status">
          <b>Here it is.</b><span>{round.hint}</span>
        </div>
      )}
      {found && (
        <div className="quiz-actions">
          <button className="btn is-primary" onClick={nextQuiz} autoFocus>
            {quiz.i + 1 < total ? 'Next structure' : 'See your score'} <Icon name="arrow" size={16} />
          </button>
        </div>
      )}
    </>
  )
}

export default function Panel() {
  const selection = useAtlas((s) => s.selection)
  const focusSystem = useAtlas((s) => s.focusSystem)
  const revealAt = useAtlas((s) => s.revealAt)
  const quiz = useAtlas((s) => s.quiz)
  const viewMode = useAtlas((s) => s.viewMode)
  const region = useAtlas((s) => s.region)
  const key = quiz ? `quiz-${quiz.i}-${quiz.state === 'done'}` : selection
    ? selection.kind === 'organ' ? `organ-${selection.organKey}` : selection.name
    : focusSystem ?? (region ? `region-${region}` : 'overview')
  // Panel lines arrive one by one after the camera has landed (see MOTION.reveal).
  const style = {
    '--reveal-at': `${REDUCED ? 0 : revealAt}s`,
    '--reveal-stagger': `${REDUCED ? 0 : MOTION.reveal.stagger}s`,
    '--reveal-dur': `${REDUCED ? 0.01 : MOTION.reveal.duration}s`,
  }
  if (viewMode === 'organs') return <aside className="panel" key="organ-catalog" style={style}><OrganGalleryPanel /></aside>
  return (
    <aside className="panel" key={key} style={style}>
      {quiz ? <QuizPanel quiz={quiz} />
        : selection?.kind === 'organ' ? <OrganPanel sel={selection} />
        : selection ? <SelectionView sel={selection} />
        : focusSystem ? <SystemView id={focusSystem} />
        : region ? <RegionView id={region} /> : <Overview />}
    </aside>
  )
}
