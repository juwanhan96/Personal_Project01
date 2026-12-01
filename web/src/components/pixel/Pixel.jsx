import { PALETTE } from '../../lib/pixels'

// 픽셀 그림 도구 (17단계 디자인 개편). 우표·인장·하트·우체통처럼 '보고 즐기는 곳'에만 쓴다.
// 그림은 글자 한 줄 = 픽셀 한 줄인 점 패턴으로 적고, 같은 색이 이어지는 칸을 사각형 하나로 묶어 SVG로 그린다.
// 색은 8색 팔레트만(lib/pixels.js PALETTE). '.'은 투명. 패턴은 lib/pixels.js


// rows: ['..tt..', ...] / scale: 한 칸의 화면 크기(px) / recolor: { 원래 글자: 바꿀 글자 }
export function PixelArt({ rows, scale = 3, recolor, className = '', label }) {
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  const rects = []
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const raw = row[x]
      let n = 1
      while (x + n < row.length && row[x + n] === raw) n++
      const key = recolor?.[raw] ?? raw
      if (PALETTE[key]) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={n} height={1.02} fill={PALETTE[key]} />)
      x += n
    }
  })
  return (
    <svg
      className={`pixel ${className}`}
      viewBox={`0 0 ${w} ${h}`}
      width={w * scale}
      height={h * scale}
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {rects}
    </svg>
  )
}
