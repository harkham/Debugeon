import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group,
  IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  OctahedronGeometry, PlaneGeometry, Quaternion, RingGeometry, Sprite, SpriteMaterial, Vector3, type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Room } from '../game/rooms'
import { SPECIES } from '../game/species'
import { initialState, parseLayout, type Layout, type WorldEvent, type WorldState } from '../game/world'
import { showValue } from '../lang/values'
import { Beetle } from './beetle'
import { Golem, type Mood } from './golem'
import { stone, type Abyss } from './materials'
import { PALETTES, type Palette } from './palette'
import { bell, clamp01, easeOut, easeOutBack, glowTexture, labelTexture, lerp, random, smooth } from './util'

const TILE = new RoundedBoxGeometry(0.95, 0.3, 0.95, 3, 0.045)
const BLOCK = new RoundedBoxGeometry(0.98, 1, 0.98, 3, 0.05)
const CAP = new RoundedBoxGeometry(1.03, 0.14, 1.03, 3, 0.04)
const BRICK = new RoundedBoxGeometry(1, 1, 1, 2, 0.06)
const ROCK = new BoxGeometry(1, 1, 1)
const LEAF = foliage()
const BLADE = new ConeGeometry(0.03, 1, 4)
const SHAFT = new CylinderGeometry(0.27, 0.31, 1, 12)
const GEM = new OctahedronGeometry(0.17, 0)
const DISC = new CircleGeometry(0.36, 48)
const DECAL = new PlaneGeometry(0.62, 0.62)

/** Une touffe : des folioles pointues, plantées sur une sphère et tournées vers l'extérieur. */
function foliage(): BufferGeometry {
  const rnd = random(5)
  const out = new Vector3()
  const leaves = Array.from({ length: 30 }, (_, i) => {
    const y = 1 - ((i + 0.5) / 30) * 1.75
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    out.set(Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r)
    const leaf = new OctahedronGeometry(0.42, 0)
    leaf.scale(0.75, 0.24, 1.15)
    leaf.rotateX(-0.5 + rnd() * 0.7)
    leaf.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), out))
    return leaf.translate(out.x * 0.68, out.y * 0.62, out.z * 0.68)
  })
  const core = new IcosahedronGeometry(0.62, 0)
  return mergeGeometries([core, ...leaves])
}

interface Item {
  position: Vector3
  scale: Vector3
  yaw: number
  color: Color
}

interface StelaView {
  id: number
  group: Group
  body: MeshStandardMaterial
  label: MeshBasicMaterial
  veil: Mesh
}

export interface Pose {
  from: WorldState
  to: WorldState
  event: WorldEvent | null
  t: number
  mood: Mood
  /** 0 : le bug est posé. 1 : il est capturé et a quitté la salle. */
  capture: number
}

const STELA_UNIT = 0.15
/** Une stèle qui porte 0 affleure le sol ; les négatives sont « sous terre ». */
const STELA_BASE = 0.02

/** Le décor et les acteurs d'une salle. Toute l'animation passe par `update`, sans état caché. */
export class RoomView {
  readonly root = new Group()
  readonly golem: Golem
  readonly beetle: Beetle
  readonly layout: Layout
  readonly rest: WorldState
  readonly size: { width: number; depth: number }
  private palette: Palette
  private abyss: Abyss
  private offset: Vector3
  private crystals = new Map<number, { group: Group; phase: number }>()
  private marks: Mesh[] = []
  private stelae: StelaView[] = []
  private door: { slab: Group; glow: MeshBasicMaterial; x: number } | null = null
  private exitGlow: MeshBasicMaterial[] = []
  private flames: { sprite: Sprite; phase: number }[] = []
  private perch = new Vector3(0, 0, 0)
  private perchYaw = 0

  constructor(readonly room: Room, readonly index: number, variant: number) {
    this.layout = parseLayout(room.variants[variant])
    this.rest = initialState(this.layout)
    this.palette = PALETTES[room.floor]
    this.abyss = { uBase: { value: 0 } }
    this.size = { width: this.layout.width, depth: this.layout.height }
    this.offset = new Vector3(-(this.layout.width - 1) / 2, 0, -(this.layout.height - 1) / 2)
    const species = SPECIES[room.id]
    this.beetle = new Beetle(species.color, species.sheen)
    this.golem = new Golem(this.palette.lantern)
    this.build(random(index * 977 + variant * 131 + 7))
    this.root.add(this.golem.root, this.beetle.root)
  }

