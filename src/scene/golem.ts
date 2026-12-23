import {
  Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, OctahedronGeometry, Sprite, SpriteMaterial, AdditiveBlending, SphereGeometry, TorusGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { WorldEvent } from '../game/world'
import { bell, easeOut, glowTexture, lerp, smooth } from './util'

export type Mood = 'calm' | 'joy' | 'broken'

const BODY = new RoundedBoxGeometry(0.5, 0.44, 0.44, 4, 0.09)
const HEAD = new RoundedBoxGeometry(0.42, 0.3, 0.36, 4, 0.08)
const FOOT = new RoundedBoxGeometry(0.15, 0.13, 0.2, 3, 0.05)
const HAND = new RoundedBoxGeometry(0.12, 0.17, 0.15, 3, 0.05)
const EYE = new RoundedBoxGeometry(0.02, 0.1, 0.065, 3, 0.01)

/**
 * Pavé : deux pavés de grès, une lanterne au bout d'une perche.
 * Il regarde vers +X ; la perche montre sa direction, même de dos.
 */
export class Golem {
  readonly root = new Group()
  /** Position monde de la flamme, pour la lumière ponctuelle partagée. */
  readonly flame = new Vector3()
  private turn = new Group()
  private body = new Group()
  private head = new Group()
  private feet: Mesh[] = []
  private hands: Mesh[] = []
  private lantern = new Group()
  private eyes: MeshStandardMaterial
  private halo: SpriteMaterial
  private core: MeshStandardMaterial
  private glowColor: Color
  private sick = new Color('#ff5a4d')

  constructor(lanternColor: string) {
    this.glowColor = new Color(lanternColor)
    const stone = new MeshStandardMaterial({ color: '#fffaf0', roughness: 0.75 })
    const dark = new MeshStandardMaterial({ color: '#33506b', roughness: 0.8 })
    const iron = new MeshStandardMaterial({ color: '#3b2f3a', roughness: 0.5, metalness: 0.5 })
    const moss = new MeshStandardMaterial({ color: '#6fa04a', roughness: 1 })
    this.eyes = new MeshStandardMaterial({ color: '#2a1a16', emissive: this.glowColor, emissiveIntensity: 3 })
    this.core = new MeshStandardMaterial({ color: '#fff2d0', emissive: this.glowColor, emissiveIntensity: 5 })

    const mesh = (geometry: Mesh['geometry'], material: MeshStandardMaterial, parent: Group, x = 0, y = 0, z = 0) => {
      const m = new Mesh(geometry, material)
      m.position.set(x, y, z)
      m.castShadow = m.receiveShadow = true
      parent.add(m)
      return m
    }

    mesh(BODY, stone, this.body, 0, 0.34, 0)
    mesh(new RoundedBoxGeometry(0.515, 0.07, 0.455, 3, 0.03), dark, this.body, 0, 0.25, 0)
    mesh(HEAD, stone, this.head, 0.02, 0.15, 0)
    mesh(new RoundedBoxGeometry(0.02, 0.16, 0.27, 3, 0.01), dark, this.head, 0.225, 0.14, 0)
    mesh(EYE, this.eyes, this.head, 0.24, 0.145, 0.07)
    mesh(EYE, this.eyes, this.head, 0.24, 0.145, -0.07)
    for (const [x, z, r] of [[-0.1, 0.05, 0.09], [-0.02, -0.07, 0.07], [-0.13, -0.05, 0.06]]) {
      const tuft = mesh(new SphereGeometry(r, 10, 8), moss, this.head, x, 0.3, z)
      tuft.scale.y = 0.55
    }
    this.head.position.y = 0.55
    this.body.add(this.head)
    for (const z of [0.12, -0.12]) this.feet.push(mesh(FOOT, dark, this.turn, 0.02, 0.065, z))
    for (const z of [0.31, -0.31]) this.hands.push(mesh(HAND, stone, this.body, 0.03, 0.34, z))

    const pole = mesh(new CylinderGeometry(0.014, 0.018, 0.46, 6), iron, this.head, 0.17, 0.36, 0)
    pole.rotation.z = -0.95
    this.lantern.position.set(0.36, 0.48, 0)
    this.head.add(this.lantern)
    mesh(new OctahedronGeometry(0.055, 1), this.core, this.lantern, 0, -0.13, 0).castShadow = false
    mesh(new CylinderGeometry(0.03, 0.075, 0.05, 6), iron, this.lantern, 0, -0.045, 0)
    mesh(new CylinderGeometry(0.06, 0.06, 0.02, 6), iron, this.lantern, 0, -0.21, 0)
    const ring = mesh(new TorusGeometry(0.02, 0.006, 6, 12), iron, this.lantern, 0, -0.008, 0)
    ring.castShadow = false
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4
      mesh(new CylinderGeometry(0.005, 0.005, 0.15, 4), iron, this.lantern, Math.cos(a) * 0.062, -0.13, Math.sin(a) * 0.062)
    }
    this.halo = new SpriteMaterial({ map: glowTexture(), color: this.glowColor, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 })
    const halo = new Sprite(this.halo)
    halo.scale.setScalar(0.95)
    halo.position.y = -0.13
    this.lantern.add(halo)

    this.turn.add(this.body)
    this.turn.scale.setScalar(1.22)
    this.root.add(this.turn)
  }

  /** Pose entièrement déterminée par (événement, avancement) : on peut rejouer à l'envers. */
  pose(from: Vector3, to: Vector3, fromDir: number, toDir: number, event: WorldEvent | null, t: number, now: number, mood: Mood) {
    const type = event?.type
    const travel = from.distanceTo(to)
    const moving = travel > 0.01 && type !== 'fall'
    const p = moving ? smooth(t) : type === 'fall' ? easeOut(Math.min(1, t * 2.2)) : 1
    const x = lerp(from.x, to.x, p)
    const z = lerp(from.z, to.z, p)
    let y = lerp(from.y, to.y, p)
    let lean = 0
    let squash = 0
    let roll = 0
    let nod = 0
    let forward = 0
    let step = 0

    if (moving) {
      const hops = Math.max(1, Math.min(3, Math.round(travel)))
      y += Math.abs(Math.sin(Math.PI * t * hops)) * 0.13
      lean = -0.16 * bell(t)
      step = Math.sin(Math.PI * 2 * t * hops)
      squash = 0.08 * bell(t * 2 - 1.1)
    }
    if (type === 'bump') {
      forward = 0.2 * Math.max(0, Math.sin(Math.PI * Math.min(1, t * 1.6)))
      lean = 0.22 * bell(t * 1.4 - 0.35)
      squash = 0.14 * bell(t * 2.4 - 0.6)
    }
    if (type === 'pick' || type === 'miss' || type === 'door' || type === 'choose') {
      nod = -0.5 * bell(t)
      y += type === 'pick' || type === 'choose' ? Math.max(0, bell(t * 2 - 1)) * 0.22 : 0
    }
    if (type === 'fall') {
      const drop = Math.max(0, t - 0.35) / 0.65
      y -= drop * drop * 5
      roll = drop * 2.6
    }
    if (type === 'turn') y += bell(t) * 0.06

    const idle = Math.sin(now * 1.9)
    if (mood === 'joy') {
      const hop = Math.abs(Math.sin(now * 5.2))
      y += hop * 0.24
      squash += (1 - hop) * 0.08
      roll += Math.sin(now * 5.2) * 0.07
    }
    if (mood === 'broken' && type !== 'fall') nod = 0.3 + Math.sin(now * 1.4) * 0.03

    this.root.position.set(x, y, z)
    this.turn.rotation.set(0, -lerp(fromDir, toDir, smooth(t)) * (Math.PI / 2), 0)
    this.body.position.x = forward
    this.body.rotation.set(roll, 0, lean)
    this.body.scale.set(1 + squash * 0.7, 1 - squash + idle * 0.008, 1 + squash * 0.7)
    this.head.rotation.set(0, mood === 'broken' ? Math.sin(now * 2.4) * 0.22 : Math.sin(now * 0.7) * 0.05, -nod * -1)
    this.head.position.y = 0.55 + idle * 0.007
    this.feet[0].position.set(0.02 + forward + step * 0.09, 0.065 + Math.max(0, step) * 0.05, 0.12)
    this.feet[1].position.set(0.02 + forward - step * 0.09, 0.065 + Math.max(0, -step) * 0.05, -0.12)
    const cheer = mood === 'joy' ? 0.24 : type === 'choose' || type === 'swap' ? 0.2 * bell(t) : 0
    this.hands[0].position.set(0.03 - step * 0.1, 0.34 + cheer + idle * 0.012, 0.31)
    this.hands[1].position.set(0.03 + step * 0.1, 0.34 + cheer - idle * 0.012, -0.31)
    this.lantern.rotation.z = -lean * 1.8 + Math.sin(now * 2.6) * 0.07 + nod * 0.5

    const blink = (now * 0.31) % 1 > 0.965 ? 0.1 : 1
    for (const child of this.head.children) if (child instanceof Mesh && child.material === this.eyes) child.scale.y = mood === 'broken' ? 0.35 : blink
    this.eyes.emissive.copy(mood === 'broken' ? this.sick : this.glowColor)
    const flicker = 1 + Math.sin(now * 11) * 0.04 + Math.sin(now * 23.7) * 0.03
    this.core.emissiveIntensity = (mood === 'broken' ? 1.6 : 5) * flicker
    this.halo.opacity = (mood === 'broken' ? 0.2 : 0.5) * flicker
    this.lantern.getWorldPosition(this.flame)
  }
}
