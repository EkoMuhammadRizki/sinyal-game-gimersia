/*
 * SINYAL — minigame.js
 * 3 variasi minigame kerja (durasi 12 detik, sesuai dokumen desain):
 *   1. type   — ketik kata deadline yang muncul di monitor
 *   2. target — klik target revisi/berkas yang berpindah di layar
 *   3. sort   — klik & susun berkas berurutan (1 → 2 → 3 → 4)
 * Kalau ada telepon masuk, pop-up kecil muncul di pojok tanpa menutup layar kerja.
 */
(function (root) {
  'use strict';
  var S = (root.SINYAL = root.SINYAL || {});

  var MODE_META = {
    type:   { title: 'Kerja · Ketik kata yang muncul', hint: 'Ketik kata di monitor' },
    target: { title: 'Kerja · Klik target revisi yang muncul', hint: 'Klik tombol tugas sebelum pindah' },
    sort:   { title: 'Kerja · Susun berkas sesuai urutan 1 → 4', hint: 'Klik berkas dari nomor 1 ke 4' }
  };

  var TARGET_LABELS = ['Kirim Revisi', 'Acc Desain', 'Upload File', 'Cek Invoice', 'Balas Klien'];
  var SORT_SETS = [
    ['1. Brief', '2. Draf', '3. Revisi', '4. Final'],
    ['1. Data', '2. Olah', '3. Cek', '4. Kirim'],
    ['1. Rapat', '2. Catat', '3. Susun', '4. Lapor']
  ];

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pickMode(opts) {
    var modes = (S.config.minigame && S.config.minigame.modes) || ['type'];
    if (opts.mode && modes.indexOf(opts.mode) >= 0) return opts.mode;
    var seed = typeof opts.seed === 'number' ? opts.seed : Math.floor(Math.random() * modes.length);
    return modes[Math.abs(seed) % modes.length];
  }

  /**
   * opts: { el, call, callerName, mode?, seed?, onDone(bonus, callOutcome) }
   * callOutcome: null | 'angkat' | 'abaikan'
   */
  function run(opts) {
    var cfg = S.config.minigame;
    var el = opts.el;
    var mode = pickMode(opts);
    var meta = MODE_META[mode] || MODE_META.type;
    var done = 0, finished = false;
    var start = performance.now();
    var callShown = false, callOutcome = null;
    var raf = null, extraTimer = null;

    var stageHtml = '';
    if (mode === 'type') {
      stageHtml =
        '<div class="mg-laptop"><div class="mg-word" id="mgWord"></div><div class="mg-subhint">' + meta.hint + '</div></div>' +
        '<input id="mgInput" class="mg-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ketik di sini..." aria-label="Ketik kata">';
    } else if (mode === 'target') {
      stageHtml =
        '<div class="mg-laptop mg-arena" id="mgArena">' +
          '<div class="mg-subhint">' + meta.hint + '</div>' +
          '<button type="button" class="mg-target" id="mgTarget">Kirim Revisi</button>' +
        '</div>';
    } else {
      stageHtml =
        '<div class="mg-laptop mg-sort-box">' +
          '<div class="mg-subhint" id="mgSortHint">' + meta.hint + '</div>' +
          '<div class="mg-sort-grid" id="mgSortGrid"></div>' +
        '</div>';
    }

    var callerSvg = (S.art && S.art.callerPortrait)
      ? S.art.callerPortrait(opts.callerFrom || 'ibu', opts.tier || 'sehat')
      : '';

    el.innerHTML =
      '<section class="mg">' +
        '<div class="mg-top"><span>' + meta.title + '</span><span class="mg-time" id="mgTime">' + cfg.durasi + 's</span></div>' +
        '<div class="mg-bar"><div class="mg-bar-fill" id="mgBar"></div></div>' +
        '<div class="mg-desk">' + stageHtml + '</div>' +
        '<div class="mg-score">Selesai: <b id="mgDone">0</b> · Bonus: Rp<b id="mgBonus">0</b>rb</div>' +
        '<div id="mgCall" class="mg-call hidden" role="alertdialog" aria-label="Ibu memanggil">' +
          '<div class="mg-call-head">' +
            (callerSvg ? '<span class="mg-call-av">' + callerSvg + '</span>' : '') +
            '<div class="mg-call-title">' + (opts.callerName || 'Ibu') + ' memanggil…</div>' +
          '</div>' +
          '<div class="mg-call-note">Angkat = bonus kerja hilang</div>' +
          '<div class="mg-call-btns"><button class="btn btn-ok" id="mgAngkat">Angkat</button><button class="btn btn-ghost" id="mgAbaikan">Abaikan</button></div>' +
        '</div>' +
      '</section>';

    var $ = function (id) { return el.querySelector('#' + id); };
    function bonus() { return Math.min(cfg.bonusMaks, done * cfg.bonusPerKata); }
    function addPoint() {
      done++;
      $('mgDone').textContent = done;
      $('mgBonus').textContent = bonus();
      S.audio.good();
    }

    // Mode handlers
    if (mode === 'type') {
      var words = shuffle(S.data.kataKerja);
      var idx = 0;
      var input = $('mgInput');
      var wordEl = $('mgWord');
      var showWord = function () { wordEl.textContent = words[idx % words.length]; };
      showWord();
      setTimeout(function () { if (!finished) input.focus(); }, 50);

      input.addEventListener('input', function () {
        if (finished) return;
        var target = words[idx % words.length];
        var v = input.value.trim().toLowerCase();
        if (v === target) {
          idx++;
          input.value = '';
          input.classList.remove('wrong');
          wordEl.classList.remove('pop'); void wordEl.offsetWidth; wordEl.classList.add('pop');
          addPoint();
          showWord();
        } else if (target.indexOf(v) !== 0) {
          input.classList.add('wrong');
          S.audio.bad();
        } else {
          input.classList.remove('wrong');
          S.audio.typeKey();
        }
      });
    } else if (mode === 'target') {
      var targetBtn = $('mgTarget');
      var tIdx = 0;
      var moveTarget = function () {
        if (finished) return;
        tIdx++;
        targetBtn.textContent = TARGET_LABELS[tIdx % TARGET_LABELS.length];
        var x = 10 + Math.floor(Math.random() * 60);
        var y = 24 + Math.floor(Math.random() * 52);
        targetBtn.style.left = x + '%';
        targetBtn.style.top = y + '%';
      };
      moveTarget();
      extraTimer = setInterval(moveTarget, 2200);
      targetBtn.addEventListener('click', function () {
        if (finished) return;
        addPoint();
        clearInterval(extraTimer);
        moveTarget();
        extraTimer = setInterval(moveTarget, 2200);
      });
    } else {
      var grid = $('mgSortGrid');
      var setIdx = 0;
      var nextStep = 0;
      var renderSort = function () {
        var base = SORT_SETS[setIdx % SORT_SETS.length];
        var shuffled = shuffle(base.map(function (label, order) { return { label: label, order: order }; }));
        nextStep = 0;
        grid.innerHTML = '';
        shuffled.forEach(function (item) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'mg-sort-item';
          b.textContent = item.label;
          b.addEventListener('click', function () {
            if (finished || b.disabled) return;
            if (item.order === nextStep) {
              b.disabled = true;
              b.classList.add('done');
              nextStep++;
              addPoint();
              if (nextStep >= base.length) {
                setIdx++;
                setTimeout(function () { if (!finished) renderSort(); }, 180);
              }
            } else {
              b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
              S.audio.bad();
            }
          });
          grid.appendChild(b);
        });
      };
      renderSort();
    }

    function end(reason) {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      if (extraTimer) clearInterval(extraTimer);
      S.audio.stopRing();
      if (callShown && !callOutcome) callOutcome = 'abaikan';
      var b = reason === 'angkat' ? 0 : bonus();
      opts.onDone(b, callOutcome);
    }

    function showCall() {
      callShown = true;
      $('mgCall').classList.remove('hidden');
      S.audio.ring(opts.callerFrom === 'pakrt');
      $('mgAngkat').onclick = function () { callOutcome = 'angkat'; S.audio.callAnswer(); end('angkat'); };
      $('mgAbaikan').onclick = function () {
        callOutcome = 'abaikan';
        S.audio.callIgnore();
        $('mgCall').classList.add('hidden');
        var inp = $('mgInput');
        if (inp) inp.focus();
      };
    }

    function tick(now) {
      var t = (now - start) / 1000;
      var left = Math.max(0, cfg.durasi - t);
      $('mgTime').textContent = Math.ceil(left) + 's';
      $('mgBar').style.width = (left / cfg.durasi * 100) + '%';
      if (opts.call && !callShown && t >= cfg.callAt) showCall();
      if (left <= 0) return end('waktu');
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
  }

  S.minigame = { run: run };
})(typeof window !== 'undefined' ? window : globalThis);
