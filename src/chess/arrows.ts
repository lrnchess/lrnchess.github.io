/**
 * Every arrow (drawn, hint, coach, engine) shares one geometry: a 14-unit shaft, a 40×42 head whose tip stops just short
 * of the target centre, and knight moves that run the long leg first and turn through a rounded corner. Opacity is
 * applied to the whole group, so the shaft and head never double up into darker patches where they overlap.
 */
export function arrowPath(from: [number, number], to: [number, number], knight: boolean) {
  const [x1, y1] = from, [x2, y2] = to
  const corner: [number, number] | null = knight ? (Math.abs(x2 - x1) > Math.abs(y2 - y1) ? [x2, y1] : [x1, y2]) : null
  const [sx, sy] = corner ?? [x1, y1]
  const angle = Math.atan2(y2 - sy, x2 - sx), ux = Math.cos(angle), uy = Math.sin(angle)
  const tip: [number, number] = [x2 - ux * 8, y2 - uy * 8]
  const base: [number, number] = [tip[0] - ux * 40, tip[1] - uy * 40]
  const half = 21, nx = -uy, ny = ux
  const head = 'M' + tip.join(' ') + ' L' + (base[0] + nx * half) + ' ' + (base[1] + ny * half) + ' L' + (base[0] - nx * half) + ' ' + (base[1] - ny * half) + ' Z'
  const first = corner ?? to
  const a0 = Math.atan2(first[1] - y1, first[0] - x1)
  const start = [x1 + Math.cos(a0) * 24, y1 + Math.sin(a0) * 24]
  // The shaft ends inside the head (+2) so the two shapes join without a seam.
  const end = [base[0] + ux * 2, base[1] + uy * 2]
  let shaft = 'M' + start.join(' ')
  if (corner) {
    const r = 22, inX = corner[0] - Math.cos(a0) * r, inY = corner[1] - Math.sin(a0) * r
    shaft += ' L' + inX + ' ' + inY + ' Q' + corner.join(' ') + ' ' + (corner[0] + ux * r) + ' ' + (corner[1] + uy * r)
  }
  return { shaft: shaft + ' L' + end.join(' '), head }
}
