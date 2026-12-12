import { useCallback, useRef, useState } from "react"

/**
 * State with undo / redo. `set(next)` records a history entry,
 * `set(next, false)` updates without recording (e.g. while dragging) –
 * call `checkpoint()` once before a series of unrecorded updates.
 */
export function useHistory<T>(initial: T | (() => T), limit = 100) {
  const [state, setState] = useState(initial)
  const past = useRef<T[]>([])
  const future = useRef<T[]>([])
  const current = useRef(state)
  current.current = state
  const [, force] = useState(0)

  const checkpoint = useCallback(() => {
    past.current.push(current.current)
    if (past.current.length > limit) past.current.shift()
    future.current = []
    force((n) => n + 1)
  }, [limit])

  const set = useCallback(
    (next: T | ((prev: T) => T), record = true) => {
      const value = typeof next === "function" ? (next as (p: T) => T)(current.current) : next
      if (record) checkpoint()
      current.current = value
      setState(value)
    },
    [checkpoint]
  )

  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (prev === undefined) return
    future.current.push(current.current)
    current.current = prev
    setState(prev)
  }, [])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (next === undefined) return
    past.current.push(current.current)
    current.current = next
    setState(next)
  }, [])

  return {
    state,
    set,
    checkpoint,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  }
}
