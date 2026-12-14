'use strict';

const { depot, routes, tileUrl } = ROUTE_DATA;
const element = (id) => document.getElementById(id);
const storageKey = 'gomi-route:progress:v2';
const today = new Intl.DateTimeFormat('ja-JP', { weekday: 'short', timeZone: 'Asia/Tokyo' }).format(new Date());
let route = routes.find((entry) => entry.day === today) ?? routes[0];
let saved = readProgress();
let progressUnsaved = false;
let map;
let routeLayers;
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

function saveProgress(update) {
  if (!progressUnsaved) saved = readProgress();
  const checked = new Set(Array.isArray(saved[route.id]) ? saved[route.id] : []);
  update(checked);
  saved[route.id] = [...checked];
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
    progressUnsaved = false;
    element('storagemsg').textContent = '';
  } catch {
    progressUnsaved = true;
    element('storagemsg').textContent = 'このブラウザでは回収チェックを保存できません。';
  }
  renderProgress();
}

function getActiveStops(path = draftPath ?? getSavedPath()) {
  return path ? path.filter((point) => point.collect).map((point, index) => ({
    ...point, name: `手描き地点 ${index + 1}`,
  })) : route.stops;
}

function checkedStops(stops) {
  const ids = new Set(Array.isArray(saved[route.id]) ? saved[route.id] : []);
  return new Set(stops.filter((stop) => ids.has(stop.id)).map((stop) => stop.id));
}

function routeLegs() {
  const visits = [depot, ...route.stops, depot];
  return visits.slice(1).map((end, index) => {
    const via = end === depot ? route.returnVia : end.via;
    return [visits[index].position, ...(via ?? []), end.position];
  });
}

function arrowOnLeg(points, portion = 0.58) {
  const segments = points.slice(1).map(([lat, lng], index) => {
    const start = points[index];
    const dy = lat - start[0];
    const dx = lng - start[1];
    const east = dx * Math.cos(lat * Math.PI / 180);
    return { start, dy, dx, length: Math.hypot(east, dy), angle: Math.atan2(-dy, east) * 180 / Math.PI };
  });
  let distance = segments.reduce((sum, segment) => sum + segment.length, 0) * portion;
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
    element('google').textContent = 'Google マップで回収ルート全体を確認';
  } else {
    preview.searchParams.set('destination', toCoordinate(next ?? depot));
    element('google').textContent = next ? 'Google マップで次の地点を確認' : 'Google マップで帰着地点を確認';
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
  sketchZoom = 1;

  renderProgress(true);
}

function syncStopRows(stops) {
  if (stops.length === stopRows.length &&
      stops.every((stop, index) => stop.id === stopRows[index].id && stop.name === stopRows[index].name)) return;

  stopRows = stops.map((stop, index) => {
    const label = document.createElement('label');
    label.className = 'stop';
    label.innerHTML = '<span class="num"></span><span><span class="name"></span><br><small></small></span><input type="checkbox">';
    label.querySelector('.num').textContent = index + 1;
    label.querySelector('.name').textContent = stop.name;
    const input = label.querySelector('input');
    input.setAttribute('aria-label', `${stop.name} 回収済み`);
    input.addEventListener('change', () => {
      const isChecked = input.checked;
      saveProgress((checked) => {
        if (isChecked) checked.add(stop.id);
        else checked.delete(stop.id);
      });
    });
    return { id: stop.id, name: stop.name, label, input, status: label.querySelector('small') };
  });
  element('stops').replaceChildren(...stopRows.map(({ label }) => label));
}

function renderProgress(fit = false) {
  const path = draftPath ?? getSavedPath();
  const editing = draftPath !== null;
  const stops = getActiveStops(path);
  syncStopRows(stops);
  const checked = checkedStops(stops);
  const total = stops.length;
  const remaining = total - checked.size;
  const percent = total ? Math.round(100 * checked.size / total) : 0;
  const next = stops.find((stop) => !checked.has(stop.id));
  element('count').textContent = `${checked.size} / ${total}`;
  element('percent').textContent = `${percent}%`;
  element('progress').setAttribute('aria-valuenow', percent);
  element('progress').firstElementChild.style.width = `${percent}%`;
  element('status').textContent = remaining ? `残り ${remaining} 地点` : total ? '全地点 回収完了' : '回収地点がありません';
  stops.forEach((stop, index) => {
    const { label, input, status } = stopRows[index];
    const done = checked.has(stop.id);
    label.classList.toggle('done', done);
    input.checked = done;
    input.disabled = editing;
    status.classList.toggle('next', next === stop);
    status.textContent = done ? '回収済み' : next === stop ? '次の回収地点' : `回収地点 ${index + 1}`;
  });
  element('checklist-help').textContent = editing ? '地図に打った回収地点です。保存するとチェックできます。' : '回収した地点にチェックを入れます。';
  element('nav-card').hidden = editing;
  element('reset').hidden = editing;
  element('google').hidden = path !== null;
  if (path === null) googleLink(next);
  const ending = path?.at(-1);
  navigationLinks(next, ending && { name: '手描きルートの終点', position: ending.position });
  renderDrawControls();

  const legs = routeLegs();
  const hasLine = path?.length >= 2;
  const points = hasLine ? path.map((point) => point.position) : legs.flat();
  const portions = (path?.length ?? 0) < 4 ? [0.5] : [0.25, 0.5, 0.75];
  const arrows = (hasLine ? portions.map((portion) => arrowOnLeg(points, portion)) :
    legs.map((leg) => arrowOnLeg(leg))).filter(Boolean);
  const visits = stops.map((stop, index) => ({ ...stop, number: index + 1 }));
  if (path === null) visits.unshift({ ...depot, number: 'S', base: true });
  if (map) drawMap(points, arrows, checked, visits, hasLine, fit);
  else drawSketch(points, arrows, checked, visits, hasLine);
}

