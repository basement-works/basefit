/**
 * Basefit mark — "pulse disk": a drive platter with a calm vital-sign line running through it.
 * Storage + health, nothing more. Two strokes on a 32-unit grid, legible from 16px.
 */
export const LOGO = {
  disk: { cx: 16, cy: 16, r: 9, width: 2.2, opacity: 0.5 },
  // Baseline joins the disk edge on both sides; one clean beat in the middle.
  pulse: 'M7 16.4h4.5l1.9-4.2 2.9 8.4 2.1-6.1 1.3 1.9H25',
  pulseWidth: 2.3,
  top: '#d97757',
  bottom: '#c8603e'
}

const inner = (id: string) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${LOGO.top}"/><stop offset="1" stop-color="${LOGO.bottom}"/></linearGradient></defs>` +
  `<rect width="32" height="32" rx="8.5" fill="url(#${id})"/>` +
  `<circle cx="${LOGO.disk.cx}" cy="${LOGO.disk.cy}" r="${LOGO.disk.r}" fill="none" stroke="#fff" stroke-width="${LOGO.disk.width}" stroke-opacity="${LOGO.disk.opacity}"/>` +
  `<path d="${LOGO.pulse}" fill="none" stroke="#fff" stroke-width="${LOGO.pulseWidth}" stroke-linecap="round" stroke-linejoin="round"/>`

/** Standalone SVG markup, with padding suited to an app icon. */
export function logoSvg(size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-1 -1 34 34">${inner('g')}</svg>`
}

export function LogoMark({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0" dangerouslySetInnerHTML={{ __html: inner(`bf-${size}`) }} />
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={24} />
      <span className="font-display text-[17px] leading-none font-bold tracking-[-0.02em]">Basefit</span>
    </span>
  )
}
