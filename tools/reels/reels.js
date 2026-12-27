// Definicje rolek „Secret Goals”. Każda rolka to czysta funkcja czasu: draw(g, t, video?) rysuje
// klatkę dla sekundy t na płótnie 720x1280. Renderuje je render.mjs (patrz README.md).
export const W = 720
export const H = 1280

// Tokeny z client/src/index.css
const C = {
  bg: '#0f1115',
  surface: '#181b21',
  surface3: '#2a2f3a',
  border: '#3a404b',
  text: '#f3f1ec',
  soft: '#dad7d0',
  muted: '#a3a9b5',
  accent: '#5bd69b',
  ink: '#06180f',
  blue: '#8ab4ff',
  blueInk: '#0b1626',
  green: '#173527',
  navy: '#16273d',
  plum: '#2b2238',
  brown: '#33261b',
}
const DISPLAY = "'Bricolage Grotesque Variable'"
const SANS = "'Inter Variable'"

const clamp = (x) => Math.max(0, Math.min(1, x))
const lerp = (a, b, p) => a + (b - a) * p
const out = (p) => 1 - (1 - clamp(p)) ** 4
const inOut = (p) => ((p = clamp(p)), p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
const back = (p) => ((p = clamp(p)), 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2)
/** Postęp 0..1 od chwili a przez d sekund */
const at = (t, a, d = 0.6) => clamp((t - a) / d)

function fill(g, color) {
  g.fillStyle = color
  g.fillRect(0, 0, W, H)
}
function rr(g, x, y, w, h, r, color, stroke) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  if (color) {
    g.fillStyle = color
    g.fill()
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = 3
    g.stroke()
  }
}
function label(g, s, x, y, size, color, { align = 'left', weight = 600, font = SANS } = {}) {
  g.font = `${weight} ${size}px ${font}`
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  g.fillStyle = color
  g.fillText(s, x, y)
}
function check(g, x, y, s, color, p = 1) {
  const pts = [
    [x - s * 0.5, y + s * 0.02],
    [x - s * 0.12, y + s * 0.38],
    [x + s * 0.55, y - s * 0.38],
  ]
  const l1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])
  const l2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1])
  g.save()
  g.strokeStyle = color
  g.lineWidth = s * 0.24
  g.lineCap = g.lineJoin = 'round'
  g.setLineDash([(l1 + l2) * clamp(p), 9999])
  if (p > 0.02) {
    g.beginPath()
    pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)))
    g.stroke()
  }
  g.restore()
}
/**
 * Nagłówek wiersz po wierszu: każdy wiersz wyjeżdża zza maski. Fragment w *gwiazdkach* jest zielony.
 */
function title(
  g,
  lines,
  t,
  a,
  b,
  { x = 60, y = 290, size = 66, color = C.text, hi = C.accent } = {}
) {
  const lh = size * 1.1
  const leave = inOut(at(t, b - 0.3, 0.3))
  if (t < a || leave >= 1) return
  lines.forEach((line, i) => {
    const p = out(at(t, a + i * 0.12, 0.6))
    if (p <= 0) return
    g.save()
    g.globalAlpha = 1 - leave
    g.beginPath()
    g.rect(0, y + i * lh - size * 0.95, W, lh * 1.12)
    g.clip()
    g.font = `800 ${size}px ${DISPLAY}`
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    let cx = x
    line.split('*').forEach((part, k) => {
      g.fillStyle = k % 2 ? hi : color
      g.fillText(part, cx, y + i * lh + (1 - p) * lh * 1.1)
      cx += g.measureText(part).width
    })
    g.restore()
  })
}
function footage(g, video) {
  const s = Math.max(W / video.width, H / video.height) * (video.zoom ?? 1)
  const w = video.width * s
  const h = video.height * s
  g.drawImage(video.image, (W - w) / 2, (H - h) * (video.anchorY ?? 0.5), w, h)
  // Przyciemnienie pod napisem u góry i pod podpisem aplikacji na dole
  const top = g.createLinearGradient(0, 0, 0, 720)
  top.addColorStop(0, 'rgba(15,17,21,.82)')
  top.addColorStop(0.55, 'rgba(15,17,21,.5)')
  top.addColorStop(1, 'rgba(15,17,21,0)')
  g.fillStyle = top
  g.fillRect(0, 0, W, 720)
}

