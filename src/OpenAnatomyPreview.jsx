import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const MODEL_BASE = 'https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/models/'
const CATALOG_URL = 'https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/catalog.json'
const SYSTEMS = [
  ['skin', 'پوست'], ['skeleton', 'اسکلت'], ['muscles', 'عضلات'],
  ['organs', 'اندام‌ها'], ['vessels', 'رگ‌ها'], ['nerves', 'اعصاب'],
]
const DEFAULT_LAYERS = { skin: false, skeleton: true, muscles: true, organs: true, vessels: true, nerves: true }

export default function OpenAnatomyPreview() {
  const hostRef = useRef(null)
  const engineRef = useRef(null)
  const catalogRef = useRef({})
  const [sex, setSex] = useState('female')
  const [layers, setLayers] = useState(DEFAULT_LAYERS)
  const [selected, setSelected] = useState(null)
  const [status, setStatus] = useState('در حال آماده‌سازی نمایشگر…')
  const [error, setError] = useState('')

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    let modelRoot = null
    let frame = 0
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#eeeae1')
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100)
    camera.position.set(0, 1.05, 3.7)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    host.appendChild(renderer.domElement)

    scene.add(new THREE.HemisphereLight(0xffffff, 0x776b5e, 2.1))
    const key = new THREE.DirectionalLight(0xffffff, 2.2)
    key.position.set(3, 5, 4)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0xd8e5ff, 0.8)
    fill.position.set(-4, 2, -3)
    scene.add(fill)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(0, 0.92, 0)
    controls.enableDamping = true
    controls.dampingFactor = 0.07
    controls.minDistance = 0.65
    controls.maxDistance = 7
    controls.update()

    const resize = () => {
      const w = Math.max(1, host.clientWidth)
      const h = Math.max(1, host.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const onClick = (event) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObject(modelRoot, true)
      let keyName = null
      for (const hit of hits) {
        let node = hit.object
        while (node && node !== modelRoot) {
          if (catalogRef.current[node.name]) { keyName = node.name; break }
          node = node.parent
        }
        if (keyName) break
      }
      setSelected(keyName ? catalogRef.current[keyName] : null)
    }
    renderer.domElement.addEventListener('click', onClick)

    const animate = () => {
      frame = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()
    engineRef.current = { scene, controls, modelRoot: null }

    const load = async () => {
      try {
        setError('')
        setStatus('در حال دریافت فهرست ساختارها…')
        const catalogResponse = await fetch(CATALOG_URL)
        if (!catalogResponse.ok) throw new Error('دریافت فهرست ساختارها ناموفق بود.')
        const catalog = await catalogResponse.json()
        catalogRef.current = Object.fromEntries(catalog.map(item => [item.key, item]))
        setStatus('در حال بارگذاری مدل سه‌بعدی…')
        const loader = new GLTFLoader()
        loader.setMeshoptDecoder(MeshoptDecoder)
        const gltf = await loader.loadAsync(MODEL_BASE + (sex === 'female' ? 'anatomy-female.glb' : 'anatomy-male.glb'))
        if (disposed) { gltf.scene.traverse(o => { if (o.geometry) o.geometry.dispose() }); return }
        modelRoot = gltf.scene
        scene.add(modelRoot)
        if (engineRef.current) engineRef.current.modelRoot = modelRoot
        for (const [system, visible] of Object.entries(layers)) {
          const group = modelRoot.getObjectByName(system)
          if (group) group.visible = visible
        }
        setSelected(null)
        setStatus('مدل آماده است؛ برای چرخاندن بکش و برای انتخاب روی ساختار بزن.')
      } catch (err) {
        if (!disposed) {
          setError(err?.message || 'بارگذاری مدل انجام نشد.')
          setStatus('بارگذاری ناموفق بود.')
        }
      }
    }
    load()

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      renderer.domElement.removeEventListener('click', onClick)
      controls.dispose()
      if (modelRoot) {
        scene.remove(modelRoot)
        modelRoot.traverse(o => {
          if (o.geometry) o.geometry.dispose()
          const mats = Array.isArray(o.material) ? o.material : [o.material]
          mats.filter(Boolean).forEach(m => m.dispose())
        })
      }
      renderer.dispose()
      renderer.domElement.remove()
      engineRef.current = null
    }
  }, [sex])

  useEffect(() => {
    const scene = engineRef.current?.scene
    const model = engineRef.current?.modelRoot
    if (!model) return
    for (const [system, visible] of Object.entries(layers)) {
      const group = model.getObjectByName(system)
      if (group) group.visible = visible
    }
  }, [layers])

  const toggleLayer = (system) => setLayers(prev => ({ ...prev, [system]: !prev[system] }))

  return (
    <div className="oa-page" dir="rtl">
      <header className="oa-header">
        <div><div className="oa-kicker">نسخه آزمایشی مستقل</div><h1>Open Anatomy 3D</h1><p>مدل مرجع زن و مرد برای بررسی ساختارهای آناتومیکی</p></div>
        <a href="/" className="oa-back">بازگشت به اطلس اصلی</a>
      </header>
      <main className="oa-layout">
        <section className="oa-view">
          <div className="oa-toolbar">
            <div className="oa-sex">
              <button className={sex === 'female' ? 'active' : ''} onClick={() => setSex('female')}>مدل زن</button>
              <button className={sex === 'male' ? 'active' : ''} onClick={() => setSex('male')}>مدل مرد</button>
            </div>
            <button className="oa-reset" onClick={() => { const c = engineRef.current?.controls; if (c) { c.reset(); c.target.set(0, 0.92, 0); c.update() } }}>بازنشانی نما</button>
          </div>
          <div className="oa-canvas" ref={hostRef}>
            {status && <div className="oa-status">{status}</div>}
          </div>
          {error && <div className="oa-error">{error} اگر مشکل ادامه داشت، اتصال اینترنت و دسترسی به jsDelivr را بررسی کن.</div>}
          <div className="oa-hint">چرخش: کشیدن با انگشت یا ماوس · بزرگ‌نمایی: دو انگشت یا چرخ ماوس · انتخاب: لمس ساختار</div>
        </section>
        <aside className="oa-panel">
          <h2>لایه‌های آناتومی</h2>
          <p>هر لایه را جداگانه روشن یا خاموش کن تا پوشش عضلات، استخوان‌های لگن و اندام‌های داخلی را بررسی کنی.</p>
          <div className="oa-layers">{SYSTEMS.map(([key, label]) => <button key={key} className={layers[key] ? 'on' : ''} onClick={() => toggleLayer(key)}><span className="oa-dot" />{label}<span className="oa-state">{layers[key] ? 'روشن' : 'خاموش'}</span></button>)}</div>
          <div className="oa-selection"><h3>ساختار انتخاب‌شده</h3>{selected ? <><strong>{selected.label}</strong><small>{selected.category} · {selected.system}</small></> : <span>برای دیدن نام ساختار، روی مدل بزن.</span>}</div>
          <div className="oa-credit">مدل‌ها: BodyParts3D © DBCLS (CC BY 4.0)، اندام‌های زنانه: Human Reference Atlas / HuBMAP (CC BY 4.0)، بدنه: MakeHuman (CC0). اقتباس و بسته‌بندی توسط Open Anatomy 3D.</div>
          <a className="oa-source" href="https://github.com/MervinR07/open-anatomy-3d" target="_blank" rel="noreferrer">مشاهده مخزن سازنده Open Anatomy 3D ↗</a>
        </aside>
      </main>
    </div>
  )
}