  /** À appeler quand la salle est placée dans le puits. */
  place(position: Vector3) {
    this.root.position.copy(position)
    this.abyss.uBase.value = position.y
  }

  /** Les géométries partagées entre salles sont simplement renvoyées au GPU à la prochaine image. */
  dispose() {
    this.root.removeFromParent()
    this.root.traverse((node) => {
      const { geometry, material } = node as Partial<Mesh>
      geometry?.dispose()
      for (const m of [material ?? []].flat()) m.dispose()
      if (node instanceof InstancedMesh) node.dispose()
    })
  }

  cellPosition(x: number, y: number, height = 0): Vector3 {
    return new Vector3(x + this.offset.x, height, y + this.offset.z)
  }

  // ── Construction ────────────────────────────────────────────────────────

  private build(rnd: () => number) {
    const { layout, palette } = this
    const { width, height, cells } = layout
    const floors: Item[] = []
    const caps: Item[] = []
    const blocks: Item[] = []
    const bricks: Item[] = []
    const rocks: Item[] = []
    const leaves: Item[] = []
    const blades: Item[] = []
    const shafts: Item[] = []
    const perches: Vector3[] = []
    const heights: Vector3[] = []

    const color = (hex: string, jitter = 0.05) => {
      const c = new Color(hex)
      return c.offsetHSL((rnd() - 0.5) * jitter * 0.3, 0, (rnd() - 0.5) * jitter)
    }
    const put = (list: Item[], x: number, y: number, z: number, sx: number, sy: number, sz: number, c: Color, yaw = 0) =>
      list.push({ position: new Vector3(x, y, z), scale: new Vector3(sx, sy, sz), yaw, color: c })
    const kind = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? null : cells[y * width + x].kind)
    const solid = (x: number, y: number) => {
      const k = kind(x, y)
      return k !== null && k !== 'void'
    }

