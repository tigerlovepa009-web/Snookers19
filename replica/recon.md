# Replica Recon — Realistic 3D Snooker Table (Clean-Room)

Target inspiration: Tournament-style 3D snooker table (from user reference screenshot).
Clean-room boundary: Replicate geometry, proportions, materials, lighting, and visual polish only. Do NOT copy any real-world brand names, logos, or trademarks (e.g., Star / Strachan).

## 1. Table Component Breakdown (อ้างอิงสัดส่วนมาตรฐานจาก `src/config.js`)

| Component | Visual & Material Details | Implementation Strategy (Procedural Three.js) |
|---|---|---|
| **Baize / Cloth** | Tournament green (`#0d6b2b`) with subtle directional wool nap, soft overhead spotlight gradient, and edge darkening near cushions | Procedural CanvasTexture (wool micro-grain + subtle center spotlight radial falloff) + soft cushion AO shadow strips |
| **6 Cushions** | Green cloth-wrapped rubber rails with angled pocket jaws (beveled ends at corner and middle pockets), distinct seam against wooden frame | 6 extruded trapezoidal geometries (`ExtrudeGeometry`) matching exact `cornerPocketWidth` (85 mm) and `middlePocketWidth` (98 mm) + angled jaw bevels |
| **Corner Plates & Middle Saddles** | Curved tan/champagne leather & brass corner wraps (`#d6a36c`) + middle pocket curved saddles + dark inner drop-well + pocket net | Custom curved lathe/torus-arc meshes at the 4 corners & 2 middle rails, dark inner cylinder wells, and subtle net texture |
| **Wooden Frame & Rails** | Glossy deep mahogany/walnut rails (`#3d180e`) with beveled outer trim and under-skirt | Procedural mahogany wood-grain CanvasTexture + `MeshPhysicalMaterial` (clearcoat sheen) + clean custom brass nameplate (no real logos) |
| **Table Legs & Underframe** | Heavy tournament cabinet skirt + 6/8 sturdy fluted legs resting on studio carpet | Box/lathe leg meshes + drop shadow plane underneath table |
| **Studio Carpet & Lighting** | Royal tournament blue carpet (`#253c7a`) with soft overhead rectangular arena light | Procedural carpet texture + `RectAreaLight`/overhead `SpotLight` + `DirectionalLight` + soft ball contact shadows |
| **Ball Grounding (Contact Shadow)** | Balls look firmly seated on the felt rather than floating | Soft radial dark shadow disc placed at `y = 0.012` under each active ball + high-gloss `MeshPhysicalMaterial` |
