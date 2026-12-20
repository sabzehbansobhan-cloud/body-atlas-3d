// The two reference bodies. Each one is a packed atlas (manifest + binary chunks) in public/models;
// see public/ATTRIBUTION.md for sources and licences.

/** Resolve a public/ file against the deploy base, so the app works at / or at /repo-name/ (GitHub Pages). */
export const asset = (p) => import.meta.env.BASE_URL + p.replace(/^\//, '')

export const BODIES = {
  male: {
    id: 'male', label: 'مرد',
    atlas: asset('models/atlas.json'),
    eyebrow: 'مرجع کالبدشناسی ترکیبی مرد بالغ · سه منبع آناتومی',
    source: 'Hybrid: Anatria / Z-Anatomy + BodyParts3D 4.0',
    credit: 'Anatria 3D / Z-Anatomy (CC BY-SA 4.0) + BodyParts3D 4.0 © DBCLS (CC BY 4.0)',
    aliases: {
      // A searchable umbrella entry for the existing BodyParts3D penile structures.
      // Keep vessels included so one selection highlights the complete local group.
      penis: [
        'glans penis', 'corpus spongiosum of penis', 'corpus cavernosum of penis',
        'dorsal artery of penis', 'deep dorsal vein of penis', 'superficial dorsal vein of penis',
      ],
    },
    blurbs: {},
  },
  female: {
    id: 'female', label: 'زن',
    atlas: asset('models/atlas-female.json'),
    eyebrow: 'مرجع کالبدشناسی زن بالغ · انسان خردمند',
    source: 'Female Atlas v2.0 musculoskeletal geometry + Human Reference Atlas female v1.5 retained organs',
    credit: 'Female Atlas v2.0 (HuBMAP Human Reference Atlas + BodyParts3D; CC BY 4.0 data) + HuBMAP Human Reference Atlas Female v1.5 (CC BY 4.0)',
    note: 'The skeletal and muscular systems use Female Atlas v2.0 geometry (HuBMAP Human Reference Atlas + BodyParts3D); the remaining organs and systems are retained from the project’s HRA Female v1.5 atlas. Female Atlas v2.0 combines female reference structures with BodyParts3D-derived meshes, so not every bone or muscle is unique female scan geometry. جفت و ساختارهای بند ناف در بخش «مرجع بارداری» قرار دارند و در آغاز پنهان هستند.',
    // The feature lists in data.js and organs.js use BodyParts3D (FMA) names. These are the
    // matching concept names in the female atlas, looked up in place of (or as well as) them.
    aliases: {
      'left eyeball': ['eye l'],
      'right eyeball': ['eye r'],
      epiglottis: ['epiglottic cartilage'],
      'muscle of larynx': ['larynx'],
      'large intestine': ['colon'],
      brain: ['allen brain'],
      'left lung': ['left lungs l'],
      'right lung': ['lungs r'],
      'vertebral column': ['vertebrae', 'fused sacrum'],
      sacrum: ['fused sacrum'],
      femur: ['right femur', 'left femur'],
      tibia: ['right tibia', 'left tibia'],
      fibula: ['right fibula', 'left fibula'],
      patella: ['right patella', 'left patella'],
    },
    blurbs: {
      reproductive: 'The female reproductive structures of this reference body: ovaries, uterine tubes, uterus and vagina, with the ligaments that hold them, and the mammary glands.',
      skeletal: 'اسکلت چارچوب نگهدارندهٔ بدن است. ستون مهره‌ها، لگن و پاها از مدل مرجع زن گرفته شده‌اند؛ جمجمه، قفسهٔ سینه، شانه‌ها، دست‌ها و پاها نیز با تناسبات این مدل هماهنگ شده‌اند.',
    },
  },
}

export const BODY_IDS = Object.keys(BODIES)

/** Body from `?body=` in the address, then the last one used in this browser, else male. */
export function initialBody() {
  try {
    const q = new URLSearchParams(location.search).get('body')
    if (BODIES[q]) return q
    const v = JSON.parse(localStorage.getItem('atlas-body'))
    if (BODIES[v]) return v
  } catch {}
  return 'male'
}
