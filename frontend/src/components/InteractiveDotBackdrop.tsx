import { useEffect, useRef } from 'react'

interface Dot {
  x: number
  y: number
  baseOpacity: number
  size: number
  edgeWeight: number
}

export function InteractiveDotBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isSmallOrLowPower =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 ||
        (navigator.hardwareConcurrency !== undefined && navigator.hardwareConcurrency <= 2))

    if (prefersReducedMotion || isSmallOrLowPower) {
      return
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let dots: Dot[] = []
    let mouseX = -9999
    let mouseY = -9999
    let rafId = 0

    const buildDots = () => {
      const gap = 36
      const nextDots: Dot[] = []
      for (let x = gap / 2; x < width; x += gap) {
        for (let y = gap / 2; y < height; y += gap) {
          // Emphasize outer corners and quiet margins; keep center very restrained
          const nx = Math.abs(x / width - 0.5) * 2
          const ny = Math.abs(y / height - 0.5) * 2
          const cornerDist = Math.min(1, Math.sqrt(nx * nx + ny * ny) / 1.35)
          if (cornerDist < 0.38) continue
          nextDots.push({
            x,
            y,
            baseOpacity: 0.03 + cornerDist * 0.04,
            size: 1.25,
            edgeWeight: cornerDist,
          })
        }
      }
      dots = nextDots
    }

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      buildDots()
    }

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX
      mouseY = e.clientY
    }

    const onMouseLeave = () => {
      mouseX = -9999
      mouseY = -9999
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height)
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
      const rgb = isDark ? '120, 152, 245' : '49, 87, 213'
      const radius = 160

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i]
        const dx = mouseX - d.x
        const dy = mouseY - d.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        let alpha = d.baseOpacity
        let offsetX = 0
        let offsetY = 0
        let dotSize = d.size

        if (dist < radius) {
          const proximity = 1 - dist / radius
          alpha = Math.min(0.24, d.baseOpacity + proximity * 0.17 * d.edgeWeight)
          dotSize = d.size + proximity * 0.85
          offsetX = -(dx / (dist || 1)) * proximity * 3.5
          offsetY = -(dy / (dist || 1)) * proximity * 3.5
        }

        ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`
        ctx.beginPath()
        ctx.arc(d.x + offsetX, d.y + offsetY, dotSize, 0, Math.PI * 2)
        ctx.fill()
      }

      rafId = window.requestAnimationFrame(render)
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('mouseleave', onMouseLeave)
    rafId = window.requestAnimationFrame(render)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  )
}
