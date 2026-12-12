/**
 * Basefit mark: three stacked layers of a drive on a graphite tile. The top layer is
 * shorter and lit with the ember gradient — the room Basefit gives back.
 * Same geometry as the website and the generated icons (scripts/brand-assets.py), on a
 * 32-unit grid so it stays crisp from 16px.
 */
export const EMBER = ['#ff8a3d', '#ff4f6d', '#b14dff'] as const

export const LOGO = {
  tile: '#141417',
  radius: 8,
  /** [x, y, width] of each bar; all 4 high with fully rounded ends. */
  bars: [
    [8, 8.5, 9.5],
    [8, 14, 16],
    [8, 19.5, 16]
  ] as const
}

/** The tile + bars markup on the 32-unit grid. */
export const logoInner = (id: string) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${EMBER[0]}"/><stop offset="0.55" stop-color="${EMBER[1]}"/><stop offset="1" stop-color="${EMBER[2]}"/></linearGradient></defs>` +
  `<rect width="32" height="32" rx="${LOGO.radius}" fill="${LOGO.tile}"/>` +
  `<rect x="0.5" y="0.5" width="31" height="31" rx="${LOGO.radius - 0.5}" fill="none" stroke="#fff" stroke-opacity="0.16"/>` +
  LOGO.bars.map(([x, y, w], i) => `<rect x="${x}" y="${y}" width="${w}" height="4" rx="2" fill="${i ? '#fff' : `url(#${id})`}"/>`).join('')

/** Standalone SVG markup, with padding suited to an app icon. */
export function logoSvg(size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-1 -1 34 34">${logoInner('g')}</svg>`
}

export function LogoMark({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0" dangerouslySetInnerHTML={{ __html: logoInner(`bf-${size}`) }} />
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={22} />
      <span className="text-[16px] leading-none font-semibold tracking-[-0.03em]">Basefit</span>
    </span>
  )
}
