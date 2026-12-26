import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, HalfFloatType, HemisphereLight, Mesh, MeshDepthMaterial,
  NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Points, Raycaster, Scene, ShaderMaterial, Vector2, Vector3,
  WebGLRenderer, WebGLRenderTarget, type Material, type WebGLProgram,
} from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { N8AOPass } from 'n8ao'
import { PLACES } from '../game/rooms'
import type { WorldState } from '../game/world'
import { SKY, SKY_GLSL } from './materials'
import { ambienceAt, newAmbience } from './palette'
import { RoomView, type Pose } from './room-view'
import { clamp01, damp, lerp, random, smooth } from './util'

/** Portion de l'écran laissée libre par l'interface, en pixels. */
export interface Region {
  x: number
  y: number
  width: number
  height: number
}

export type View = { kind: 'map'; floor: number } | { kind: 'room'; index: number }

const AZIMUTH = 0.58
const ELEVATION = 0.68
const FOV = 20
const FLOOR_GAP = 24
const PORTRAIT_GAP = 54
const PORTRAIT_DROP = 14.5
/** Durée de la remontée vers la surface, en secondes. */
const CLIMB = 6

/** Le puits entier : une scène unique, une caméra qui voyage de salle en salle. */
export class Stage {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(FOV, 1, 1, 400)
  private composer: EffectComposer
  private ao: N8AOPass
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private lamp = new PointLight('#fff', 0, 7, 1.6)
  private dust: Points
  private rooms: RoomView[] = []
  private variants: number[] = PLACES.map(() => 0)
  private ambience = newAmbience()
  private view: View = { kind: 'map', floor: 0 }
  private region: Region | null = null
  private size = { width: 1, height: 1 }
  private eye = { target: new Vector3(), distance: 60, azimuth: AZIMUTH, elevation: ELEVATION, depth: 0, offsetX: 0, offsetY: 0, lamp: 0 }
  private orbit = { azimuth: 0, elevation: 0, zoom: 1 }
  private started = false
  /** Remontée en cours : le point de départ, et la part déjà parcourue. */
  private climb: { from: Vector3; depth: number; t: number } | null = null
  private portrait = false
  private frame = 0
  private last = 0
  private slow = 0
  private ratio: number
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  private raycaster = new Raycaster()

  /** Pose de la salle active, fournie à chaque image par le lecteur. */
  onPose: ((dt: number) => Pose | null) | null = null
  /** Appelée après chaque image, pour coller des éléments HTML à la scène. */
  onFrame: (() => void) | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.ratio = Math.min(devicePixelRatio, 1.6)

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.03
    this.scene.add(this.sun, this.sun.target, this.sky, this.lamp)

