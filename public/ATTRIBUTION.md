# Anatomy data attribution

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

- License: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html (updated 2025-02-27)
- Dataset: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- License terms: https://creativecommons.org/licenses/by/4.0/
- Source geometry: `isa_BP3D_4.0_obj_99.zip`, BodyParts3D 4.0.
- English names and relationships: IS-A and PART-OF concept, element, and inclusion tables from the same archive.
- Publication: Mitsuhashi et al. (2009), BodyParts3D: 3D structure database for anatomical concepts. https://doi.org/10.1093/nar/gkn613

Adaptations: axes and units converted from millimeters/Z-up to meters/Y-up; translated to rest at the stage; geometry simplified using meshoptimizer with 0.2% relative error limit per structure; normals quantized to signed 16-bit; packed into binary chunks; curated display system groupings and colors. The source contains 2,234 individual OBJ meshes; all remain represented. The combined hierarchy contains 3,432 named FMA concepts, which may reference multiple meshes. Original source identity is preserved in the manifest.

Source OBJ comments mention an older CC BY-SA 2.1 Japan license. The official current database license linked above supersedes that legacy text and explicitly permits redistribution and adaptation under CC BY 4.0.

BodyParts3D represents an adult male reference anatomy based on TARO MRI and anatomical illustration refinements. It is not a complete model of every possible human anatomical structure or variation. This interface is educational and is not a clinical tool.

## Female reference body

Kristen Browne and Heidi Schlehlein, Human Reference Atlas / HuBMAP, *3D Reference Organ Set for Female v1.5* (2023). CC BY 4.0. Geometry adapted for this viewer (`public/models/atlas-female.json`, `female-*.bin.gz`). Packed geometry from ashemag/human-atlas (MIT code, CC BY 4.0 data).

- Source DOI: https://doi.org/10.48539/HBM352.BTSQ.586
- Dataset: https://lod.humanatlas.io/ref-organ/united-female/v1.5
- Original GLB: https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.5/assets/3d-vh-f-united.glb
- License: https://creativecommons.org/licenses/by/4.0/

Adaptations: the project retains the non-musculoskeletal systems from the HRA Female v1.5 reference body. The previous fitted male-derived skeleton and soft-tissue grafts have been removed from the female manifest. After the replacement, 1,782 non-musculoskeletal parts from the v1.5 atlas remain, alongside the imported musculoskeletal geometry described below.

This is a reference assembly with whole-body surface and selected organs, including female reproductive anatomy. The v1.5 skeletal and muscular parts are not used in the current female atlas; those two systems are supplied by Female Atlas v2.0.

**Skeletal and muscular systems — Female Atlas v2.0.** The female atlas now imports 343 skeletal meshes and 416 muscular meshes from [HiMahendraBeniwal/female-atlas](https://github.com/HiMahendraBeniwal/female-atlas), whose manifest identifies the Human Reference Atlas (HuBMAP) and BodyParts3D (DBCLS) as its geometry sources. In that set, 47 skeletal meshes and 14 muscular meshes are VH_F reference meshes; the remaining 296 skeletal and 402 muscular meshes are BodyParts3D-derived. This means the replacement is a substantially broader female musculoskeletal set, but not every individual mesh is unique female scan geometry. The imported binary chunks are retained in their original packed format under `public/models/female-v2-*.bin.gz`.

**Retained female organs and other systems.** Non-musculoskeletal structures continue to come from the project's previous HuBMAP Human Reference Atlas, *3D Reference Organ Set for Female v1.5* (CC BY 4.0). This preserves the existing female reproductive organs and other internal systems while replacing only the skeletal and muscular categories. The Female Atlas integration repository's software license is MIT; its upstream geometry sources retain their respective attribution and license terms as identified by the source datasets.


## Hybrid male reference body: Anatria / Z-Anatomy + BodyParts3D

The male reference body is assembled at runtime from two non-overlapping geometry layers:

- **Skeleton and skeletal muscles:** Anatria 3D's named male GLB atlas, derived from Z-Anatomy and upstream BodyParts3D. The application pins Anatria source commit `7830e3eb02851a94fb310ed523e3966cb2aab833`. The Anatria distribution is licensed CC BY-SA 4.0. Z-Anatomy model project: https://github.com/Z-Anatomy/Models-of-human-anatomy
- **Connective tissue:** Anatria's named tendons, ligaments, fasciae, cartilage, bursae, joint capsules, menisci and related structures, classified into a separate selectable layer.
- **Organs and remaining systems:** BodyParts3D 4.0 geometry and FMA concepts under CC BY 4.0, as described above. BodyParts3D skeletal, muscular and connective categories are excluded from the male runtime layer where the Anatria layer is used, avoiding duplicate copies of those structures.

The Anatria GLB geometry is transformed into the viewer's packed buffer format in the browser. BodyParts3D's pre-packed chunks are loaded as the remaining layer. The datasets share the BodyParts3D-derived adult male reference, but this is a hybrid educational assembly, not a single clinical scan. Visual alignment, source coverage and anatomical completeness still require review; the source datasets do not guarantee every structure is represented.


The male skin surface uses the original BodyParts3D 4.0 FJ2810 / FMA7163 mesh and packed geometry already included in this repository's BodyParts3D atlas. No third-party replacement mesh is used.

## Experimental female preview — HuBMAP v1.10

The optional `?body=female&female-hra110-preview=1` preview loads the prepared female reference package from [slorksmo/Human-Atlas](https://github.com/slorksmo/Human-Atlas), pinned to commit `5bb5713aab18d7fe9380c3339eb09f173491ea06`. It is not the default female atlas and does not replace the current model.

- **Primary anatomy:** Kristen Browne and Heidi Schlehlein, *3D Reference Organ Set for Female v1.10*, HuBMAP Human Reference Atlas, DOI `10.48539/HBM637.DWBM.744`, CC BY 4.0. Original GLB: https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.10/assets/3d-vh-f-united.glb.
- **Pelvic restoration:** eight structures, including the ischium and pubis, are carried over unmodified from HuBMAP Female v1.5 because v1.10 dropped them while the shared skeletal geometry remains registered.
- **Missing bones:** 180 skull, rib, shoulder, arm, hand and foot bone meshes are borrowed from BodyParts3D 4.0 (adult male reference, CC BY 4.0) and fitted to shared female landmarks. They are borrowed placeholders, not female-specific bone geometry.
- **Additional muscles:** 76 lower-limb muscles come from the Visible Human Female geometry described by Andreassen et al., *Scientific Data* 10, 34 (2023), CC BY 4.0. The v1.10 source itself contains only limited eye and knee muscle structures; no male BodyParts3D muscles are added in this preview.

This preview is an experimental reference assembly from multiple anatomical sources, not a single-person scan or a clinically validated model. Its alignment and visual quality still require review before any replacement decision.
