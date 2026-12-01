import { PixelArt } from '../pixel/Pixel'
import { HEART_7 } from '../../lib/pixels'
import { chapterText } from '../../lib/progress'

// 공개 뒤 아래에 놓는 '우리의 책' 풍경 자리. 실제 삽화는 이미지 에셋(8색 팔레트)으로 나중에 넣는다.
// 지금은 8색으로 단순하게: 하늘(종이) · 해(앰버) · 언덕(세이지) · 땅(회갈) 위에 두 사람의 하트.
function sceneRows() {
  const W = 64
  const H = 24
  const g = Array.from({ length: H }, () => Array(W).fill('p'))
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (Math.hypot(x - 46, y - 8) < 4) g[y][x] = 'a'
      const hill = 15 + Math.round(2 * Math.sin(x / 7))
      if (y >= hill) g[y][x] = 's'
      if (y >= 19) g[y][x] = (x + y) % 9 === 0 ? 'd' : 'g'
    }
  const put = (rows, ox, oy, c) => rows.forEach((r, y) => [...r].forEach((ch, x) => ch === 'x' && (g[oy + y][ox + x] = c)))
  put(HEART_7, 22, 12, 't')
  put(HEART_7, 32, 12, 'd')
  return g.map((r) => r.join(''))
}
const SCENE = sceneRows()

export default function BookPlaceholder({ storyCount }) {
  return (
    <div className="book-scene anim-rise">
      <PixelArt rows={SCENE} scale={1} className="book-scene-art" />
      <span className="book-scene-label gm gm-12">{chapterText(storyCount)}</span>
    </div>
  )
}
