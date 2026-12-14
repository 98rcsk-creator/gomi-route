'use strict';

const pathStorageKey = 'gomi-route:drawn-paths:v2';
const previousPathKey = 'gomi-route:drawn-paths:v1';
let storedPaths = readDrawnPaths();
let draftPath = null;
let draftBasePath = null;
let draftChanged = false;
let gpsMarker;
let gpsAccuracy;
let gpsWatch = null;
let gpsPoint = null;
let gpsCenterOnFix = false;
let gpsPending = false;
let gpsRequest = 0;
let comparisonUrl = '';

function readDrawnPaths() {
  try {
    const current = localStorage.getItem(pathStorageKey);
    if (current === null) {
      const previous = JSON.parse(localStorage.getItem(previousPathKey));
      return Object.fromEntries(ROUTE_DATA.routes.flatMap(({ id }) => {
        const positions = previous?.[id];
        if (!Array.isArray(positions)) return [];
        const points = positions.map((position, index) => ({ id: `draw:legacy:${index}`, position, collect: true }));
        return [[id, points]];
      }));
    }
    const savedPaths = JSON.parse(current);
    return savedPaths && typeof savedPaths === 'object' && !Array.isArray(savedPaths) ? savedPaths : {};
  } catch {
    return {};
  }
}

function getSavedPath(paths = storedPaths) {
  const points = paths[route.id];
  if (!Array.isArray(points) || points.length < 2) return null;
  const ids = new Set();
  return points.every((point) => {
    if (!point || typeof point.id !== 'string' || !point.id.startsWith('draw:') || ids.has(point.id)) return false;
    ids.add(point.id);
    const position = point.position;
    return typeof point.collect === 'boolean' && Array.isArray(position) && position.length === 2 &&
      Number.isFinite(position[0]) && Math.abs(position[0]) <= 90 &&
      Number.isFinite(position[1]) && Math.abs(position[1]) <= 180;
  }) ? points : null;
}

function switchDay(entry) {
  if (draftPath) {
    if (entry === route) return;
    if (draftChanged && !confirm('編集を破棄して曜日を変えますか？')) return;
    draftPath = null;
    draftChanged = false;
  }
  if (gpsPending) stopFollow();
  gpsCenterOnFix = false;
  route = entry;
  element('draw-msg').textContent = '';
  renderDay();
}

function renderDrawControls() {
  const editing = draftPath !== null;
  const savedPath = getSavedPath();
  element('draw-start').disabled = !map;
  element('draw-entries').hidden = editing;
  element('draw-start').textContent = savedPath ? '保存した線を編集' : '通る道を描く';
  element('draw-remove').hidden = editing || !savedPath || !map;
  element('draw-point-mode').hidden = !editing;
  element('draw-controls').hidden = !editing;
  element('draw-undo').disabled = !draftPath?.length;
  element('draw-clear').disabled = !draftPath?.length;
  element('draw-save').disabled = !draftPath || draftPath.length < 2;
  element('mapwrap').classList.toggle('is-drawing', editing);
  if (editing) map?.doubleClickZoom.disable();
  else map?.doubleClickZoom.enable();
  updateGpsControls();
}

function editDrawnPath() {
  stopFollow();
  draftBasePath = getSavedPath();
  draftPath = [...(draftBasePath ?? [])];
  element('draw-passage').checked = false;
  draftChanged = false;
  renderDraft();
}

function renderDraft() {
  const count = draftPath.filter((point) => point.collect).length;
  element('draw-msg').textContent = `地図を順にタップ（${draftPath.length} 点・回収 ${count} 地点）。`;
  renderProgress();
}

function finishDrawnPath(message, fit = false) {
  draftPath = null;
  draftChanged = false;
  renderProgress(fit);
  element('draw-start').focus({ preventScroll: true });
  element('draw-msg').textContent = message;
}

function writeDrawnPath(points, expectedPath) {
  try {
    const updated = readDrawnPaths();
    if (JSON.stringify(getSavedPath(updated)) !== JSON.stringify(expectedPath)) {
      element('draw-msg').textContent = '別のタブでルートが更新されました。編集を開き直してください。';
      return false;
    }
    if (points) updated[route.id] = points;
    else delete updated[route.id];
    localStorage.setItem(pathStorageKey, JSON.stringify(updated));
    storedPaths = updated;
  } catch {
    element('draw-msg').textContent = '線を保存できません。';
    return false;
  }
  return true;
}

