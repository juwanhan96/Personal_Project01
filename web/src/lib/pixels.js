// 픽셀 그림 패턴 (17단계). 글자 한 줄 = 픽셀 한 줄, 글자 하나 = 팔레트 색 하나('.'은 투명).
// 그리는 컴포넌트는 components/pixel/Pixel.jsx(PixelArt).

// 8색 팔레트만(docs/design/design-direction.md 6절)
export const PALETTE = {
  k: '#2B2521', // 고동
  g: '#5E5650', // 회갈
  r: '#A94A37', // 봉랍 레드
  t: '#D96B52', // 테라코타
  s: '#6B8E78', // 세이지
  d: '#3F5E4B', // 진한 초록
  a: '#E2A83B', // 앰버
  p: '#FFFDF9', // 엽서 종이
}

// ── 패턴 ──────────────────────────────────────────

export const HEART_5 = ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..']
export const HEART_7 = ['.xx.xx.', 'xxxxxxx', 'xxpxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...']

// 'x'를 한 색으로 칠한 패턴
export const fill = (rows, c) => rows.map((r) => r.replaceAll('x', c))

// 하트 인장(봉랍): 물결 테두리 원 + 가운데 종이색 하트. main = 바탕색, edge = 테두리·하트 테두리색
export function sealRows(main, edge) {
  const n = 15
  const g = Array.from({ length: n }, () => Array(n).fill('.'))
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = x - 7
      const dy = y - 7
      const r = 5.6 + 0.6 * Math.cos(6 * Math.atan2(dy, dx))
      const d = Math.hypot(dx, dy)
      if (d < r) g[y][x] = main
      else if (d < r + 1) g[y][x] = edge
    }
  HEART_5.forEach((row, y) => [...row].forEach((c, x) => c === 'x' && (g[5 + y][5 + x] = 'p')))
  return g.map((r) => r.join(''))
}
// 인장이 깨질 때 왼쪽·오른쪽 조각(가운데 세로 금)
export const sealHalf = (rows, side) => rows.map((r) => [...r].map((c, x) => ((side === 'left' ? x <= 7 : x > 7) ? c : '.')).join(''))

// 작은 픽셀 우체통(머리글 [‹ 우편함]): 봉랍 레드 몸통, 투입구, 기둥
export const MAILBOX = [
  '.rrrrrr.',
  'rrrrrrrr',
  'rkkkkkkr',
  'rrrrrrrr',
  'rrrpprrr',
  'rrrrrrrr',
  'rrrrrrrr',
  '...gg...',
  '...gg...',
  '..gggg..',
]

// 우표 안 그림(카테고리): 일상 = 커피잔, 신앙 = 교회, 미래 = 별, 내가 쓴 엽서 = 손글씨 하트, 한 장 더 = 선물상자
export const STAMP_ICONS = {
  daily: ['.......', '.g.g...', '..g.g..', 'ttttt..', 'tttttt.', 'ttttt.t', '.ttt...'],
  faith: ['...a...', '..aaa..', '...a...', '..sss..', '.sssss.', '.sdsds.', '.sdsds.'],
  future: ['...a...', '...a...', 'aaaaaaa', '.aaaaa.', '..aaa..', '.aa.aa.', 'a.....a'],
  heart: fill(['.xx.xx.', 'xxxxxxx', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'], 't'),
  bonus: ['.r...r.', '..r.r..', 'aaarrra', 'aaarrra', 'aaarrra', 'aaarrra', 'aaarrra'],
}

// 우표: 톱니 테두리(종이색 점) + 안쪽 바탕 + 그림. tone = 안쪽 바탕 글자
export function stampRows(icon, tone = 'p') {
  const inner = STAMP_ICONS[icon] ?? STAMP_ICONS.heart
  const w = 13
  const h = 13
  const g = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1
      if (edge) return (x + y) % 2 === 0 ? 'g' : '.'
      if (x === 1 || y === 1 || x === w - 2 || y === h - 2) return 'p'
      return tone
    }),
  )
  inner.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && (g[3 + y][3 + x] = c)))
  return g.map((r) => r.join(''))
}

// ── 시작 화면 봉투 (docs/design/prototype-start.html을 참고해 8색으로 다시 그림) ──
// 봉투 폭 64칸. 앞주머니(V자 입구) 64×28, 덮개 64×25. 색: 봉랍 레드 r, 테라코타 t, 고동 k(테두리), 회갈 g(안쪽)
const grid = (w, h, f = '.') => Array.from({ length: h }, () => Array(w).fill(f))
const rowsOf = (g) => g.map((r) => r.join(''))

// 앞주머니: 가운데가 낮은 V자 입구. 입구 테두리는 고동, 그 아래 두 줄은 테라코타, 몸통은 봉랍 레드, 접힌 선은 테라코타
export function envelopePocketRows() {
  const W = 64
  const H = 28
  const g = grid(W, H)
  for (let x = 0; x < W; x++) {
    const top = Math.round((1 - Math.abs(x - 31.5) / 32) * 16)
    for (let y = top; y < H; y++) {
      let c = 'r'
      if (y <= top + 1) c = 'k'
      else if (y <= top + 3) c = 't'
      if (x === 0 || x === W - 1 || y === H - 1) c = 'k'
      g[y][x] = c
    }
  }
  for (let x = 1; x < 32; x++) {
    const y = Math.round(H - 2 - (x / 31) * 8)
    if (g[y][x] === 'r') g[y][x] = 't'
    if (g[y][W - 1 - x] === 'r') g[y][W - 1 - x] = 't'
  }
  return rowsOf(g)
}

// 덮개: down = 닫힌 덮개(아래로 뾰족, 봉랍 레드), 아니면 젖혀진 덮개(위로 뾰족, 안쪽이라 테라코타)
export function envelopeFlapRows(down) {
  const W = 64
  const H = 25
  const g = grid(W, H)
  for (let i = 0; i < H; i++) {
    const y = down ? i : H - 1 - i
    const a = Math.round(i * 1.28)
    const b = W - 1 - a
    for (let x = a; x <= b; x++) {
      let c = down ? 'r' : 't'
      if (x <= a + 1 || x >= b - 1 || i === 0) c = 'k'
      else if (down && i <= 2) c = 't'
      g[y][x] = c
    }
  }
  return rowsOf(g)
}

// 큰 봉랍 인장(15×15): 물결 테두리 고동, 바깥 고리 봉랍 레드, 몸통 테라코타, 가운데 종이색 하트
export function bigSealRows() {
  const n = 15
  const g = grid(n, n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = x - 7
      const dy = y - 7
      const r = 5.6 + 0.7 * Math.sin(8 * Math.atan2(dy, dx))
      const d = Math.hypot(dx, dy)
      if (d < r - 1.6) g[y][x] = 't'
      else if (d < r) g[y][x] = 'r'
      else if (d < r + 1) g[y][x] = 'k'
    }
  HEART_5.forEach((row, y) => [...row].forEach((c, x) => c === 'x' && (g[5 + y][5 + x] = 'p')))
  return rowsOf(g)
}

// 앰버 반짝이(5×5 십자)
export const SPARKLE = ['..a..', '..a..', 'aa.aa', '..a..', '..a..']

// 엽서 안 하트(9×9): 테라코타 하트 + 종이색 빛
export const LETTER_HEART = (() => {
  const g = grid(9, 9)
  HEART_7.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && (g[1 + y][1 + x] = 't')))
  g[2][2] = 'p'
  g[2][3] = 'p'
  return rowsOf(g)
})()
