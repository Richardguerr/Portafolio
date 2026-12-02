import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Chess, type Move, type PieceSymbol, type Square } from "chess.js"

/* ------------------------------------------------------------------ */
/* IA: minimax con poda alfa-beta + tablas de posición por pieza       */
/* ------------------------------------------------------------------ */

const PIECE_VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }

// Tablas desde la perspectiva de las blancas (fila 0 = octava fila)
const PST: Record<PieceSymbol, number[]> = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5,
    5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15,
    20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10,
    5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10,
    -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0,
    0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0,
    -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10,
    -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40,
    -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20,
    -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20,
  ],
}

// Evaluación desde la perspectiva de las negras (la IA)
function evaluate(game: Chess): number {
  let score = 0
  const board = game.board()
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c]
      if (!piece) continue
      const idx = piece.color === "w" ? r * 8 + c : (7 - r) * 8 + c
      const value = PIECE_VALUE[piece.type] + PST[piece.type][idx]
      score += piece.color === "b" ? value : -value
    }
  }
  return score
}

function orderMoves(moves: Move[]): Move[] {
  const score = (m: Move) =>
    (m.captured ? 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] : 0) + (m.promotion ? 800 : 0)
  return moves.sort((a, b) => score(b) - score(a))
}

function minimax(game: Chess, depth: number, alpha: number, beta: number, maximizing: boolean): number {
  if (game.isCheckmate()) return maximizing ? -100000 - depth : 100000 + depth
  if (game.isDraw() || game.isStalemate()) return 0
  if (depth === 0) return evaluate(game)

  const moves = orderMoves(game.moves({ verbose: true }))
  if (maximizing) {
    let best = -Infinity
    for (const m of moves) {
      game.move(m)
      best = Math.max(best, minimax(game, depth - 1, alpha, beta, false))
      game.undo()
      alpha = Math.max(alpha, best)
      if (beta <= alpha) break
    }
    return best
  }
  let best = Infinity
  for (const m of moves) {
    game.move(m)
    best = Math.min(best, minimax(game, depth - 1, alpha, beta, true))
    game.undo()
    beta = Math.min(beta, best)
    if (beta <= alpha) break
  }
  return best
}

