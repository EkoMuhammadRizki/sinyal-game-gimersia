/*
 * SINYAL — main.js
 * Alur layar: Judul → Prolog → Bab 1 (7 hari) → Bab 2 (Kabar) → Bab 3 (Perjalanan) → Ending.
 * Parameter URL:
 *   ?debug=1          tampilkan stat tersembunyi (kesehatan ibu, info, skor Bab 3)
 *   ?scene=<nama>     lompat ke layar tertentu untuk screenshot:
 *                     title, day, call, activecall, minigame, bab2, bab3, ending1, ending2, ending3
 *   ?mg=<mode>        paksa mode minigame: type, target, sort
 */
(function (root) {
  'use strict';
  var S = root.SINYAL;
  var C = S.config, D = S.data, L = S.logic;
  var doc = root.document;

  var screen = doc.getElementById('screen');
  var bgLayer = doc.getElementById('bgLayer');
  var overlayEl = doc.getElementById('overlay');
  var toastEl = doc.getElementById('toast');
  var debugEl = doc.getElementById('debug');
  var params = new URLSearchParams(root.location.search);
  var DEBUG = params.get('debug') === '1';

  var G = {
    s: null,
    missed: [],
    heartbeat: null,
    phone: null,         // null | { mode: 'chat' | 'incoming' | 'active', ... }
    notifPlayed: {},     // { day: true }
    callTimer: null,
    subTimer: null,
    phoneCloseTimer: null
  };

  // ---------- util ----------
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rp(n) { return 'Rp' + Math.round(n) + 'rb'; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function formatDuration(sec) { return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60); }
  function slotClock(slot) { return slot === 1 ? '08:15' : slot === 2 ? '14:30' : '21:10'; }

  function clearPhoneTimers() {
    if (G.callTimer) { clearInterval(G.callTimer); G.callTimer = null; }
    if (G.subTimer) { clearTimeout(G.subTimer); G.subTimer = null; }
    if (G.phoneCloseTimer) { clearTimeout(G.phoneCloseTimer); G.phoneCloseTimer = null; }
  }

  function updateBackdrop(mode) {
    if (!bgLayer || !S.art) return;
    bgLayer.innerHTML = S.art.backdrop(G.s, mode);
  }
  function set(html, mode) {
    stopHeartbeat();
    clearPhoneTimers();
    updateBackdrop(mode);
    screen.innerHTML = html;
    screen.scrollTop = 0;
    updateDebug();
  }
  function on(sel, fn) {
    var els = screen.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) els[i].addEventListener('click', fn);
  }
  function overlay(html, bind) {
    overlayEl.innerHTML = '<div class="sheet">' + html + '</div>';
    overlayEl.classList.remove('hidden');
    if (bind) bind(overlayEl);
    updateDebug();
  }
  function closeOverlay() { overlayEl.classList.add('hidden'); overlayEl.innerHTML = ''; }
  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.add('hidden'); }, 2400);
  }
  function storeGet(k) { try { return JSON.parse(root.localStorage.getItem(k)); } catch (e) { return null; } }
  function storeSet(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } }
  function unlocked() { return storeGet('sinyal.endings') || []; }
  function unlock(n) { var u = unlocked(); if (u.indexOf(n) < 0) { u.push(n); storeSet('sinyal.endings', u); } }

  function updateDebug() {
    if (!DEBUG || !G.s) return;
    var s = G.s;
    debugEl.classList.remove('hidden');
    debugEl.textContent = 'DEBUG · bab:' + s.chapter + ' hari:' + s.day + ' slot:' + s.slot +
      ' | ikatan:' + s.ikatan + ' kesehatanIbu:' + s.kesehatanIbu + ' (' + L.tier(s) + ')' +
      ' info:' + s.infoIbu + ' angkat:' + s.panggilanTerjawab + ' abaikan:' + s.panggilanTakTerjawab +
      ' | pulangCepat:' + s.pulangCepat + ' jam:' + s.jamPerjalanan + ' skorBab3:' + s.bab3Skor +
      ' | prediksi ending:' + L.computeEnding(s);
  }

  function heartColor(v) {
    var sat = Math.round(10 + v * 0.75);
    var light = Math.round(62 - v * 0.12);
    return 'hsl(350,' + sat + '%,' + light + '%)';
  }

  function bar(label, v, cls, isLow) {
    return '<div class="stat"><span>' + label + '</span><div class="meter ' + cls + (isLow ? ' low' : '') + '"><i style="width:' + v + '%"></i></div></div>';
  }

  function photoClueText(t) {
    if (t === 'sehat') return 'Kondisi ibu masih terlihat hangat';
    if (t === 'lemah') return 'Foto terasa sedikit pucat';
    return 'Foto tampak redup';
  }

  function callerName(call) { return call && call.from === 'pakrt' ? 'Pak RT' : 'Ibu'; }

  // ---------- Judul & prolog ----------
  function showTitle() {
    G.s = null;
    G.phone = null;
    G.notifPlayed = {};
    S.audio.stopRing();
    closeOverlay();
    set(
      '<section class="title-screen">' +
        '<div class="title-hero">' +
          '<div class="title-signal" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
          '<h1>SINYAL</h1>' +
          '<p class="subtitle">sebuah gim tentang pulang</p>' +
          '<div class="row">' +
            '<button class="btn btn-primary btn-lg" id="bStart">Mulai</button>' +
            '<button class="btn btn-ghost" id="bGallery">Ending terbuka (' + unlocked().length + '/3)</button>' +
          '</div>' +
          '<p class="credit">Gimersia Inspire 2026 · prototipe v' + esc(C.version) + '</p>' +
        '</div>' +
        '<div class="prolog-preview">' +
          '<img class="prolog-thumb" src="assets/art/raka-kerja.png" alt="Raka bekerja di malam kota">' +
          '<div class="chapter-tag">Bab 1 — Kota: "Nanti Aja"</div>' +
          D.prolog.slice(0, 3).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
        '</div>' +
      '</section>'
    );
    on('#bStart', function () { S.audio.click(); S.audio.startBgm(); startGame(); });
    on('#bGallery', function () { S.audio.click(); showGallery(); });
  }

  function startGame() {
    G.s = L.newState();
    G.missed = [];
    G.phone = null;
    G.notifPlayed = {};
    S.audio.startBgm();
    showPrologue(0);
  }

  function showPrologue(i) {
    var lines = D.prolog.slice(0, i + 1).map(function (l) { return '<p class="fade-in">' + esc(l) + '</p>'; }).join('');
    var last = i >= D.prolog.length - 1;
    set(
      '<section class="story">' +
        '<div class="chapter-tag">Bab 1 — Kota: "Nanti Aja"</div>' +
        lines +
        '<button class="btn btn-primary" id="bNext">' + (last ? 'Mulai hari pertama' : 'Lanjut') + '</button>' +
      '</section>'
    );
    on('#bNext', function () { S.audio.click(); if (last) showDay(); else showPrologue(i + 1); });
  }

  function ensureDailyChatLog(s, day, tier) {
    if (!s || !day || !day.notif) return;
    s.chatHistory = s.chatHistory || [];
    var exists = s.chatHistory.some(function (item) {
      return item.day === s.day && item.type === 'in';
    });
    if (!exists) {
      s.chatHistory.push({
        day: s.day,
        slotName: C.slotNames[s.slot - 1],
        type: 'in',
        from: day.notif.from,
        text: day.notif.teks[tier],
        time: slotClock(s.slot)
      });
    }
  }

  function pushMissedToHistory(s, fromName) {
    if (!s) return;
    s.chatHistory = s.chatHistory || [];
    s.chatHistory.push({
      day: s.day,
      type: 'missed',
      text: 'Panggilan tak terjawab dari ' + fromName
    });
  }

  // ---------- Render Smartphone Frame (Messenger / Incoming Call / Active Call) ----------
  function renderSmartphone(s, day, tier) {
    var p = G.phone;
    if (!p) return '';
    var clock = slotClock(s.slot);
    var inner = '';
    var panelCls = 'phone-panel' + (p.mode === 'incoming' ? ' ringing' : '');

    if (p.mode === 'chat') {
      ensureDailyChatLog(s, day, tier);
      var sender = (day.notif && day.notif.from) || 'Ibu';
      var senderKey = sender === 'Pak RT' ? 'pakrt' : 'ibu';
      var avatar = S.art ? S.art.callerPortrait(senderKey, tier) : esc(sender.charAt(0));
      var chatStatus = s.chatHandled && s.chatHandled[s.day];
      var canReplyChat = !!(day.notif && !chatStatus);
      var canCallIbu = L.canDo(s, 'telepon').ok;

      var history = s.chatHistory || [];
      var lastDay = 0;
      var threadHtml = history.map(function (item) {
        var sep = '';
        if (item.day !== lastDay) {
          lastDay = item.day;
          sep = '<div class="sp-date-pill">Hari ' + item.day + (item.slotName ? ' · ' + item.slotName : '') + '</div>';
        }
        if (item.type === 'in') {
          return sep + '<div class="sp-msg sp-msg-in"><b>' + esc(item.from) + '</b><span>' + esc(item.text) + '</span><span class="sp-msg-meta">' + esc(item.time || clock) + '</span></div>';
        }
        if (item.type === 'out') {
          return sep + '<div class="sp-msg sp-msg-out"><span>' + esc(item.text) + '</span><span class="sp-msg-meta">' + esc(item.time || clock) + ' ✓✓</span></div>';
        }
        if (item.type === 'skip') {
          return sep + '<div class="sp-msg-skipped">' + esc(item.text) + '</div>';
        }
        return sep + '<div class="sp-msg-missed">' + esc(item.text) + '</div>';
      }).join('');

      if (!threadHtml) {
        threadHtml = '<div class="sp-date-pill">Hari ' + s.day + ' · ' + C.slotNames[s.slot - 1] + '</div>' +
          '<div class="sp-msg-skipped">Belum ada pesan baru hari ini.</div>';
      }

      var footerHtml = '';
      if (p.replySent) {
        footerHtml =
          '<div class="sp-chat-hint">Pesan perhatian terkirim ke ' + esc(sender) + '…</div>' +
          '<div class="chat-actions">' +
            '<button type="button" class="chat-btn-reply" disabled>BALAS</button>' +
            '<button type="button" class="chat-btn-skip" disabled>NANTI SAJA</button>' +
          '</div>';
      } else if (canReplyChat) {
        footerHtml =
          '<div class="sp-chat-hint">Pilih tanggapan untuk pesan hari ini</div>' +
          '<div class="chat-actions">' +
            '<button type="button" class="chat-btn-reply" id="bChatReply">BALAS</button>' +
            '<button type="button" class="chat-btn-skip" id="bChatSkip">NANTI SAJA</button>' +
          '</div>';
      } else {
        footerHtml =
          '<div class="sp-chat-hint">Hubungi ibu langsung (memakai 1 slot waktu)</div>' +
          '<button type="button" class="sp-call-ibu-btn" id="bDialIbu"' + (canCallIbu ? '' : ' disabled') + '>📞 Telepon Ibu (1 slot)</button>';
      }

      inner =
        '<div class="sp-chat-header">' +
          '<div class="sp-avatar">' + avatar + '</div>' +
          '<div class="sp-contact"><b>' + esc(sender) + '</b><small>' + (p.replySent ? 'Terkirim' : (canReplyChat ? 'Online · pesan baru' : 'Riwayat pesan')) + '</small></div>' +
          (canReplyChat ? '<span class="sp-badge">1</span>' : '') +
          (!p.replySent ? '<button type="button" class="sp-close-btn" id="bPhoneClose" aria-label="Tutup ponsel">✕</button>' : '') +
        '</div>' +
        '<div class="sp-chat-body" id="spChatBody">' + threadHtml + '</div>' +
        '<div class="sp-chat-footer">' + footerHtml + '</div>';
    } else if (p.mode === 'incoming') {
      var name = callerName(p.call);
      var portrait = S.art ? S.art.callerPortrait(p.call.from, tier) : esc(name.charAt(0));
      var note = p.call.from === 'pakrt'
        ? 'Kabar mendadak dari kampung.'
        : 'Kalau diangkat, kegiatanmu saat ini terganggu.';
      inner =
        '<div class="sp-call-screen incoming">' +
          '<div class="sp-call-top">' +
            '<div class="sp-call-avatar ringing-pulse">' + portrait + '</div>' +
            '<div class="sp-call-name">' + esc(name) + '</div>' +
            '<div class="sp-call-status">Panggilan suara masuk…</div>' +
            '<div class="sp-call-note">' + esc(note) + '</div>' +
          '</div>' +
          '<div class="swipe-wrap">' +
            '<div class="swipe-hint">Geser ikon HP ke kanan (Angkat) atau kiri (Tolak)</div>' +
            '<div class="swipe-track" id="swipeTrack">' +
              '<button type="button" class="swipe-zone swipe-zone-decline" id="bCallDecline" aria-label="Tolak panggilan">✕</button>' +
              '<div class="swipe-arrows" aria-hidden="true"><span>‹‹</span><span>››</span></div>' +
              '<button type="button" class="swipe-thumb" id="swipeThumb" aria-label="Geser panggilan: panah kanan untuk angkat, panah kiri untuk tolak">📞</button>' +
              '<button type="button" class="swipe-zone swipe-zone-answer" id="bCallAnswer" aria-label="Angkat panggilan">📞</button>' +
            '</div>' +
            '<div class="swipe-labels"><span class="lbl-no">Tolak</span><span class="lbl-ok">Angkat</span></div>' +
          '</div>' +
        '</div>';
    } else if (p.mode === 'active') {
      var aName = p.name || 'Ibu';
      var aPortrait = S.art ? S.art.callerPortrait(p.from || 'ibu', tier) : esc(aName.charAt(0));
      inner =
        '<div class="sp-call-screen active">' +
          '<div class="sp-call-top">' +
            '<div class="sp-call-avatar active-pulse">' + aPortrait + '</div>' +
            '<div class="sp-call-name">' + esc(aName) + '</div>' +
            '<div class="sp-call-status">Sedang terhubung…</div>' +
            '<div class="sp-call-timer" id="spCallTimer">00:00</div>' +
          '</div>' +
          '<div class="sp-call-controls">' +
            '<div class="sp-call-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
            '<button type="button" class="sp-end-btn" id="bEndCall">Akhiri Telepon</button>' +
          '</div>' +
        '</div>';
    }

    return '<aside class="' + panelCls + '" id="phonePanel" aria-label="Layar Smartphone">' +
      '<div class="sp-screen">' +
        '<div class="sp-statusbar">' +
          '<span>' + clock + '</span>' +
          '<span class="sp-notch" aria-hidden="true"></span>' +
          '<span class="sp-icons" aria-hidden="true">▲▲▲ 84%</span>' +
        '</div>' +
        inner +
      '</div>' +
      '<div class="sp-homebar" aria-hidden="true"></div>' +
    '</aside>';
  }

  function renderSubtitleBar() {
    if (!G.phone || G.phone.mode !== 'active') return '';
    return '<div class="call-subtitle-bar" id="callSubtitleBar" role="status" aria-live="polite">' +
      '<div class="call-subtitle-head"><span id="subSpeaker">Telepon</span></div>' +
      '<div class="call-subtitle-text" id="subText">Menyambungkan…</div>' +
      '<div class="call-subtitle-dots" id="subDots" aria-hidden="true"></div>' +
    '</div>';
  }

  function bindSwipeCall(onDecision) {
    var track = screen.querySelector('#swipeTrack');
    var thumb = screen.querySelector('#swipeThumb');
    var btnDecline = screen.querySelector('#bCallDecline');
    var btnAnswer = screen.querySelector('#bCallAnswer');
    var liveRegion = screen.querySelector('#swipeLive');
    if (!track || !thumb) return;

    var resolved = false;
    var dragging = false;
    var startX = 0;
    var currentDx = 0;
    var maxOffset = 74;

    function announce(msg) {
      if (!liveRegion) return;
      liveRegion.textContent = msg;
      setTimeout(function () { if (liveRegion) liveRegion.textContent = ''; }, 1000);
    }

    function decide(outcome) {
      if (resolved) return;
      resolved = true;
      announce(outcome === 'angkat' ? 'Panggilan diangkat.' : 'Panggilan ditolak.');
      onDecision(outcome);
    }

    function updateThumb(dx) {
      var clamped = Math.max(-maxOffset, Math.min(maxOffset, dx));
      currentDx = clamped;
      thumb.style.transform = 'translate(calc(-50% + ' + clamped + 'px), -50%)';
      thumb.classList.toggle('toward-answer', clamped > 22);
      thumb.classList.toggle('toward-decline', clamped < -22);
    }

    function resetThumb() {
      currentDx = 0;
      thumb.classList.remove('dragging', 'toward-answer', 'toward-decline');
      thumb.style.transform = 'translate(-50%, -50%)';
    }

    thumb.addEventListener('pointerdown', function (ev) {
      if (resolved || ev.button !== 0) return;
      dragging = true;
      startX = ev.clientX;
      maxOffset = Math.max(52, (track.clientWidth - thumb.offsetWidth) / 2 - 6);
      thumb.classList.add('dragging');
      try { thumb.setPointerCapture(ev.pointerId); } catch (e) { /* abaikan */ }
    });

    thumb.addEventListener('pointermove', function (ev) {
      if (!dragging || resolved) return;
      if (thumb.hasPointerCapture && !thumb.hasPointerCapture(ev.pointerId)) return;
      updateThumb(ev.clientX - startX);
    });

    function finishDrag() {
      if (!dragging || resolved) return;
      dragging = false;
      var threshold = maxOffset * 0.62;
      if (currentDx >= threshold) decide('angkat');
      else if (currentDx <= -threshold) decide('abaikan');
      else resetThumb();
    }

    thumb.addEventListener('pointerup', finishDrag);
    thumb.addEventListener('pointercancel', finishDrag);
    thumb.addEventListener('lostpointercapture', finishDrag);

    // Aksesibilitas keyboard: panah kanan = angkat, panah kiri = tolak
    thumb.addEventListener('keydown', function (ev) {
      if (resolved) return;
      if (ev.key === 'ArrowRight') { ev.preventDefault(); decide('angkat'); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); decide('abaikan'); }
    });

    // Klik langsung pada tombol zona kiri/kanan sebagai alternatif non-drag
    if (btnDecline) btnDecline.addEventListener('click', function () { decide('abaikan'); });
    if (btnAnswer) btnAnswer.addEventListener('click', function () { decide('angkat'); });
  }

  function startActiveCallPlayback(phoneState) {
    var timerEl = screen.querySelector('#spCallTimer');
    var speakerEl = screen.querySelector('#subSpeaker');
    var textEl = screen.querySelector('#subText');
    var dotsEl = screen.querySelector('#subDots');
    var endBtn = screen.querySelector('#bEndCall');

    var seconds = 0;
    var lines = phoneState.subtitles && phoneState.subtitles.length
      ? phoneState.subtitles
      : [{ speaker: phoneState.name || 'Ibu', text: 'Sambungan telepon berlangsung.' }];
    var idx = 0;
    var ended = false;

    function finishCall() {
      if (ended) return;
      ended = true;
      clearPhoneTimers();
      S.audio.callEnd();
      var doneCb = phoneState.onComplete;
      G.phone = null;
      var panel = screen.querySelector('#phonePanel');
      if (panel) panel.classList.add('phone-closing');
      G.phoneCloseTimer = setTimeout(function () {
        if (doneCb) doneCb();
      }, 220);
    }

    function renderLine(i) {
      if (ended || !textEl || !speakerEl) return;
      var item = lines[i];
      speakerEl.textContent = item.speaker || phoneState.name || 'Telepon';
      textEl.textContent = item.text;
      textEl.classList.toggle('is-hint', item.speaker === 'Petunjuk' || item.speaker === 'Narasi');
      // Restart animasi fade-in lembut tiap pergantian baris
      textEl.style.animation = 'none';
      void textEl.offsetWidth;
      textEl.style.animation = '';

      if (dotsEl) {
        dotsEl.innerHTML = lines.map(function (_, k) {
          var cls = k < i ? 'done' : (k === i ? 'now' : '');
          return '<i class="' + cls + '"></i>';
        }).join('');
      }
    }

    if (timerEl) timerEl.textContent = formatDuration(0);
    G.callTimer = setInterval(function () {
      seconds++;
      if (timerEl) timerEl.textContent = formatDuration(seconds);
    }, 1000);

    function stepSubtitle() {
      if (ended) return;
      renderLine(idx);
      var delay = idx === lines.length - 1 ? 2600 : 3100;
      idx++;
      if (idx < lines.length) {
        G.subTimer = setTimeout(stepSubtitle, delay);
      } else {
        G.subTimer = setTimeout(finishCall, delay);
      }
    }
    stepSubtitle();

    if (endBtn) {
      endBtn.addEventListener('click', function () {
        S.audio.click();
        finishCall();
      });
    }
  }

  // ---------- Bab 1: layar harian (Kamar + Smartphone Kontekstual) ----------
  function showDay(opts) {
    opts = opts || {};
    var s = G.s;
    if (s.chapter === 'bab2') return showBab2();
    S.audio.startBgm();
    var day = D.days[s.day] || {};
    var t = L.tier(s);
    var k = s.kesehatanIbu / 100;
    var callPending = day.call && !s.callsHandled[s.day] && day.call.slot === s.slot;
    var chatStatus = s.chatHandled && s.chatHandled[s.day];
    var canReplyChat = !!(day.notif && !chatStatus);

    // Panel HP TIDAK otomatis terbuka untuk chat — hanya muncul saat ada telepon atau dibuka dari navbar bawah.
    // Jika ada pesan baru hari ini, catat ke riwayat, bunyikan notif singkat (bukan call-in.mp3), dan nyalakan kedip di navbar HP.
    ensureDailyChatLog(s, day, t);
    if (!opts.keepPhone) {
      S.audio.stopRing();
      G.phone = null;
      if (canReplyChat && !G.notifPlayed[s.day]) {
        G.notifPlayed[s.day] = true;
        S.audio.notif();
      }
    }

    // Telepon masuk otomatis muncul tepat setelah pemain baru saja menyelesaikan pekerjaan (kerja/freelance)
    if (opts.justWorked && callPending && !G.phone) {
      var incomingCall = day.call;
      showIncomingPhoneCall(incomingCall, function (outcome) {
        var callRes = L.resolveCall(s, incomingCall, outcome === 'angkat');
        if (outcome === 'angkat') {
          showActivePhoneCall(incomingCall.from, callRes.subtitles, function () {
            if (s.chapter === 'bab2') return showBab2();
            toast('Telepon selesai · +3 Mood · ♥ makin dekat');
            showDay();
          });
        } else {
          G.missed.push({ day: s.day, from: callerName(incomingCall) });
          pushMissedToHistory(s, callerName(incomingCall));
          if (s.chapter === 'bab2') return showBab2();
          toast('Panggilan diabaikan · -4 Mood · ♥ menjauh');
          showDay();
        }
      });
      return;
    }

    var phoneBusy = !!(G.phone && (G.phone.mode === 'incoming' || G.phone.mode === 'active'));
    var actions = Object.keys(C.actions).map(function (id) {
      var a = C.actions[id];
      var isPhoneBtn = id === 'telepon';
      var ok = !phoneBusy && (isPhoneBtn || L.canDo(s, id).ok);
      var hasAlert = isPhoneBtn && (callPending || canReplyChat);
      var blink = isPhoneBtn && (callPending || canReplyChat) ? ' blink' : '';
      var iconMarkup = a.iconSrc
        ? '<img class="act-svg" src="' + a.iconSrc + '" alt="">'
        : a.icon;
      return '<button class="act' + (ok ? '' : ' disabled') + (hasAlert ? ' has-alert' : '') + blink + '" data-act="' + id + '" aria-label="' + esc(a.label) + '"' + (phoneBusy ? ' disabled' : '') + '>' +
        (hasAlert ? '<span class="act-dot" aria-hidden="true"></span>' : '') +
        '<span class="act-icon" aria-hidden="true">' + iconMarkup + '</span><span class="act-label">' + esc(a.label) + '</span>' +
        (a.slots > 1 ? '<span class="act-slot">2 slot</span>' : '') + '</button>';
    }).join('');

    var slotDots = '';
    for (var i = 1; i <= C.slotsPerDay; i++) slotDots += '<i class="' + (i < s.slot ? 'used' : i === s.slot ? 'now' : '') + '"></i>';

    var phoneHtml = renderSmartphone(s, day, t);
    var workspaceCls = 'day-workspace' + (phoneHtml ? '' : ' phone-closed');

    set(
      '<section class="home">' +
        '<header class="hud-bar">' +
          '<div class="hud-left">' +
            '<div><div class="brand-title">Sinyal</div><div class="brand-sub">Malam di Kota</div></div>' +
            '<div class="day-pill">' +
              '<span>Hari ' + s.day + '/' + C.totalDays + ' · ' + C.slotNames[s.slot - 1] + '</span>' +
              '<span class="slots" title="Sisa waktu hari ini">' + slotDots + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="hud-right">' +
            '<div class="stats-capsule">' +
              '<div class="money" title="Tabungan mudik / dana darurat">' + rp(s.uang) + '</div>' +
              bar('Energi', s.energi, 'm-energi', s.energi < C.lowThreshold) +
              bar('Mood', s.mood, 'm-mood', s.mood < C.lowThreshold) +
              '<button type="button" class="heart-btn" id="bHeartHint" title="Ikatan dengan ibu" style="color:' + heartColor(s.ikatan) + '">' +
                '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C12 20.5 4 15.2 4 9.2C4 6.4 6.2 4.3 8.8 4.3C10.5 4.3 11.5 5.2 12 6.2C12.5 5.2 13.5 4.3 15.2 4.3C17.8 4.3 20 6.4 20 9.2C20 15.2 12 20.5 12 20.5Z" fill="currentColor"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</header>' +

        '<div class="' + workspaceCls + '">' +
          '<div class="room-stage">' +
            '<div class="room-characters">' +
              '<button type="button" class="photo-card" id="bPhotoHint" style="filter:saturate(' + (0.25 + 0.75 * k).toFixed(2) + ') brightness(' + (0.78 + 0.22 * k).toFixed(2) + ')">' +
                '<div class="photo-art">' + (S.art ? S.art.photoHtml(t) : '') + '<span class="photo-silhouette">Raka &amp; Ibu</span></div>' +
                '<div class="photo-title">Foto Raka &amp; Ibu</div>' +
                '<div class="photo-hint">' + photoClueText(t) + '</div>' +
              '</button>' +
              '<span class="char-pill">' + (s.day >= 6 ? 'Pak RT · Ada kabar kampung' : (L.isLow(s) ? 'Raka · Mulai kelelahan' : 'Raka · Kos Kota')) + '</span>' +
            '</div>' +
            '<div class="monitor-idle">' +
              '<div class="monitor-brand">Sinyal</div>' +
              '<div class="monitor-sub">Sebentar lagi, Bu.</div>' +
              '<div class="monitor-line" aria-hidden="true"></div>' +
              (s.lowonganBonus ? '<div class="note" style="font-size:.75em;margin:2px 0">Bonus lowongan siap dipakai di Kerja</div>' : '') +
              (L.isLow(s) ? '<div class="warn">Raka lelah/malas · aksi kurang efektif</div>' : '') +
            '</div>' +
          '</div>' +
          phoneHtml +
        '</div>' +

        '<div class="bottom-stack">' +
          renderSubtitleBar() +
          '<nav class="actions-dock" aria-label="Aksi harian">' + actions + '</nav>' +
        '</div>' +
        '<div id="swipeLive" class="visually-hidden" aria-live="polite"></div>' +
      '</section>'
    );

    on('.act', function (e) { doAction(e.currentTarget.getAttribute('data-act')); });
    on('#bHeartHint', function () {
      S.audio.click();
      toast('Ikatan dengan ibu — naik saat membalas chat atau menelepon');
    });
    on('#bPhotoHint', function () {
      S.audio.click();
      toast(photoClueText(t));
    });

    // Bind interaksi Smartphone sesuai mode aktif
    if (G.phone && G.phone.mode === 'chat') {
      var chatBody = screen.querySelector('#spChatBody');
      if (chatBody) chatBody.scrollTop = chatBody.scrollHeight;

      on('#bPhoneClose', function () {
        S.audio.click();
        var panel = screen.querySelector('#phonePanel');
        if (panel) panel.classList.add('phone-closing');
        G.phoneCloseTimer = setTimeout(function () {
          G.phone = null;
          showDay({ keepPhone: true });
        }, 200);
      });

      on('#bChatReply', function () {
        var r = L.replyChat(s, true);
        if (!r.ok) return;
        s.chatReplyText = s.chatReplyText || {};
        s.chatReplyText[s.day] = r.balasan;
        s.chatHistory = s.chatHistory || [];
        s.chatHistory.push({ day: s.day, type: 'out', text: r.balasan, time: slotClock(s.slot) });
        S.audio.chatSend();
        G.phone = { mode: 'chat', day: s.day, replySent: true, replyText: r.balasan };
        toast('Pesan terkirim · +2 Mood · ♥ makin dekat');
        showDay({ keepPhone: true });
        G.phoneCloseTimer = setTimeout(function () {
          var panel = screen.querySelector('#phonePanel');
          if (panel) panel.classList.add('phone-closing');
          G.phoneCloseTimer = setTimeout(function () {
            G.phone = null;
            showDay({ keepPhone: true });
          }, 220);
        }, 1450);
      });

      on('#bChatSkip', function () {
        var r = L.replyChat(s, false);
        if (!r.ok) return;
        s.chatHistory = s.chatHistory || [];
        s.chatHistory.push({ day: s.day, type: 'skip', text: 'Ditunda ("Nanti aja...")' });
        S.audio.chatSkip();
        toast('Pesan ditunda · -2 Mood · ♥ menjauh');
        var panel = screen.querySelector('#phonePanel');
        if (panel) panel.classList.add('phone-closing');
        G.phoneCloseTimer = setTimeout(function () {
          G.phone = null;
          showDay({ keepPhone: true });
        }, 200);
      });

      on('#bDialIbu', function () {
        var chk = L.canDo(s, 'telepon');
        if (!chk.ok) { S.audio.bad(); return toast(chk.alasan); }
        S.audio.action('telepon');
        var subsIbu = L.callSubtitles(s, 'ibu');
        showActivePhoneCall('ibu', subsIbu, function () {
          finishAction('telepon', {});
        });
      });
    } else if (G.phone && G.phone.mode === 'incoming') {
      bindSwipeCall(function (outcome) {
        var cb = G.phone && G.phone.onDecision;
        if (outcome === 'abaikan') {
          S.audio.callIgnore();
          var panel = screen.querySelector('#phonePanel');
          if (panel) panel.classList.add('phone-closing');
          G.phoneCloseTimer = setTimeout(function () {
            G.phone = null;
            if (cb) cb('abaikan');
          }, 220);
        } else {
          S.audio.callAnswer();
          if (cb) cb('angkat');
        }
      });
    } else if (G.phone && G.phone.mode === 'active') {
      startActiveCallPlayback(G.phone);
    }

    if (!phoneBusy && L.offerPulangCepat(s)) showPulangOffer();
  }

  function showPulangOffer() {
    S.audio.notif();
    overlay(
      '<h2>Pulang sekarang?</h2>' +
      '<p>' + esc(D.tawaranPulang) + '</p>' +
      '<p class="muted">Tabungan saat ini: ' + rp(G.s.uang) + '</p>' +
      '<div class="row"><button class="btn btn-primary" id="oYa">Pulang sekarang</button><button class="btn btn-ghost" id="oNanti">Nanti aja</button></div>',
      function (o) {
        o.querySelector('#oYa').onclick = function () { S.audio.click(); L.pilihPulangCepat(G.s, true); closeOverlay(); showBab2(); };
        o.querySelector('#oNanti').onclick = function () { S.audio.click(); L.pilihPulangCepat(G.s, false); closeOverlay(); };
      }
    );
  }

  function showIncomingPhoneCall(call, cb) {
    G.phone = {
      mode: 'incoming',
      call: call,
      onDecision: cb
    };
    S.audio.ring(call.from === 'pakrt');
    showDay({ keepPhone: true });
  }

  function showActivePhoneCall(from, subtitles, onComplete) {
    var name = from === 'pakrt' ? 'Pak RT' : 'Ibu';
    S.audio.callAnswer();
    G.phone = {
      mode: 'active',
      from: from || 'ibu',
      name: name,
      subtitles: subtitles,
      onComplete: onComplete
    };
    showDay({ keepPhone: true });
  }

  function doAction(id) {
    var s = G.s;

    // Klik tombol Ponsel di navbar bawah SELALU membuka/menutup panel HP Messenger terlebih dulu
    // (tidak langsung menelepon Ibu secara tiba-tiba)
    if (id === 'telepon') {
      S.audio.click();
      if (G.phone && G.phone.mode === 'chat') {
        var panel = screen.querySelector('#phonePanel');
        if (panel) panel.classList.add('phone-closing');
        G.phoneCloseTimer = setTimeout(function () {
          G.phone = null;
          showDay({ keepPhone: true });
        }, 200);
      } else if (!G.phone) {
        G.phone = { mode: 'chat', day: s.day, replySent: false, replyText: '' };
        showDay({ keepPhone: true });
      }
      return;
    }

    var chk = L.canDo(s, id);
    if (!chk.ok) { S.audio.bad(); return toast(chk.alasan); }
    S.audio.action(id);
    var call = L.callDuring(s, id);

    if (id === 'kerja') {
      G.phone = null;
      updateBackdrop('minigame');
      S.minigame.run({
        el: screen,
        call: null, // telepon masuk tampil di frame smartphone tepat setelah pekerjaan selesai
        callerName: null,
        callerFrom: null,
        tier: L.tier(s),
        mode: params.get('mg'),
        seed: (s.day - 1) + (s.slot - 1),
        onDone: function (bonus) {
          if (call) {
            showIncomingPhoneCall(call, function (outcome) {
              if (outcome === 'angkat') {
                var subs = L.callSubtitles(s, call.from);
                showActivePhoneCall(call.from, subs, function () {
                  finishAction(id, { minigameBonus: bonus, call: 'angkat' });
                });
              } else {
                finishAction(id, { minigameBonus: bonus, call: 'abaikan' });
              }
            });
          } else {
            finishAction(id, { minigameBonus: bonus, call: null });
          }
        }
      });
      return;
    }

    if (call) {
      showIncomingPhoneCall(call, function (outcome) {
        if (outcome === 'angkat') {
          var subsCall = L.callSubtitles(s, call.from);
          showActivePhoneCall(call.from, subsCall, function () {
            finishAction(id, { call: 'angkat' });
          });
        } else {
          finishAction(id, { call: 'abaikan' });
        }
      });
      return;
    }

    G.phone = null;
    finishAction(id, {});
  }

  function deltaChips(d) {
    var out = [];
    if (d.uang) out.push('<span class="chip ' + (d.uang > 0 ? 'up' : 'down') + '">' + (d.uang > 0 ? '+' : '') + d.uang + 'rb Uang</span>');
    if (d.energi) out.push('<span class="chip ' + (d.energi > 0 ? 'up' : 'down') + '">' + (d.energi > 0 ? '+' : '') + d.energi + ' Energi</span>');
    if (d.mood) out.push('<span class="chip ' + (d.mood > 0 ? 'up' : 'down') + '">' + (d.mood > 0 ? '+' : '') + d.mood + ' Mood</span>');
    if (d.ikatan) out.push('<span class="chip heart-chip ' + (d.ikatan > 0 ? 'up' : 'down') + '">♥ ' + (d.ikatan > 0 ? 'makin dekat' : 'menjauh') + '</span>');
    return out.join('');
  }

  function finishAction(id, ctx) {
    var s = G.s;
    G.phone = null;
    var res = L.applyAction(s, id, ctx);
    var a = C.actions[id];
    var body = '';
    if (res.call) {
      var name = callerName(res.call);
      if (res.call.answered) {
        body += '<div class="dialog"><b>📞 ' + esc(name) + '</b><p>' + esc(res.call.teks) + '</p>' +
          (res.call.petunjuk ? '<p class="hint">' + esc(res.call.petunjuk) + '</p>' : '') + '</div>';
      } else {
        G.missed.push({ day: s.day, from: name });
        pushMissedToHistory(s, name);
        body += '<div class="dialog dialog-missed"><b>' + esc(name) + '</b><p>' + esc(res.call.teks) + '</p></div>';
      }
    }
    if (res.dialog) {
      body += '<div class="dialog"><b>📞 Ibu</b><p>' + esc(res.dialog.teks) + '</p><p class="hint">' + esc(res.dialog.petunjuk) + '</p></div>';
    }
    res.catatan.forEach(function (c) { body += '<p class="note">' + esc(c) + '</p>'; });

    var artHtml = S.art ? '<div class="result-art">' + S.art.sceneIllustration(id, s) + '</div>' : '';
    set(
      '<section class="result">' +
        artHtml +
        '<h2>' + esc(a.label) + '</h2>' +
        '<div class="chips">' + deltaChips(res.deltas) + '</div>' +
        body +
        '<button class="btn btn-primary" id="bNext">Lanjut</button>' +
      '</section>',
      id
    );
    if (res.deltas.uang > 0) S.audio.good();
    on('#bNext', function () {
      S.audio.click();
      var adv = L.advance(s, id);
      if (adv.dayEnded) showNight(adv);
      else if (adv.chapterEnded) showBab2();
      else showDay({ justWorked: id === 'kerja' || id === 'freelance' });
    });
  }

  function showNight(adv) {
    var s = G.s;
    G.phone = null;
    var missedToday = G.missed.filter(function (m) { return m.day === adv.hari; }).length;
    var noContact = adv.deltas.ikatan < 0;
    set(
      '<section class="night">' +
        '<div class="moon" aria-hidden="true"></div>' +
        '<h2>Hari ' + adv.hari + ' selesai</h2>' +
        '<p>' + esc(D.malam[(adv.hari - 1) % D.malam.length]) + '</p>' +
        (missedToday ? '<p class="note">' + missedToday + ' panggilan tak terjawab hari ini.</p>' : '') +
        (noContact ? '<p class="note">Hari ini Raka tidak menghubungi ibu.</p>' : '') +
        '<p class="muted">Tabungan: ' + rp(s.uang) + '</p>' +
        '<button class="btn btn-primary" id="bNext">' + (s.chapter === 'bab1' ? 'Tidur' : 'Lanjut') + '</button>' +
      '</section>'
    );
    on('#bNext', function () { S.audio.click(); if (s.chapter === 'bab1') showDay(); else showBab2(); });
  }

  // ---------- Bab 2: Kabar ----------
  function showBab2() {
    var s = G.s;
    G.phone = null;
    S.audio.stopRing();
    S.audio.startBgm();
    closeOverlay();
    var tickets = C.tiket.map(function (t) {
      var dis = t.harga > s.uang;
      return '<label class="option' + (dis ? ' disabled' : '') + '"><input type="radio" name="tiket" value="' + t.id + '"' + (dis ? ' disabled' : '') + '>' +
        '<span><b>' + esc(t.label) + '</b> · ' + rp(t.harga) + ' · ±' + t.jam + ' jam<br><small>' + esc(t.ket) + '</small></span></label>';
    }).join('');
    var items = C.bawaan.map(function (b) {
      return '<label class="option"><input type="checkbox" name="bawaan" value="' + b.id + '"><span><b>' + esc(b.label) + '</b> · ' + rp(b.harga) + '</span></label>';
    }).join('');
    set(
      '<section class="bab2">' +
        '<div class="bab2-head">' +
          '<div><div class="chapter-tag">' + esc(D.bab2.judul) + '</div><div>' + esc(s.pulangCepat ? D.bab2.teksCepat : D.bab2.teksKabar) + '</div></div>' +
          '<div class="fund">Dana darurat: <b>' + rp(s.uang) + '</b></div>' +
        '</div>' +
        '<div class="bab2-cols">' +
          '<div><h3>Cara pulang</h3>' + tickets + '</div>' +
          '<div>' +
            '<h3>Bawa apa?</h3>' + items +
            '<div class="fund">Total: <b id="tot">Rp0rb</b> · Sisa: <b id="sisa">' + rp(s.uang) + '</b></div>' +
            '<button class="btn btn-primary" id="bGo" disabled>Berangkat Pulang →</button>' +
          '</div>' +
        '</div>' +
      '</section>'
    );
    function selection() {
      var t = screen.querySelector('input[name=tiket]:checked');
      var b = Array.prototype.map.call(screen.querySelectorAll('input[name=bawaan]:checked'), function (x) { return x.value; });
      return { tiket: t ? t.value : null, bawaan: b };
    }
    function refresh() {
      var sel = selection();
      var tot = L.totalBab2(sel.tiket, sel.bawaan);
      screen.querySelector('#tot').textContent = rp(tot);
      var sisa = screen.querySelector('#sisa');
      sisa.textContent = rp(s.uang - tot);
      sisa.classList.toggle('neg', tot > s.uang);
      screen.querySelector('#bGo').disabled = !sel.tiket || tot > s.uang;
    }
    Array.prototype.forEach.call(screen.querySelectorAll('input'), function (x) { x.addEventListener('change', function () { S.audio.select(); refresh(); }); });
    on('#bGo', function () {
      var sel = selection();
      var r = L.berangkat(s, sel.tiket, sel.bawaan);
      if (!r.ok) { S.audio.bad(); return toast(r.alasan); }
      S.audio.click();
      showBab3(null);
    });
  }

  // ---------- Bab 3: Perjalanan ----------
  function showBab3(hasil) {
    var s = G.s;
    S.audio.startBgm();
    var nodes = ['Kota'].concat(D.perjalanan.map(function (n) { return n.tempat; })).concat(['RS kota']);
    var pos = s.travelStep;
    var map = nodes.map(function (n, i) {
      var cls = i <= pos ? 'done' : '';
      if (i === pos + 1 && s.chapter === 'bab3') cls = 'next';
      return '<li class="' + cls + '"><i></i><span>' + esc(n) + '</span></li>';
    }).join('');
    var node = D.perjalanan[s.travelStep];
    var card;
    if (hasil) {
      card = '<div class="card"><p>' + esc(hasil) + '</p><button class="btn btn-primary" id="bNext">Lanjut</button></div>';
    } else {
      card = '<div class="card"><div class="card-place">' + esc(node.tempat) + '</div><p>' + esc(node.teks) + '</p><div class="col">' +
        node.pilihan.map(function (p, i) {
          var dis = p.butuhUang && s.uang < p.butuhUang;
          return '<button class="btn ' + (i === 0 ? 'btn-primary' : 'btn-ghost') + '" data-pick="' + i + '"' + (dis ? ' disabled title="Uang tidak cukup"' : '') + '>' + esc(p.label) + '</button>';
        }).join('') + '</div></div>';
    }
    set(
      '<section class="bab3">' +
        '<div class="bab3-head">' +
          '<div class="chapter-tag">Bab 3 — Perjalanan: "Pulang"</div>' +
          '<div class="trip-info">' + rp(s.uang) + ' · ' + s.jamPerjalanan + ' jam di jalan</div>' +
        '</div>' +
        '<ol class="route">' + map + '</ol>' +
        card +
        '<div class="hb-wrap"><span>Kondisi ibu</span><canvas id="hb" width="520" height="46" aria-label="Garis detak jantung ibu"></canvas></div>' +
      '</section>'
    );
    startHeartbeat(screen.querySelector('#hb'), L.kondisiPerjalanan(s), false);
    if (hasil) {
      on('#bNext', function () { S.audio.click(); if (s.chapter === 'ending') showKepergian(); else showBab3(null); });
    } else {
      on('[data-pick]', function (e) {
        var r = L.pilihPerjalanan(s, +e.currentTarget.getAttribute('data-pick'));
        if (!r.ok) { S.audio.bad(); return toast(r.alasan || 'Tidak bisa.'); }
        S.audio.click();
        showBab3(r.hasil);
      });
    }
  }

  function showKepergian() {
    var s = G.s;
    var level = L.computeEnding(s);
    var lines = (D.kepergianPerEnding && D.kepergianPerEnding[level]) || D.kepergian;
    var isWarm = level === 3;
    set(
      '<section class="story ' + (isWarm ? 'ending-dawn' : 'dark') + '" style="align-items:center;text-align:center">' +
        lines.map(function (l, i) { return '<p class="fade-in" style="animation-delay:' + (i * 1.15) + 's">' + esc(l) + '</p>'; }).join('') +
        (isWarm ? '' : '<canvas id="hb" width="420" height="60" class="hb-big"></canvas>') +
        '<button class="btn ' + (isWarm ? 'btn-primary' : 'btn-ghost') + ' fade-in" style="animation-delay:' + (lines.length * 1.15) + 's;align-self:center" id="bNext">' + (isWarm ? 'Lanjut' : '…') + '</button>' +
      '</section>'
    );
    if (!isWarm) startHeartbeat(screen.querySelector('#hb'), L.kondisiPerjalanan(s), true);
    on('#bNext', function () { S.audio.click(); showEnding(L.finish(s)); });
  }

  function startHeartbeat(canvas, kondisi, flatlineAfter) {
    stopHeartbeat();
    if (!canvas || !canvas.getContext) return;
    var g = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    var x = 0, prevY = h / 2, t0 = performance.now();
    var bpm = 60 + (100 - kondisi) * 0.6;
    var amp = 6 + kondisi * 0.22;
    var color = kondisi > 50 ? '#7fd1a0' : kondisi > 25 ? '#f2c14e' : '#ef6f6c';
    var flatAt = flatlineAfter ? 2200 : Infinity;
    var flatPlayed = false;
    var beatCount = -1;
    g.fillStyle = '#0f1626'; g.fillRect(0, 0, w, h);
    function frame(now) {
      var t = now - t0;
      var flat = t > flatAt;
      if (flat && !flatPlayed) { flatPlayed = true; S.audio.flatline(); color = '#ef6f6c'; }
      var period = 60000 / bpm;
      var beatIdx = Math.floor(t / period);
      var ph = (t % period) / period;
      if (!flat && ph >= 0.23 && beatIdx > beatCount) {
        beatCount = beatIdx;
        S.audio.heartbeat();
      }
      var y = h / 2;
      if (!flat) {
        if (ph > 0.1 && ph < 0.14) y -= amp * 0.3;
        else if (ph > 0.2 && ph < 0.23) y += amp * 0.3;
        else if (ph >= 0.23 && ph < 0.27) y -= amp;
        else if (ph >= 0.27 && ph < 0.31) y += amp * 0.6;
      }
      g.fillStyle = '#0f1626';
      g.fillRect(x, 0, 14, h);
      g.strokeStyle = color; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x - 2, prevY); g.lineTo(x, y); g.stroke();
      prevY = y;
      x += 2;
      if (x > w) { x = 0; }
      G.heartbeat = requestAnimationFrame(frame);
    }
    G.heartbeat = requestAnimationFrame(frame);
  }
  function stopHeartbeat() { if (G.heartbeat) { cancelAnimationFrame(G.heartbeat); G.heartbeat = null; } }

  // ---------- Ending ----------
  function showEnding(n) {
    var s = G.s;
    s.chapter = 'ending';
    s.ending = n;
    var e = D.endings[n];
    unlock(n);
    var extra = (n >= 2 && s.bawaan.indexOf('oleh') >= 0) ? '<p>' + esc(D.tambahanOleh) + '</p>' : '';
    var art = S.art ? S.art.sceneIllustration('ending' + n, s) : '';
    var chatHandled = s.chatHandled || {};
    var chatReplied = Object.keys(chatHandled).filter(function (d) { return chatHandled[d] === 'balas'; }).length;
    var chatSkipped = Object.keys(chatHandled).filter(function (d) { return chatHandled[d] === 'tunda'; }).length;
    var recapText = 'Chat dibalas: ' + chatReplied + ' · Ditunda: ' + chatSkipped +
      ' · Telepon diangkat: ' + s.panggilanTerjawab + ' · Tak terjawab: ' + s.panggilanTakTerjawab +
      (s.pulangCepat ? ' · Pulang cepat hari ke-' + s.hariPulang : ' · Pulang darurat hari ke-7');

    set(
      '<section class="ending ending-' + e.warna + '">' +
        '<div class="ending-art">' + art + '</div>' +
        '<div class="ending-body">' +
          '<div class="chapter-tag">Ending ' + n + ' / 3</div>' +
          '<h1>' + esc(e.judul) + '</h1>' +
          e.teks.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + extra +
          '<div class="recap">' + esc(recapText) + '</div>' +
          '<div class="row"><button class="btn btn-primary" id="bAgain">Ulangi</button><button class="btn btn-ghost" id="bOther">Lihat ending lain</button></div>' +
        '</div>' +
      '</section>'
    );
    S.audio.ending(n);
    on('#bAgain', function () { S.audio.click(); startGame(); });
    on('#bOther', function () { S.audio.click(); showGallery(); });
  }

  function showGallery() {
    var u = unlocked();
    var list = [1, 2, 3].map(function (n) {
      var e = D.endings[n];
      var open = u.indexOf(n) >= 0;
      return '<li class="' + (open ? 'open' : 'locked') + '"><b>Ending ' + n + ': ' + (open ? esc(e.judul) : '???') + '</b><small>' + esc(e.syarat) + '</small></li>';
    }).join('');
    overlay(
      '<h2>Ending (' + u.length + '/3)</h2><ul class="gallery">' + list + '</ul>' +
      '<div class="row"><button class="btn btn-primary" id="gPlay">Main lagi</button><button class="btn btn-ghost" id="gClose">Tutup</button></div>',
      function (o) {
        o.querySelector('#gPlay').onclick = function () { S.audio.click(); closeOverlay(); startGame(); };
        o.querySelector('#gClose').onclick = function () { S.audio.click(); closeOverlay(); };
      }
    );
  }

  // ---------- Tombol suara ----------
  var muteBtn = doc.getElementById('mute');
  if (storeGet('sinyal.muted')) { S.audio.setMuted(true); muteBtn.textContent = '🔇'; }
  muteBtn.addEventListener('click', function () {
    var m = !S.audio.isMuted();
    S.audio.setMuted(m);
    storeSet('sinyal.muted', m);
    muteBtn.textContent = m ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-label', m ? 'Nyalakan suara' : 'Matikan suara');
  });

  // ---------- Scene untuk screenshot / debug ----------
  function demoState(over) {
    var s = L.newState();
    for (var k in over) s[k] = over[k];
    G.s = s; G.missed = []; G.phone = null; G.notifPlayed = {};
    return s;
  }
  var scenes = {
    title: showTitle,
    day: function () {
      demoState({ day: 3, slot: 2, uang: 340, energi: 55, mood: 48, ikatan: 52, kesehatanIbu: 58, infoIbu: 2 });
      G.missed.push({ day: 3, from: 'Ibu' });
      G.s.callsHandled[3] = true;
      showDay();
    },
    call: function () {
      demoState({ day: 1, slot: 2 });
      showIncomingPhoneCall(D.days[1].call, function (outcome) {
        if (outcome === 'angkat') {
          showActivePhoneCall('ibu', L.callSubtitles(G.s, 'ibu'), function () {
            finishAction('istirahat', { call: 'angkat' });
          });
        } else {
          finishAction('istirahat', { call: 'abaikan' });
        }
      });
    },
    activecall: function () {
      demoState({ day: 3, slot: 2, kesehatanIbu: 45 });
      showActivePhoneCall('ibu', L.callSubtitles(G.s, 'ibu'), function () {
        finishAction('telepon', {});
      });
    },
    minigame: function () {
      demoState({ day: 1, slot: 2 });
      C.minigame.callAt = 1;
      doAction('kerja');
    },
    bab2: function () { demoState({ chapter: 'bab2', day: 7, uang: 380, ikatan: 60, kabarDiterima: true }); showBab2(); },
    bab3: function () {
      var s = demoState({ chapter: 'bab2', day: 7, uang: 380, ikatan: 60, kesehatanIbu: 40 });
      L.berangkat(s, 'kereta', ['obat']);
      L.pilihPerjalanan(s, 0);
      showBab3(null);
    },
    ending1: function () { demoState({ chapter: 'ending', panggilanTakTerjawab: 5 }); showEnding(1); },
    ending2: function () { demoState({ chapter: 'ending', panggilanTerjawab: 4, panggilanTakTerjawab: 1 }); showEnding(2); },
    ending3: function () { demoState({ chapter: 'ending', panggilanTerjawab: 5, pulangCepat: true, hariPulang: 5 }); showEnding(3); }
  };

  var scene = params.get('scene');
  if (scene && scenes[scene]) scenes[scene]();
  else showTitle();

  // akses dari console untuk debugging
  S.ui = { G: G, showDay: showDay, showTitle: showTitle };
})(window);
