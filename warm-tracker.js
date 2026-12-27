// COCO boxes use the inference canvas. Only the final drawing uses display coordinates.
class WarmTracker {
  constructor(width, height, scale) {
    this.area = width * height;
    this.scale = scale;
    this.clear();
  }

  clear() {
    this.tracks = [];
  }

  static overlap(a, b) {
    const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return w * h / (a.w * a.h + b.w * b.h - w * h);
  }

  // Hysteresis: require a strong first observation, then tolerate small score dips.
  candidate(p, previous) {
    if (!['person', 'cat', 'dog'].includes(p.class) || !p.bbox) return null;
    const [x, y, w, h] = p.bbox;
    if (![x, y, w, h, p.score].every(Number.isFinite) || Math.min(w, h) * this.scale < 18) return null;
    const box = { x, y, w, h };
    const person = p.class === 'person';
    const area = w * h / this.area;
    const threshold = person ? (area > .78 || w / h > 2.4 ? .78 : .52) : (area > .82 ? .82 : .58);
    let match = null;
    let best = .25;
    for (const track of previous) {
      // A cat/dog label change should not make the same pet blink.
      if ((track.label === 'person') !== person) continue;
      const overlap = WarmTracker.overlap(box, track.box);
      if (overlap > best) {
        match = track;
        best = overlap;
      }
    }
    if (p.score < threshold - (match ? .10 : 0)) return null;
    return { box, match, label: p.class, score: p.score, rank: p.score + (match ? .06 : 0) };
  }

  update(predictions, now) {
    const previous = this.tracks.filter(t => now < t.expires);
    const candidates = predictions.map(p => this.candidate(p, previous)).filter(Boolean)
      .sort((a, b) => b.rank - a.rank);
    const next = [];
    for (const { box, label, score, match } of candidates) {
      if (next.length === 3) break;
      if (next.some(t => WarmTracker.overlap(t.box, box) > .65)) continue;
      const person = label === 'person';
      const pad = Math.min(person ? 34 : 30, Math.max(person ? 10 : 8,
        Math.sqrt(box.w * box.h) * this.scale * (person ? .04 : .05)));
      const tx = box.x * this.scale - pad, ty = box.y * this.scale - pad;
      const tw = box.w * this.scale + 2 * pad, th = box.h * this.scale + 2 * pad;
      const track = match && !next.includes(match) ? match : { x: tx, y: ty, w: tw, h: th, opacity: 0 };
      Object.assign(track, { box, label, score, tx, ty, tw, th, expires: now + 1400 });
      next.push(track);
    }
    // Reserve spare slots briefly for missed detections. Rendering never renews a detection.
    for (const track of previous) {
      if (next.length === 3) break;
      if (next.includes(track) || next.some(t => WarmTracker.overlap(t.box, track.box) > .25)) continue;
      track.expires = Math.min(track.expires, now + 330);
      next.push(track);
    }
    this.tracks = next;
  }

  frame(now, reducedMotion) {
    this.tracks = this.tracks.filter(t => now < t.expires);
    for (const t of this.tracks) {
      const a = reducedMotion ? .45 : .22;
      t.x += (t.tx - t.x) * a;
      t.y += (t.ty - t.y) * a;
      t.w += (t.tw - t.w) * a;
      t.h += (t.th - t.h) * a;
      const opacity = Math.min(1, (t.expires - now) / 180);
      t.opacity += (opacity - t.opacity) * .18;
    }
    return this.tracks;
  }
}

if (typeof module !== 'undefined') module.exports = WarmTracker;
