import {
  CylinderGeometry, DoubleSide, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry,
} from 'three'

const SHELL = new SphereGeometry(1, 28, 18, 0, Math.PI, 0, Math.PI)
const BALL = new SphereGeometry(1, 20, 14)
const LEG = new CylinderGeometry(0.012, 0.018, 0.17, 5)
const SHIN = new CylinderGeometry(0.006, 0.012, 0.16, 5)

/** Le bug de la salle, en volume : carapace irisée, élytres qui s'ouvrent. Il regarde vers +X. */
export class Beetle {
  readonly root = new Group()
  private body = new Group()
  private elytra: Group[] = []
  private wings: Mesh[] = []
  private legs: { hip: Group; side: number; phase: number }[] = []

  constructor(color: string, sheen: string) {
    const shell = new MeshPhysicalMaterial({
      color, metalness: 0.55, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12,
      iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520, emissive: sheen, emissiveIntensity: 0.12, side: DoubleSide,
    })
    const dark = new MeshStandardMaterial({ color: '#1d1626', roughness: 0.4, metalness: 0.3 })
    const add = (parent: Group, geometry: Mesh['geometry'], material: Mesh['material'], scale: [number, number, number], position: [number, number, number]) => {
      const mesh = new Mesh(geometry, material)
      mesh.scale.set(...scale)
      mesh.position.set(...position)
      mesh.castShadow = true
      parent.add(mesh)
      return mesh
    }
    add(this.body, BALL, dark, [0.25, 0.08, 0.16], [-0.04, 0.09, 0])
    add(this.body, BALL, shell, [0.11, 0.095, 0.15], [0.17, 0.12, 0])
    add(this.body, BALL, dark, [0.075, 0.06, 0.09], [0.28, 0.1, 0])
    for (const side of [1, -1]) {
      const hinge = new Group()
      hinge.position.set(0.08, 0.1, 0)
      const wing = add(hinge, SHELL, shell, [0.27, 0.15, 0.185], [-0.13, 0, 0])
      wing.rotation.y = side === 1 ? 0 : Math.PI
      this.body.add(hinge)
      this.elytra.push(hinge)
      const veil = add(this.body, BALL, new MeshStandardMaterial({ color: '#fff', transparent: true, opacity: 0.28, depthWrite: false }), [0.26, 0.004, 0.1], [-0.05, 0.16, side * 0.2])
      veil.castShadow = false
      this.wings.push(veil)
      const antenna = add(this.body, SHIN, dark, [0.7, 1, 0.7], [0.36, 0.14, side * 0.07])
      antenna.rotation.set(side * 0.7, 0, -1.1)
      for (let i = 0; i < 3; i++) {
        const hip = new Group()
        hip.position.set(0.17 - i * 0.14, 0.08, side * 0.12)
        const thigh = add(hip, LEG, dark, [1, 1, 1], [0, 0.03, side * 0.07])
        thigh.rotation.x = side * 1.15
        const shin = add(hip, SHIN, dark, [1, 1, 1], [0, 0, side * 0.17])
        shin.rotation.x = side * -0.45
        this.body.add(hip)
        this.legs.push({ hip, side, phase: (i + (side === 1 ? 0 : 1)) % 2 })
      }
    }
    this.root.add(this.body)
  }

  /** walk : intensité de la marche. fly : 0 posé, 1 en vol. */
  animate(now: number, walk: number, fly: number) {
    for (const { hip, side, phase } of this.legs) {
      hip.rotation.y = Math.sin(now * 14 + phase * Math.PI) * 0.35 * walk + (hip.position.x - 0.03) * side * -2.4
      hip.rotation.x = -side * fly * 0.5
    }
    this.elytra.forEach((hinge, i) => {
      const side = i === 0 ? 1 : -1
      hinge.rotation.set(-side * fly * 0.7, side * fly * 0.75, fly * -0.35)
    })
    this.wings.forEach((wing, i) => {
      const side = i === 0 ? 1 : -1
      wing.visible = fly > 0.05
      wing.rotation.x = Math.sin(now * 70) * 0.9 * side
    })
    this.body.position.y = Math.sin(now * 3) * 0.004
  }
}
