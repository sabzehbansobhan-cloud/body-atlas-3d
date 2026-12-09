BODY ATLAS 3D — Z-ANATOMY INTEGRATION PACKAGE

This package replaces the male reference body with the Z-Anatomy PC-Version FBX model set. The female Human Reference Atlas model and its existing data/loading path are retained.

WHAT CHANGED
- Added src/scene/zAnatomy.js to load and normalize the FBX meshes, create the existing atlas-compatible geometry records, and classify structures into the app's existing system layers.
- Updated src/scene/Stage.jsx so the male body uses Z-Anatomy and the female body continues using its previous atlas loader.
- Updated src/scene/meshes.js to accept the in-memory geometry chunks created from FBX files.
- Updated src/bodies.js with Z-Anatomy male attribution and common anatomical name aliases.
- Added the nine source FBX files, manifest, and summary under public/models/z-anatomy/.
- Updated public/ATTRIBUTION.md, README.md, and scripts/check-assets.mjs.

MODEL FILES
The runtime loader currently uses the skeletal, muscular, joints, cardiovascular, lymphoid, nervous, and visceral FBX files. The regions and references FBX files are included for completeness but are not rendered as body layers in this integration.

The first male-body load parses the FBX files in the browser. This can take longer and use more memory than the previous pre-packed model. Once loaded, the existing renderer is used for selection, search, system visibility, transparency, X-ray, region filtering, and exploded view.

TEST STATUS
- JavaScript/JSX syntax parsing: passed for all 21 source/script files.
- Existing and new public asset presence checks: passed (63 files checked).
- FBX ZIP integrity and manifest JSON parsing: passed before packaging.
- Full Vite production build/browser rendering test: not run in this environment because dependency installation timed out. Please run npm ci and npm run build locally before publishing, then test both body choices in the browser.

INSTALL
1. Extract this ZIP.
2. Copy the CONTENTS of the extracted folder into your existing body-atlas-3d repository folder, allowing files to be replaced.
3. Open GitHub Desktop and review the changed files. Commit and push to your working branch.
4. After deployment, test the male model first, then switch to the female model and confirm it still loads as before.

ATTRIBUTION / LICENSE
See public/ATTRIBUTION.md and the upstream Z-Anatomy model license notes. Z-Anatomy-derived material is subject to the applicable Creative Commons Attribution-ShareAlike terms and additional component-specific notices in the upstream license.