function navigationLinks(next, destination) {
  const coordinate = destination.position.join(',');
  const url = new URL('https://www.google.com/maps/dir/');
  url.search = new URLSearchParams({
    api: '1',
    destination: coordinate,
    travelmode: 'driving',
    dir_action: 'navigate',
  });
  const apple = new URL('https://maps.apple.com/directions');
  apple.search = new URLSearchParams({ destination: coordinate, mode: 'driving' });
  element('nav-next').href = url.href;
  element('nav-apple').href = apple.href;
  element('nav-heading').textContent = next ? '次の回収地点へナビ' : destination === depot ? '帰着地点へナビ' : '終点へナビ';
  element('nav-destination').textContent = destination.name;
}

function updateMapComparison(origin, destination, editing) {
  const comparison = element('map-compare');
  comparison.hidden = editing;
  if (editing) comparison.open = false;

  const start = origin.join(',');
  const end = destination.position.join(',');
  const samePoint = start === end;
  const url = new URL('https://maps.google.com/maps');
  url.search = new URLSearchParams(samePoint ? { q: end, z: '16' } : { saddr: start, daddr: end, dirflg: 'd' });
  url.searchParams.set('output', 'embed');
  url.searchParams.set('hl', 'ja');
  comparisonUrl = url.href;
  element('comparison-note').textContent = samePoint ? `${destination.name} 周辺` : `${destination.name} までの参考経路`;
  loadMapComparison();
}

function loadMapComparison() {
  const frame = element('comparison-map');
  if (!element('map-compare').open) {
    frame.removeAttribute('src');
    return;
  }
  if (comparisonUrl && frame.getAttribute('src') !== comparisonUrl) frame.src = comparisonUrl;
}

function updateGpsControls() {
  const tracking = gpsWatch !== null;
  element('gps').textContent = tracking ? '現在地へ戻る' : '現在地を表示';
  element('gps').disabled = draftPath !== null || gpsPending;
  element('gps-follow').textContent = tracking ? 'GPS追従を停止' : 'GPS追従を開始';
  element('gps-follow').disabled = draftPath !== null;
}

function clearGpsPosition() {
  gpsMarker?.remove();
  gpsAccuracy?.remove();
  gpsMarker = undefined;
  gpsAccuracy = undefined;
  gpsPoint = null;
  element('gps-fix').textContent = '';
}

function showGpsPosition({ coords, timestamp }) {
  const accuracy = coords.accuracy;
  gpsPoint = [coords.latitude, coords.longitude];
  if (gpsMarker) {
    gpsMarker.setLatLng(gpsPoint);
    gpsAccuracy.setLatLng(gpsPoint).setRadius(accuracy);
  } else {
    const style = { color: '#1979dc', interactive: false, pane: 'gps-overlay', className: 'gps-accuracy', weight: 1, fillOpacity: .12 };
    gpsAccuracy = L.circle(gpsPoint, { ...style, radius: accuracy }).addTo(map);
    gpsMarker = L.circleMarker(gpsPoint, {
      radius: 8, color: '#fff', weight: 3, fillColor: '#1979dc', fillOpacity: 1, pane: 'gps-overlay', className: 'gps-marker',
    }).addTo(map).bindPopup('現在地');
  }
  gpsAccuracy.bringToFront();
  gpsMarker.bringToFront();
  const time = new Date(timestamp).toLocaleTimeString('ja-JP');
  element('gps-fix').textContent = `推定精度 ±${Math.ceil(accuracy)} m ／ ${time} 取得`;
}

function centerGps(zoomIn = false) {
  if (!gpsPoint) return;
  if (zoomIn) map.setView(gpsPoint, Math.max(15, map.getZoom()), { animate: false });
  else map.panTo(gpsPoint, { animate: false });
}

function gpsAvailable() {
  if (map && window.isSecureContext && navigator.geolocation) return true;
  element('gpsmsg').textContent = '位置情報に対応したブラウザが必要です。';
  return false;
}

function gpsErrorMessage(error) {
  return error.code === 1
    ? '位置情報が許可されていません。設定を確認してください。'
    : '位置情報を取得できません。屋外で再試行してください。';
}