export const REELS = {
  'glod-nikotynowy-10-minut': {
    duration: 12.4,
    poster: 2.6,
    source: { file: 'woda.mp4', speed: 0.8 },
    draw(g, t, v) {
      footage(g, v)
      title(g, ['Głód nikotynowy', '*mija.* Zwykle', 'po kilku minutach.'], t, 0.2, 3.9)
      title(g, ['Nalej wody.', 'Pij *powoli.*'], t, 4.1, 8.7)
      title(g, ['Przeczekaj', '*10 minut.*', 'Potem zdecyduj.'], t, 8.9, 12.7)
    },
  },
  'dwie-minuty-na-start': {
    duration: 12,
    poster: 10.6,
    source: { file: 'start.mp4', speed: 1 },
    draw(g, t, v) {
      // Pierwsze ujęcie zbliżone na dłonie i sznurówki
      footage(g, t < 4 ? { ...v, zoom: 1.5, anchorY: 0.3 } : v)
      title(g, ['Nie planuj', 'treningu.', '*Zawiąż buty.*'], t, 0.2, 4)
      title(g, ['Wyjdź', '*za drzwi.*'], t, 4.2, 8)
      title(g, ['Umowa jest', 'na *2 minuty.*', 'Reszta to bonus.'], t, 8.2, 12.3)
    },
  },
  'oddech-4-6': {
    duration: 20,
    poster: 3.4,
    draw(g, t) {
      fill(g, C.navy)
      const c = t % 10
      const inhale = c < 4
      const p = inhale ? c / 4 : 1 - (c - 4) / 6
      const e = 0.5 - Math.cos(Math.PI * p) / 2
      const x = W / 2
      const y = 590
      for (let i = 3; i >= 1; i--) {
        g.globalAlpha = 0.1
        g.fillStyle = C.blue
        g.beginPath()
        g.arc(x, y, 92 + e * (72 + i * 24), 0, 7)
        g.fill()
      }
      g.globalAlpha = 1
      g.fillStyle = C.blue
      g.beginPath()
      g.arc(x, y, 92 + e * 72, 0, 7)
      g.fill()
      const left = inhale ? 4 - Math.floor(c) : 6 - Math.floor(c - 4)
      label(g, String(left), x, y + 34, 96, C.blueInk, {
        align: 'center',
        weight: 800,
        font: DISPLAY,
      })
      label(g, inhale ? 'Wdech nosem' : 'Wydech ustami', x, 280, 60, C.text, {
        align: 'center',
        weight: 800,
        font: DISPLAY,
      })
      label(g, inhale ? '4 sekundy' : '6 sekund, powoli', x, 326, 28, C.soft, {
        align: 'center',
        weight: 500,
      })
    },
  },
  'potkniecie-to-nie-zero': {
    duration: 14,
    poster: 12.6,
    draw(g, t) {
      fill(g, C.green)
      title(g, ['Sześć dni', 'z rzędu.'], t, 0.2, 3.4)
      title(g, ['I nagle', 'potknięcie.'], t, 3.6, 6.6, { hi: C.soft })
      title(g, ['Seria rusza od', 'nowa. *Ty nie.*'], t, 6.8, 9.8)
      title(g, ['Liczy się', '*następny dzień.*'], t, 10, 14.4)
      const size = 132
      const gap = 24
      const x0 = (W - 4 * size - 3 * gap) / 2
      for (let i = 0; i < 12; i++) {
        const x = x0 + (i % 4) * (size + gap)
        const y = 420 + Math.floor(i / 4) * (size + gap - 2)
        const slip = i === 6
        const when = i < 6 ? 0.5 + i * 0.35 : slip ? 3.9 : 7.4 + (i - 7) * 0.85
        const p = at(t, when, 0.45)
        rr(g, x, y, size, size, 34, 'rgba(15,17,21,.35)')
        if (p > 0 && !slip) {
          const s = size * back(p)
          rr(g, x + (size - s) / 2, y + (size - s) / 2, s, s, 34 * (s / size), C.accent)
          check(g, x + size / 2, y + size / 2, 52, C.ink, at(t, when + 0.15, 0.35))
        }
        if (slip && p > 0) {
          const shake = Math.sin(t * 40) * 7 * (1 - at(t, when, 0.5))
          rr(g, x + shake, y, size, size, 34, null, C.soft)
          rr(g, x + shake + 40, y + size / 2 - 6, (size - 80) * out(p), 12, 6, C.soft)
        }
      }
    },
  },
  'zasada-48-godzin': {
    duration: 14,
    poster: 6.6,
    draw(g, t) {
      fill(g, C.brown)
      title(g, ['Chcesz to kupić', '*teraz?*'], t, 0.2, 3.3)
      title(g, ['Zamknij koszyk', 'na *48 godzin.*'], t, 3.5, 8.8)
      title(g, ['Nadal chcesz?', 'Kup *spokojnie.*'], t, 9, 11.4)
      title(g, ['Przeszło? Masz', '*249 zł* na cel.'], t, 11.6, 14.4)
      const x = W / 2
      const y = 610
      const ring = inOut(at(t, 3.6, 0.6)) * (1 - inOut(at(t, 8.8, 0.4)))
      if (ring > 0) {
        const p = inOut(at(t, 4.2, 4.2))
        g.globalAlpha = ring
        g.lineWidth = 26
        g.lineCap = 'round'
        g.strokeStyle = 'rgba(15,17,21,.4)'
        g.beginPath()
        g.arc(x, y, 172, 0, 7)
        g.stroke()
        g.strokeStyle = C.accent
        g.beginPath()
        g.arc(x, y, 172, -Math.PI / 2, -Math.PI / 2 + Math.max(0.001, p) * Math.PI * 2)
        g.stroke()
        label(g, String(Math.round(48 * (1 - p))), x, y + 26, 128, C.text, {
          align: 'center',
          weight: 800,
          font: DISPLAY,
        })
        label(g, 'godz. do decyzji', x, y + 74, 26, C.soft, { align: 'center', weight: 500 })
        g.globalAlpha = 1
      }
      // Metka z ceną: na początku kusi, na końcu zmienia się w oszczędność
      const tag = Math.max(
        back(at(t, 0.5, 0.6)) * (1 - inOut(at(t, 3.2, 0.4))),
        back(at(t, 9.1, 0.5))
      )
      if (tag > 0.01) {
        const saved = inOut(at(t, 11.7, 0.5))
        const pulse = t < 3.3 ? 1 + 0.03 * Math.sin(t * 9) : 1
        g.save()
        g.translate(x, y)
        g.rotate(lerp(-0.07, 0, saved))
        g.scale(tag * pulse, tag * pulse)
        rr(g, -230, -120, 460, 240, 44, saved > 0.5 ? C.accent : C.text)
        label(g, saved > 0.5 ? '+249 zł' : '249 zł', 0, 26, 104, C.ink, {
          align: 'center',
          weight: 800,
          font: DISPLAY,
        })
        label(g, saved > 0.5 ? 'wpłata na Twój cel' : 'ostatnie sztuki!', 0, 78, 28, C.ink, {
          align: 'center',
          weight: 600,
        })
        g.restore()
      }
    },
  },
  'kula-sniezna': {
    duration: 16,
    poster: 9.6,
    draw(g, t) {
      fill(g, C.navy)
      title(g, ['Trzy długi?', 'Zacznij *od*', '*najmniejszego.*'], t, 0.2, 4.2, {
        size: 60,
        y: 262,
      })
      title(g, ['Spłacony?', 'Jego rata idzie', 'na *następny.*'], t, 4.4, 9.4, {
        size: 60,
        y: 262,
      })
      title(g, ['Rata rośnie', '*jak kula*', '*śnieżna.*'], t, 9.6, 16.4, { size: 60, y: 262 })
      // Nadwyżkę wpłacamy zawsze w jeden dług; po spłacie jego rata przechodzi dalej
      const debts = [
        { name: 'Karta', sum: 400, rate: 100, start: 1.6, end: 4.4 },
        { name: 'Raty za laptop', sum: 1200, rate: 250, start: 5.4, end: 9.2 },
        { name: 'Pożyczka', sum: 3000, rate: 450, start: 10.2, end: 14.4 },
      ]
      const base = [100, 150, 200]
      debts.forEach((d, i) => {
        const p = inOut(at(t, d.start, d.end - d.start))
        const y = 460 + i * 122
        const enterP = out(at(t, 0.5 + i * 0.15, 0.6))
        g.save()
        g.globalAlpha = enterP
        g.translate((1 - enterP) * 60, 0)
        const done = p >= 1
        const active = t >= d.start - 0.6 && !done
        rr(g, 56, y, W - 112, 104, 28, done ? C.accent : 'rgba(15,17,21,.45)')
        const ink = done ? C.ink : C.text
        label(g, d.name, 84, y + 43, 28, ink, { weight: 600 })
        const left = Math.round((d.sum * (1 - p)) / 10) * 10
        label(g, done ? 'spłacone' : `${left} zł`, W - 84, y + 45, 32, ink, {
          align: 'right',
          weight: 800,
          font: DISPLAY,
        })
        if (done) check(g, 100, y + 74, 24, C.ink, at(t, d.end, 0.3))
        else {
          rr(g, 84, y + 68, 350, 12, 6, 'rgba(243,241,236,.18)')
          if (p < 0.995)
            rr(g, 84, y + 68, Math.max(12, 350 * (1 - p)), 12, 6, active ? C.accent : C.muted)
          const rate = active ? d.rate : base[i]
          label(g, `rata ${rate} zł`, W - 84, y + 82, 24, active ? C.accent : C.muted, {
            align: 'right',
            weight: 600,
          })
        }
        g.restore()
      })
    },
  },
  'jedno-zadanie-25-minut': {
    duration: 14,
    poster: 7,
    draw(g, t) {
      fill(g, C.plum)
      title(g, ['Telefon', '*do innego*', '*pokoju.*'], t, 0.2, 4)
      title(g, ['Jedno zadanie.', '*25 minut.*'], t, 4.2, 10.2)
      title(g, ['Teraz *5 minut*', 'przerwy.'], t, 10.4, 14.4)
      const x = W / 2
      const y = 640
      const notes = ['Nowa wiadomość', '3 nowe filmy', 'Ktoś Cię oznaczył']
      notes.forEach((n, i) => {
        const a = back(at(t, 0.5 + i * 0.35, 0.5))
        const go = inOut(at(t, 2.5 + i * 0.16, 0.7))
        if (a <= 0.01 || go >= 1) return
        g.save()
        g.translate(x + go * 760, 535 + i * 112)
        g.scale(a, a)
        rr(g, -250, -44, 500, 88, 26, C.text)
        g.fillStyle = [C.blue, C.accent, C.brown][i]
        g.beginPath()
        g.arc(-200, 0, 22, 0, 7)
        g.fill()
        label(g, n, -160, 10, 30, C.bg, { weight: 600 })
        g.restore()
      })
      const a = inOut(at(t, 3.6, 0.7))
      if (a > 0) {
        const rest = t >= 10.3
        const p = rest ? inOut(at(t, 10.6, 3)) : inOut(at(t, 4.4, 5.6))
        const total = rest ? 5 : 25
        g.globalAlpha = a
        g.fillStyle = 'rgba(15,17,21,.4)'
        g.beginPath()
        g.arc(x, y - 30, 190, 0, 7)
        g.fill()
        g.fillStyle = rest ? C.blue : C.accent
        g.beginPath()
        g.moveTo(x, y - 30)
        g.arc(x, y - 30, 190, -Math.PI / 2 + p * Math.PI * 2, Math.PI * 1.5)
        g.fill()
        g.fillStyle = C.plum
        g.beginPath()
        g.arc(x, y - 30, 142, 0, 7)
        g.fill()
        label(g, String(Math.ceil(total * (1 - p))), x, y + 4, 112, C.text, {
          align: 'center',
          weight: 800,
          font: DISPLAY,
        })
        label(g, rest ? 'przerwa' : 'minut', x, y + 46, 26, C.soft, {
          align: 'center',
          weight: 500,
        })
        g.globalAlpha = 1
      }
    },
  },
  'doczep-nowy-nawyk': {
    duration: 13,
    poster: 8.6,
    draw(g, t) {
      fill(g, C.green)
      title(g, ['Nowy nawyk', 'łatwo *zapomnieć.*'], t, 0.2, 3.6)
      title(g, ['Doczep go do', '*starego.*'], t, 3.8, 7.6)
      title(g, ['Po *kawie* dwie', 'strony książki.'], t, 7.8, 13.4)
      const join = inOut(at(t, 4.1, 0.8))
      const swap = inOut(at(t, 7.6, 0.5))
      const drift = (1 - join) * (18 * Math.sin(t * 2.1))
      const old = back(at(t, 0.6, 0.6))
      const fresh = back(at(t, 1.1, 0.6)) * (1 - 0.35 * (1 - join) * (0.5 + 0.5 * Math.sin(t * 5)))
      const card = (y, a, bg, ink, over, main, dx, rot) => {
        if (a <= 0.01) return
        g.save()
        g.translate(W / 2 + dx, y)
        g.rotate(rot)
        g.scale(Math.min(a, 1.1), Math.min(a, 1.1))
        rr(g, -270, -78, 540, 156, 38, bg)
        label(g, over, -228, -20, 25, ink, { weight: 500 })
        label(g, main, -228, 36, 46, ink, { weight: 800, font: DISPLAY })
        g.restore()
      }
      const words = swap > 0.5
      card(
        545,
        old,
        C.text,
        C.bg,
        'robisz to codziennie',
        words ? 'Poranna kawa' : 'Stary nawyk',
        0,
        0
      )
      card(
        lerp(740, 713, join),
        fresh,
        C.accent,
        C.ink,
        'zaraz potem',
        words ? '2 strony książki' : 'Nowy nawyk',
        (1 - join) * 70 + drift,
        (1 - join) * 0.09
      )
      // Złącze między kartami pojawia się, gdy się zetkną
      const link = back(at(t, 4.8, 0.4))
      if (link > 0.01) rr(g, W / 2 - 60 * link, 611, 120 * link, 36, 18, C.bg)
    },
  },
}