const arrowShape = '<path d="M3 3 L13 9 L3 15" stroke="#fff" stroke-width="5.5"/><path d="M3 3 L13 9 L3 15" stroke="var(--route)" stroke-width="2.7"/>';

function drawSketch(points, arrows, checked, visits, custom) {
  const latitudes = points.map(([lat]) => lat);
  const longitudes = points.map(([, lng]) => lng);
  const south = Math.min(...latitudes);
  const west = Math.min(...longitudes);
  const latSpan = Math.max(...latitudes) - south;
  const lngSpan = Math.max(...longitudes) - west;
  const lngScale = Math.cos(latitudes[0] * Math.PI / 180);
  const scale = Math.min(212 / (lngSpan * lngScale || 1e-6), 218 / (latSpan || 1e-6));
  const plot = ([lat, lng]) => [188 + (lng - west - lngSpan / 2) * scale * lngScale, 153 - (lat - south - latSpan / 2) * scale];
  const markers = visits.map((stop) => {
    const [x, y] = plot(stop.position);
    const done = checked.has(stop.id);
    const fill = stop.base ? 'var(--base)' : done ? 'var(--done)' : 'var(--route)';
    return `<g transform="translate(${x} ${y})"><circle r="13" fill="${fill}" stroke="white" stroke-width="2"/><text y="4" text-anchor="middle" font-size="12" fill="white" font-weight="bold">${stop.number}</text>${done ? '<text x="9" y="-8" fill="var(--done)" stroke="white" stroke-width="3" paint-order="stroke" font-size="13" font-weight="bold">✓</text>' : ''}</g>`;
  });
  element('fallback').innerHTML = `<g transform="translate(175 150) scale(${sketchZoom}) translate(-175 -150)">
    <polyline points="${points.map(plot).join(' ')}" stroke="var(--route)" stroke-width="5" fill="none" stroke-linejoin="round" stroke-dasharray="${custom ? 'none' : '8 4'}"/>
    ${arrows.map(({ position, angle }) => `<g transform="translate(${plot(position).join(' ')}) rotate(${angle}) translate(-8 -9)" fill="none" stroke-linecap="round" stroke-linejoin="round">${arrowShape}</g>`).join('')}
    ${markers.join('')}
  </g>`;
  setZoomButtons();
}

function drawMap(points, arrows, checked, visits, custom, fit) {
  routeLayers.clearLayers();
  if (fit) map.fitBounds(points, { paddingTopLeft: [56, 30], paddingBottomRight: [26, 30], maxZoom: 15, animate: false });
  if (custom || route.stops.length) {
    L.polyline(points, {
      color: route.color, weight: custom ? 6 : 5, dashArray: custom ? null : '9 6',
      className: custom ? 'drawn-path' : '', interactive: false,
    }).addTo(routeLayers);
  }
  if (draftPath?.length) {
    L.circleMarker(draftPath.at(-1).position, { radius: 5, color: route.color, fillOpacity: 1, interactive: false }).addTo(routeLayers);
  }
  for (const { position, angle } of arrows) {
    const html = `<svg viewBox="0 0 16 18" width="16" height="18" style="transform:rotate(${angle}deg)" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${arrowShape}</svg>`;
    const icon = L.divIcon({ className: 'route-arrow', html, iconSize: [16, 18], iconAnchor: [8, 9] });
    L.marker(position, { icon, interactive: false, keyboard: false, zIndexOffset: -1000 }).addTo(routeLayers);
  }

  for (const stop of visits) {
    const done = checked.has(stop.id);
    const style = stop.base ? ' pin--base' : done ? ' pin--done' : '';
    const title = stop.base ? `出発・帰着 ${stop.name}` : `${stop.number}. ${stop.name}${done ? '（回収済み）' : ''}`;
    const caption = document.createElement('span');
    caption.textContent = title;
    const icon = L.divIcon({ className: 'route-marker', html: `<div class="pin${style}">${stop.number}</div>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });
    const editing = draftPath !== null;
    const marker = L.marker(stop.position, { icon, title, interactive: !editing, keyboard: !editing }).addTo(routeLayers);
    if (!editing) marker.bindPopup(caption);
    marker.getElement().setAttribute('aria-label', title);
  }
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
  const normalNote = '点線は仮ルート、実線は手描きのルート。矢印は走行方向。';
  let loadedTiles = 0;
  tiles.on('loading', () => { loadedTiles = 0; });
  tiles.on('tileload', () => {
    loadedTiles += 1;
    note.textContent = normalNote;
  });
  tiles.on('load', () => {
    if (!loadedTiles) note.textContent = '背景地図を読み込めません。ルート線・矢印・回収地点は表示できます。';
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
  button.addEventListener('click', () => switchDay(entry));
  return button;
});
element('days').append(...days);
element('reset').addEventListener('click', () => {
  const stops = getActiveStops();
  if (draftPath === null && checkedStops(stops).size && confirm(`${route.day}曜日のチェックをすべて解除しますか？`)) {
    saveProgress((checked) => stops.forEach((stop) => checked.delete(stop.id)));
  }
});
element('zoom-in').addEventListener('click', () => changeZoom(1));
element('zoom-out').addEventListener('click', () => changeZoom(-1));
addEventListener('storage', (event) => {
  if (!progressUnsaved && (event.key === storageKey || event.key === null)) {
    saved = readProgress();
    renderProgress();
  }
});
setupMap();
setupRouteTools();
renderDay();