    const bush = (x: number, y: number, z: number, size: number) => {
      const n = 2 + Math.floor(rnd() * 3)
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2
        const r = size * (0.75 + rnd() * 0.75)
        put(leaves, x + Math.cos(a) * size * 0.8, y + r * 0.55, z + Math.sin(a) * size * 0.8, r, r * 0.85, r,
          color(rnd() < 0.6 ? palette.leaf : palette.leafAlt, 0.08), rnd() * 6)
      }
    }
    const grass = (x: number, y: number, z: number) => {
      for (let i = 0; i < 5; i++) {
        const h = 0.1 + rnd() * 0.16
        put(blades, x + (rnd() - 0.5) * 0.2, y + h / 2, z + (rnd() - 0.5) * 0.2, 0.8, h, 0.8, color(rnd() < 0.5 ? palette.leaf : palette.leafAlt, 0.1), rnd() * 6)
      }
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const cell = cells[y * width + x]
        if (cell.kind === 'void') continue
        const p = this.cellPosition(x, y)
        const edge = Math.min(x, y, width - 1 - x, height - 1 - y)
        const checker = (x + y) % 2 === 0
        put(floors, p.x, -0.15 - rnd() * 0.018, p.z, 1, 1, 1, color(checker ? palette.floor : palette.floorAlt, 0.035))
        // Fondations : elles s'allongent vers le centre, comme la quille d'une île.
        const depth = 1.1 + edge * 0.9 + rnd() * 1.6
        put(rocks, p.x, -0.29 - depth / 2, p.z, 0.99, depth, 0.99, color(palette.wall, 0.06).multiplyScalar(0.86))
        if (rnd() < 0.3) {
          const s = 0.25 + rnd() * 0.3
          put(rocks, p.x + (rnd() - 0.5) * 0.7, -0.5 - rnd() * depth * 0.6, p.z + (rnd() < 0.5 ? 0.45 : -0.45), s, s * 1.4, s, color(palette.wall, 0.08).multiplyScalar(0.92), rnd())
        }

        if (cell.kind === 'wall') {
          const h = 0.62 + (rnd() < 0.28 ? 0.24 : 0)
          put(blocks, p.x, h / 2, p.z, 1, h, 1, color(palette.wall))
          put(caps, p.x, h + 0.05, p.z, 1, 1, 1, color(palette.cap))
          const top = h + 0.12
          if (rnd() < 0.42) bush(p.x + (rnd() - 0.5) * 0.4, top - 0.04, p.z + (rnd() - 0.5) * 0.4, 0.15 + rnd() * 0.1)
          else perches.push(new Vector3(p.x, top, p.z))
          if (kind(x, y + 1) === 'floor' && rnd() < 0.3) this.torch(p.x, h * 0.72, p.z + 0.53)
        } else if (cell.kind === 'pillar') {
          const broken = rnd() < 0.4
          const h = broken ? 0.7 + rnd() * 0.35 : 1.75
          put(bricks, p.x, 0.09, p.z, 0.78, 0.18, 0.78, color(palette.cap))
          put(shafts, p.x, 0.18 + h / 2, p.z, 1, h, 1, color(palette.floor))
          if (broken) {
            grass(p.x, 0.18 + h, p.z)
            put(bricks, p.x + 0.3, 0.1, p.z + 0.33, 0.24, 0.2, 0.22, color(palette.floor), rnd() * 3)
          } else {
            put(bricks, p.x, 0.18 + h + 0.05, p.z, 0.74, 0.12, 0.74, color(palette.cap))
            put(bricks, p.x, 0.18 + h + 0.17, p.z, 0.9, 0.14, 0.9, color(palette.cap))
            perches.push(new Vector3(p.x, 0.18 + h + 0.24, p.z))
          }
        } else if (cell.kind === 'floor' && !cell.exit && !cell.crystal && !cell.toll && rnd() < 0.2) {
          grass(p.x + (rnd() < 0.5 ? 0.36 : -0.36), 0, p.z + (rnd() < 0.5 ? 0.36 : -0.36))
        }

        if (cell.toll) this.toll(p, cell.toll)
        if (cell.crystal) this.crystal(y * width + x, p, rnd() * 6)
        if (cell.exit) this.exit(p)
        if (cell.kind === 'door') this.gate(p, bricks, color)
      }
    }

    // Décor de fond : deux pans de mur en ruine, au nord et à l'ouest, là où la caméra ne regarde pas à travers.
    const ruin = (x: number, z: number, along: 'x' | 'z', i: number, length: number) => {
      const fade = Math.sin((Math.PI * (i + 0.7)) / (length + 0.4))
      const rows = Math.max(1, Math.round(1 + fade * 3.2 + rnd() * 1.5))
      const window = rows >= 4 && i % 3 === 1
      for (let r = 0; r < rows; r++) {
        const h = 0.44
        if (window && r === 2) {
          // Fenêtre : deux montants portent le linteau.
          for (const side of [-0.39, 0.39]) {
            put(bricks, x + (along === 'x' ? side : 0), r * h + h / 2 - 0.02, z + (along === 'x' ? 0 : side), along === 'x' ? 0.2 : 0.36, h, along === 'x' ? 0.36 : 0.2, color(palette.wall, 0.07))
          }
          continue
        }
        const shift = r % 2 ? 0.03 : -0.03
        const [sx, sz] = along === 'x' ? [1, 0.42] : [0.42, 1]
        put(bricks, x + (along === 'x' ? 0 : shift), r * h + h / 2 - 0.02, z + (along === 'x' ? shift : 0), sx * 0.985, h * 0.97, sz * 0.985, color(r === rows - 1 ? palette.cap : palette.wall, 0.07))
      }
      const depth = 1.4 + rnd() * 1.6
      put(rocks, x, -0.03 - depth / 2, z, along === 'x' ? 1 : 0.42, depth, along === 'x' ? 0.42 : 1, color(palette.wall, 0.06).multiplyScalar(0.86))
      const top = rows * 0.44
      if (rnd() < 0.4) bush(x, top - 0.05, z, 0.15 + rnd() * 0.13)
      else if (rows > 2) heights.push(new Vector3(x, top - 0.02, z))
      // Végétation retombante.
      if (rnd() < 0.45 && rows > 2) {
        const n = 3 + Math.floor(rnd() * 5)
        for (let k = 0; k < n; k++) {
          const s = 0.13 + rnd() * 0.07
          const [ox, oz] = along === 'x' ? [(rnd() - 0.5) * 0.25, 0.22] : [0.22, (rnd() - 0.5) * 0.25]
          put(leaves, x + ox, top - 0.05 - k * 0.15, z + oz, s, s, s, color(k % 2 ? palette.leaf : palette.leafAlt, 0.08), rnd() * 6)
        }
      }
      if (window && along === 'x') this.torch(x + 1, 1.0, z + 0.26)
      return rows
    }
    const north: number[] = []
    const west: number[] = []
    for (let x = 0; x < width; x++) if (solid(x, 0)) north[x] = ruin(x + this.offset.x, this.offset.z - 0.72, 'x', x, width)
    for (let y = 0; y < height; y++) if (solid(0, y)) west[y] = ruin(this.offset.x - 0.72, y + this.offset.z, 'z', y, height)
    // Muret bas devant, pour que « hors de la salle » se lise comme un mur sans rien cacher.
    const curb = (x: number, z: number, sx: number, sz: number) =>
      put(bricks, x, 0.0, z, sx, 0.2 + rnd() * 0.08, sz, color(palette.cap, 0.05))
    for (let x = 0; x < width; x++) if (solid(x, height - 1)) curb(x + this.offset.x, this.offset.z + height - 0.41, 0.96, 0.18)
    for (let y = 0; y < height; y++) if (solid(width - 1, y)) curb(this.offset.x + width - 0.41, y + this.offset.z, 0.18, 0.96)
    // Éclats en suspension sous la salle.
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2
      const s = 0.12 + rnd() * 0.32
      put(rocks, Math.cos(a) * width * (0.45 + rnd() * 0.2), -0.7 - rnd() * 2.2, Math.sin(a) * height * (0.5 + rnd() * 0.25), s, s * 1.3, s, color(palette.wall, 0.1), rnd() * 3)
    }

    // Pierres d'angle : sans elles, le ciel passe entre les deux murs.
    if (solid(0, 0)) {
      const rows = Math.max(north[0], west[0])
      for (let r = 0; r < rows; r++) {
        put(bricks, this.offset.x - 0.72, r * 0.44 + 0.2, this.offset.z - 0.72, 0.45, 0.43, 0.45, color(r === rows - 1 ? palette.cap : palette.wall, 0.07))
      }
      put(rocks, this.offset.x - 0.72, -0.93, this.offset.z - 0.72, 0.42, 1.8, 0.42, color(palette.wall, 0.06).multiplyScalar(0.86))
    }

    const grained = (grain: number, extra = {}) => stone({ color: '#fff', ...extra }, this.abyss, grain)
    this.instances(TILE, grained(1), floors)
    this.instances(BLOCK, grained(1.2), blocks)
    this.instances(CAP, grained(0.8), caps)
    this.instances(BRICK, grained(1.2), bricks)
    this.instances(ROCK, grained(1.4), rocks)
    this.instances(SHAFT, grained(1), shafts)
    const glowing = this.room.floor === 3 ? { emissive: palette.leaf, emissiveIntensity: 0.35 } : {}
    this.instances(LEAF, grained(1.6, { flatShading: true, ...glowing }), leaves)
    this.instances(BLADE, grained(0.6, glowing), blades)

    this.buildStelae()
    this.choosePerch(perches.length > 0 ? perches : heights)
  }

  private instances(geometry: BufferGeometry, material: MeshStandardMaterial, items: Item[]) {
    if (items.length === 0) return material.dispose()
    const mesh = new InstancedMesh(geometry, material, items.length)
    const matrix = new Matrix4()
    const quaternion = new Quaternion()
    const up = new Vector3(0, 1, 0)
    items.forEach((item, i) => {
      mesh.setMatrixAt(i, matrix.compose(item.position, quaternion.setFromAxisAngle(up, item.yaw), item.scale))
      mesh.setColorAt(i, item.color)
    })
    mesh.castShadow = mesh.receiveShadow = true
    this.root.add(mesh)
  }

  private glowMaterial(color: string, opacity: number): MeshBasicMaterial {
    const material = new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })
    return material
  }

  private torch(x: number, y: number, z: number) {
    const iron = new Mesh(new CylinderGeometry(0.035, 0.02, 0.2, 6), new MeshStandardMaterial({ color: '#3b2f3a', roughness: 0.6 }))
    iron.position.set(x, y, z)
    iron.rotation.x = 0.35
    iron.castShadow = true
    const material = new SpriteMaterial({ map: glowTexture(), color: this.palette.lantern, blending: AdditiveBlending, transparent: true, depthWrite: false })
    const sprite = new Sprite(material)
    sprite.position.set(x, y + 0.17, z + 0.06)
    const ember = new Mesh(new OctahedronGeometry(0.05, 1), new MeshStandardMaterial({ color: '#fff', emissive: this.palette.lantern, emissiveIntensity: 5 }))
    ember.position.set(x, y + 0.14, z + 0.05)
    ember.scale.y = 1.5
    this.root.add(iron, sprite, ember)
    this.flames.push({ sprite, phase: x * 3 + z })
  }

  private crystal(cell: number, p: Vector3, phase: number) {
    const { crystal } = this.palette
    const group = new Group()
    const material = new MeshPhysicalMaterial({
      color: crystal, emissive: crystal, emissiveIntensity: 0.65, roughness: 0.12, clearcoat: 1, flatShading: true, iridescence: 0.6,
    })
    const gem = new Mesh(GEM, material)
    gem.scale.y = 1.55
    gem.castShadow = true
    const haloMaterial = new SpriteMaterial({ map: glowTexture(), color: crystal, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.4 })
    const halo = new Sprite(haloMaterial)
    halo.scale.setScalar(1.1)
    group.add(gem, halo)
    group.position.copy(p)
    this.root.add(group)
    this.crystals.set(cell, { group, phase })
  }

  private exit(p: Vector3) {
    const { lantern } = this.palette
    const group = new Group()
    group.position.copy(p)
    const flat = (geometry: BufferGeometry, material: Material, y: number) => {
      const mesh = new Mesh(geometry, material)
      mesh.rotation.x = -Math.PI / 2
      mesh.position.y = y
      group.add(mesh)
      return mesh
    }
    const inlay = new MeshStandardMaterial({ color: '#3a2233', roughness: 0.5 })
    flat(new CircleGeometry(0.43, 48), inlay, 0.004)
    const line = this.glowMaterial(lantern, 1)
    flat(new RingGeometry(0.35, 0.385, 48), line, 0.01)
    flat(new RingGeometry(0.2, 0.218, 6), line, 0.01)
    flat(new RingGeometry(0.2, 0.218, 6), line, 0.01).rotation.z = Math.PI / 6
    flat(DISC, this.glowMaterial(lantern, 0.12), 0.008)
    // Faisceau : un cylindre ouvert dont l'opacité décroît avec la hauteur.
    const beam = this.glowMaterial(lantern, 0.3)
    beam.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRise;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRise = position.y + 0.5;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRise;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= pow(1.0 - vRise, 2.0);')
    }
    const column = new Mesh(new CylinderGeometry(0.37, 0.37, 1, 40, 1, true), beam)
    column.scale.y = 1.5
    column.position.y = 0.76
    group.add(column)
    this.exitGlow = [line, beam]
    this.root.add(group)
  }

  private toll(p: Vector3, value: number) {
    // Plus le péage est cher, plus la dalle est rouge et haute en contraste.
    const heat = (value - 1) / 8
    const tint = new Color('#5b4bb8').lerp(new Color('#e0457b'), heat)
    const plate = new Mesh(new RoundedBoxGeometry(0.78, 0.05, 0.78, 3, 0.02), new MeshStandardMaterial({ color: tint, roughness: 0.6 }))
    plate.position.set(p.x, 0.005, p.z)
    plate.receiveShadow = true
    const material = new MeshBasicMaterial({ map: labelTexture(String(value)), transparent: true, color: '#fff4e2' })
    const decal = new Mesh(DECAL, material)
    decal.rotation.set(-Math.PI / 2, 0, 0)
    decal.position.set(p.x, 0.034, p.z)
    this.root.add(plate, decal)
  }

  private gate(p: Vector3, bricks: Item[], color: (hex: string) => Color) {
    const { palette } = this
    // Le couloir traverse la porte selon X.
    for (const z of [-0.44, 0.44]) {
      bricks.push({ position: new Vector3(p.x, 0.62, p.z + z), scale: new Vector3(0.36, 1.24, 0.2), yaw: 0, color: color(palette.cap) })
    }
    bricks.push({ position: new Vector3(p.x, 1.32, p.z), scale: new Vector3(0.42, 0.22, 1.16), yaw: 0, color: color(palette.cap) })
    const slab = new Group()
    const body = new Mesh(new RoundedBoxGeometry(0.16, 1.14, 0.72, 3, 0.03), new MeshStandardMaterial({ color: palette.wall, roughness: 0.7 }))
    body.castShadow = body.receiveShadow = true
    const glow = new MeshBasicMaterial({ map: labelTexture(String(this.layout.variant.door)), transparent: true, color: palette.lantern, side: DoubleSide })
    for (const side of [1, -1]) {
      const label = new Mesh(new PlaneGeometry(0.62, 0.62), glow)
      label.position.set(side * 0.085, 0.12, 0)
      label.rotation.y = side * (Math.PI / 2)
      slab.add(label)
    }
    slab.add(body)
    slab.position.set(p.x, 0.6, p.z)
    this.root.add(slab)
    // Le même nombre sur le linteau, lisible depuis la caméra.
    const sign = new Mesh(new PlaneGeometry(0.5, 0.5), glow)
    sign.position.set(p.x, 1.44, p.z)
    sign.rotation.x = -Math.PI / 2
    this.root.add(sign)
    this.door = { slab, glow, x: p.x }
  }

  private buildStelae() {
    const { palette } = this
    for (const { id, value } of this.rest.stelae) {
      const group = new Group()
      const heat = clamp01((value + 9) / 18)
      const body = stone({ color: new Color(palette.wall).lerp(new Color(palette.cap), 0.25 + heat * 0.75), emissive: palette.lantern, emissiveIntensity: 0 }, this.abyss)
      const shaft = new Mesh(new RoundedBoxGeometry(0.8, 9, 0.62, 3, 0.05), body)
      shaft.position.y = -4.5
      const cap = new Mesh(new RoundedBoxGeometry(0.88, 0.13, 0.7, 3, 0.04), body)
      cap.position.y = 0.02
      const label = new MeshBasicMaterial({ map: labelTexture(showValue(value)), transparent: true, color: '#3a1710' })
      const face = new Mesh(new PlaneGeometry(0.8, 0.8), label)
      face.position.set(0, -0.46, 0.316)
      const veil = new Mesh(new RoundedBoxGeometry(0.94, 0.82, 0.76, 4, 0.09), new MeshStandardMaterial({ color: palette.crystal, roughness: 0.95 }))
      veil.position.y = -0.28
      for (const mesh of [shaft, cap, veil]) mesh.castShadow = mesh.receiveShadow = true
      group.add(shaft, cap, face, veil)
      this.root.add(group)
      this.stelae.push({ id, group, body, label, veil })
    }
  }

  private stelaX(rank: number) {
    return rank - (this.rest.stelae.length - 1) / 2
  }

  /** Le bug préfère un perchoir bien visible : au fond, plutôt central. */
  private choosePerch(candidates: Vector3[]) {
    const score = (p: Vector3) => Math.abs(p.x) * 0.5 + Math.abs(p.z + 1) * 0.6
    const best = candidates.sort((a, b) => score(a) - score(b))[0]
    this.perch = best ?? this.cellPosition(this.layout.width - 1, 0, 0.02)
    this.perchYaw = -0.9
  }

  // ── Animation ───────────────────────────────────────────────────────────

  private golemPosition(state: WorldState): Vector3 {
    if (state.focus !== null) return new Vector3(this.stelaX(state.focus), 0, this.cellPosition(0, 1).z)
    return this.cellPosition(state.x, state.y)
  }

  update(pose: Pose, now: number) {
    const { from, to, event, t, mood, capture } = pose
    this.golem.pose(this.golemPosition(from), this.golemPosition(to), from.dir, to.dir, event, t, now, mood)

    for (const [cell, { group, phase }] of this.crystals) {
      const before = from.crystals[cell]
      const after = to.crystals[cell]
      const taken = before && !after ? clamp01(t * 1.5 - 0.3) : after ? 0 : 1
      group.visible = taken < 1
      group.position.y = 0.42 + Math.sin(now * 1.7 + phase) * 0.05 + easeOut(taken) * 0.9
      group.rotation.y = now * 0.8 + phase + taken * 9
      group.scale.setScalar(1 - taken * taken)
    }

    if (this.door) {
      const opening = to.doorOpen ? (from.doorOpen ? 1 : smooth(clamp01(t * 1.4 - 0.4))) : 0
      const refused = event?.type === 'door' && !event.accepted ? bell(t) : 0
      this.door.slab.position.y = 0.6 - opening * 1.19
      this.door.slab.position.x = this.door.x + Math.sin(t * 40) * refused * 0.03
      this.door.glow.color.set(refused > 0 ? '#ff4d4d' : this.palette.lantern)
    }

    const arrived = mood === 'joy' ? 1 : 0
    const breath = 0.5 + Math.sin(now * 1.5) * 0.12
    this.exitGlow.forEach((material, i) => (material.opacity = i === 0 ? 0.75 + breath * 0.25 : breath * (0.42 + arrived * 0.5)))
    for (const { sprite, phase } of this.flames) {
      const f = 1 + Math.sin(now * 12 + phase) * 0.08 + Math.sin(now * 19 + phase * 2) * 0.06
      sprite.scale.set(0.62 * f, 0.8 * f, 1)
      sprite.material.opacity = 0.75
    }

    this.updateMarks(from, to, t)
    this.updateStelae(pose, now)

    // Le bug fait sa ronde sur son perchoir, puis s'envole quand on le capture.
    const wander = Math.sin(now * 0.45)
    const flight = smooth(clamp01(capture))
    this.beetle.root.position.set(
      this.perch.x + wander * 0.14 * (1 - flight) + Math.sin(capture * 7) * flight * 0.8,
      this.perch.y + flight * 3.4,
      this.perch.z + Math.cos(now * 0.3) * 0.07 + Math.sin(capture * 4) * flight * 1.2,
    )
    this.beetle.root.rotation.y = this.perchYaw + Math.sin(now * 0.33) * 0.7 + capture * 5
    this.beetle.root.visible = capture < 1
    this.beetle.root.scale.setScalar((this.room.id === 'queen' ? 1.7 : 1.05) * (1 - Math.max(0, capture - 0.75) * 4))
    this.beetle.animate(now, Math.abs(Math.cos(now * 0.45)), clamp01(capture * 4))
  }

  private updateMarks(from: WorldState, to: WorldState, t: number) {
    const { width, cells } = this.layout
    while (this.marks.length < to.marks.length) {
      const mesh = new Mesh(new RoundedBoxGeometry(0.62, 0.62, 0.02, 2, 0.008), new MeshBasicMaterial({ transparent: true, depthWrite: false }))
      mesh.rotation.x = -Math.PI / 2
      this.root.add(mesh)
      this.marks.push(mesh)
    }
    this.marks.forEach((mesh, i) => {
      const cell = to.marks[i]
      mesh.visible = cell !== undefined
      if (cell === undefined) return
      mesh.position.copy(this.cellPosition(cell % width, Math.floor(cell / width), 0.02))
      mesh.scale.setScalar(i >= from.marks.length ? Math.max(0.01, easeOutBack(t)) : 1)
      const material = mesh.material as MeshBasicMaterial
      // L'ordre d'exploration se lit dans la couleur, du menthe au rose.
      material.color.set(this.palette.leafAlt).lerp(scratch.set(this.palette.crystal), i / Math.max(1, cells.length * 0.7))
      material.opacity = 0.72
    })
  }

  private updateStelae({ from, to, event, t, mood }: Pose, now: number) {
    if (this.stelae.length === 0) return
    const front = this.cellPosition(0, 2).z - 0.12
    for (const view of this.stelae) {
      const a = from.stelae.findIndex((s) => s.id === view.id)
      const b = to.stelae.findIndex((s) => s.id === view.id)
      const p = smooth(t)
      const value = to.stelae[b].value
      const shown = lerp(from.revealed[a] ? 1 : 0, to.revealed[b] ? 1 : 0, easeOut(t))
      const chosen = to.chosen === b ? (from.chosen === b ? 1 : easeOutBack(t)) : 0
      const wave = mood === 'joy' ? Math.max(0, Math.sin(now * 4 - b * 0.55)) * 0.16 : 0
      view.group.position.set(
        lerp(this.stelaX(a), this.stelaX(b), p),
        STELA_BASE + value * STELA_UNIT * shown + chosen * 0.3 + wave,
        // Lors d'un échange, l'une passe devant l'autre.
        front + (a === b ? 0 : Math.sign(b - a) * bell(t) * 0.72 + bell(t) * 0.72),
      )
      const looked = event?.type === 'read' && event.index === b ? 1 - t * 0.35 : 0
      const swapped = a !== b ? 0.8 * bell(t) : 0
      const focused = to.focus === b ? 0.22 : 0
      view.body.emissiveIntensity = Math.max(looked * 0.5, swapped * 0.5, focused, chosen * 0.6)
      view.label.opacity = shown
      view.veil.visible = shown < 0.99
      view.veil.scale.setScalar(1 - shown * 0.999)
      view.veil.position.y = -0.28 + shown * 0.6
    }
  }
}
const scratch = new Color()
