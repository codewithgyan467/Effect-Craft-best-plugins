import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SFX_DIR = path.join(ROOT, "assets", "sfx");
const SR = 44100;

fs.mkdirSync(SFX_DIR, { recursive: true });

// Deterministic PRNG for clean, repeatable noise synthesis across builds
function makeRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

function writeWavMono(filePath, samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 2, 40);

  let peak = 0.001;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const norm = peak > 0.92 ? 0.92 / peak : 1.0;

  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] * norm));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

function synthBuffer(durSec, fn) {
  const n = Math.floor(SR * durSec);
  const out = new Float32Array(n);
  const rng = makeRng(Math.floor(durSec * 10000) + n);
  let lp = 0;
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const p = i / Math.max(1, n - 1);
    const noise = rng();
    const res = fn({ t, p, i, noise, lp, hp, prev });
    if (typeof res === "number") {
      out[i] = res;
    } else {
      out[i] = res.s;
      if (res.lp !== undefined) lp = res.lp;
      if (res.hp !== undefined) hp = res.hp;
    }
    prev = noise;
  }
  return out;
}

const PACKS = [
  {
    id: "sfx_whoosh_fast",
    file: "sfx_whoosh_fast.wav",
    name: "Crisp Airy Whip Whoosh",
    cat: "Whoosh & Impact",
    dur: 0.36,
    desc: "Fast airy whip swoosh tailored for Whip Zoom, KineType slide, and rapid reel cuts.",
    synth: () => synthBuffer(0.36, ({ t, p, noise, lp, prev }) => {
      const alpha = 0.04 + Math.sin(Math.PI * p) * 0.24;
      const nlp = lp + alpha * (noise - lp);
      const nhp = nlp - prev * 0.65;
      const env = Math.pow(Math.sin(Math.PI * p), 1.45);
      const tone = Math.sin(2 * Math.PI * (140 + 480 * Math.sin(Math.PI * p)) * t) * 0.14;
      return { s: (nhp * 1.3 + tone) * env * 0.85, lp: nlp };
    })
  },
  {
    id: "sfx_whoosh_deep",
    file: "sfx_whoosh_deep.wav",
    name: "Deep Cinema Whoosh",
    cat: "Whoosh & Impact",
    dur: 0.72,
    desc: "Warm sub-heavy documentary pass-by whoosh ideal for 3D Carousels, camera fly-throughs, and TitleKit reveals.",
    synth: () => synthBuffer(0.72, ({ t, p, noise, lp }) => {
      const alpha = 0.015 + Math.sin(Math.PI * p) * 0.11;
      const nlp = lp + alpha * (noise - lp);
      const env = Math.pow(Math.sin(Math.PI * p), 1.25);
      const sub = Math.sin(2 * Math.PI * (52 + 85 * Math.sin(Math.PI * p)) * t) * 0.42;
      return { s: (nlp * 1.1 + sub) * env * 0.88, lp: nlp };
    })
  },
  {
    id: "sfx_whoosh_reverse",
    file: "sfx_whoosh_reverse.wav",
    name: "Reverse Suction Whoosh",
    cat: "Whoosh & Impact",
    dur: 0.48,
    desc: "Fast vacuum pull leading straight into any cut, zoom, or beat drop.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.48, ({ p, noise, lp }) => {
        const alpha = 0.02 + Math.pow(p, 2.4) * 0.35;
        const nlp = lp + alpha * (noise - lp);
        ph += (2 * Math.PI * (120 + Math.pow(p, 2.0) * 620)) / SR;
        const env = Math.pow(p, 2.2) * (p > 0.94 ? (1 - p) / 0.06 : 1);
        return { s: (nlp * 1.15 + Math.sin(ph) * 0.25) * env * 0.9, lp: nlp };
      });
    }
  },
  {
    id: "sfx_impact_boom",
    file: "sfx_impact_boom.wav",
    name: "Title Slam Sub Impact",
    cat: "Whoosh & Impact",
    dur: 0.85,
    desc: "Punchy low-end hit with warm decaying boom tail for headline slams, bass cuts, and scale punches.",
    synth: () => {
      let phase = 0;
      return synthBuffer(0.85, ({ t, p, noise, lp }) => {
        const freq = 44 + 190 * Math.exp(-t * 28);
        phase += (2 * Math.PI * freq) / SR;
        const body = Math.sin(phase) * Math.exp(-t * 4.5);
        const snap = noise * Math.exp(-t * 55) * 0.65;
        const nlp = lp + 0.08 * (snap - lp);
        const fadeOut = p > 0.85 ? (1 - (p - 0.85) / 0.15) : 1;
        return { s: (body * 0.85 + nlp * 0.5) * fadeOut, lp: nlp };
      });
    }
  },
  {
    id: "sfx_bass_drop",
    file: "sfx_bass_drop.wav",
    name: "808 Sub Bass Drop Sweep",
    cat: "Whoosh & Impact",
    dur: 1.05,
    desc: "Smooth descending 808 pitch drop sweep for velocity edits, dark drops, and flash cuts.",
    synth: () => {
      let phase = 0;
      return synthBuffer(1.05, ({ t, p }) => {
        const freq = 96 * Math.exp(-t * 1.65) + 32;
        phase += (2 * Math.PI * freq) / SR;
        const env = Math.min(1, t / 0.008) * Math.exp(-t * 2.2) * (1 - Math.pow(p, 6));
        const sat = Math.tanh(Math.sin(phase) * 1.8) * 0.82;
        return sat * env;
      });
    }
  },
  {
    id: "sfx_riser_tension",
    file: "sfx_riser_tension.wav",
    name: "1.2s Exponential Tension Riser",
    cat: "Whoosh & Impact",
    dur: 1.20,
    desc: "Rising filtered noise + harmonic sweep ending cleanly on beat peak—pair before any Impact Hit.",
    synth: () => {
      let phase = 0;
      return synthBuffer(1.20, ({ p, noise, lp }) => {
        const cutoff = 0.02 + Math.pow(p, 2.2) * 0.45;
        const nlp = lp + cutoff * (noise - lp);
        const freq = 110 + Math.pow(p, 2.4) * 780;
        phase += (2 * Math.PI * freq) / SR;
        const env = Math.pow(p, 1.5) * (p > 0.96 ? (1 - p) / 0.04 : 1);
        const tone = (Math.sin(phase) * 0.35 + Math.sin(phase * 1.5) * 0.2) * env;
        return { s: (nlp * 0.9 * env + tone) * 0.82, lp: nlp };
      });
    }
  },
  {
    id: "sfx_meme_vine_boom",
    file: "sfx_meme_vine_boom.wav",
    name: "Meme Dramatic Zoom BOOM",
    cat: "Meme & Comedy",
    dur: 0.95,
    desc: "Classic viral bass shock thud for sudden eyebrow raises, dramatic face zooms, and twist captions.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.95, ({ t, p, noise, lp }) => {
        const f = 54 + 240 * Math.exp(-t * 42);
        ph += (2 * Math.PI * f) / SR;
        const thump = Math.tanh(Math.sin(ph) * 2.1) * Math.exp(-t * 3.1);
        const kickClick = noise * Math.exp(-t * 95) * 0.7;
        const nlp = lp + 0.14 * (kickClick - lp);
        const tail = p > 0.86 ? (1 - (p - 0.86) / 0.14) : 1;
        return { s: (thump * 0.92 + nlp * 0.45) * tail, lp: nlp };
      });
    }
  },
  {
    id: "sfx_meme_record_scratch",
    file: "sfx_meme_record_scratch.wav",
    name: "Record Scratch Pause (Hold Up!)",
    cat: "Meme & Comedy",
    dur: 0.42,
    desc: "Instant freeze-frame vinyl rewind squeak before cutting to commentary or funny text.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.42, ({ t, p, noise }) => {
        const sweep = 180 + Math.abs(Math.sin(p * Math.PI * 3.5)) * 1350 * (1 - p * 0.65);
        ph += (2 * Math.PI * sweep) / SR;
        const grit = Math.tanh(Math.sin(ph) * 2.8) * 0.55 + Math.sin(ph * 2.03) * 0.25;
        const hiss = noise * 0.22;
        const env = Math.sin(Math.PI * p) * Math.exp(-t * 1.4);
        return (grit + hiss) * env;
      });
    }
  },
  {
    id: "sfx_meme_sad_trombone",
    file: "sfx_meme_sad_trombone.wav",
    name: "Fail / Sad Trombone (Wah-Wah)",
    cat: "Meme & Comedy",
    dur: 1.55,
    desc: "Classic 4-note descending comedy fail horns (Wah-Wah-Wah-Waaah) with expressive pitch bend.",
    synth: () => {
      let ph = 0;
      return synthBuffer(1.55, ({ t }) => {
        let f = 293.66;
        let segT = t;
        let active = true;
        if (t < 0.30) { f = 293.66; segT = t; }
        else if (t < 0.34) { active = false; }
        else if (t < 0.64) { f = 277.18; segT = t - 0.34; }
        else if (t < 0.68) { active = false; }
        else if (t < 0.98) { f = 261.63; segT = t - 0.68; }
        else if (t < 1.02) { active = false; }
        else { segT = t - 1.02; f = 246.94 - Math.min(28, segT * 52) + Math.sin(segT * 26) * 4.5; }
        if (!active) return 0;
        ph += (2 * Math.PI * f) / SR;
        const brass = (Math.sin(ph) * 0.5 + Math.sin(ph * 2) * 0.35 + Math.sin(ph * 3) * 0.22 + Math.sin(ph * 4) * 0.12);
        const env = Math.min(1, segT / 0.025) * (t > 1.38 ? Math.max(0, (1.55 - t) / 0.17) : 1);
        return Math.tanh(brass * 1.3) * env * 0.72;
      });
    }
  },
  {
    id: "sfx_meme_cartoon_bonk",
    file: "sfx_meme_cartoon_bonk.wav",
    name: "Funny Cartoon Wooden BONK",
    cat: "Meme & Comedy",
    dur: 0.26,
    desc: "Hollow woody meme head-bonk thud for funny fails, popups, and comedy cuts.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.26, ({ t }) => {
        const f = 310 + 190 * Math.exp(-t * 36);
        ph += (2 * Math.PI * f) / SR;
        const wood = Math.sin(ph) * 0.72 + Math.sin(ph * 2.41) * 0.28 + Math.sin(ph * 3.85) * 0.12;
        return wood * Math.min(1, t / 0.002) * Math.exp(-t * 16);
      });
    }
  },
  {
    id: "sfx_meme_boing_spring",
    file: "sfx_meme_boing_spring.wav",
    name: "Comic Boing Spring Bounce",
    cat: "Meme & Comedy",
    dur: 0.62,
    desc: "Elastic cartoonish spring wobble for Jelly Squash, popups, and funny text entrances.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.62, ({ t, p }) => {
        const f = 210 + 95 * Math.sin(t * 42) * Math.exp(-t * 2.5) + 140 * Math.min(1, t / 0.08);
        ph += (2 * Math.PI * f) / SR;
        const env = Math.min(1, t / 0.005) * Math.exp(-t * 4.2) * (1 - Math.pow(p, 5));
        return Math.tanh(Math.sin(ph) * 1.4) * env * 0.82;
      });
    }
  },
  {
    id: "sfx_meme_slide_whistle",
    file: "sfx_meme_slide_whistle.wav",
    name: "Comic Slip Slide Whistle",
    cat: "Meme & Comedy",
    dur: 0.58,
    desc: "Up-then-down cartoon whistle glide great for trips, text drops, and flying cards.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.58, ({ p, noise }) => {
        const freq = p < 0.35 ? (520 + (p / 0.35) * 1050) : (1570 - ((p - 0.35) / 0.65) * 1140);
        ph += (2 * Math.PI * freq) / SR;
        const env = Math.sin(Math.PI * p);
        return (Math.sin(ph) * 0.8 + noise * 0.06) * env * 0.78;
      });
    }
  },
  {
    id: "sfx_meme_wrong_buzzer",
    file: "sfx_meme_wrong_buzzer.wav",
    name: "Wrong Answer Quiz Buzzer",
    cat: "Meme & Comedy",
    dur: 0.52,
    desc: "Harsh double-saw game-show buzz for 'Wrong!' X-marks, fail streaks, and myth-busting reels.",
    synth: () => synthBuffer(0.52, ({ t, p }) => {
      const s1 = ((t * 112) % 1) * 2 - 1;
      const s2 = ((t * 118.5) % 1) * 2 - 1;
      const env = (t < 0.22 || t > 0.27) ? 1 : 0.15;
      const fade = p > 0.9 ? (1 - p) / 0.1 : 1;
      return Math.tanh((s1 + s2) * 0.8) * env * fade * 0.7;
    })
  },
  {
    id: "sfx_meme_correct_ding",
    file: "sfx_meme_correct_ding.wav",
    name: "Correct Answer / Cha-Ching Bell",
    cat: "Meme & Comedy",
    dur: 0.75,
    desc: "Crisp bright double coin bell ding for revenue numbers, correct facts, and checkmarks.",
    synth: () => synthBuffer(0.75, ({ t, p }) => {
      const fade = 1 - Math.pow(p, 5);
      const b1 = Math.sin(2 * Math.PI * 1568 * t) * Math.exp(-t * 7.5);
      const t2 = Math.max(0, t - 0.085);
      const b2 = t > 0.085 ? (Math.sin(2 * Math.PI * 2093 * t2) + Math.sin(2 * Math.PI * 4186 * t2) * 0.35) * Math.exp(-t2 * 5.0) : 0;
      return (b1 * 0.45 + b2 * 0.55) * fade * 0.76;
    })
  },
  {
    id: "sfx_meme_airhorn",
    file: "sfx_meme_airhorn.wav",
    name: "Hype MLG Airhorn Blast",
    cat: "Meme & Comedy",
    dur: 0.72,
    desc: "Loud stadium airhorn hype blast for victory reveals, discounts, and over-the-top meme punchlines.",
    synth: () => synthBuffer(0.72, ({ t, p }) => {
      const pulse = (t < 0.14 || (t > 0.17 && t < 0.31) || t > 0.34) ? 1 : 0.08;
      const freqs = [440, 554.37, 659.25];
      let sum = 0;
      for (const f of freqs) {
        sum += Math.tanh(Math.sin(2 * Math.PI * f * t) * 2.5 + Math.sin(4 * Math.PI * f * t) * 1.1);
      }
      const fade = p > 0.88 ? (1 - p) / 0.12 : 1;
      return (sum / 3) * pulse * fade * 0.8;
    })
  },
  {
    id: "sfx_meme_dun_dun_dun",
    file: "sfx_meme_dun_dun_dun.wav",
    name: "Plot Twist DUN-DUN-DUUUN!",
    cat: "Meme & Comedy",
    dur: 1.45,
    desc: "3-hit suspense orchestra chord stab for 'Wait till the end' meme plot twists.",
    synth: () => synthBuffer(1.45, ({ t, p }) => {
      let baseF = 146.83, st = t, dur = 0.22;
      if (t >= 0.24 && t < 0.48) { baseF = 138.59; st = t - 0.24; dur = 0.22; }
      else if (t >= 0.48) { baseF = 110.0; st = t - 0.48; dur = 0.97; }
      if (st < 0 || st > dur) return 0;
      const chord = [1, 1.189, 1.498, 2, 2.378].reduce((a, mul) => a + Math.sin(2 * Math.PI * baseF * mul * st), 0);
      const env = Math.min(1, st / 0.015) * Math.exp(-st * (dur > 0.5 ? 2.1 : 6.0)) * (p > 0.92 ? (1 - p) / 0.08 : 1);
      return Math.tanh(chord * 0.45) * env * 0.85;
    })
  },
  {
    id: "sfx_meme_sus_blip",
    file: "sfx_meme_sus_blip.wav",
    name: "Sus / Side-Eye Mystery Ping",
    cat: "Meme & Comedy",
    dur: 0.46,
    desc: "Eerie rising sine-bell suspense ping for confused looks, Zoom-in stares, and suspicious claims.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.46, ({ t, p }) => {
        const f = 660 + 260 * Math.pow(p, 1.5);
        ph += (2 * Math.PI * f) / SR;
        return Math.sin(ph) * Math.min(1, t / 0.01) * Math.exp(-t * 4.8) * 0.8;
      });
    }
  },
  {
    id: "sfx_desi_tabla_accent",
    file: "sfx_desi_tabla_accent.wav",
    name: "Desi Tabla (Dha-Dhin-Dha!) Meme Beat",
    cat: "Hindi / Desi Vibes",
    dur: 0.78,
    desc: "Copyright-free CC0 tabla punch (resonant bass bayan glide + sharp dayan stroke) for Desi comedy cuts!",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.78, ({ t, noise }) => {
        const hit = (st, fStart, fEnd, bright) => {
          if (st < 0) return 0;
          const f = fEnd + (fStart - fEnd) * Math.exp(-st * 24);
          ph += (2 * Math.PI * f) / SR;
          const bayan = Math.sin(ph) * Math.exp(-st * 6.5);
          const dayan = (Math.sin(2 * Math.PI * 520 * st) * 0.5 + Math.sin(2 * Math.PI * 1040 * st) * 0.35 + noise * 0.25) * Math.exp(-st * 22) * bright;
          return (bayan * 0.72 + dayan * 0.65) * Math.min(1, st / 0.004);
        };
        return (hit(t, 165, 92, 1.0) + hit(t - 0.19, 130, 88, 0.55) + hit(t - 0.38, 175, 95, 1.25)) * 0.82;
      });
    }
  },
  {
    id: "sfx_desi_dramatic_sting",
    file: "sfx_desi_dramatic_sting.wav",
    name: "Indian Serial 'Kya?!' Thriller Sting",
    cat: "Hindi / Desi Vibes",
    dur: 0.92,
    desc: "CC0 over-dramatic Desi soap-opera shock violin stab + heavy boom for triple-zoom meme reactions!",
    synth: () => synthBuffer(0.92, ({ t, p, noise }) => {
      const f1 = 587.33 + Math.sin(t * 58) * 14;
      const f2 = 622.25 + Math.sin(t * 62) * 14; // sharp minor-second tension
      const str = (Math.tanh(Math.sin(2 * Math.PI * f1 * t) * 2.2) + Math.tanh(Math.sin(2 * Math.PI * f2 * t) * 2.2) + Math.sin(2 * Math.PI * 293.66 * t)) * 0.32;
      const boom = Math.sin(2 * Math.PI * (64 + 140 * Math.exp(-t * 26)) * t) * Math.exp(-t * 5.0) * 0.75;
      const click = noise * Math.exp(-t * 90) * 0.4;
      const env = Math.min(1, t / 0.008) * Math.exp(-t * 2.6) * (p > 0.9 ? (1 - p) / 0.1 : 1);
      return (str * env + boom + click) * 0.85;
    })
  },
  {
    id: "sfx_desi_dholak_hit",
    file: "sfx_desi_dholak_hit.wav",
    name: "Desi Dholak Vibe Fill (Dhum-Taka)",
    cat: "Hindi / Desi Vibes",
    dur: 0.65,
    desc: "CC0 punchy Dholak percussion transition fill for energetic Desi Reels, vlogs & celebration reveals.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.65, ({ t, noise }) => {
        const beat = (st, f0, f1, sharp) => {
          if (st < 0) return 0;
          ph += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-st * 30))) / SR;
          return (Math.sin(ph) * Math.exp(-st * 9) + noise * sharp * Math.exp(-st * 40)) * Math.min(1, st / 0.003);
        };
        return (beat(t, 185, 86, 0.35) + beat(t - 0.14, 340, 210, 0.6) + beat(t - 0.28, 195, 82, 0.45)) * 0.85;
      });
    }
  },
  {
    id: "sfx_desi_sitar_twang",
    file: "sfx_desi_sitar_twang.wav",
    name: "Sitar Twist Pluck (Comedy / Reveal)",
    cat: "Hindi / Desi Vibes",
    dur: 0.88,
    desc: "CC0 Karplus-inspired metallic sitar jawari buzz & upward pitch bend for witty Hindi meme punchlines.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.88, ({ t, p }) => {
        const pitchBend = 261.63 + 48 * Math.sin(Math.min(Math.PI, t * 9.5));
        ph += (2 * Math.PI * pitchBend) / SR;
        let harm = 0;
        for (let h = 1; h <= 7; h++) {
          const buz = 0.65 + 0.35 * Math.sin(t * 28 + h);
          harm += Math.sin(ph * h) * (1 / Math.pow(h, 0.85)) * buz;
        }
        const env = Math.min(1, t / 0.006) * Math.exp(-t * 3.1) * (1 - Math.pow(p, 5));
        return (harm / 2.6) * env * 0.85;
      });
    }
  },
  {
    id: "sfx_desi_brass_fanfare",
    file: "sfx_desi_brass_fanfare.wav",
    name: "Desi Band Entry Brass Hit",
    cat: "Hindi / Desi Vibes",
    dur: 0.82,
    desc: "CC0 bold Shaadi-band style heroic trumpet triad for swagger walks, slow-mo sunglasses memes & intros.",
    synth: () => synthBuffer(0.82, ({ t, p }) => {
      const fSet = [293.66, 369.99, 440.0, 587.33];
      let s = 0;
      for (const f of fSet) {
        s += Math.tanh(Math.sin(2 * Math.PI * f * t) * 2.0 + Math.sin(4 * Math.PI * f * t) * 0.9);
      }
      const att = t < 0.09 ? 1 : (t < 0.13 ? 0.25 : 1);
      return (s / 4) * att * Math.min(1, t / 0.015) * (1 - Math.pow(p, 4)) * 0.85;
    })
  },
  {
    id: "sfx_desi_temple_bell",
    file: "sfx_desi_temple_bell.wav",
    name: "Shanti / Ghanti Temple Bell",
    cat: "Hindi / Desi Vibes",
    dur: 1.35,
    desc: "CC0 pure ringing brass bell for 'Gyaan / Enlightenment', sarcastic wisdom, or peaceful irony cuts.",
    synth: () => synthBuffer(1.35, ({ t, p }) => {
      const m = [1, 2.0, 2.98, 4.18, 5.42].reduce((a, r, idx) => a + Math.sin(2 * Math.PI * 988 * r * t) * Math.exp(-t * (2.2 + idx * 1.1)) / (idx + 1), 0);
      return m * Math.min(1, t / 0.003) * (1 - Math.pow(p, 6)) * 0.82;
    })
  },
  {
    id: "sfx_shutter_snap",
    file: "sfx_shutter_snap.wav",
    name: "DSLR Camera Shutter Click",
    cat: "Camera & Tech",
    dur: 0.16,
    desc: "Sharp double-blade DSLR camera mechanical click for freeze frames, polaroids, and flash snaps.",
    synth: () => synthBuffer(0.16, ({ t, noise }) => {
      const blade1 = (noise * 0.7 + Math.sin(2 * Math.PI * 2400 * t) * 0.4) * Math.exp(-t * 110);
      const t2 = Math.max(0, t - 0.038);
      const blade2 = t > 0.038 ? (noise * 0.6 + Math.sin(2 * Math.PI * 1700 * t2) * 0.35) * Math.exp(-t2 * 95) : 0;
      return (blade1 + blade2 * 0.85) * 0.85;
    })
  },
  {
    id: "sfx_camera_burst",
    file: "sfx_camera_burst.wav",
    name: "Rapid 3-Shot Camera Burst",
    cat: "Camera & Tech",
    dur: 0.56,
    desc: "3 rapid-fire DSLR paparazzi shutter snaps for flash photo montages and collage cuts.",
    synth: () => synthBuffer(0.56, ({ t, noise }) => {
      const snap = (st) => st < 0 ? 0 : (noise * 0.68 + Math.sin(2 * Math.PI * 2250 * st) * 0.42) * Math.exp(-st * 92);
      return (snap(t) + snap(t - 0.16) + snap(t - 0.32)) * 0.86;
    })
  },
  {
    id: "sfx_film_wind_click",
    file: "sfx_film_wind_click.wav",
    name: "Polaroid / Old Film Snap",
    cat: "Camera & Tech",
    dur: 0.40,
    desc: "Mechanical camera click + motorized instant film eject whir for vintage Polaroid templates.",
    synth: () => synthBuffer(0.40, ({ t, p, noise }) => {
      const click = (noise * 0.7 + Math.sin(2 * Math.PI * 1900 * t) * 0.4) * Math.exp(-t * 105);
      const whir = t > 0.07 ? (Math.sin(2 * Math.PI * 360 * t) * 0.3 + noise * 0.15) * Math.sin(Math.PI * Math.max(0, (p - 0.18) / 0.82)) : 0;
      return (click + whir * 0.55) * 0.85;
    })
  },
  {
    id: "sfx_tape_stop",
    file: "sfx_tape_stop.wav",
    name: "VHS Tape Stop Slowdown",
    cat: "Camera & Tech",
    dur: 0.55,
    desc: "Pitch-diving cassette/VHS motor brake slowdown for awkward pauses and retro transitions.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.55, ({ p, noise }) => {
        const f = 440 * Math.pow(Math.max(0.06, 1 - p), 1.6);
        ph += (2 * Math.PI * f) / SR;
        const hum = Math.sin(ph) * 0.65 + Math.sin(ph * 2) * 0.25 + noise * 0.08;
        return hum * (1 - Math.pow(p, 3.5)) * 0.85;
      });
    }
  },
  {
    id: "sfx_ui_click",
    file: "sfx_ui_click.wav",
    name: "Crisp Mouse / UI Button Click",
    cat: "Camera & Tech",
    dur: 0.09,
    desc: "Clean tactile software click for SaaS CTA buttons, UI cursor hits, and toggle switches.",
    synth: () => synthBuffer(0.09, ({ t, noise }) => {
      const c1 = Math.sin(2 * Math.PI * 1950 * t) * Math.exp(-t * 140);
      const c2 = Math.sin(2 * Math.PI * 780 * t) * Math.exp(-t * 90);
      const thud = noise * Math.exp(-t * 180) * 0.35;
      return (c1 * 0.45 + c2 * 0.55 + thud) * 0.85;
    })
  },
  {
    id: "sfx_ui_pop",
    file: "sfx_ui_pop.wav",
    name: "Bubble Caption Pop",
    cat: "Camera & Tech",
    dur: 0.14,
    desc: "Woody upward pitch-blip bubble pop built for CaptionKit word pops & Highlightr calls.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.14, ({ t }) => {
        const freq = 320 + 620 * Math.min(1, t / 0.045);
        ph += (2 * Math.PI * freq) / SR;
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 38);
        return Math.sin(ph) * env * 0.85;
      });
    }
  },
  {
    id: "sfx_chime_success",
    file: "sfx_chime_success.wav",
    name: "Glass Notification Chime",
    cat: "Camera & Tech",
    dur: 0.68,
    desc: "Warm dual-note fifth harmonic bell ding for KPI metric milestones, alerts, and badge unlocks.",
    synth: () => synthBuffer(0.68, ({ t, p }) => {
      const fade = 1 - Math.pow(p, 5);
      const n1 = Math.sin(2 * Math.PI * 880 * t) * Math.exp(-t * 6.5);
      const t2 = Math.max(0, t - 0.07);
      const n2 = t > 0.07 ? (Math.sin(2 * Math.PI * 1318.5 * t2) * Math.exp(-t2 * 5.2)) : 0;
      return (n1 * 0.48 + n2 * 0.52) * fade * 0.8;
    })
  },
  {
    id: "sfx_keystroke_tick",
    file: "sfx_keystroke_tick.wav",
    name: "Mechanical Keyboard Tick",
    cat: "Camera & Tech",
    dur: 0.07,
    desc: "Tactile mechanical switch clack tuned for Typewriter cursors, AI prompts, and HUD logs.",
    synth: () => synthBuffer(0.07, ({ t, noise }) => {
      const click = (Math.sin(2 * Math.PI * 3100 * t) * 0.4 + Math.sin(2 * Math.PI * 950 * t) * 0.5) * Math.exp(-t * 160);
      const snap = noise * Math.exp(-t * 210) * 0.55;
      return (click + snap) * 0.85;
    })
  },
  {
    id: "sfx_glitch_zap",
    file: "sfx_glitch_zap.wav",
    name: "Cyber Glitch Data Zap",
    cat: "Camera & Tech",
    dur: 0.24,
    desc: "Stepped FM square-wave data glitch sputter for HUD reveals, cyber cuts, and negative flashes.",
    synth: () => synthBuffer(0.24, ({ t, p, noise }) => {
      const step = Math.floor(t * 72);
      const freq = 220 + ((step * 173) % 1400);
      const sq = Math.sin(2 * Math.PI * freq * t) >= 0 ? 0.5 : -0.5;
      const env = Math.sin(Math.PI * p) * ((step % 3 === 0) ? 1.0 : 0.45);
      return (sq * 0.65 + noise * 0.45) * env * 0.78;
    })
  },
  {
    id: "sfx_paper_rip",
    file: "sfx_paper_rip.wav",
    name: "Crisp Paper Rip & Slide",
    cat: "Doc & Paper",
    dur: 0.28,
    desc: "Filtered textured paper tear — Matches: Mixed Media Collage, Paper Rip Frame, Vox Highlight.",
    synth: () => synthBuffer(0.28, ({ p, noise, prev, lp }) => {
      const hp = noise - prev * 0.82;
      const mlp = lp + 0.32 * (hp - lp);
      const mod = 0.6 + 0.4 * Math.sin(p * 38);
      const env = Math.sin(Math.PI * p) * mod;
      return { s: mlp * env * 0.95, lp: mlp };
    })
  },
  // === EXTRA CAMERA, FILM & RETRO TECH (Template-Matched) ===
  {
    id: "sfx_cam_digicam_flash",
    file: "sfx_cam_digicam_flash.wav",
    name: "2000s Y2K Digicam Focus Beep + Flash Snap",
    cat: "Camera & Tech",
    dur: 0.46,
    desc: "Dual focus-lock chirp + mechanical shutter + flash capacitor whine — Matches: Y2K Digicam Flash, Freeze Pop.",
    synth: () => synthBuffer(0.46, ({ t, noise }) => {
      const beep1 = (t < 0.055) ? Math.sin(2 * Math.PI * 2240 * t) * 0.42 : 0;
      const beep2 = (t >= 0.08 && t < 0.135) ? Math.sin(2 * Math.PI * 2680 * t) * 0.45 : 0;
      const st = Math.max(0, t - 0.18);
      const snap = (t >= 0.18) ? (noise * 0.72 + Math.sin(2 * Math.PI * 2100 * st) * 0.35) * Math.exp(-st * 98) : 0;
      const whine = (t >= 0.18) ? Math.sin(2 * Math.PI * (3400 + st * 4800) * st) * Math.exp(-st * 9) * 0.18 : 0;
      return (beep1 + beep2 + snap + whine) * 0.85;
    })
  },
  {
    id: "sfx_cam_minidv_rec",
    file: "sfx_cam_minidv_rec.wav",
    name: "90s MiniDV Camcorder REC Beep & Tape Load",
    cat: "Camera & Tech",
    dur: 0.62,
    desc: "Camcorder start chime + servo cassette whirl — Matches: 90s MiniDV Camcorder REC, VHS CRT Signal.",
    synth: () => synthBuffer(0.62, ({ t, p, noise }) => {
      const rec = (t < 0.07 || (t >= 0.10 && t < 0.17)) ? Math.sin(2 * Math.PI * 1760 * t) * 0.48 : 0;
      const servo = (t >= 0.22) ? (Math.sin(2 * Math.PI * (240 + 95 * Math.sin(t * 28)) * t) * 0.32 + noise * 0.16) * Math.sin(Math.PI * Math.min(1, (t - 0.22) / 0.4)) : 0;
      return (rec + servo) * (1 - Math.pow(p, 6)) * 0.85;
    })
  },
  {
    id: "sfx_cam_projector_reel",
    file: "sfx_cam_projector_reel.wav",
    name: "35mm Film Projector Reel Clatter",
    cat: "Camera & Tech",
    dur: 1.10,
    desc: "Authentic 18fps-style vintage sprockets flicker & film motor — Matches: Kodak Portra 35mm Film Strip, 12fps Paper.",
    synth: () => synthBuffer(1.10, ({ t, p, noise, lp }) => {
      const clickRate = 18;
      const phase = (t * clickRate) % 1;
      const tick = phase < 0.12 ? (noise * 0.6 + Math.sin(2 * Math.PI * 1400 * t) * 0.35) * Math.exp(-phase * 36) : 0;
      const hum = Math.sin(2 * Math.PI * 112 * t) * 0.12 + Math.sin(2 * Math.PI * 224 * t) * 0.06;
      const nlp = lp + 0.15 * (noise * 0.18 - lp);
      const env = Math.min(1, t / 0.05) * (p > 0.88 ? (1 - p) / 0.12 : 1);
      return { s: (tick + hum + nlp) * env * 0.88, lp: nlp };
    })
  },
  {
    id: "sfx_cam_smpte_beep",
    file: "sfx_cam_smpte_beep.wav",
    name: "SMPTE Film Countdown 1kHz Pop Beep",
    cat: "Camera & Tech",
    dur: 0.42,
    desc: "Broadcast 2-pop 1000Hz sync tone + 35mm optical gate thump — Matches: SMPTE 35mm Countdown Leader.",
    synth: () => synthBuffer(0.42, ({ t, noise }) => {
      const pop = (t < 0.055) ? Math.sin(2 * Math.PI * 1000 * t) * 0.72 : 0;
      const pop2 = (t >= 0.24 && t < 0.28) ? (Math.sin(2 * Math.PI * 1000 * t) * 0.55 + noise * 0.12) : 0;
      return (pop + pop2) * 0.85;
    })
  },
  {
    id: "sfx_tech_winxp_error",
    file: "sfx_tech_winxp_error.wav",
    name: "Retro OS Error Window Alert Chord",
    cat: "Camera & Tech",
    dur: 0.48,
    desc: "Clean-room CC0 classic desktop warning chime — Matches: Windows XP Error Window, Mixed Media.",
    synth: () => synthBuffer(0.48, ({ t, p }) => {
      const f1 = Math.sin(2 * Math.PI * 440 * t);
      const f2 = Math.sin(2 * Math.PI * 554.37 * t);
      const f3 = Math.sin(2 * Math.PI * 659.25 * t) * 0.65;
      const env = Math.min(1, t / 0.006) * Math.exp(-t * 5.8) * (1 - Math.pow(p, 5));
      return ((f1 + f2 + f3) / 2.6) * env * 0.85;
    })
  },
  {
    id: "sfx_tech_receipt_print",
    file: "sfx_tech_receipt_print.wav",
    name: "Thermal Receipt Printer Buzz & Tear",
    cat: "Camera & Tech",
    dur: 0.78,
    desc: "Rapid stepper motor print whine ending in a paper rip — Matches: Thermal Receipt Printout Card.",
    synth: () => synthBuffer(0.78, ({ t, noise, prev }) => {
      const printPart = t < 0.52 ? (Math.sin(2 * Math.PI * (340 + 40 * Math.sin(t * 75)) * t) * 0.36 + (noise - prev * 0.4) * 0.25) * ((Math.sin(t * 95) > -0.3) ? 1 : 0.25) : 0;
      const rip = t >= 0.56 ? (noise - prev * 0.85) * Math.exp(-(t - 0.56) * 14) * 0.95 : 0;
      return (printPart + rip) * 0.85;
    })
  },
  {
    id: "sfx_tech_imessage_send",
    file: "sfx_tech_imessage_send.wav",
    name: "Chat Message Send Swoosh + Pop",
    cat: "Camera & Tech",
    dur: 0.30,
    desc: "Crisp upward bubbly whoosh + reply tap — Matches: Viral iMessage Chat Bubbles, X/Tweet Pop Card.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.30, ({ t }) => {
        const sendF = 480 + 820 * Math.min(1, t / 0.09);
        ph += (2 * Math.PI * sendF) / SR;
        const b1 = t < 0.11 ? Math.sin(ph) * Math.sin(Math.PI * (t / 0.11)) * 0.7 : 0;
        const t2 = t - 0.16;
        const b2 = t2 >= 0 ? Math.sin(2 * Math.PI * (740 + 460 * Math.min(1, t2 / 0.04)) * t2) * Math.exp(-t2 * 28) * 0.75 : 0;
        return (b1 + b2) * 0.86;
      });
    }
  },
  {
    id: "sfx_tech_ios_ping",
    file: "sfx_tech_ios_ping.wav",
    name: "Push Notification Double Glass Ping",
    cat: "Camera & Tech",
    dur: 0.58,
    desc: "Bright clean phone notification chime — Matches: iOS Glass Push Notification, YouTube Subscribe Pill.",
    synth: () => synthBuffer(0.58, ({ t, p }) => {
      const n1 = Math.sin(2 * Math.PI * 1174.66 * t) * Math.exp(-t * 9.5);
      const t2 = Math.max(0, t - 0.09);
      const n2 = t > 0.09 ? Math.sin(2 * Math.PI * 1567.98 * t2) * Math.exp(-t2 * 6.5) : 0;
      return (n1 * 0.52 + n2 * 0.6) * (1 - Math.pow(p, 5)) * 0.82;
    })
  },
  {
    id: "sfx_tech_toggle_switch",
    file: "sfx_tech_toggle_switch.wav",
    name: "UI Toggle Switch Flip (Click-Clack)",
    cat: "Camera & Tech",
    dur: 0.18,
    desc: "Smooth damped tactile switch double-click — Matches: Interactive UI Toggle Switch, SaaS Button Click.",
    synth: () => synthBuffer(0.18, ({ t, noise }) => {
      const c1 = (Math.sin(2 * Math.PI * 1450 * t) * 0.5 + noise * 0.4) * Math.exp(-t * 145);
      const t2 = Math.max(0, t - 0.055);
      const c2 = t > 0.055 ? (Math.sin(2 * Math.PI * 1980 * t2) * 0.55 + noise * 0.35) * Math.exp(-t2 * 130) : 0;
      return (c1 + c2) * 0.86;
    })
  },
  {
    id: "sfx_tech_money_counter",
    file: "sfx_tech_money_counter.wav",
    name: "Metric / KPI Fast Counter Ticks + Ding",
    cat: "Camera & Tech",
    dur: 0.90,
    desc: "Rapid scrolling number-counter ticks ending in a bright milestone bell — Matches: SaaS Dashboard, Liquid Glass HUD, Bar Chart.",
    synth: () => synthBuffer(0.90, ({ t, p }) => {
      let tick = 0;
      if (t < 0.62) {
        const ph = (t * 22) % 1;
        if (ph < 0.14) tick = Math.sin(2 * Math.PI * 1650 * t) * Math.exp(-ph * 45) * 0.55;
      }
      const td = Math.max(0, t - 0.64);
      const ding = t >= 0.64 ? (Math.sin(2 * Math.PI * 1760 * td) * 0.65 + Math.sin(2 * Math.PI * 2637 * td) * 0.3) * Math.exp(-td * 7.5) : 0;
      return (tick + ding) * (1 - Math.pow(p, 6)) * 0.85;
    })
  },
  {
    id: "sfx_tech_radar_ping",
    file: "sfx_tech_radar_ping.wav",
    name: "Cyber Sonar / Radar HUD Sweep Ping",
    cat: "Camera & Tech",
    dur: 0.92,
    desc: "Sci-fi clean metallic submarine/HUD scan ping — Matches: MoGraph Cyber Radar HUD, Hologram Projection, Tracking.",
    synth: () => synthBuffer(0.92, ({ t, p }) => {
      const f = 1320 - 18 * t;
      const body = Math.sin(2 * Math.PI * f * t) * 0.72 + Math.sin(2 * Math.PI * f * 2 * t) * 0.18;
      return body * Math.min(1, t / 0.008) * Math.exp(-t * 3.2) * (1 - Math.pow(p, 5)) * 0.82;
    })
  },
  // === DOCUMENTARY, PAPER & NEWSROOM (Template-Matched) ===
  {
    id: "sfx_doc_marker_swipe",
    file: "sfx_doc_marker_swipe.wav",
    name: "Highlighter Marker Pen Swipe on Paper",
    cat: "Doc & Paper",
    dur: 0.34,
    desc: "Squeaky felt-tip highlighter brush stroke — Matches: Vox / Johnny Harris Highlight, Match-Cut Paper Stack.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.34, ({ t, p, noise, prev, lp }) => {
        const pitch = 920 + 480 * Math.sin(Math.PI * p);
        ph += (2 * Math.PI * pitch) / SR;
        const grit = (noise - prev * 0.75);
        const mlp = lp + 0.25 * (grit - lp);
        const env = Math.pow(Math.sin(Math.PI * p), 0.75);
        return { s: (mlp * 0.65 + Math.sin(ph) * 0.32) * env * 0.85, lp: mlp };
      });
    }
  },
  {
    id: "sfx_doc_page_flip",
    file: "sfx_doc_page_flip.wav",
    name: "Crisp Newspaper / Book Page Turn",
    cat: "Doc & Paper",
    dur: 0.38,
    desc: "Clean fluttering parchment paper swipe — Matches: Vogue Editorial Cover, Torn Paper Frame, Mixed Media.",
    synth: () => synthBuffer(0.38, ({ p, noise, prev, lp }) => {
      const hp = noise - prev * 0.72;
      const mlp = lp + 0.22 * (hp - lp);
      const flutter = Math.sin(p * Math.PI * 1.0) * (0.55 + 0.45 * Math.sin(p * 26));
      return { s: mlp * flutter * 0.92, lp: mlp };
    })
  },
  {
    id: "sfx_doc_news_teletype",
    file: "sfx_doc_news_teletype.wav",
    name: "Breaking News Teletype / Urgent Ticker Burst",
    cat: "Doc & Paper",
    dur: 0.95,
    desc: "Rapid documentary newsroom typewriter telegraph bursts — Matches: Documentary Newsprint Cut, Breaking News Ticker.",
    synth: () => synthBuffer(0.95, ({ t, noise }) => {
      const burst = (t * 16) % 1;
      const hit = burst < 0.16 ? (Math.sin(2 * Math.PI * 2400 * t) * 0.42 + noise * 0.62) * Math.exp(-burst * 38) : 0;
      const bell = t >= 0.78 ? Math.sin(2 * Math.PI * 1980 * (t - 0.78)) * Math.exp(-(t - 0.78) * 12) * 0.65 : 0;
      return (hit + bell) * 0.85;
    })
  },
  {
    id: "sfx_doc_pin_thwack",
    file: "sfx_doc_pin_thwack.wav",
    name: "Detective Board Thumbtack Pin Pop",
    cat: "Doc & Paper",
    dur: 0.19,
    desc: "Sharp corkboard thumbtack push + taut string pluck — Matches: Red String Detective Board, Map Route Pin.",
    synth: () => synthBuffer(0.19, ({ t, noise }) => {
      const cork = (noise * 0.75 + Math.sin(2 * Math.PI * 380 * t) * 0.5) * Math.exp(-t * 58);
      const stringT = Math.max(0, t - 0.04);
      const twang = t >= 0.04 ? Math.sin(2 * Math.PI * 245 * stringT) * Math.exp(-stringT * 18) * 0.55 : 0;
      return (cork + twang) * 0.88;
    })
  },
  {
    id: "sfx_doc_magnates_drone",
    file: "sfx_doc_magnates_drone.wav",
    name: "Dark Documentary Sub Braam & Suspense",
    cat: "Doc & Paper",
    dur: 1.50,
    desc: "Deep cinematic low-brass tension swell for storytelling reveals — Matches: MagnatesMedia 3D Chapter, Lemmino Minimal Doc.",
    synth: () => synthBuffer(1.50, ({ t, p }) => {
      const f = 55;
      const s = Math.tanh(Math.sin(2 * Math.PI * f * t) * 1.9 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.8 + Math.sin(2 * Math.PI * f * 2 * t) * 0.45);
      const env = Math.min(1, t / 0.18) * (1 - Math.pow(p, 2.2));
      return s * env * 0.82;
    })
  },
  {
    id: "sfx_doc_projector_slide",
    file: "sfx_doc_projector_slide.wav",
    name: "Carousel Slide Projector Clack-Click",
    cat: "Doc & Paper",
    dur: 0.36,
    desc: "Mechanical tray slide advancing photo cards — Matches: 3D Vertical Coverflow Ferris Wheel, 3D Orbiting Carousel.",
    synth: () => synthBuffer(0.36, ({ t, noise }) => {
      const c1 = (noise * 0.7 + Math.sin(2 * Math.PI * 960 * t) * 0.45) * Math.exp(-t * 85);
      const t2 = Math.max(0, t - 0.14);
      const c2 = t > 0.14 ? (noise * 0.65 + Math.sin(2 * Math.PI * 1420 * t2) * 0.4) * Math.exp(-t2 * 95) : 0;
      return (c1 + c2) * 0.86;
    })
  },
  {
    id: "sfx_doc_clock_ticking",
    file: "sfx_doc_clock_ticking.wav",
    name: "Suspense Hook Clock Tick-Tock (x4)",
    cat: "Doc & Paper",
    dur: 1.25,
    desc: "Crisp rhythmic clock escapement ticks for high-retention hooks — Matches: Devin Jatho Reel Hook, Chapter Packs.",
    synth: () => synthBuffer(1.25, ({ t, noise }) => {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        const dt = t - k * 0.30;
        if (dt >= 0) {
          const pitch = k % 2 === 0 ? 1850 : 1480;
          sum += (Math.sin(2 * Math.PI * pitch * dt) * 0.55 + noise * 0.55) * Math.exp(-dt * 95);
        }
      }
      return sum * 0.86;
    })
  },
  // === VFX, SCI-FI & CREATOR TRANSITIONS (Template-Matched) ===
  {
    id: "sfx_vfx_saber_ignite",
    file: "sfx_vfx_saber_ignite.wav",
    name: "Saber Neon Energy Blade Ignite + Hum",
    cat: "VFX & Glow",
    dur: 1.15,
    desc: "Plasma laser burst opening into resonant glowing hum — Matches: Saber Ignited Neon Headline, Saber Energy Aura.",
    synth: () => synthBuffer(1.15, ({ t, p, noise }) => {
      const snap = (noise * 0.7 + Math.sin(2 * Math.PI * 380 * t) * 0.6) * Math.exp(-t * 14);
      const humF = 98 + 12 * Math.sin(t * 24);
      const hum = (Math.tanh(Math.sin(2 * Math.PI * humF * t) * 2.1) * 0.5 + Math.sin(2 * Math.PI * humF * 2 * t) * 0.22) * (1 - Math.pow(p, 4));
      return (snap * 0.7 + hum * 0.58) * 0.85;
    })
  },
  {
    id: "sfx_vfx_magic_shimmer",
    file: "sfx_vfx_magic_shimmer.wav",
    name: "Sapphire Lens Flare & Glint Shimmer",
    cat: "VFX & Glow",
    dur: 0.95,
    desc: "Sparkling crystal arpeggio sweep for bright light flares — Matches: Sapphire Glint, Sapphire Lens Flare, Light Sweep Wipe.",
    synth: () => synthBuffer(0.95, ({ t, p }) => {
      const notes = [1046.5, 1318.5, 1568.0, 2093.0, 2637.0];
      let s = 0;
      for (let idx = 0; idx < notes.length; idx++) {
        const dt = t - idx * 0.065;
        if (dt >= 0) s += Math.sin(2 * Math.PI * notes[idx] * dt) * Math.exp(-dt * 4.8) * 0.35;
      }
      return s * (1 - Math.pow(p, 5)) * 0.85;
    })
  },
  {
    id: "sfx_vfx_film_burn",
    file: "sfx_vfx_film_burn.wav",
    name: "Analog Film Burn Light-Leak Sweep",
    cat: "VFX & Glow",
    dur: 0.72,
    desc: "Warm fiery projector burn crackle + organic wash — Matches: Film Burn Light-Leak Cut, 35mm Halation.",
    synth: () => synthBuffer(0.72, ({ t, p, noise, lp }) => {
      const cutoff = 0.03 + Math.sin(Math.PI * p) * 0.25;
      const nlp = lp + cutoff * (noise - lp);
      const crackle = Math.abs(noise) > 0.93 ? noise * 0.85 : 0;
      const warmth = Math.sin(2 * Math.PI * 110 * t) * 0.28;
      const env = Math.sin(Math.PI * p);
      return { s: (nlp * 0.8 + crackle + warmth) * env * 0.88, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_vortex_spin",
    file: "sfx_vfx_vortex_spin.wav",
    name: "360° Whip Spin Helicopter Swoosh",
    cat: "VFX & Glow",
    dur: 0.56,
    desc: "Modulated spinning propeller air-rush — Matches: 360° Whip Spin Cut, Vortex Spin Blur Cut, 3D Orbiting Ring.",
    synth: () => synthBuffer(0.56, ({ p, noise, lp }) => {
      const spinLfo = 0.45 + 0.55 * Math.sin(p * Math.PI * 9);
      const nlp = lp + (0.08 + spinLfo * 0.25) * (noise - lp);
      const env = Math.sin(Math.PI * p);
      return { s: nlp * spinLfo * env * 1.15, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_anime_slash",
    file: "sfx_vfx_anime_slash.wav",
    name: "Anime Impact Katana Slash + Sub Drop",
    cat: "VFX & Glow",
    dur: 0.62,
    desc: "Razor metallic shing slice + bass flash impact — Matches: Anime Impact Frame Burst, Natt Velocity Hit, Negative Flash.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.62, ({ t, p, noise }) => {
        const ring = (Math.sin(2 * Math.PI * 3150 * t) + Math.sin(2 * Math.PI * 4280 * t) * 0.7) * Math.exp(-t * 11) * 0.45;
        ph += (2 * Math.PI * (55 + 220 * Math.exp(-t * 34))) / SR;
        const hit = Math.sin(ph) * Math.exp(-t * 6.5) * 0.8 + noise * Math.exp(-t * 48) * 0.5;
        return (ring + hit) * (1 - Math.pow(p, 5)) * 0.85;
      });
    }
  },
  {
    id: "sfx_vfx_electric_arc",
    file: "sfx_vfx_electric_arc.wav",
    name: "Electric Plasma Spark Crackle",
    cat: "VFX & Glow",
    dur: 0.48,
    desc: "Crisp high-voltage arc buzz — Matches: Tracery Circuit Tracer, Neon Cyber Edge Glow, Metro Media Edit.",
    synth: () => synthBuffer(0.48, ({ t, p, noise }) => {
      const buzz = Math.sin(2 * Math.PI * 120 * t) * 0.45;
      const zap = (Math.sin(t * 280) > 0.3 ? noise * 0.9 : noise * 0.25);
      return (buzz + zap) * Math.sin(Math.PI * p) * 0.82;
    })
  },
  {
    id: "sfx_vfx_map_flight",
    file: "sfx_vfx_map_flight.wav",
    name: "Travel Map Pin Drop + Jet Pass-By",
    cat: "VFX & Glow",
    dur: 0.88,
    desc: "Crisp GPS pin pop followed by airy jet travel whoosh — Matches: MotionKit Animated Travel Map Route, Sam Kolder Travel.",
    synth: () => synthBuffer(0.88, ({ t, p, noise, lp }) => {
      const pin = t < 0.14 ? Math.sin(2 * Math.PI * (760 + 480 * Math.min(1, t / 0.03)) * t) * Math.exp(-t * 26) * 0.7 : 0;
      const airP = Math.max(0, (p - 0.12) / 0.88);
      const nlp = lp + (0.04 + Math.sin(Math.PI * airP) * 0.18) * (noise - lp);
      const jet = t > 0.10 ? (nlp * 0.9 + Math.sin(2 * Math.PI * 130 * t) * 0.18) * Math.sin(Math.PI * airP) : 0;
      return { s: (pin + jet) * 0.86, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_sub_bell",
    file: "sfx_vfx_sub_bell.wav",
    name: "YouTube Subscribe Click + Bell Ring!",
    cat: "VFX & Glow",
    dur: 0.76,
    desc: "Clean mouse click right into iconic bright notification bell ding — Matches: YouTube Subscribe + Bell Pill, MOGRTKit CTA Card.",
    synth: () => synthBuffer(0.76, ({ t, p, noise }) => {
      const clk = t < 0.08 ? (Math.sin(2 * Math.PI * 1850 * t) * 0.55 + noise * 0.45) * Math.exp(-t * 110) : 0;
      const dt = Math.max(0, t - 0.14);
      const bell = t >= 0.14 ? (Math.sin(2 * Math.PI * 1975.5 * dt) * 0.65 + Math.sin(2 * Math.PI * 3951 * dt) * 0.25) * Math.exp(-dt * 4.5) : 0;
      return (clk + bell) * (1 - Math.pow(p, 6)) * 0.86;
    })
  },
  {
    id: "sfx_vfx_heartbeat_thump",
    file: "sfx_vfx_heartbeat_thump.wav",
    name: "Double Cinema Heartbeat Lub-Dub",
    cat: "VFX & Glow",
    dur: 0.75,
    desc: "Warm sub-bass double heart thump — Matches: Optical Zoom-Through Heartbeat, Thriller Hooks.",
    synth: () => synthBuffer(0.75, ({ t }) => {
      const beat = (st, durMul) => st < 0 ? 0 : Math.sin(2 * Math.PI * (42 + 75 * Math.exp(-st * 28)) * st) * Math.exp(-st * durMul);
      return (beat(t, 12) + beat(t - 0.22, 9) * 0.85) * 0.9;
    })
  },
  // === EXTRA CREATOR & MEME ESSENTIALS ===
  {
    id: "sfx_creator_censor_bleep",
    file: "sfx_creator_censor_bleep.wav",
    name: "TV Censor 1kHz BEEEEP!",
    cat: "Meme & Comedy",
    dur: 0.55,
    desc: "Classic clean 1000Hz comedy censor tone for funny beep-outs and bleeped words.",
    synth: () => synthBuffer(0.55, ({ t, p }) => {
      const fade = Math.min(1, t / 0.01) * (p > 0.94 ? (1 - p) / 0.06 : 1);
      return Math.sin(2 * Math.PI * 1000 * t) * fade * 0.68;
    })
  },
  {
    id: "sfx_creator_drum_roll",
    file: "sfx_creator_drum_roll.wav",
    name: "Comedy Rimshot (Ba-Dum-Tss!)",
    cat: "Meme & Comedy",
    dur: 0.68,
    desc: "Crisp 2-tom punch + crash cymbal sizzle for punchlines and dad jokes.",
    synth: () => synthBuffer(0.68, ({ t, p, noise }) => {
      const tom = (st, f) => st < 0 ? 0 : (Math.sin(2 * Math.PI * f * st) * Math.exp(-st * 18) + noise * Math.exp(-st * 45) * 0.45);
      const hit1 = tom(t, 165);
      const hit2 = tom(t - 0.14, 130);
      const dt3 = Math.max(0, t - 0.30);
      const crash = t >= 0.30 ? (noise * 0.78 + Math.sin(2 * Math.PI * 3400 * dt3) * 0.15) * Math.exp(-dt3 * 5.2) : 0;
      return (hit1 + hit2 + crash) * (1 - Math.pow(p, 5)) * 0.85;
    })
  },
  {
    id: "sfx_creator_applause_cheer",
    file: "sfx_creator_applause_cheer.wav",
    name: "Crowd Clapping / Applause Burst",
    cat: "Meme & Comedy",
    dur: 1.40,
    desc: "Warm layered crowd hand-claps for wins, milestones, and celebration cards.",
    synth: () => synthBuffer(1.40, ({ t, p, noise, prev, lp }) => {
      const clapEnv = Math.pow(Math.max(0, Math.sin(t * 52) * Math.sin(t * 37)), 2);
      const nlp = lp + 0.36 * ((noise - prev * 0.5) - lp);
      const swell = Math.sin(Math.PI * p);
      return { s: (nlp * 0.75 + noise * 0.35 * clapEnv) * swell * 0.92, lp: nlp };
    })
  },
  {
    id: "sfx_creator_crickets_awkward",
    file: "sfx_creator_crickets_awkward.wav",
    name: "Awkward Night Crickets Chirp",
    cat: "Meme & Comedy",
    dur: 1.35,
    desc: "Classic 3-chirp cricket night silence for cringe pauses and failed punchlines.",
    synth: () => synthBuffer(1.35, ({ t }) => {
      let s = 0;
      for (let c = 0; c < 3; c++) {
        const dt = t - (0.08 + c * 0.42);
        if (dt >= 0 && dt < 0.24) {
          const pulse = Math.pow(Math.max(0, Math.sin(Math.PI * 4 * (dt / 0.24))), 1.5);
          s += Math.sin(2 * Math.PI * 4250 * dt) * pulse * Math.sin(Math.PI * (dt / 0.24));
        }
      }
      return s * 0.68;
    })
  },
  {
    id: "sfx_creator_vinyl_warp",
    file: "sfx_creator_vinyl_warp.wav",
    name: "Lo-Fi Vinyl Needle Drop + Crackle",
    cat: "Whoosh & Impact",
    dur: 1.25,
    desc: "Warm analog record drop thump + cozy crackle atmosphere — Matches: Spotify Card, Podcast Split, Wong Kar-Wai.",
    synth: () => synthBuffer(1.25, ({ t, p, noise, lp }) => {
      const needle = t < 0.15 ? (Math.sin(2 * Math.PI * 110 * t) * 0.65 + noise * 0.35) * Math.exp(-t * 28) : 0;
      const crackle = Math.abs(noise) > 0.965 ? noise * 0.65 : noise * 0.04;
      const nlp = lp + 0.12 * (noise * 0.08 - lp);
      const fade = Math.min(1, t / 0.04) * (1 - Math.pow(p, 5));
      return { s: (needle + crackle + nlp) * fade * 0.88, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_burning_paper",
    file: "sfx_vfx_burning_paper.wav",
    name: "Crackling Paper Fire Burn",
    cat: "VFX & Glow",
    dur: 1.25,
    desc: "Warm low flame roar layered with crisp paper-ember crackle pops — Matches: Burning Paper Transition & Edge Burn.",
    synth: () => synthBuffer(1.25, ({ t, p, noise, lp }) => {
      const nlp = lp + 0.06 * (noise - lp);
      const crackle = Math.abs(noise) > 0.94 ? noise * (0.75 + 0.25 * Math.sin(t * 280)) : 0;
      const flame = nlp * (1.2 + 0.45 * Math.sin(2 * Math.PI * 3.5 * t));
      const env = Math.sin(Math.PI * Math.pow(p, 0.72)) * (1 - Math.pow(p, 6));
      return { s: (flame * 0.65 + crackle * 0.65) * env * 0.92, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_fire_explosion",
    file: "sfx_vfx_fire_explosion.wav",
    name: "Cinematic Fireball Blast",
    cat: "Whoosh & Impact",
    dur: 1.45,
    desc: "Massive low-end blast shock with roaring fireball tail & scattering debris — Matches: Fireball Explosion Cut & Overlay.",
    synth: () => {
      let ph = 0;
      return synthBuffer(1.45, ({ t, p, noise, lp }) => {
        const freq = 34 + 210 * Math.exp(-t * 16);
        ph += (2 * Math.PI * freq) / SR;
        const sub = Math.sin(ph) * Math.exp(-t * 2.4);
        const nlp = lp + (0.04 + 0.22 * Math.exp(-t * 6)) * (noise - lp);
        const snap = noise * Math.exp(-t * 42) * 0.8;
        const fadeOut = p > 0.80 ? (1 - (p - 0.80) / 0.20) : 1;
        return { s: (sub * 0.85 + nlp * Math.exp(-t * 1.5) * 0.95 + snap * 0.5) * fadeOut * 0.95, lp: nlp };
      });
    }
  },
  {
    id: "sfx_vfx_lightning_crack",
    file: "sfx_vfx_lightning_crack.wav",
    name: "Electric Lightning Snap & Thunder",
    cat: "VFX & Glow",
    dur: 0.85,
    desc: "Razor-sharp electrical arc snap into rolling thunder tail — Matches: Lightning Bolt Strike & Edge Aura.",
    synth: () => synthBuffer(0.85, ({ t, p, noise, lp }) => {
      const nlp = lp + 0.09 * (noise - lp);
      const snap = (Math.sin(2 * Math.PI * 1950 * t) * 0.45 + noise) * Math.exp(-t * 26);
      const buzz = Math.sin(2 * Math.PI * 120 * t) * Math.exp(-t * 12) * 0.4;
      const rumble = nlp * Math.exp(-t * 2.8) * 1.15;
      const fadeOut = p > 0.85 ? (1 - (p - 0.85) / 0.15) : 1;
      return { s: (snap + buzz + rumble) * fadeOut * 0.9, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_glass_shatter",
    file: "sfx_vfx_glass_shatter.wav",
    name: "Crystal Glass Shatter & Shards",
    cat: "VFX & Glow",
    dur: 0.95,
    desc: "Bright multi-modal metallic/glass fracture transient with cascading falling shard tinkles — Matches: Voronoi Shatter Cut.",
    synth: () => synthBuffer(0.95, ({ t, p, noise, prev }) => {
      const hp = noise - prev * 0.9;
      const crack = (hp * 0.75 + Math.sin(2 * Math.PI * 4120 * t) * 0.35 + Math.sin(2 * Math.PI * 6840 * t) * 0.25) * Math.exp(-t * 18);
      let shards = 0;
      for (let k = 0; k < 6; k++) {
        const dt = t - (0.09 + k * 0.11);
        if (dt > 0) shards += Math.sin(2 * Math.PI * (2600 + k * 530) * dt) * Math.exp(-dt * 16) * 0.18;
      }
      return (crack + shards) * (1 - Math.pow(p, 6)) * 0.88;
    })
  },
  {
    id: "sfx_vfx_shockwave_boom",
    file: "sfx_vfx_shockwave_boom.wav",
    name: "Pressurized Shockwave Bass Ring",
    cat: "Whoosh & Impact",
    dur: 1.05,
    desc: "Sub-bass pressure wave drop with tight stereo sweep tail — Matches: Shockwave Distortion Ring & Beat Drops.",
    synth: () => {
      let ph = 0;
      return synthBuffer(1.05, ({ t, p, noise, lp }) => {
        const f = 40 + 160 * Math.exp(-t * 22);
        ph += (2 * Math.PI * f) / SR;
        const nlp = lp + 0.05 * (noise - lp);
        const body = Math.sin(ph) * Math.exp(-t * 3.1);
        const ring = Math.sin(2 * Math.PI * (90 + p * 320) * t) * Math.exp(-t * 4.5) * 0.22;
        const fade = p > 0.84 ? (1 - (p - 0.84) / 0.16) : 1;
        return { s: (body * 0.88 + ring + nlp * Math.exp(-t * 4.0) * 0.4) * fade * 0.94, lp: nlp };
      });
    }
  },
  {
    id: "sfx_vfx_rain_ambience",
    file: "sfx_vfx_rain_ambience.wav",
    name: "Atmospheric Rain & Wind Bed",
    cat: "VFX & Glow",
    dur: 1.80,
    desc: "Gentle steady rain patter and misty wind bed for Rain, Snow, & Atmospheric Mist layers.",
    synth: () => synthBuffer(1.80, ({ t, p, noise, lp, prev }) => {
      const hp = noise - prev * 0.55;
      const nlp = lp + 0.09 * (noise - lp);
      const drop = Math.abs(noise) > 0.975 ? hp * 0.65 : 0;
      const windSwell = 0.65 + 0.35 * Math.sin(2 * Math.PI * 0.45 * t);
      const env = Math.min(1, p / 0.08) * Math.min(1, (1 - p) / 0.12);
      return { s: (nlp * 0.52 * windSwell + hp * 0.16 + drop) * env * 0.82, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_portal_sparks",
    file: "sfx_vfx_portal_sparks.wav",
    name: "Spark Portal Ignite & Swirling Hum",
    cat: "VFX & Glow",
    dur: 1.25,
    desc: "Swirling fiery portal ignition with crackling tangential spark pops — Matches: Blockbuster Spark Portal Ring.",
    synth: () => synthBuffer(1.25, ({ t, p, noise, prev, lp }) => {
      const hp = noise - prev * 0.72;
      const nlp = lp + 0.12 * (noise - lp);
      const swirl = (0.55 + 0.45 * Math.sin(2 * Math.PI * (3.2 + p * 4.0) * t));
      const spark = Math.abs(noise) > 0.945 ? hp * 0.78 : 0;
      const hum = Math.sin(2 * Math.PI * (110 + 40 * p) * t) * 0.22 * swirl;
      const env = Math.min(1, p / 0.10) * (1 - Math.pow(p, 5));
      return { s: (nlp * 0.58 * swirl + hum + spark) * env * 0.9, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_shield_impact",
    file: "sfx_vfx_shield_impact.wav",
    name: "Sci-Fi Energy Shield Deflect Pulse",
    cat: "VFX & Glow",
    dur: 0.75,
    desc: "Resonant sci-fi hexagonal force-field deflect chime & harmonic shimmer — Matches: Hexagonal Force Field.",
    synth: () => synthBuffer(0.75, ({ t, p, noise }) => {
      const pulse = Math.sin(2 * Math.PI * (180 + 380 * Math.exp(-t * 14)) * t) * Math.exp(-t * 6.5);
      const shimmer = (Math.sin(2 * Math.PI * 1120 * t) * 0.25 + Math.sin(2 * Math.PI * 1680 * t) * 0.18) * Math.exp(-t * 4.8);
      const snap = noise * Math.exp(-t * 50) * 0.45;
      return (pulse * 0.7 + shimmer + snap) * (1 - Math.pow(p, 6)) * 0.88;
    })
  },
  {
    id: "sfx_vfx_ash_whoosh",
    file: "sfx_vfx_ash_whoosh.wav",
    name: "Granular Ash Wind Disintegration",
    cat: "VFX & Glow",
    dur: 1.30,
    desc: "Wind-swept sandy ash scatter & shimmering ember crumble — Matches: Directional Ash Disintegration.",
    synth: () => synthBuffer(1.30, ({ t, p, noise, prev, lp }) => {
      const hp = noise - prev * 0.8;
      const nlp = lp + 0.08 * (noise - lp);
      const grain = Math.abs(noise) > 0.92 ? hp * 0.55 : hp * 0.14;
      const wind = nlp * (0.65 + 0.45 * Math.sin(Math.PI * p));
      const env = Math.sin(Math.PI * Math.pow(p, 0.85)) * (1 - Math.pow(p, 6));
      return { s: (wind + grain * (0.4 + 0.6 * p)) * env * 0.9, lp: nlp };
    })
  },
  {
    id: "sfx_vfx_muzzle_shot",
    file: "sfx_vfx_muzzle_shot.wav",
    name: "Ballistic Muzzle Crack & Tail",
    cat: "Whoosh & Impact",
    dur: 0.68,
    desc: "Crisp high-transient ballistic crack into heavy action tail — Matches: Ballistic Muzzle Flash Pro.",
    synth: () => {
      let ph = 0;
      return synthBuffer(0.68, ({ t, p, noise, prev, lp }) => {
        const f = 55 + 260 * Math.exp(-t * 36);
        ph += (2 * Math.PI * f) / SR;
        const hp = noise - prev * 0.65;
        const nlp = lp + 0.07 * (noise - lp);
        const crack = hp * Math.exp(-t * 48) * 0.95;
        const punch = Math.sin(ph) * Math.exp(-t * 14) * 0.82;
        const tail = nlp * Math.exp(-t * 4.2) * 0.55;
        return { s: (crack + punch + tail) * (1 - Math.pow(p, 6)) * 0.95, lp: nlp };
      });
    }
  },
  {
    id: "sfx_brand_fizz_pour",
    file: "sfx_brand_fizz_pour.wav",
    name: "Bottle Pop & Cold Carbonation Fizz",
    cat: "Camera & Tech",
    dur: 1.10,
    desc: "Crisp cap pop followed by sparkling cold soda bubbles — Matches: Macro Beverage Condensation & Coca-Cola Packshot.",
    synth: () => synthBuffer(1.10, ({ t, p, noise, prev }) => {
      const hp = noise - prev * 0.92;
      const capPop = t < 0.08 ? Math.sin(2 * Math.PI * (240 + 480 * Math.exp(-t * 60)) * t) * Math.exp(-t * 45) * 0.85 : 0;
      const fizzEnv = t > 0.05 ? Math.sin(Math.PI * ((t - 0.05) / 1.05)) : 0;
      const bubble = Math.abs(noise) > 0.93 ? Math.sin(2 * Math.PI * (1800 + (noise * 1200)) * t) * 0.25 : 0;
      return (capPop + (hp * 0.36 + bubble) * fizzEnv) * (1 - Math.pow(p, 6)) * 0.88;
    })
  },
  {
    id: "sfx_brand_crunch_hit",
    file: "sfx_brand_crunch_hit.wav",
    name: "Commercial Snack Crunch & Pop",
    cat: "Meme & Comedy",
    dur: 0.58,
    desc: "Crisp multi-snap potato chip crunch into bright brand pop — Matches: Lay's High-Speed Snack Burst Ad.",
    synth: () => synthBuffer(0.58, ({ t, p, noise, prev }) => {
      const hp = noise - prev * 0.85;
      const bite1 = t < 0.22 ? hp * Math.pow(Math.max(0, Math.sin(t * 95)), 2) * Math.exp(-t * 7) : 0;
      const bite2 = (t >= 0.14 && t < 0.38) ? hp * Math.pow(Math.max(0, Math.sin((t - 0.14) * 115)), 2) * Math.exp(-(t - 0.14) * 8) : 0;
      const ding = t >= 0.28 ? Math.sin(2 * Math.PI * 1320 * (t - 0.28)) * Math.exp(-(t - 0.28) * 14) * 0.35 : 0;
      return (bite1 * 0.85 + bite2 * 0.9 + ding) * (1 - Math.pow(p, 5)) * 0.9;
    })
  }
];

const catalog = [];
for (const pk of PACKS) {
  const outPath = path.join(SFX_DIR, pk.file);
  const samples = pk.synth();
  writeWavMono(outPath, samples);
  catalog.push({
    id: pk.id,
    file: pk.file,
    name: pk.name,
    category: pk.cat,
    durationSec: pk.dur,
    license: "CC0 (Procedural Studio Synth)",
    desc: pk.desc,
    localPath: outPath.replace(/\\/g, "/"),
    audioUrl: `/api/sfx/file?name=${encodeURIComponent(pk.file)}`
  });
}
fs.writeFileSync(path.join(SFX_DIR, "manifest.json"), JSON.stringify(catalog, null, 2), "utf8");
console.log(`Generated ${catalog.length} CC0 SFX .wav files -> ${SFX_DIR}`);
