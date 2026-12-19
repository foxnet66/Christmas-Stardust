import type { Group, PerspectiveCamera } from 'three'
import type { Stage } from './sequence'
export type DecorationSpec =
  | { kind: 'photo'; image: HTMLImageElement; id: string }
  | { kind: 'greeting'; text: string; locale: string }
export interface StardustExtension {
  mount?(root: Group, camera: PerspectiveCamera): void
  content?(item: DecorationSpec): void
  update?(stage: Stage, time: number, progress: number): void
  gesture?(name: string, strength: number): void
  dispose?(): void
}
export const extensions = new Set<StardustExtension>()
