export function sunDirection(time: number, azimuth: number): [number, number, number] {
  const elev = Math.cos((time - 0.5) * Math.PI * 2) * 0.9
  const c = Math.cos(elev)
  const s = Math.sin(elev)
  return [c * Math.sin(azimuth), s, c * Math.cos(azimuth)]
}

export function timeLabel(time: number): string {
  if (time < 0.16 || time > 0.84) return 'Night'
  if (time < 0.28) return 'Dawn'
  if (time < 0.42) return 'Morning'
  if (time < 0.58) return 'Midday'
  if (time < 0.72) return 'Afternoon'
  return 'Dusk'
}
