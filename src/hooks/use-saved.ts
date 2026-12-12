import { useCallback, useEffect, useState } from "react"
import { type MeshState, encodeState } from "@/lib/mesh"
import { render } from "@/lib/renderer"

export type SavedGradient = { id: string; code: string; thumb: string; createdAt: number }

const KEY = "mesh-gradient-generator:saved"

function load(): SavedGradient[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]")
  } catch {
    return []
  }
}

let thumbCanvas: HTMLCanvasElement | null = null

function thumbnail(state: MeshState) {
  thumbCanvas ??= document.createElement("canvas")
  thumbCanvas.width = 240
  thumbCanvas.height = 150
  render(thumbCanvas, { ...state, grain: state.grain * 0.5 })
  return thumbCanvas.toDataURL("image/jpeg", 0.8)
}

/** Stores gradients in localStorage – no account required. */
export function useSaved() {
  const [items, setItems] = useState<SavedGradient[]>(load)

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(items))
  }, [items])

  const save = useCallback((state: MeshState) => {
    const item = { id: crypto.randomUUID(), code: encodeState(state), thumb: thumbnail(state), createdAt: Date.now() }
    setItems((prev) => [item, ...prev].slice(0, 60))
  }, [])

  const remove = useCallback((id: string) => setItems((prev) => prev.filter((i) => i.id !== id)), [])

  return { items, save, remove }
}
