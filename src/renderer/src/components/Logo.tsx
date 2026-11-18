/**
 * Basefit mark — Bit's face: two eyes and a smile on the terracotta tile.
 * The same character as the in-app mascot, reduced to three marks so it reads from 16px.
 */
export const LOGO = {
  eyes: [
    { cx: 11.6, cy: 14 },
    { cx: 20.4, cy: 14 }
  ],
  eyeR: 2.1,
  smile: 'M10.6 19.4q5.4 5 10.8 0',
  smileWidth: 2.6,
  top: '#d97757',
  bottom: '#c8603e'
}

/** The tile + face markup on the 32-unit grid; shared by the app, icons and art. */
export const logoInner = (id: string) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${LOGO.top}"/><stop offset="1" stop-color="${LOGO.bottom}"/></linearGradient></defs>` +
  `<rect width="32" height="32" rx="8.5" fill="url(#${id})"/>` +
  LOGO.eyes.map((e) => `<circle cx="${e.cx}" cy="${e.cy}" r="${LOGO.eyeR}" fill="#fff"/>`).join('') +
  `<path d="${LOGO.smile}" fill="none" stroke="#fff" stroke-width="${LOGO.smileWidth}" stroke-linecap="round" stroke-linejoin="round"/>`

const inner = logoInner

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