    const backdrop = new ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: SKY,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        void main() {
          // Tramage : supprime les bandes dans les dégradés sombres.
          float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          gl_FragColor = vec4(skyColor() + grain / 160.0, 1.0);
        }`,
    })
    const plane = new Mesh(new PlaneGeometry(2, 2), backdrop)
    plane.frustumCulled = false
    plane.renderOrder = -1000
    this.scene.add(plane)
    this.dust = makeDust()
    this.scene.add(this.dust)

    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType })
    this.composer = new EffectComposer(this.renderer, target)
    this.ao = new N8AOPass(this.scene, this.camera, 1, 1)
    Object.assign(this.ao.configuration, { aoRadius: 0.9, distanceFalloff: 0.5, intensity: 2.6, halfRes: true, gammaCorrection: false })
    this.ao.setQualityMode('Low')
    this.ao.configuration.halfRes = true
    this.composer.addPass(this.ao)
    this.composer.addPass(new UnrealBloomPass(new Vector2(256, 256), 0.32, 0.55, 0.92))
    this.composer.addPass(new OutputPass())
    this.composer.addPass(new SMAAPass())

    PLACES.forEach((_, i) => this.buildRoom(i))
    this.frame = requestAnimationFrame(this.tick)
  }

  // ── API ─────────────────────────────────────────────────────────────────

  /**
   * Compile tous les shaders du jeu en parallèle, page libre, avant la première image.
   * Sans elle, Three.js les compile un par un au moment de s'en servir, en figeant la page :
   * plus de trois secondes à la première visite, puis un accroc à chaque nouveauté.
   */
  async prepare() {
    const { renderer, scene, camera, composer } = this
    // Répétition générale : chaque passe choisit sa cible et demande son rendu, mais rien n'est dessiné.
    const { render } = renderer
    renderer.render = (object, view) => void renderer.compile(object, view)
    composer.render(0)
    renderer.render = render
    // Les ombres ont leurs propres shaders, un par façon de dessiner l'objet, que `compile` ignore.
    const depth = { front: new MeshDepthMaterial({ side: BackSide }), double: new MeshDepthMaterial({ side: DoubleSide }) }
    const dressed = new Map<Mesh, Mesh['material']>()
    scene.traverse((node) => {
      if (!(node instanceof Mesh) || !node.castShadow) return
      dressed.set(node, node.material)
      node.material = (node.material as Material).side === DoubleSide ? depth.double : depth.front
    })
    renderer.setRenderTarget(composer.renderTarget1)
    renderer.compile(scene, camera)
    renderer.setRenderTarget(null)
    dressed.forEach((material, mesh) => (mesh.material = material))

    // `isReady` existe dans Three.js, pas encore dans ses types.
    const programs = renderer.info.programs as (WebGLProgram & { isReady(): boolean })[]
    const patience = performance.now() + 15_000
    while (performance.now() < patience && !programs.every((p) => p.isReady())) await new Promise((next) => setTimeout(next, 30))
    // Une fois les premiers dessins lancés, chacune de ces questions attendrait la carte graphique.
    for (const program of programs) program.getUniforms()
  }

  setView(view: View) {
    if (view.kind !== this.view.kind) this.orbit = { azimuth: 0, elevation: 0, zoom: 1 }
    this.view = view
    const surface = view.kind === 'room' && PLACES[view.index].floor < 0
    this.climb = surface && this.started && !this.reducedMotion.matches ? { from: this.eye.target.clone(), depth: this.eye.depth, t: 0 } : null
  }

  /** Vrai tant que la caméra remonte vers la surface. */
  get climbing() {
    return this.climb !== null
  }

  setVariant(index: number, variant: number) {
    if (this.variants[index] === variant) return
    this.variants[index] = variant
    this.rooms[index].dispose()
    this.buildRoom(index)
  }

  restOf(index: number): WorldState {
    return this.rooms[index].rest
  }

  setRegion(region: Region) {
    const last = this.region
    // Même taille, autre position : la page défile, la scène suit sans inertie.
    if (last && last.width === region.width && last.height === region.height) {
      this.eye.offsetX += last.x - region.x
      this.eye.offsetY += last.y - region.y
    }
    this.region = region
  }

  resize(width: number, height: number) {
    this.size = { width, height }
    const portrait = width < height * 0.85
    if (portrait !== this.portrait) {
      this.portrait = portrait
      this.rooms.forEach((room, i) => room.place(this.anchor(i)))
    }
    this.camera.aspect = width / height
    this.applyRatio()
  }

  drag(dx: number, dy: number) {
    this.orbit.azimuth = Math.min(0.75, Math.max(-0.95, this.orbit.azimuth - dx * 0.005))
    this.orbit.elevation = Math.min(0.55, Math.max(-0.35, this.orbit.elevation + dy * 0.004))
  }

  zoom(factor: number) {
    this.orbit.zoom = Math.min(1.5, Math.max(0.45, this.orbit.zoom * factor))
  }

  /** Salle sous le pointeur, en vue de carte. */
  pick(clientX: number, clientY: number): number | null {
    const pointer = new Vector2((clientX / this.size.width) * 2 - 1, 1 - (clientY / this.size.height) * 2)
    this.raycaster.setFromCamera(pointer, this.camera)
    const hit = this.raycaster.intersectObjects(this.rooms.filter((r) => r.root.visible).map((r) => r.root), true)
      .find((h) => !(h.object as { isSprite?: boolean }).isSprite)
    if (!hit) return null
    return this.rooms.find((room) => {
      let node = hit.object.parent
      while (node && node !== room.root) node = node.parent
      return node === room.root
    })?.index ?? null
  }

  /** Point écran juste sous une salle (étiquettes de la carte). */
  roomScreen(index: number): { x: number; y: number; visible: boolean } {
    const room = this.rooms[index]
    const p = room.root.position.clone().add(new Vector3(room.size.width * 0.1, -2.5, room.size.depth * 0.5 + 0.4))
    return { ...this.project(p), visible: room.root.visible }
  }

  golemScreen(index: number): { x: number; y: number } {
    return this.project(this.rooms[index].golem.root.position.clone().add(this.rooms[index].root.position).add(new Vector3(0, 1.15, 0)))
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.rooms.forEach((room) => room.dispose())
    this.composer.dispose()
    this.renderer.dispose()
  }

  // ── Interne ─────────────────────────────────────────────────────────────

  private project(p: Vector3) {
    const v = p.project(this.camera)
    return { x: ((v.x + 1) / 2) * this.size.width, y: ((1 - v.y) / 2) * this.size.height }
  }

  private buildRoom(index: number) {
    const room = new RoomView(PLACES[index], index, this.variants[index])
    room.place(this.anchor(index))
    this.rooms[index] = room
    this.scene.add(room.root)
  }

  /** Trois salles par étage, en escalier descendant ; en portrait, l'une sous l'autre. La sortie est seule, au-dessus de tout. */
  private anchor(index: number): Vector3 {
    const { floor } = PLACES[index]
    if (floor < 0) return new Vector3(0, this.portrait ? PORTRAIT_GAP : FLOOR_GAP, 0)
    const slot = index % 3
    const right = new Vector3(Math.cos(AZIMUTH), 0, -Math.sin(AZIMUTH))
    const [side, drop] = this.portrait ? [[-1.2, 1.2, -0.6][slot], slot * PORTRAIT_DROP] : [(slot - 1) * 10.6, [-1.2, 1.2, 0.4][slot] + 1]
    return right.multiplyScalar(side).add(new Vector3(0, -floor * (this.portrait ? PORTRAIT_GAP : FLOOR_GAP) - drop, 0))
  }

  private applyRatio() {
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(this.size.width, this.size.height, false)
    this.composer.setPixelRatio(this.ratio)
    this.composer.setSize(this.size.width, this.size.height)
    this.renderer.getDrawingBufferSize(SKY.uResolution.value)
    ;(this.dust.material as ShaderMaterial).uniforms.uScale.value = this.size.height * this.ratio
  }

  /** Baisse la définition si la machine peine, plutôt que de perdre en fluidité. */
  private adapt(dt: number) {
    this.slow = dt > 1 / 50 ? this.slow + 1 : Math.max(0, this.slow - 0.5)
    if (this.slow > 30 && this.ratio > 1) {
      this.ratio = Math.max(1, this.ratio * 0.85)
      this.slow = 0
      this.applyRatio()
    }
  }

  private tick = (ms: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const now = ms / 1000
    const dt = Math.min(0.1, now - this.last || 0.016)
    this.last = now
    if (document.hidden || !this.region) return
    this.adapt(dt)

    const active = this.view.kind === 'room' ? this.view.index : -1
    const pose = this.onPose?.(dt) ?? null
    this.moveCamera(dt)
    const arrived = active !== -1 && this.rooms[active].root.position.distanceTo(this.eye.target) < 0.8
    const floorGap = this.portrait ? PORTRAIT_GAP : FLOOR_GAP
    this.rooms.forEach((room, i) => {
      const distance = Math.abs(room.root.position.y - this.eye.target.y)
      room.root.visible = i === active || (distance < floorGap * 0.9 && !arrived)
      if (!room.root.visible) return
      room.update(i === active && pose ? pose : { from: room.rest, to: room.rest, event: null, t: 1, mood: 'calm' }, now + i * 1.7)
    })

    this.eye.lamp = damp(this.eye.lamp, active === -1 ? 0 : 1, 3, dt)
    if (active !== -1) this.lamp.position.copy(this.rooms[active].golem.flame).y += 0.55
    this.lamp.color.copy(this.ambience.lantern)
    this.lamp.intensity = this.eye.lamp * this.ambience.lanternPower * (pose?.mood === 'broken' ? 0.35 : 1) * (1 + Math.sin(now * 11) * 0.04)

    const dust = (this.dust.material as ShaderMaterial).uniforms
    dust.uTime.value = this.reducedMotion.matches ? 0 : now
    this.dust.position.copy(this.eye.target)
    this.composer.render(dt)
    this.onFrame?.()
  }

  private moveCamera(dt: number) {
    const { eye, size } = this
    const region = this.region!
    const goal = new Vector3()
    let halfWidth: number
    let halfHeight: number
    let depth: number
    if (this.view.kind === 'room') {
      const room = this.rooms[this.view.index]
      const { width, depth: rows } = room.size
      goal.copy(room.root.position).add(new Vector3(0, room.rest.stelae.length ? 0.6 : 0.5, 0))
      halfWidth = (width * Math.cos(AZIMUTH) + rows * Math.sin(AZIMUTH)) / 2 + 0.8
      halfHeight = (width * Math.sin(AZIMUTH) + rows * Math.cos(AZIMUTH)) * Math.sin(ELEVATION) * 0.5 + 1.05
      depth = PLACES[this.view.index].floor
    } else {
      const gap = this.portrait ? PORTRAIT_GAP : FLOOR_GAP
      goal.set(0, -this.view.floor * gap - (this.portrait ? PORTRAIT_DROP - 0.4 : 1), 0)
      ;[halfWidth, halfHeight] = this.portrait ? [5.4, 16.4] : [15.6, 6.8]
      depth = this.view.floor
    }
    const tan = Math.tan((FOV * Math.PI) / 360)
    const fitHeight = (halfHeight * size.height) / Math.max(1, region.height)
    const fitWidth = ((halfWidth * size.width) / Math.max(1, region.width)) / this.camera.aspect
    const distance = (Math.max(fitHeight, fitWidth) / tan) * this.orbit.zoom

    const snap = !this.started || this.reducedMotion.matches
    const ease = (from: number, to: number, rate: number) => (snap ? to : damp(from, to, rate, dt))
    if (this.climb) {
      // Le puits défile à vitesse régulière : un simple lissage le traverserait en un éclair.
      const { climb } = this
      climb.t = Math.min(1, climb.t + dt / CLIMB)
      eye.target.lerpVectors(climb.from, goal, smooth(climb.t))
      eye.depth = lerp(climb.depth, depth, smooth(climb.t))
      if (climb.t === 1) this.climb = null
    } else {
      eye.target.set(ease(eye.target.x, goal.x, 3.4), ease(eye.target.y, goal.y, 3.4), ease(eye.target.z, goal.z, 3.4))
      eye.depth = ease(eye.depth, depth, 2.6)
    }
    eye.distance = ease(eye.distance, distance, 3)
    eye.azimuth = ease(eye.azimuth, AZIMUTH + this.orbit.azimuth, 9)
    eye.elevation = ease(eye.elevation, ELEVATION + this.orbit.elevation, 9)
    eye.offsetX = ease(eye.offsetX, size.width / 2 - (region.x + region.width / 2), 5)
    eye.offsetY = ease(eye.offsetY, size.height / 2 - (region.y + region.height / 2), 5)
    this.started = true

    const flat = Math.cos(eye.elevation) * eye.distance
    this.camera.position.set(
      eye.target.x + Math.sin(eye.azimuth) * flat,
      eye.target.y + Math.sin(eye.elevation) * eye.distance,
      eye.target.z + Math.cos(eye.azimuth) * flat,
    )
    this.camera.lookAt(eye.target)
    this.camera.near = Math.max(1, eye.distance - 30)
    this.camera.far = eye.distance + 60
    this.camera.setViewOffset(size.width, size.height, eye.offsetX, eye.offsetY, size.width, size.height)
    this.camera.updateMatrixWorld()

    const mood = ambienceAt(eye.depth, this.ambience)
    SKY.uTop.value.copy(mood.skyTop)
    SKY.uBottom.value.copy(mood.skyBottom)
    SKY.uCenter.value.set((region.x + region.width / 2) / size.width, 1 - (region.y + region.height * 0.45) / size.height)
    this.sun.color.copy(mood.sun)
    this.sun.intensity = mood.sunPower
    this.sky.color.copy(mood.ambient)
    this.sky.groundColor.copy(mood.skyBottom)
    this.sky.intensity = mood.ambientPower
    this.sun.target.position.copy(eye.target)
    this.sun.position.copy(eye.target).add(new Vector3(-9, 19, 11))
    const extent = clamp01((eye.distance - 30) / 40) * 16 + 9
    const shadow = this.sun.shadow.camera
    if (Math.abs(shadow.right - extent) > 0.5) {
      shadow.left = shadow.bottom = -extent
      shadow.right = shadow.top = extent
      shadow.near = 1
      shadow.far = 60
      shadow.updateProjectionMatrix()
    }
  }
}

/** Poussières lumineuses qui montent du fond du puits. */
function makeDust(): Points {
  const count = 260
  const rnd = random(42)
  const position = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    position.set([(rnd() - 0.5) * 44, (rnd() - 0.5) * 22, (rnd() - 0.5) * 30], i * 3)
    seed[i] = rnd()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('seed', new BufferAttribute(seed, 1))
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: 800 } },
    vertexShader: /* glsl */ `
      attribute float seed; uniform float uTime; uniform float uScale; varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + 11.0 + uTime * (0.12 + seed * 0.25), 22.0) - 11.0;
        p.x += sin(uTime * 0.3 + seed * 40.0) * 0.5;
        vAlpha = (0.25 + 0.75 * seed) * (1.0 - abs(p.y) / 11.0) * (0.6 + 0.4 * sin(uTime * 1.3 + seed * 90.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uScale * (0.06 + seed * 0.09) * projectionMatrix[1][1] / -mv.z * 0.5;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(1.0, 0.93, 0.78, smoothstep(1.0, 0.0, d) * vAlpha * 0.5);
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  return points
}
