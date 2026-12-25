import { createContext, useContext, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import type { Stage } from '../scene/stage'

export const StageContext = createContext<Stage | null>(null)
export const useStage = () => useContext(StageContext)

/** Réserve à la 3D la zone d'un élément ; la caméra s'y centre. */
export function useSceneRegion(): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null)
  const stage = useStage()
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !stage) return
    const update = () => {
      const { x, y, width, height } = element.getBoundingClientRect()
      stage.setRegion({ x, y, width, height })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    // La zone peut aussi se déplacer sans changer de taille, quand le texte du dessus s'allonge.
    if (element.parentElement) for (const sibling of element.parentElement.children) observer.observe(sibling)
    addEventListener('resize', update)
    addEventListener('scroll', update, { capture: true, passive: true })
    return () => {
      observer.disconnect()
      removeEventListener('resize', update)
      removeEventListener('scroll', update, { capture: true })
    }
  }, [stage])
  return ref
}

/** Exécute une fonction après chaque image de la scène. */
export function useSceneFrame(callback: (stage: Stage) => void) {
  const stage = useStage()
  const latest = useRef(callback)
  latest.current = callback
  useEffect(() => {
    if (!stage) return
    stage.onFrame = () => latest.current(stage)
    return () => {
      stage.onFrame = null
    }
  }, [stage])
}

/** Colle un élément HTML à un point de la scène. `anchor` dit quel point de l'élément s'y pose. */
export function pin(element: HTMLElement, { x, y }: { x: number; y: number }, anchor: string) {
  element.style.transform = `translate(${x}px, ${y}px) translate(${anchor})`
  element.style.visibility = 'visible'
}
