'use strict';

const { depot, routes, tileUrl } = ROUTE_DATA;
const element = (id) => document.getElementById(id);
const storageKey = 'gomi-route:progress:v2';
const today = new Intl.DateTimeFormat('ja-JP', { weekday: 'short', timeZone: 'Asia/Tokyo' }).format(new Date());
let route = routes.find((entry) => entry.day === today) ?? routes[0];
let saved = readProgress();
let map;
let routeLayers;
let gpsMarker;
let sketchZoom = 1;
let stopRows = [];

function readProgress() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) return stored;

    const original = JSON.parse(localStorage.getItem('collection-demo-v1'));
    return Object.fromEntries(routes.map((entry, day) => {
      const indices = Array.isArray(original?.[day]) ? original[day] : [];
      return [entry.id, entry.stops.filter((_, index) => indices.includes(index)).map((stop) => stop.id)];
    }));
  } catch {
    return {};
  }
}

function saveProgress(checked) {
  saved[route.id] = [...checked];
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
    element('storagemsg').textContent = '';
  } catch {
    element('storagemsg').textContent = 'このブラウザでは回収チェックを保存できません。';
  }
  renderProgress();
}

function checkedStops() {
  const ids = Array.isArray(saved[route.id]) ? saved[route.id] : [];
  return new Set(route.stops.filter((stop) => ids.includes(stop.id)).map((stop) => stop.id));
}

function routeLegs() {
  const visits = [depot, ...route.stops, depot];
  return visits.slice(1).map((end, index) => {
    const via = end === depot ? route.returnVia : end.via;
    return [visits[index].position, ...(via ?? []), end.position];
  });
}

function arrowOnLeg(points) {
  const segments = points.slice(1).map(([lat, lng], index) => {
    const start = points[index];
    const dy = lat - start[0];
    const dx = lng - start[1];
    const east = dx * Math.cos(lat * Math.PI / 180);
    return { start, dy, dx, length: Math.hypot(east, dy), angle: Math.atan2(-dy, east) * 180 / Math.PI };
  });
  let distance = segments.reduce((sum, segment) => sum + segment.length, 0) * 0.58;
  for (const { start, dy, dx, length, angle } of segments) {
    if (length && distance <= length) {
      const fraction = distance / length;
      return { position: [start[0] + dy * fraction, start[1] + dx * fraction], angle };
    }
    distance -= length;
  }
  return null;
}

function googleLink(next) {
  const preview = new URL('https://www.google.com/maps/dir/');
  const stops = route.stops;
  const toCoordinate = (location) => location.position.join(',');
  preview.searchParams.set('api', '1');
  preview.searchParams.set('travelmode', 'driving');
  if (stops.length <= 3) {
    preview.searchParams.set('origin', toCoordinate(depot));
    preview.searchParams.set('destination', toCoordinate(depot));
    if (stops.length) preview.searchParams.set('waypoints', stops.map(toCoordinate).join('|'));
    element('google').textContent = 'Google マップで確認 ↗';
  } else {
    preview.searchParams.set('destination', toCoordinate(next ?? depot));
    element('google').textContent = next ? '次の回収地点を開く ↗' : '帰着地点を開く ↗';
  }
  element('google').href = preview.href;
}

