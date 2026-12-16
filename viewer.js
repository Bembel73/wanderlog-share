(function () {
  'use strict';

  var SUPABASE_URL = 'https://fqqgozzvbuswzpstgtec.supabase.co';
  var ANON_KEY = 'sb_publishable_5zLoOgaVe_-apwQssTjuJQ_c9JGem0u';

  var params = new URLSearchParams(location.search);
  var journeyId = params.get('id');

  var els = {
    gate: document.getElementById('gate'),
    gatePassword: document.getElementById('gate-password'),
    gateSubmit: document.getElementById('gate-submit'),
    gateError: document.getElementById('gate-error'),
    app: document.getElementById('app'),
    title: document.getElementById('j-title'),
    date: document.getElementById('j-date'),
    desc: document.getElementById('j-desc'),
    distance: document.getElementById('j-distance'),
    duration: document.getElementById('j-duration'),
    photocount: document.getElementById('j-photocount'),
    likeRow: document.getElementById('journey-like-row'),
    likeBtn: document.getElementById('j-like-btn'),
    likeIcon: document.getElementById('j-like-icon'),
    likeCount: document.getElementById('j-like-count'),
    commentsSection: document.getElementById('journey-comments-section'),
    gallery: document.getElementById('gallery'),
    journeyComments: document.getElementById('journey-comments'),
    journeyCommentForm: document.getElementById('journey-comment-form'),
    jcName: document.getElementById('jc-name'),
    jcBody: document.getElementById('jc-body'),
    lightbox: document.getElementById('lightbox'),
    lbImg: document.getElementById('lb-img'),
    lbClose: document.getElementById('lb-close'),
  };

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function getClientId() {
    var id = localStorage.getItem('wl_client_id');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
      localStorage.setItem('wl_client_id', id);
    }
    return id;
  }
  var clientId = getClientId();

  function sessionKey() { return 'wl_pw_' + journeyId; }
  function getStoredPassword() { return sessionStorage.getItem(sessionKey()); }
  function storePassword(pw) { sessionStorage.setItem(sessionKey(), pw); }

  function rpc(name, body) {
    return fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': 'Bearer ' + ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (err) {
          throw new Error(err.message || 'Request failed');
        });
      }
      return res.json();
    });
  }

  function formatDuration(seconds) {
    seconds = Math.round(seconds || 0);
    var h = Math.floor(seconds / 3600);
    var m = Math.floor((seconds % 3600) / 60);
    var s = seconds % 60;
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  }

  function formatDate(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatTime(iso) {
    var d = new Date(iso);
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  var state = { journey: null, photos: [], comments: [], reactions: [], map: null, markers: {} };

  // Per-mode line styling and label for shares that carry a structure.
  var MODES = {
    walk:       { label: 'Walk',       icon: '🚶', color: '#c4773a' },
    hike:       { label: 'Hike',       icon: '🥾', color: '#8a4f22' },
    bike:       { label: 'Bike',       icon: '🚴', color: '#2d7d6f' },
    car:        { label: 'Car',        icon: '🚗', color: '#3f6b8f' },
    motorcycle: { label: 'Motorcycle', icon: '🏍️', color: '#3f6b8f' },
    train:      { label: 'Train',      icon: '🚆', color: '#6b4c9a' },
    boat:       { label: 'Boat',       icon: '⛴️', color: '#1f6f9f' },
    flight:     { label: 'Flight',     icon: '✈️', color: '#6b6560', dashed: true },
    other:      { label: 'Other',      icon: '•',  color: '#6b6560' },
  };
  function modeSpec(mode) { return MODES[mode] || MODES.other; }
  function structureOf() {
    var st = state.journey && state.journey.structure;
    return st && st.days && st.days.length ? st : null;
  }
  function photoBySource(sourceId) {
    for (var i = 0; i < state.photos.length; i++) {
      if (state.photos[i].source_id === sourceId) return state.photos[i];
    }
    return null;
  }
  function formatClock(ms) {
    if (ms == null) return '';
    var d = new Date(ms);
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  function formatDayDate(ms) {
    return new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }


  // ── Password gate ──────────────────────────────────────────────────────

  function showGateError(msg) {
    els.gateError.textContent = msg || '';
  }

  function tryUnlock(password) {
    if (!journeyId) {
      showGateError('This link is missing a journey id.');
      return Promise.resolve(false);
    }
    els.gateSubmit.disabled = true;
    showGateError('');
    return rpc('get_shared_journey', { p_id: journeyId, p_password: password })
      .then(function (rows) {
        if (!rows || rows.length === 0) {
          showGateError('Wrong password, or this link no longer exists.');
          return false;
        }
        state.journey = rows[0];
        storePassword(password);
        return true;
      })
      .catch(function (e) {
        showGateError(e.message || 'Something went wrong.');
        return false;
      })
      .finally(function () {
        els.gateSubmit.disabled = false;
      });
  }

  els.gateSubmit.addEventListener('click', function () {
    var pw = els.gatePassword.value;
    if (!pw) { showGateError('Enter the password.'); return; }
    tryUnlock(pw).then(function (ok) { if (ok) enterApp(); });
  });
  els.gatePassword.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') els.gateSubmit.click();
  });

  // Guards against loadAll() (and therefore renderMap()) running twice, which
  // happens if the auto-unlock below and a manual password submit both
  // resolve successfully around the same time.
  var entered = false;
  function enterApp() {
    if (entered) return;
    entered = true;
    els.gate.hidden = true;
    els.app.hidden = false;
    loadAll();
  }

  // Auto-unlock if we already verified this journey earlier in the session.
  var remembered = getStoredPassword();
  if (remembered) {
    tryUnlock(remembered).then(function (ok) { if (ok) enterApp(); });
  }

  // ── Loading & rendering ────────────────────────────────────────────────

  function pw() { return getStoredPassword(); }

  function showLoadError(e) {
    var msg = (e && e.message) ? e.message : 'Something went wrong.';
    els.app.innerHTML = '';
    els.app.appendChild(el('div', { style: 'padding:60px 24px;text-align:center;' }, [
      el('div', { style: 'font-size:32px;margin-bottom:12px;', text: '⚠️' }),
      el('h2', { style: 'font-size:18px;margin-bottom:8px;', text: "Couldn't load this journey" }),
      el('p', { style: 'color:var(--ink-muted);font-size:13px;line-height:1.4;', text: msg }),
    ]));
  }

  function loadAll() {
    Promise.all([
      rpc('get_shared_photos', { p_id: journeyId, p_password: pw() }),
      rpc('get_shared_comments', { p_id: journeyId, p_password: pw() }),
      rpc('get_shared_reactions', { p_id: journeyId, p_password: pw() }),
    ]).then(function (results) {
      try {
        state.photos = results[0] || [];
        state.comments = results[1] || [];
        state.reactions = results[2] || [];
        renderHeader();
        renderMap();
        renderDays();
        renderJourneyLike();
        renderGallery();
        renderJourneyComments();
      } catch (e) {
        showLoadError(e);
      }
    }).catch(function (e) {
      showLoadError(e);
    });
  }

  function renderHeader() {
    var j = state.journey;
    els.title.textContent = j.title;
    var st = structureOf();
    var dateText = formatDate(j.created_at);
    if (st && st.country) dateText += ' · ' + st.country;
    if (j.updated_at && j.updated_at !== j.created_at) dateText += ' · updated ' + formatDate(j.updated_at);
    els.date.textContent = dateText;
    if (j.description) {
      els.desc.textContent = j.description;
      els.desc.hidden = false;
    }
    els.distance.textContent = Number(j.distance_km || 0).toFixed(2) + ' km';
    els.duration.textContent = formatDuration(j.duration_s);
    els.photocount.textContent = state.photos.length;

    // Missing columns on an older share (created before this toggle
    // existed) come back as undefined, not false - default to enabled.
    els.likeRow.style.display = j.likes_enabled === false ? 'none' : '';
    els.commentsSection.style.display = j.comments_enabled === false ? 'none' : '';
  }

  function reactionCount(photoId) {
    var target = photoId || null;
    return state.reactions
      .filter(function (r) { return (r.photo_id || null) === target; })
      .reduce(function (sum, r) { return sum + Number(r.count); }, 0);
  }

  function hasReacted(photoId) {
    // We don't get per-client state back from get_shared_reactions (it's
    // aggregated), so track "I already liked this" locally per browser.
    var key = 'wl_liked_' + journeyId + '_' + (photoId || 'journey');
    return localStorage.getItem(key) === '1';
  }
  function setReacted(photoId, val) {
    var key = 'wl_liked_' + journeyId + '_' + (photoId || 'journey');
    if (val) localStorage.setItem(key, '1'); else localStorage.removeItem(key);
  }

  function renderJourneyLike() {
    var count = reactionCount(null);
    els.likeCount.textContent = count;
    var active = hasReacted(null);
    els.likeIcon.textContent = active ? '❤️' : '🤍';
    els.likeBtn.classList.toggle('active', active);
  }

  els.likeBtn.addEventListener('click', function () {
    toggleReaction(null).then(function () { renderJourneyLike(); }).catch(function (e) {
      alert('Could not update like: ' + e.message);
    });
  });

  function toggleReaction(photoId) {
    return rpc('toggle_shared_reaction', {
      p_id: journeyId, p_password: pw(), p_photo_id: photoId, p_client_id: clientId, p_emoji: '❤️',
    }).then(function (liked) {
      setReacted(photoId, liked);
      var target = photoId || null;
      var idx = state.reactions.findIndex(function (r) { return (r.photo_id || null) === target; });
      var delta = liked ? 1 : -1;
      if (idx >= 0) state.reactions[idx].count = Number(state.reactions[idx].count) + delta;
      else state.reactions.push({ photo_id: target, emoji: '❤️', count: 1 });
    });
  }

  // ── Map ─────────────────────────────────────────────────────────────────

  // Leaflet stamps the container element with _leaflet_id once L.map() has
  // been called on it; a second call on the same element throws "Map
  // container is already initialized." even if the first map instance was
  // never mapped to a live reference. renderMap() can end up being called
  // more than once (see the `entered` guard above), so make it idempotent by
  // tearing down any previous instance - via state.map if we have it, via
  // clearing the stamp directly if we don't - before creating a fresh one.
  function destroyMap() {
    if (state.map) {
      state.map.remove();
      state.map = null;
    }
    var mapEl = document.getElementById('map');
    if (mapEl && mapEl._leaflet_id) {
      mapEl._leaflet_id = null;
    }
  }

  function renderMap() {
    destroyMap();
    state.markers = {};

    var j = state.journey;
    var track = (j.track || []).map(function (p) { return [p.lat, p.lng]; });
    var center = track.length ? track[Math.floor(track.length / 2)] : (j.start_marker ? [j.start_marker.lat, j.start_marker.lng] : [48.8566, 2.3522]);

    var map = L.map('map', { zoomControl: true }).setView(center, track.length ? 14 : 4);
    state.map = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    var st = structureOf();
    var legendEl = document.getElementById('map-legend');
    legendEl.innerHTML = '';
    legendEl.hidden = true;
    if (st) {
      // One polyline per segment, coloured by transport mode; flights are a
      // dashed straight line between their endpoints.
      var group = L.featureGroup();
      var usedModes = {};
      state.segmentLayers = {};
      st.days.forEach(function (day) {
        day.segments.forEach(function (seg) {
          var spec = modeSpec(seg.mode);
          var pts = seg.mode === 'flight'
            ? (seg.start && seg.end ? [[seg.start.lat, seg.start.lng], [seg.end.lat, seg.end.lng]] : [])
            : (seg.track || []).map(function (p) { return [p.lat, p.lng]; });
          if (pts.length < 2) return;
          usedModes[seg.mode] = true;
          var layer = L.polyline(pts, { color: spec.color, weight: 3, dashArray: spec.dashed ? '8 8' : null }).addTo(group);
          // Leaflet renders string tooltip content as HTML, and anyone can
          // create a share with any segment title: escape it like every
          // other user text on this page.
          layer.bindTooltip(esc(seg.title || spec.label) + ' · ' + Number(seg.distance_km || 0).toFixed(1) + ' km');
          state.segmentLayers[seg.id] = layer;
        });
      });
      group.addTo(map);
      if (group.getLayers().length) map.fitBounds(group.getBounds(), { padding: [24, 24] });
      Object.keys(usedModes).forEach(function (m) {
        var spec = modeSpec(m);
        var span = document.createElement('span');
        span.style.setProperty('--c', spec.color);
        if (spec.dashed) span.className = 'dashed';
        span.textContent = spec.label;
        legendEl.appendChild(span);
      });
      legendEl.hidden = Object.keys(usedModes).length === 0;
    } else if (track.length > 1) {
      var line = L.polyline(track, { color: '#c4773a', weight: 3 }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [24, 24] });
    }

    if (j.start_marker) {
      L.marker([j.start_marker.lat, j.start_marker.lng], {
        icon: L.divIcon({
          className: '', iconSize: [16, 16], iconAnchor: [8, 8],
          html: '<div style="width:16px;height:16px;border-radius:8px;background:#2d7d6f;border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,0.4);"></div>',
        }),
      }).addTo(map);
    }

    var cameraSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="white"><path d="M9 2L7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2H9zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-2a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/></svg>';
    var playSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>';

    state.photos.forEach(function (p) {
      if (p.lat == null || p.lng == null) return;
      var marker = L.marker([p.lat, p.lng], {
        icon: L.divIcon({
          className: '', iconSize: [26, 26], iconAnchor: [13, 13],
          html: '<div style="width:26px;height:26px;border-radius:13px;background:#c4773a;border:2px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);">' + (p.media_type === 'video' ? playSvg : cameraSvg) + '</div>',
        }),
      }).addTo(map);
      marker.on('click', function () { focusPhoto(p.id); });
      state.markers[p.id] = marker;
    });
  }

  function focusPhoto(photoId) {
    var card = document.getElementById('photo-' + photoId);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('highlight');
      setTimeout(function () { card.classList.remove('highlight'); }, 1500);
    }
    var marker = state.markers[photoId];
    if (marker && state.map) state.map.panTo(marker.getLatLng());
  }

  // ── Days & segments ───────────────────────────────────────────────────

  function renderDays() {
    var section = document.getElementById('days-section');
    var container = document.getElementById('days');
    var st = structureOf();
    container.innerHTML = '';
    if (!st) { section.hidden = true; return; }
    section.hidden = false;

    st.days.forEach(function (day) {
      var block = el('div', { class: 'day-block' });
      var head = el('div', { class: 'day-head' }, [
        el('h3', { text: 'Day ' + day.index + (day.title ? ' · ' + day.title : '') }),
        el('span', { class: 'day-meta', text: formatDayDate(day.date) + ' · ' + day.segments.length + ' segment' + (day.segments.length === 1 ? '' : 's') }),
      ]);
      block.appendChild(head);

      day.segments.forEach(function (seg) {
        var spec = modeSpec(seg.mode);
        var meta;
        if (seg.mode === 'flight') {
          meta = (seg.start_location || '?') + ' → ' + (seg.end_location || '?');
        } else {
          meta = Number(seg.distance_km || 0).toFixed(1) + ' km · ' + formatDuration(seg.duration_s || 0);
        }
        var times = seg.start_time ? formatClock(seg.start_time) + (seg.end_time ? ' – ' + formatClock(seg.end_time) : '') : '';
        if (times) meta += ' · ' + times;

        var body = el('div', { class: 'seg-body' }, [
          el('div', { class: 'seg-title', text: seg.title || spec.label }),
          el('div', { class: 'seg-meta', text: meta }),
        ]);
        if (seg.diary_title) body.appendChild(el('div', { class: 'seg-diary-title', text: seg.diary_title }));
        if (seg.diary_entry) body.appendChild(el('div', { class: 'seg-diary', text: seg.diary_entry }));

        var photos = (seg.photo_ids || []).map(photoBySource).filter(function (p) { return !!p; });
        if (photos.length) {
          var strip = el('div', { class: 'seg-photos' });
          photos.forEach(function (p) {
            var thumb = p.media_type === 'video'
              ? el('div', { class: 'vid', text: '▶' })
              : el('img', { src: p.storage_path, alt: p.caption || 'Photo' });
            thumb.addEventListener('click', function (e) { e.stopPropagation(); focusPhoto(p.id); });
            strip.appendChild(thumb);
          });
          body.appendChild(strip);
        }

        var row = el('div', { class: 'seg-row' }, [
          el('div', { class: 'seg-icon', text: spec.icon }),
          body,
        ]);
        row.addEventListener('click', function () {
          var layer = state.segmentLayers && state.segmentLayers[seg.id];
          if (layer && state.map) {
            state.map.fitBounds(layer.getBounds(), { padding: [24, 24] });
            document.getElementById('map').scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
        block.appendChild(row);
      });
      container.appendChild(block);
    });
  }

  // ── Gallery ────────────────────────────────────────────────────────────

  function commentsFor(photoId) {
    return state.comments.filter(function (c) { return c.photo_id === photoId; });
  }

  function buildCommentCard(c) {
    return el('div', { class: 'comment-card' }, [
      el('div', { class: 'c-head' }, [
        el('span', { class: 'c-author', text: c.author_name }),
        el('span', { class: 'c-time', text: formatDate(c.created_at) + ' · ' + formatTime(c.created_at) }),
      ]),
      el('div', { class: 'c-body', text: c.body }),
    ]);
  }

  function buildCommentForm(photoId, onPosted) {
    var form = el('form', { class: 'comment-form' });
    var nameInput = el('input', { type: 'text', placeholder: 'Your name', maxlength: '80', required: 'required' });
    var bodyInput = el('textarea', { placeholder: 'Write something…', maxlength: '500', required: 'required' });
    var submitBtn = el('button', { type: 'submit', text: 'Post' });
    form.appendChild(nameInput);
    form.appendChild(bodyInput);
    form.appendChild(submitBtn);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = nameInput.value.trim();
      var body = bodyInput.value.trim();
      if (!name || !body) return;
      submitBtn.disabled = true;
      rpc('add_shared_comment', {
        p_id: journeyId, p_password: pw(), p_photo_id: photoId, p_author: name, p_body: body,
      }).then(function (rows) {
        var newComment = rows[0];
        state.comments.push(newComment);
        nameInput.value = '';
        bodyInput.value = '';
        onPosted();
      }).catch(function (e) {
        alert('Could not post comment: ' + e.message);
      }).finally(function () {
        submitBtn.disabled = false;
      });
    });

    return form;
  }

  function renderGallery() {
    els.gallery.innerHTML = '';
    if (state.photos.length === 0) {
      els.gallery.appendChild(el('div', { class: 'comment-empty', text: 'No photos or videos on this journey.' }));
      return;
    }

    state.photos.forEach(function (p) {
      var card = el('div', { class: 'photo-card', id: 'photo-' + p.id });

      if (p.media_type === 'video') {
        var video = el('video', { src: p.storage_path, controls: 'controls', preload: 'metadata', playsinline: 'true' });
        card.appendChild(video);
      } else {
        var img = el('img', { src: p.storage_path, alt: p.caption || 'Photo' });
        img.addEventListener('click', function () {
          els.lbImg.src = p.storage_path;
          els.lightbox.classList.add('open');
        });
        card.appendChild(img);
      }

      var body = el('div', { class: 'pc-body' });
      if (p.caption) body.appendChild(el('div', { class: 'pc-caption', text: p.caption }));
      if (p.lat != null && p.lng != null) {
        body.appendChild(el('div', { class: 'pc-coords', text: Number(p.lat).toFixed(5) + ', ' + Number(p.lng).toFixed(5) }));
      }

      var likesOn = state.journey.likes_enabled !== false;
      var commentsOn = state.journey.comments_enabled !== false;

      if (likesOn || commentsOn) {
        var actions = el('div', { class: 'pc-actions' });
        if (likesOn) {
          var likeBtn = el('button', { class: 'mini-like-btn' + (hasReacted(p.id) ? ' active' : '') });
          var likeIcon = document.createTextNode(hasReacted(p.id) ? '❤️' : '🤍');
          var likeCountSpan = document.createElement('span');
          likeCountSpan.textContent = ' ' + reactionCount(p.id);
          likeBtn.appendChild(likeIcon);
          likeBtn.appendChild(likeCountSpan);
          likeBtn.addEventListener('click', function () {
            toggleReaction(p.id).then(function () {
              likeBtn.classList.toggle('active', hasReacted(p.id));
              likeBtn.replaceChild(document.createTextNode(hasReacted(p.id) ? '❤️' : '🤍'), likeBtn.firstChild);
              likeCountSpan.textContent = ' ' + reactionCount(p.id);
            }).catch(function (e) {
              alert('Could not update like: ' + e.message);
            });
          });
          actions.appendChild(likeBtn);
        }

        var toggleBtn, commentsBlock;
        if (commentsOn) {
          var pComments = commentsFor(p.id);
          toggleBtn = el('button', { class: 'pc-comment-toggle', text: '💬 ' + pComments.length });
          actions.appendChild(toggleBtn);
        }
        body.appendChild(actions);

        if (commentsOn) {
          commentsBlock = el('div', { class: 'photo-comments' });
          function renderPhotoComments() {
            commentsBlock.innerHTML = '';
            var list = el('div', { class: 'comments-list' });
            var current = commentsFor(p.id);
            if (current.length === 0) list.appendChild(el('div', { class: 'comment-empty', text: 'No comments yet.' }));
            current.forEach(function (c) { list.appendChild(buildCommentCard(c)); });
            commentsBlock.appendChild(list);
            commentsBlock.appendChild(buildCommentForm(p.id, function () {
              renderPhotoComments();
              toggleBtn.textContent = '💬 ' + commentsFor(p.id).length;
            }));
          }
          renderPhotoComments();
          toggleBtn.addEventListener('click', function () {
            commentsBlock.classList.toggle('open');
          });
          body.appendChild(commentsBlock);
        }
      }

      card.appendChild(body);
      els.gallery.appendChild(card);
    });
  }

  // ── Journey-level comments ────────────────────────────────────────────

  function renderJourneyComments() {
    els.journeyComments.innerHTML = '';
    var top = state.comments.filter(function (c) { return c.photo_id === null; });
    if (top.length === 0) {
      els.journeyComments.appendChild(el('div', { class: 'comment-empty', text: 'No comments yet. Be the first!' }));
    }
    top.forEach(function (c) { els.journeyComments.appendChild(buildCommentCard(c)); });
  }

  els.journeyCommentForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = els.jcName.value.trim();
    var body = els.jcBody.value.trim();
    if (!name || !body) return;
    rpc('add_shared_comment', {
      p_id: journeyId, p_password: pw(), p_photo_id: null, p_author: name, p_body: body,
    }).then(function (rows) {
      state.comments.push(rows[0]);
      els.jcBody.value = '';
      renderJourneyComments();
    }).catch(function (e) {
      alert('Could not post comment: ' + e.message);
    });
  });

  // ── Lightbox ───────────────────────────────────────────────────────────

  els.lbClose.addEventListener('click', function () { els.lightbox.classList.remove('open'); });
  els.lightbox.addEventListener('click', function (e) {
    if (e.target === els.lightbox) els.lightbox.classList.remove('open');
  });
})();