function locate() {
  if (!gpsAvailable()) return;
  if (gpsWatch !== null) {
    gpsCenterOnFix = true;
    centerGps(true);
    return;
  }
  gpsPending = true;
  const request = ++gpsRequest;
  updateGpsControls();
  clearGpsPosition();
  element('gpsmsg').textContent = '位置情報を取得中…';
  navigator.geolocation.getCurrentPosition((fix) => {
    if (request !== gpsRequest) return;
    gpsPending = false;
    showGpsPosition(fix);
    centerGps(true);
    element('gpsmsg').textContent = '現在地を表示しました。曜日を押すとルートに戻ります。';
    updateGpsControls();
  }, (error) => {
    if (request !== gpsRequest) return;
    gpsPending = false;
    element('gpsmsg').textContent = gpsErrorMessage(error);
    updateGpsControls();
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
}

function stopFollow(message = '') {
  if (gpsWatch !== null) navigator.geolocation.clearWatch(gpsWatch);
  gpsWatch = null;
  gpsPending = false;
  gpsRequest += 1;
  gpsCenterOnFix = false;
  clearGpsPosition();
  updateGpsControls();
  element('gpsmsg').textContent = message;
}

function toggleFollow() {
  if (gpsWatch !== null) {
    stopFollow('GPS追従を停止しました。');
    return;
  }
  if (!gpsAvailable()) return;

  const request = ++gpsRequest;
  gpsPending = false;
  clearGpsPosition();
  gpsCenterOnFix = true;
  element('gpsmsg').textContent = 'GPSの位置情報を取得中…';
  gpsWatch = navigator.geolocation.watchPosition((fix) => {
    if (request !== gpsRequest) return;
    const firstFix = gpsPoint === null;
    showGpsPosition(fix);
    if (gpsCenterOnFix) centerGps(firstFix);
    element('gpsmsg').textContent = 'GPS追従中。青い円は測位の目安です。';
  }, (error) => {
    if (request !== gpsRequest) return;
    if (error.code === 1) {
      stopFollow(gpsErrorMessage(error));
    } else {
      clearGpsPosition();
      element('gpsmsg').textContent = '位置情報が途切れました。次の測位を待っています。';
    }
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  updateGpsControls();
}

function setupRouteTools() {
  if (map) map.createPane('gps-overlay').style.zIndex = '625';
  element('map-compare').addEventListener('toggle', () => {
    loadMapComparison();
    map?.invalidateSize({ animate: false });
  });
  element('gps').addEventListener('click', locate);
  element('gps-follow').addEventListener('click', toggleFollow);
  element('draw-start').addEventListener('click', editDrawnPath);
  element('draw-undo').addEventListener('click', () => {
    draftPath.pop();
    draftChanged = true;
    renderDraft();
  });
  element('draw-clear').addEventListener('click', () => {
    draftPath = [];
    draftChanged = true;
    renderDraft();
  });
  element('draw-save').addEventListener('click', () => {
    if (draftPath?.length >= 2 && writeDrawnPath(draftPath, draftBasePath)) finishDrawnPath(`${route.day}曜日の線と回収地点を保存しました。`);
  });
  element('draw-cancel').addEventListener('click', () => finishDrawnPath('編集を取り消しました。'));
  element('draw-remove').addEventListener('click', () => {
    const current = getSavedPath();
    if (confirm(`${route.day}曜日の手描き線と手描き地点を削除しますか？`) && writeDrawnPath(null, current)) {
      finishDrawnPath(`${route.day}曜日の線を削除しました。`, true);
    }
  });
  map?.on('click', ({ latlng }) => {
    if (draftPath === null) return;
    const point = [latlng.lat, latlng.wrap().lng];
    const previous = draftPath.at(-1);
    if (previous && previous.position[0] === point[0] && previous.position[1] === point[1]) return;
    const id = `draw:${crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
    draftPath.push({ id, position: point, collect: !element('draw-passage').checked });
    draftChanged = true;
    renderDraft();
  });
  map?.on('dragstart', () => { gpsCenterOnFix = false; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (gpsWatch !== null || gpsPending)) stopFollow('画面を離れたため、位置情報の取得を停止。');
  });
  addEventListener('pagehide', () => {
    if (gpsWatch !== null || gpsPending) stopFollow('位置情報の取得を停止しました。');
  });
  addEventListener('storage', ({ key }) => {
    if (key !== pathStorageKey && key !== previousPathKey && key !== null) return;
    storedPaths = readDrawnPaths();
    if (draftPath === null) renderProgress();
  });
}
