/*
 * SINYAL — audio.js
 * Memadukan aset audio nyata (backsound.mp3 untuk BGM in-game, call-in.mp3 untuk
 * notifikasi ortu & telepon masuk) dengan SFX sintetis Web Audio API.
 */
(function (root) {
  'use strict';
  var S = (root.SINYAL = root.SINYAL || {});
  var ctx = null;
  var muted = false;
  var ringTimer = null;

  var BGM_VOL = 0.32;
  var BGM_DUCK_VOL = 0.1;
  var bgmAudio = null;
  var bgmWanted = false;
  var bgmDucked = false;
  var callAudio = null;
  var isRinging = false;

  function ac() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) { /* abaikan */ }
    }
    return ctx;
  }

  function ensureBgm() {
    if (bgmAudio || typeof root.Audio === 'undefined') return bgmAudio;
    try {
      bgmAudio = new root.Audio('assets/audio/backsound.mp3');
      bgmAudio.loop = true;
      bgmAudio.preload = 'auto';
      bgmAudio.volume = bgmDucked ? BGM_DUCK_VOL : BGM_VOL;
    } catch (e) {
      bgmAudio = null;
    }
    return bgmAudio;
  }

  function ensureCallAudio() {
    if (callAudio || typeof root.Audio === 'undefined') return callAudio;
    try {
      callAudio = new root.Audio('assets/audio/call-in.mp3');
      callAudio.preload = 'auto';
      callAudio.volume = 0.72;
    } catch (e) {
      callAudio = null;
    }
    return callAudio;
  }

  function tryPlayBgm() {
    if (!bgmWanted || muted) return;
    var a = ensureBgm();
    if (!a) return;
    a.volume = bgmDucked ? BGM_DUCK_VOL : BGM_VOL;
    if (a.paused) {
      var p = a.play();
      if (p && typeof p.catch === 'function') p.catch(function () { /* menunggu gestur user */ });
    }
  }

  // Pastikan AudioContext & BGM terbuka sejak interaksi pertama pemain
  if (root.document) {
    var unlockAudio = function () {
      ac();
      tryPlayBgm();
    };
    root.document.addEventListener('pointerdown', unlockAudio, { passive: true });
    root.document.addEventListener('keydown', unlockAudio, { passive: true });
  }

  function tone(freq, dur, when, vol, type) {
    var c = ac();
    if (!c || muted) return;
    var t = c.currentTime + (when || 0);
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.1, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function chord(freqs, dur, vol, type, step) {
    freqs.forEach(function (f, i) {
      tone(f, dur, i * (step || 0.04), vol || 0.055, type || 'sine');
    });
  }

  function fallbackRing(isUrgent) {
    var notes = isUrgent ? [880, 1046, 880, 1175] : [659, 784, 988, 784, 659, 880];
    var burst = function () {
      notes.forEach(function (f, i) {
        tone(f, 0.13, i * 0.11, 0.085, 'triangle');
      });
    };
    burst();
    ringTimer = setInterval(burst, 1550);
  }

  S.audio = {
    // BGM in-game memakai assets/audio/backsound.mp3
    startBgm: function () {
      bgmWanted = true;
      tryPlayBgm();
    },
    stopBgm: function () {
      bgmWanted = false;
      if (bgmAudio) {
        try { bgmAudio.pause(); bgmAudio.currentTime = 0; } catch (e) { /* abaikan */ }
      }
    },
    duckBgm: function (duck) {
      bgmDucked = !!duck;
      if (bgmAudio) bgmAudio.volume = bgmDucked ? BGM_DUCK_VOL : BGM_VOL;
    },

    click: function () { tone(620, 0.055, 0, 0.06, 'triangle'); },
    select: function () { tone(740, 0.05, 0, 0.05, 'sine'); },
    typeKey: function () { tone(420 + Math.random() * 140, 0.03, 0, 0.035, 'triangle'); },
    good: function () { tone(880, 0.08, 0, 0.08); tone(1320, 0.12, 0.07, 0.065); },
    bad: function () { tone(230, 0.14, 0, 0.08, 'sawtooth'); tone(175, 0.18, 0.08, 0.07, 'triangle'); },

    // Notifikasi pesan masuk (chime singkat sintetis; call-in.mp3 khusus telepon masuk)
    notif: function () {
      if (muted || isRinging) return;
      tone(988, 0.08, 0, 0.07);
      tone(1318, 0.14, 0.09, 0.065);
    },

    // Suara khusus tombol Chat & Dock Aksi
    chatSend: function () { tone(784, 0.07, 0, 0.065); tone(1046, 0.11, 0.06, 0.065); },
    chatSkip: function () { tone(392, 0.08, 0, 0.055, 'triangle'); tone(311, 0.1, 0.06, 0.045, 'triangle'); },

    action: function (id) {
      if (id === 'kerja') chord([523, 659, 784], 0.11, 0.06, 'triangle', 0.05);
      else if (id === 'freelance') chord([440, 554, 659, 880], 0.14, 0.055, 'triangle', 0.05);
      else if (id === 'nongkrong') chord([587, 740, 880], 0.18, 0.055, 'sine', 0.06);
      else if (id === 'istirahat') chord([523, 440, 349], 0.25, 0.055, 'sine', 0.09);
      else if (id === 'telepon') {
        tone(440, 0.14, 0, 0.06, 'sine');
        tone(440, 0.14, 0.2, 0.06, 'sine');
      } else {
        S.audio.click();
      }
    },

    // Nada dering panggilan masuk memakai assets/audio/call-in.mp3
    ring: function (isUrgent) {
      S.audio.stopRing();
      isRinging = true;
      S.audio.duckBgm(true);
      if (muted) return;
      var a = ensureCallAudio();
      if (a) {
        try {
          a.loop = true;
          a.volume = isUrgent ? 0.85 : 0.72;
          a.currentTime = 0;
          var p = a.play();
          if (p && typeof p.catch === 'function') {
            p.catch(function () { if (isRinging) fallbackRing(isUrgent); });
          }
          return;
        } catch (e) { /* fallback ke tone */ }
      }
      fallbackRing(isUrgent);
    },

    stopRing: function () {
      isRinging = false;
      if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
      if (callAudio) {
        try { callAudio.pause(); callAudio.currentTime = 0; } catch (e) { /* abaikan */ }
      }
      S.audio.duckBgm(false);
    },

    callAnswer: function () {
      S.audio.stopRing();
      S.audio.duckBgm(true);
      chord([587, 880], 0.12, 0.07, 'sine', 0.06);
    },
    callEnd: function () {
      S.audio.stopRing();
      tone(440, 0.08, 0, 0.05, 'sine');
      tone(330, 0.12, 0.07, 0.05, 'sine');
    },
    callIgnore: function () {
      S.audio.stopRing();
      tone(340, 0.09, 0, 0.06, 'triangle');
      tone(260, 0.16, 0.09, 0.055, 'triangle');
    },

    heartbeat: function () {
      tone(88, 0.08, 0, 0.08, 'sine');
      tone(72, 0.1, 0.14, 0.06, 'sine');
    },
    flatline: function () { tone(980, 2.4, 0, 0.055, 'sine'); },

    ending: function (n) {
      if (n === 1) chord([293, 349, 440], 0.9, 0.05, 'sine', 0.16);       // D minor (dingin)
      else if (n === 2) chord([330, 392, 494, 587], 1.0, 0.05, 'sine', 0.14); // Em7 (bittersweet)
      else chord([349, 440, 523, 659], 1.1, 0.055, 'sine', 0.14);           // Fmaj7 (hangat pagi)
    },

    setMuted: function (m) {
      muted = !!m;
      if (muted) {
        S.audio.stopRing();
        if (bgmAudio) {
          try { bgmAudio.pause(); } catch (e) { /* abaikan */ }
        }
      } else {
        tryPlayBgm();
      }
    },
    isMuted: function () { return muted; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