function findBestMove(fen: string, depth: number): Move | null {
  const game = new Chess(fen)
  const moves = orderMoves(game.moves({ verbose: true }))
  if (!moves.length) return null
  let bestScore = -Infinity
  let bestMoves: Move[] = []
  for (const m of moves) {
    game.move(m)
    const score = minimax(game, depth - 1, -Infinity, Infinity, false)
    game.undo()
    if (score > bestScore) {
      bestScore = score
      bestMoves = [m]
    } else if (score === bestScore) {
      bestMoves.push(m)
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)]
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

// \uFE0E fuerza la versión de texto (evita que iOS muestre el peón como emoji)
const GLYPH: Record<PieceSymbol, string> = {
  k: "♚\uFE0E",
  q: "♛\uFE0E",
  r: "♜\uFE0E",
  b: "♝\uFE0E",
  n: "♞\uFE0E",
  p: "♟\uFE0E",
}
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"]
const LEVELS = [
  { id: 1, label: "Fácil" },
  { id: 2, label: "Normal" },
  { id: 3, label: "Difícil" },
]

export default function ChessGame() {
  const gameRef = useRef(new Chess())
  const [fen, setFen] = useState(gameRef.current.fen())
  const [selected, setSelected] = useState<Square | null>(null)
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null)
  const [thinking, setThinking] = useState(false)
  const [level, setLevel] = useState(2)
  const [score, setScore] = useState({ you: 0, ai: 0, draws: 0 })

  const game = gameRef.current
  // `fen` cambia en cada jugada y fuerza el recálculo de lo derivado del tablero
  const board = useMemo(() => game.board(), [fen])
  const legalTargets = useMemo(() => {
    if (!selected) return new Map<string, Move>()
    return new Map(game.moves({ square: selected, verbose: true }).map((m) => [m.to, m]))
  }, [selected, fen])

  const captured = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const m of game.history({ verbose: true })) {
      if (m.captured) {
        const key = (m.color === "w" ? "b" : "w") + m.captured
        counts[key] = (counts[key] ?? 0) + 1
      }
    }
    const list = (color: "w" | "b") =>
      (["q", "r", "b", "n", "p"] as PieceSymbol[]).flatMap((t) => Array(counts[color + t] ?? 0).fill(GLYPH[t]))
    return { byYou: list("b"), byAi: list("w") }
  }, [fen])

  const kingInCheck = useMemo(() => {
    if (!game.inCheck()) return null
    for (const row of board) for (const p of row) if (p && p.type === "k" && p.color === game.turn()) return p.square
    return null
  }, [board])

  const status = (() => {
    if (game.isCheckmate()) return game.turn() === "w" ? "Jaque mate. Gana la IA 🤖" : "¡Jaque mate! Ganaste 🎉"
    if (game.isStalemate()) return "Tablas por ahogado"
    if (game.isDraw()) return "Tablas"
    if (thinking) return "La IA está pensando…"
    if (game.inCheck()) return game.turn() === "w" ? "¡Estás en jaque!" : "Jaque a la IA"
    return game.turn() === "w" ? "Tu turno (blancas)" : "Turno de la IA"
  })()

  const recordResult = useCallback(() => {
    if (!game.isGameOver()) return
    setScore((s) =>
      game.isCheckmate()
        ? game.turn() === "w"
          ? { ...s, ai: s.ai + 1 }
          : { ...s, you: s.you + 1 }
        : { ...s, draws: s.draws + 1 },
    )
  }, [game])

  // Turno de la IA
  useEffect(() => {
    if (game.turn() !== "b" || game.isGameOver()) return
    setThinking(true)
    const id = window.setTimeout(() => {
      const move = findBestMove(game.fen(), level)
      if (move) {
        game.move(move)
        setLastMove({ from: move.from, to: move.to })
        setFen(game.fen())
        recordResult()
      }
      setThinking(false)
    }, 350)
    return () => {
      window.clearTimeout(id)
      setThinking(false)
    }
  }, [fen, level, game, recordResult])

  const onSquareClick = (square: Square) => {
    if (thinking || game.turn() !== "w" || game.isGameOver()) return
    const target = legalTargets.get(square)
    if (selected && target) {
      game.move({ from: target.from, to: target.to, promotion: "q" })
      setLastMove({ from: target.from, to: target.to })
      setSelected(null)
      setFen(game.fen())
      recordResult()
      return
    }
    const piece = game.get(square)
    setSelected(piece && piece.color === "w" && square !== selected ? square : null)
  }

  const reset = () => {
    game.reset()
    setSelected(null)
    setLastMove(null)
    setFen(game.fen())
  }

  const undo = () => {
    if (thinking) return
    // Deshace tu jugada y la respuesta de la IA
    game.undo()
    if (game.turn() === "b") game.undo()
    const prev = game.history({ verbose: true }).at(-1)
    setLastMove(prev ? { from: prev.from, to: prev.to } : null)
    setSelected(null)
    setFen(game.fen())
  }

  const history = game.history()
  const moveRows: [string, string | undefined][] = []
  for (let i = 0; i < history.length; i += 2) moveRows.push([history[i], history[i + 1]])

  return (
    <div className="mx-auto grid max-w-4xl items-start gap-6 lg:grid-cols-[1fr_16rem]">
      {/* Tablero */}
      <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-violet-500/20 via-gray-900/40 to-yellow-400/10 p-3 shadow-[0_30px_80px_-20px_rgba(139,92,246,0.4)] sm:p-4">
        <div className="mb-2 flex min-h-6 flex-wrap gap-0.5 px-1 text-lg leading-none text-white/80" aria-label="Piezas capturadas por la IA">
          {captured.byAi.map((g, i) => (
            <span key={i} className="chess-piece-white">{g}</span>
          ))}
        </div>
        <div
          role="grid"
          aria-label="Tablero de ajedrez"
          className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl ring-1 ring-black/40"
        >
          {board.flatMap((row, r) =>
            row.map((piece, c) => {
              const square = (FILES[c] + (8 - r)) as Square
              const dark = (r + c) % 2 === 1
              const isSelected = selected === square
              const target = legalTargets.get(square)
              const isLast = lastMove && (lastMove.from === square || lastMove.to === square)
              return (
                <button
                  key={square}
                  type="button"
                  role="gridcell"
                  aria-label={`${square}${piece ? ` ${piece.color === "w" ? "blanca" : "negra"} ${piece.type}` : ""}`}
                  onClick={() => onSquareClick(square)}
                  className={[
                    "relative flex min-h-0 min-w-0 items-center justify-center select-none transition-colors duration-150",
                    dark ? "bg-[#6d5a9c]" : "bg-[#ece4d4]",
                    isLast ? (dark ? "!bg-[#b49a3c]" : "!bg-[#f3e08a]") : "",
                    isSelected ? "!bg-yellow-400" : "",
                    kingInCheck === square ? "!bg-red-500/90" : "",
                  ].join(" ")}
                >
                  {c === 0 && (
                    <span className={`absolute left-0.5 top-0 text-[9px] font-bold sm:text-[11px] ${dark ? "text-[#ece4d4]" : "text-[#6d5a9c]"}`}>
                      {8 - r}
                    </span>
                  )}
                  {r === 7 && (
                    <span className={`absolute bottom-0 right-1 text-[9px] font-bold sm:text-[11px] ${dark ? "text-[#ece4d4]" : "text-[#6d5a9c]"}`}>
                      {FILES[c]}
                    </span>
                  )}
                  {piece && (
                    <span
                      key={`${square}-${piece.color}${piece.type}-${fen}`}
                      className={`chess-piece text-[7.5vw] leading-none sm:text-[2.6rem] lg:text-[2.9rem] ${
                        piece.color === "w" ? "chess-piece-white" : "chess-piece-black"
                      } ${lastMove?.to === square ? "chess-drop" : ""}`}
                    >
                      {GLYPH[piece.type]}
                    </span>
                  )}
                  {target &&
                    (target.captured ? (
                      <span className="pointer-events-none absolute inset-1 rounded-full ring-4 ring-black/30" />
                    ) : (
                      <span className="pointer-events-none absolute size-[28%] rounded-full bg-black/25" />
                    ))}
                </button>
              )
            }),
          )}
        </div>
        <div className="mt-2 flex min-h-6 flex-wrap gap-0.5 px-1 text-lg leading-none" aria-label="Piezas capturadas por ti">
          {captured.byYou.map((g, i) => (
            <span key={i} className="chess-piece-black">{g}</span>
          ))}
        </div>
      </div>

      {/* Panel lateral */}
      <aside className="space-y-4 rounded-3xl border border-gray-200 bg-white/70 p-5 backdrop-blur dark:border-white/10 dark:bg-white/[0.04]">
        <p
          aria-live="polite"
          className={`rounded-xl px-3 py-2 text-center text-sm font-semibold ${
            game.isGameOver()
              ? "bg-yellow-400 text-gray-900"
              : "bg-gray-900/5 text-gray-800 dark:bg-white/10 dark:text-white"
          }`}
        >
          {thinking && <span className="mr-2 inline-block size-2 animate-ping rounded-full bg-violet-400" />}
          {status}
        </p>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Dificultad</p>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-gray-900/5 p-1 dark:bg-white/5">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLevel(l.id)}
                className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                  level === l.id
                    ? "bg-violet-500 text-white shadow"
                    : "text-gray-700 hover:bg-gray-900/5 dark:text-gray-300 dark:hover:bg-white/10"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Tú", score.you],
            ["Tablas", score.draws],
            ["IA", score.ai],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-gray-900/5 py-2 dark:bg-white/5">
              <p className="text-xl font-bold text-gray-900 dark:text-white">{value}</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">{label}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={undo}
            disabled={thinking || history.length === 0}
            className="rounded-xl border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-800 transition hover:bg-gray-900/5 disabled:opacity-40 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
          >
            ↶ Deshacer
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-yellow-400 px-3 py-2 text-sm font-semibold text-gray-900 transition hover:bg-yellow-300"
          >
            Nueva partida
          </button>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Jugadas</p>
          <ol className="max-h-40 overflow-y-auto rounded-xl bg-gray-900/5 p-2 font-mono text-xs text-gray-700 dark:bg-white/5 dark:text-gray-300">
            {moveRows.length === 0 && <li className="text-gray-500">Aún no hay jugadas</li>}
            {moveRows.map(([w, b], i) => (
              <li key={i} className="grid grid-cols-[2rem_1fr_1fr] py-0.5">
                <span className="text-gray-500">{i + 1}.</span>
                <span>{w}</span>
                <span>{b ?? ""}</span>
              </li>
            ))}
          </ol>
        </div>
      </aside>

      <style>{`
        .chess-piece { display: inline-block; transition: transform .15s; }
        button:hover > .chess-piece-white { transform: scale(1.08); }
        .chess-piece-white { color: #fff; text-shadow: 0 0 1px #000, 0 1px 0 #000, 0 -1px 0 #000, 1px 0 0 #000, -1px 0 0 #000, 0 3px 6px rgba(0,0,0,.45); }
        .chess-piece-black { color: #14111f; text-shadow: 0 1px 0 rgba(255,255,255,.35), 0 3px 6px rgba(0,0,0,.35); }
        .chess-drop { animation: chess-drop .35s cubic-bezier(.22,1,.36,1); }
        @keyframes chess-drop { from { transform: scale(1.35) translateY(-6px); opacity: .6; } to { transform: none; opacity: 1; } }
      `}</style>
    </div>
  )
}