function renderDay() {
  document.documentElement.style.setProperty('--route', route.color);
  days.forEach((button, index) => {
    const active = routes[index] === route;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  element('area').textContent = `${route.area} ・ サンプル`;
  element('routeTitle').textContent = `${route.day}曜日 / ${route.kind}`;
  element('gpsmsg').textContent = '';
  sketchZoom = 1;

  stopRows = route.stops.map((stop, index) => {
    const label = document.createElement('label');
    label.className = 'stop';
    label.innerHTML = '<span class="num"></span><span><span class="name"></span><br><small></small></span><input type="checkbox">';
    label.querySelector('.num').textContent = index + 1;
    label.querySelector('.name').textContent = stop.name;
    const input = label.querySelector('input');
    input.setAttribute('aria-label', `${stop.name} 回収済み`);
    input.addEventListener('change', () => {
      const checked = checkedStops();
      if (input.checked) checked.add(stop.id);
      else checked.delete(stop.id);
      saveProgress(checked);
    });
    return { label, input, status: label.querySelector('small') };
  });
  element('stops').replaceChildren(...stopRows.map(({ label }) => label));
  renderProgress(true);
}

function renderProgress(fit = false) {
  const checked = checkedStops();
  const total = route.stops.length;
  const remaining = total - checked.size;
  const percent = total ? Math.round(100 * checked.size / total) : 0;
  const next = route.stops.find((stop) => !checked.has(stop.id));
  element('count').textContent = `${checked.size} / ${total}`;
  element('percent').textContent = `${percent}%`;
  element('progress').setAttribute('aria-valuenow', percent);
  element('progress').firstElementChild.style.width = `${percent}%`;
  element('status').textContent = remaining ? `残り ${remaining} 地点` : total ? '全地点 回収完了' : '回収地点がありません';
  route.stops.forEach((stop, index) => {
    const { label, input, status } = stopRows[index];
    const done = checked.has(stop.id);
    label.classList.toggle('done', done);
    input.checked = done;
    status.classList.toggle('next', next === stop);
    status.textContent = done ? '回収済み' : next === stop ? '次の回収地点' : `回収地点 ${index + 1}`;
  });
  googleLink(next);

  const legs = routeLegs();
  const arrows = legs.map(arrowOnLeg).filter(Boolean);
  if (map) drawMap(legs, arrows, checked, fit);
  else drawSketch(legs, arrows, checked);
}

const arrowShape = '<path d="M3 3 L13 9 L3 15" stroke="#fff" stroke-width="5.5"/><path d="M3 3 L13 9 L3 15" stroke="var(--route)" stroke-width="2.7"/>';

function drawSketch(legs, arrows, checked) {
  const points = legs.flat();
  const latitudes = points.map(([lat]) => lat);
  const longitudes = points.map(([, lng]) => lng);
  const south = Math.min(...latitudes);
  const west = Math.min(...longitudes);
  const latSpan = Math.max(...latitudes) - south;
  const lngSpan = Math.max(...longitudes) - west;
  const lngScale = Math.cos(latitudes[0] * Math.PI / 180);
  const scale = Math.min(212 / (lngSpan * lngScale || 1e-6), 218 / (latSpan || 1e-6));
  const plot = ([lat, lng]) => [188 + (lng - west - lngSpan / 2) * scale * lngScale, 153 - (lat - south - latSpan / 2) * scale];
  const markers = [depot, ...route.stops].map((stop, index) => {
    const [x, y] = plot(stop.position);
    const done = checked.has(stop.id);
    const fill = index === 0 ? '#344e55' : done ? '#17694d' : 'var(--route)';
    return `<g transform="translate(${x} ${y})"><circle r="13" fill="${fill}" stroke="white" stroke-width="2"/><text y="4" text-anchor="middle" font-size="12" fill="white" font-weight="bold">${index || 'S'}</text>${done ? '<text x="9" y="-8" fill="#17694d" stroke="white" stroke-width="3" paint-order="stroke" font-size="13" font-weight="bold">✓</text>' : ''}</g>`;
  });
  element('fallback').innerHTML = `<g transform="translate(175 150) scale(${sketchZoom}) translate(-175 -150)">
    <polyline points="${points.map(plot).join(' ')}" stroke="var(--route)" stroke-width="5" fill="none" stroke-linejoin="round" stroke-dasharray="8 4"/>
    ${arrows.map(({ position, angle }) => `<g transform="translate(${plot(position).join(' ')}) rotate(${angle}) translate(-8 -9)" fill="none" stroke-linecap="round" stroke-linejoin="round">${arrowShape}</g>`).join('')}
    ${markers.join('')}
  </g>`;
  setZoomButtons();
}

function drawMap(legs, arrows, checked, fit) {
  const points = legs.flat();
  routeLayers.clearLayers();
  if (fit) map.fitBounds(points, { paddingTopLeft: [56, 30], paddingBottomRight: [26, 30], maxZoom: 15, animate: false });
  if (route.stops.length) L.polyline(points, { color: route.color, weight: 5, dashArray: '9 6' }).addTo(routeLayers);

  for (const { position, angle } of arrows) {
    const html = `<svg viewBox="0 0 16 18" width="16" height="18" style="transform:rotate(${angle}deg)" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${arrowShape}</svg>`;
    const icon = L.divIcon({ className: 'route-arrow', html, iconSize: [16, 18], iconAnchor: [8, 9] });
    L.marker(position, { icon, interactive: false, keyboard: false, zIndexOffset: -1000 }).addTo(routeLayers);
  }

  [depot, ...route.stops].forEach((stop, index) => {
    const done = index > 0 && checked.has(stop.id);
    const style = index === 0 ? ' pin--base' : done ? ' pin--done' : '';
    const title = index === 0 ? `出発・帰着 ${stop.name}` : `${index}. ${stop.name}${done ? '（回収済み）' : ''}`;
    const caption = document.createElement('span');
    caption.textContent = title;
    const icon = L.divIcon({ className: 'route-marker', html: `<div class="pin${style}">${index || 'S'}</div>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });
    const marker = L.marker(stop.position, { icon, title }).bindPopup(caption).addTo(routeLayers);
    marker.getElement().setAttribute('aria-label', title);
  });
  setZoomButtons();
}

function setZoomButtons() {
  element('zoom-in').disabled = map ? map.getZoom() >= map.getMaxZoom() : sketchZoom >= 2.5;
  element('zoom-out').disabled = map ? map.getZoom() <= map.getMinZoom() : sketchZoom <= 0.75;
}

function changeZoom(amount) {
  if (map) {
    map.setZoom(map.getZoom() + amount, { animate: false });
  } else {
    sketchZoom = Math.max(0.75, Math.min(2.5, sketchZoom + amount * 0.25));
    renderProgress();
  }
}

function locate() {
  const message = element('gpsmsg');
  const button = element('gps');
  if (!map || !window.isSecureContext || !navigator.geolocation) {
    message.textContent = '現在地の表示には、地図と位置情報に対応したブラウザが必要です。';
    return;
  }

  button.disabled = true;
  message.textContent = '位置情報を取得中…';
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const position = [coords.latitude, coords.longitude];
    if (gpsMarker) gpsMarker.setLatLng(position);
    else gpsMarker = L.circleMarker(position, { radius: 8, color: '#fff', weight: 3, fillColor: '#1979dc', fillOpacity: 1, className: 'gps-marker' }).addTo(map).bindPopup('現在地');
    map.setView(position, 15, { animate: false });
    message.textContent = '現在地を表示しました。曜日ボタンでルート全体に戻れます。';
    button.disabled = false;
  }, (error) => {
    message.textContent = error.code === 1 ? '位置情報の使用が許可されていません。ブラウザの設定を確認してください。' : '位置情報を取得できませんでした。時間をおいて再試行してください。';
    button.disabled = false;
  }, { timeout: 10000, maximumAge: 30000 });
}

function setupMap() {
  if (!window.L) return;
  map = L.map('map', { zoomControl: false, minZoom: 3, maxZoom: 19, scrollWheelZoom: false });
  map.attributionControl.setPrefix(false);
  routeLayers = L.layerGroup().addTo(map);
  const tiles = L.tileLayer(tileUrl, {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    referrerPolicy: 'strict-origin-when-cross-origin',
  });
  const note = element('mapnote');
  const normalNote = '点線は仮ルート、矢印は走行方向。';
  let loadedTiles = 0;
  tiles.on('loading', () => { loadedTiles = 0; });
  tiles.on('tileload', () => {
    loadedTiles += 1;
    note.textContent = normalNote;
  });
  tiles.on('load', () => {
    if (!loadedTiles) note.textContent = '背景地図を読み込めません。点線・矢印・回収地点は表示できます。';
  });
  tiles.addTo(map);
  map.on('zoomend', setZoomButtons);
  element('mapwrap').classList.add('real');
  note.textContent = normalNote;
}

const days = routes.map((entry) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = entry.day;
  button.setAttribute('aria-label', `${entry.day}曜日`);
  button.addEventListener('click', () => {
    route = entry;
    renderDay();
  });
  return button;
});
element('days').append(...days);
element('reset').addEventListener('click', () => {
  if (checkedStops().size && confirm(`${route.day}曜日のチェックをすべて解除しますか？`)) saveProgress([]);
});
element('gps').addEventListener('click', locate);
element('zoom-in').addEventListener('click', () => changeZoom(1));
element('zoom-out').addEventListener('click', () => changeZoom(-1));
addEventListener('storage', (event) => {
  if (event.key === storageKey || event.key === null) {
    saved = readProgress();
    renderProgress();
  }
});
setupMap();
renderDay();
