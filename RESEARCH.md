# Research notes (concise)

## Reference repositories (licences checked through the GitHub API, 2026-11-30)
| Repo | Licence | Use here |
|---|---|---|
| C4RL05/helloflower | MIT | Idea reference only (parametric petal studio) |
| LewisOrton/digital-peony | Apache-2.0 | Idea reference only (procedural peony, WebGPU/TSL) |
| jane-chao/bouquet-studio | **AGPL-3.0** | Not reused; copyleft would bind the whole site |
| Wally869/Floraison | none | Ideas only (botanical procedural approach: Rust/WASM + three) |
| Mijo258/flower, Ibrahim-Albarri/bloomcraft, JakubLeb/Kwiaciarnia, Gen351/bouquet_maker, devashmit/Devs-bouquet | none | Not reused. Public visibility is not a licence |

**Decision:** all geometry, shaders, textures and UI are original code written for this project. No code or assets were copied.

**Limitation:** the listed commercial bouquet websites (flowerarchitect, thebouquet.me, mydayflower, virtualbouquetmaker, digitalgarden.si) were **not browsed** in this session. Design decisions were made from general knowledge, so a later session could study them for interaction ideas.

## Technical findings applied
- **Procedural petals.** Integrating a bent spine keeps curled petals length-preserving. Rolling the cross-section on a circle (rather than lifting a parabola) is what lets callas and tulips truly wrap. A flare term opens trumpets.
- **Phyllotaxis.** The golden angle (137.5°) with r ∝ √n drives sunflower discs, the rose spiral, and the placement of clusters and bouquet heads.
- **Families over species.** About a dozen builders × parameters give 127 distinct forms. A test asserts that no two recipes are identical.
- **Lighting without downloads.** `RoomEnvironment` + PMREM gives believable reflections offline. Neutral tone mapping keeps flower hues truer than ACES (ACES washed sunflowers towards butter-yellow in testing).
- **Colour maths.** `THREE.Color.getHSL` defaults to linear space; pass `SRGBColorSpace` for perceptual hue buckets (a bug found by tests).
- **Exports.** A separate offscreen `WebGLRenderer` decouples resolution from the viewport and avoids blank `preserveDrawingBuffer` captures. The PMREM must be regenerated per renderer.
- **Chrome.** `window.scrollTo()` now returns a Promise, so `useEffect(() => window.scrollTo(...))` crashes React. Always use braces.
- **QA.** Headed Chrome throttles requestAnimationFrame to 1 fps when the display sleeps or the window is occluded. Performance runs use headless Chrome on the hardware D3D11 backend.
- **Privacy.** URL fragments aren't sent to servers but are readable by anyone holding the link. CompressionStream (`deflate-raw`) keeps links compact.

## Licensing considerations
- **Hello Kitty** is a Sanrio trademark and copyrighted character, so no Sanrio artwork is used. "Mochi the cat" is an original design (a round white cat with pointed ears holding a tiny sunflower, and no bow).
- **Music.** Only user-initiated links to official services are included. Nothing is embedded or downloaded, and there are no lyrics.
- **Flower meanings** are folklore (mostly Victorian floriography, plus Hindu, Buddhist, Japanese and other traditions). The source is shown with every entry.
