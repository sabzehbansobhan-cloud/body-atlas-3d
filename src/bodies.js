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
      // BodyParts3D stores the male eye as separately named anatomical concepts;
      // group those meshes under the same left/right eyeball controls as the female atlas.
      'left eyeball': [
        'anterior chamber of left eyeball', 'left cornea', 'left iris',
        'left lens', 'optic part of left retina', 'left sclera',
      ],
      'right eyeball': [
        'anterior chamber of right eyeball', 'right cornea', 'right iris',
        'right lens', 'optic part of right retina', 'right sclera',
      ],
    },
    blurbs: {},
  },
  female: {
    id: 'female', label: 'زن',
    atlas: asset('models/atlas-female-native.json'),
    eyebrow: 'مرجع کالبدشناسی زن بالغ · انسان خردمند',
    source: 'Human Body female GLB anatomy, converted to native Body Atlas packed geometry',
    credit: 'Human Body (boukestam/human-body), source revision f4666278134f278c612db5867de45face1048761; see upstream repository licence and attribution.',
    note: 'مدل زن شماتیک است: از مدل مرد ساخته شده و اندام‌های تناسلی و پستان از HuBMAP افزوده شده‌اند.',
    // The feature lists in data.js and organs.js use BodyParts3D (FMA) names. These are the
    // matching concept names in the female atlas, looked up in place of (or as well as) them.
    aliases: {
      'left eyeball': [
        'anterior chamber of eyeball (left)', 'anterior segment of eyeball (left)',
        'posterior segment of eyeball (left)', 'cornea (left)', 'iris (left)',
        'lens (left)', 'retina (left)', 'sclera (left)',
      ],
      'right eyeball': [
        'anterior chamber of eyeball (right)', 'anterior segment of eyeball (right)',
        'posterior segment of eyeball (right)', 'cornea (right)', 'iris (right)',
        'lens (right)', 'retina (right)', 'sclera (right)',
      ],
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
