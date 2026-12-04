import { useEffect } from 'react'

/**
 * 给液态玻璃控件加一点「按下去是软的」的手感。
 *
 * 移植自 Glisse 的 usePress：按下时整块略微放大，拖动时沿拖动方向拉伸、
 * 垂直方向压薄，松开回弹。只作用于真正的点击目标（带 .liquid-glass--control
 * 的 button / a，以及特效页的 .fx-seg 按钮），输入框、卡片本身不参与。
 *
 * 用事件委托而不是给每个按钮挂 hook：设置页的按钮散落在十来个组件里，
 * 逐个改 props 既吵又容易漏。这里只读几何、只写 transform，不改布局、
 * 不拦点击，也不碰键盘焦点。
 */

const SELECTOR = 'button.liquid-glass--control, a.liquid-glass--control, .fx-seg button'
const PRESS_MS = 90
const RELEASE_MS = 260
const RELEASE_EASE = 'cubic-bezier(0.22, 1.2, 0.4, 1)'
const DRAG_EASE = 'cubic-bezier(0.2, 0.9, 0.3, 1)'
const RUBBER = 0.45

type Active = {
  el: HTMLElement
  rect: DOMRect
  grow: number
  pointerType: string
  token: number
  transform: string
  transition: string
  willChange: string
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function canPress(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false
  if (el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true') return false
  if (el.dataset.noPress !== undefined) return false
  return true
}

function install(): () => void {
  let active: Active | null = null

  const reset = (token: number) => {
    if (!active || active.token !== token) return
    const { el, transform, transition, willChange } = active
    active = null
    el.dataset.pressing = 'false'
    el.style.transition = `transform ${RELEASE_MS}ms ${RELEASE_EASE}`
    el.style.transform = 'translate3d(0, 0, 0) scale(1)'
    unbind()
    window.setTimeout(() => {
      // 若这段时间内又按了一次，别把新状态清掉。
      if (el.dataset.pressing === 'true') return
      el.style.transform = transform
      el.style.transition = transition
      el.style.willChange = willChange
    }, RELEASE_MS + 40)
  }

  const onMove = (event: PointerEvent) => {
    if (!active) return
    const { el, rect, grow, pointerType } = active
    if (pointerType === 'touch') return
    const nx = clamp((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1)
    const ny = clamp((event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1)
    const base = 1 + grow / rect.height
    const stretch = 1 + (grow / rect.height) * RUBBER * Math.abs(Math.abs(nx) - Math.abs(ny))
    const tx = nx * 4 * RUBBER
    const ty = ny * 4 * RUBBER
    el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${(base * stretch).toFixed(4)}, ${(base / stretch).toFixed(4)})`
  }

  const onUp = () => {
    if (active) reset(active.token)
  }

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    const target = event.target instanceof Element ? event.target.closest(SELECTOR) : null
    if (!canPress(target)) return
    // 上一次的收尾定时器还没跑完就开始了新按压：直接接管。
    if (active) reset(active.token)
    const rect = target.getBoundingClientRect()
    if (rect.width < 8 || rect.height < 8) return
    const grow = event.pointerType === 'touch'
      ? Math.min(8, rect.height * 0.2)
      : Math.min(6, rect.height * 0.18)
    const token = ((target as HTMLElement & { __pressToken?: number }).__pressToken = ((target as HTMLElement & { __pressToken?: number }).__pressToken ?? 0) + 1)
    active = {
      el: target,
      rect,
      grow,
      pointerType: event.pointerType,
      token,
      transform: target.style.transform,
      transition: target.style.transition,
      willChange: target.style.willChange,
    }
    active.el.dataset.pressing = 'true'
    active.el.style.willChange = 'transform'
    active.el.style.transition = `transform ${PRESS_MS}ms ${DRAG_EASE}`
    active.el.style.transform = `translate3d(0, 0, 0) scale(${(1 + grow / rect.height).toFixed(4)})`
  }

  const bind = () => {
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    window.addEventListener('pointercancel', onUp, { passive: true })
  }

  const unbind = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
  }

  const onPointerDown = (event: PointerEvent) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const target = event.target instanceof Element ? event.target.closest(SELECTOR) : null
    if (!canPress(target)) return
    bind()
    onDown(event)
  }

  document.addEventListener('pointerdown', onPointerDown, true)

  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true)
    unbind()
    if (active) {
      const { el, transform, transition, willChange } = active
      active = null
      el.style.transform = transform
      el.style.transition = transition
      el.style.willChange = willChange
      delete el.dataset.pressing
    }
  }
}

export function usePressFeedback() {
  useEffect(() => install(), [])
}
