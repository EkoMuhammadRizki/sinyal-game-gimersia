/*
 * SINYAL — art.js
 * Memakai aset visual langsung dari file Figma (kamar-malam.png, foto-ibu.png, raka-kerja.png)
 * serta ilustrasi vektor dari Sinyal · Alur Lengkap HUD (Bab 1 -> Ending).
 */
(function (root) {
  'use strict';
  var S = (root.SINYAL = root.SINYAL || {});

  function backdrop(s, screenMode) {
    var day = s ? s.day : 1;
    var slot = s ? s.slot : 3;
    var ch = s ? s.chapter : 'bab1';
    var tier = s && S.logic ? S.logic.tier(s) : 'sehat';

    if (ch === 'bab3') {
      var step = s ? s.travelStep : 0;
      return '<div class="bg-grad bg-bab3-' + (step >= 2 ? 'village' : 'road') + '"></div>';
    }
    if (ch === 'ending') {
      var endN = (s && s.ending) || 3;
      return '<div class="bg-grad bg-ending-' + endN + '"></div>';
    }

    // Mode Layar Kerja / Minigame menampilkan Raka di meja kerja (dari Cover Figma)
    var imgSrc = (screenMode === 'minigame' || screenMode === 'kerja')
      ? 'assets/art/raka-kerja.png'
      : 'assets/art/kamar-malam.png';

    var slotCls = ch === 'bab2' ? 'tint-bab2' : ('tint-slot-' + slot);
    var tierCls = 'tier-' + tier;
    var pakRtBadge = (day >= 6 || ch === 'bab2') ? ' has-pakrt' : '';

    return '<img class="bg-img ' + tierCls + pakRtBadge + '" src="' + imgSrc + '" alt="">' +
      '<div class="bg-tint ' + slotCls + '"></div>';
  }

  function photoHtml(tier) {
    return '<img class="photo-img tier-' + (tier || 'sehat') + '" src="assets/art/foto-ibu.png" alt="Foto Raka dan Ibu">';
  }

  function callerPortrait(from, tier) {
    if (from === 'pakrt') {
      return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">' +
        '<circle cx="32" cy="32" r="32" fill="#4f6356"/>' +
        '<circle cx="32" cy="27" r="11" fill="#cfa282"/>' +
        '<rect x="20" y="16" width="24" height="7" rx="3" fill="#212633"/>' +
        '<path d="M14 58C14 42 50 42 50 58" fill="#2d3834"/>' +
      '</svg>';
    }
    return '<img class="caller-img tier-' + (tier || 'sehat') + '" src="assets/art/foto-ibu.png" alt="Ibu">';
  }

  function sceneIllustration(kind, s) {
    if (kind === 'kerja' || kind === 'freelance' || kind === 'title') {
      return '<img class="art-img" src="assets/art/raka-kerja.png" alt="Raka bekerja di meja kos">';
    }
    if (kind === 'telepon') {
      return '<div class="split-art">' +
        '<div class="split-panel"><img src="assets/art/raka-kerja.png" alt="Raka di kota"><span>Raka · Kota</span></div>' +
        '<div class="split-panel"><img src="assets/art/foto-ibu.png" alt="Ibu di kampung"><span>Ibu · Kampung</span></div>' +
      '</div>';
    }
    if (kind === 'nongkrong' || kind === 'istirahat') {
      return '<img class="art-img" src="assets/art/kamar-malam.png" alt="Suasana kamar dan malam kota">';
    }
    if (kind === 'ending1') {
      return '<img class="ending-svg-img" src="assets/art/ending-1-rs.svg" alt="Ilustrasi Ending 1: Rumah sakit malam">';
    }
    if (kind === 'ending2') {
      return '<img class="ending-svg-img" src="assets/art/ending-2-senja.svg" alt="Ilustrasi Ending 2: Rumah kampung senja">';
    }
    if (kind === 'ending3') {
      return '<img class="ending-svg-img" src="assets/art/ending-3-pagi.svg" alt="Ilustrasi Ending 3: Rumah kampung pagi">';
    }
    return '<img class="art-img" src="assets/art/kamar-malam.png" alt="Sinyal">';
  }

  S.art = {
    backdrop: backdrop,
    photoHtml: photoHtml,
    callerPortrait: callerPortrait,
    sceneIllustration: sceneIllustration
  };
})(typeof window !== 'undefined' ? window : globalThis);
