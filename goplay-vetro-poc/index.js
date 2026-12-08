'use strict';

// Vetro Shard proof of concept. ES5 for older Tizen Node runtimes.
var http = require('http');
var net = require('net');
var crypto = require('crypto');
var url = require('url');
var os = require('os');
var APP = 'v5nL9eupWh.GoPlay';
function allocBuffer(size) { return Buffer.alloc ? Buffer.alloc(size) : new Buffer(size); }
function makeBuffer(value) { return Buffer.from ? Buffer.from(value) : new Buffer(value); }
function decodeBase64(value) { return Buffer.from ? Buffer.from(value, 'base64') : new Buffer(value, 'base64'); }
var PATTERNS = [
  '*://dai.google.com/ondemand/dash/content/*/vid/*/GRQ/streams/*/time-events.json*',
  '*://pubads.g.doubleclick.net/ondemand/dash/content/*/vid/*/GRQ/streams/*/time-events.json*',
  '*://imasdk.googleapis.com/js/sdkloader/ima3.js*',
  '*://imasdk.googleapis.com/js/core/dai_iframe*.html*',
  '*://pagead2.googlesyndication.com/omsdk/releases/live/omweb-v1.js*',
  '*://securepubads.g.doubleclick.net/gpt*',
  '*://shared.mediahuis.be/ka-ching/goplay/ka-ching.umd.js*',
  '*://cdn.kaching.eu.com/latest/play/kaching.js*',
  '*://litix.io/*', '*://*.litix.io/*',
  '*://appboycdn.com/*', '*://*.appboycdn.com/*',
  '*://gemius.pl/*', '*://*.gemius.pl/*',
  '*://www.googletagmanager.com/gtm.js*'
];
var AD_SEGMENT_PATTERNS = [
  '*://dai.google.com/segments/redirect/*source%3Ddclk_video_ads*',
  '*://dai.google.com/segments/redirect/*source%3ddclk_video_ads*',
  '*://*.googlevideo.com/videoplayback*source=dclk_video_ads*',
  '*://*.googlevideo.com/videoplayback*source%3Ddclk_video_ads*'
];
var MPD_PATTERNS = [
  '*://pubads.g.doubleclick.net/*manifest.mpd*',
  '*://*.doubleclick.net/*manifest.mpd*',
  '*://dai.google.com/*manifest.mpd*'
];
// Add new ad media delivery domains here only after a trace confirms them.
var AD_MEDIA_HOSTS = ['googlevideo.com', 'dai.google.com', 'doubleclick.net', 'googlesyndication.com', 'googleadservices.com'];
var PAGE = '<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light dark">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<style>body{font:14px system-ui;margin:16px}h2{margin:0 0 8px}#summary{padding:10px;background:#8882;margin:8px 0;white-space:pre-wrap}.bar{display:flex;gap:8px;margin:10px 0}input{font:inherit;padding:7px;min-width:16em}button{font:inherit;padding:7px}div.table{max-height:72vh;overflow:auto}table{border-collapse:collapse;width:100%;font:12px ui-monospace,monospace}th{position:sticky;top:0;background:#333;color:#fff;text-align:left}td,th{padding:5px;border-bottom:1px solid #8885;vertical-align:top}td.url{overflow-wrap:anywhere;min-width:22em}td.result{max-width:20em;overflow-wrap:anywhere}.blocked{color:#d66}.ok{color:#5a7}</style>' +
  '<h2>GoPlay network log</h2><div id="summary">Loading status…</div>' +
  '<div class="bar"><button id="periodToggle">Turn manifest ad-period skip off</button><span id="periodNote">On by default. Removes only periods identified as ad media.</span></div>' +
  '<div class="bar"><button id="adToggle">Enable exact ad-fragment test</button><span id="adNote">Off: matching is logged only. On: matching ad fragments are blocked.</span></div>' +
  '<div class="bar"><input id="q" placeholder="Filter by host, path, rule, error…"><button id="refresh">Refresh</button></div>' +
  '<div id="count"></div><div class="table"><table><thead><tr><th>Time</th><th>Method</th><th>Type</th><th>URL (query removed)</th><th>Status / error</th><th>MIME</th><th>Bytes</th><th>Rule</th></tr></thead><tbody id="rows"></tbody></table></div>' +
  '<script>' +
  'var allRows=[];function cell(tr,value,cls){var td=document.createElement("td");td.textContent=value||"";if(cls)td.className=cls;tr.appendChild(td)}' +
  'function render(){var q=document.getElementById("q").value.toLowerCase(),body=document.getElementById("rows");while(body.firstChild)body.removeChild(body.firstChild);var shown=0;for(var i=allRows.length-1;i>=0&&shown<250;i--){var x=allRows[i],line=[x.method,x.type,x.url,x.result,x.mimeType,x.rule].join(" ").toLowerCase();if(q&&line.indexOf(q)<0)continue;var tr=document.createElement("tr");cell(tr,x.time);cell(tr,x.method);cell(tr,x.type);cell(tr,x.url,"url");cell(tr,x.result,"result");cell(tr,x.mimeType);cell(tr,x.bytes?String(x.bytes):"");cell(tr,x.rule);if(x.result&&(/blocked|failed|error|err_/i).test(x.result))tr.className="blocked";else if(x.result&&(/200|204|206|304|complete|finished|noop/i).test(x.result))tr.className="ok";body.appendChild(tr);shown++}document.getElementById("count").textContent="Showing "+shown+" of "+allRows.length+" retained requests (most recent first)."}' +
  'function poll(){fetch("status").then(function(r){return r.json()}).then(function(s){document.getElementById("summary").textContent="State: "+s.phase+" | Inspector: "+(s.inspectorHost||"-")+" | Captured: "+s.logCount+" | Filtered: "+s.intercepted+"\\nManifest ad periods: "+(s.manifestSkip?"SKIP ON":"off")+" | rewritten: "+s.manifestsRewritten+" | periods removed: "+s.periodsRemoved+"\\nAd fragments: "+(s.adSegments?"BLOCKING":"log only")+" | matched: "+s.adSegmentsSeen+" | blocked: "+s.adSegmentsBlocked+"\\nLast rule: "+(s.lastRule||"-")+" | Last path: "+(s.lastPath||"")+(s.error?"\\nError: "+s.error:"");document.getElementById("periodToggle").textContent=s.manifestSkip?"Turn manifest ad-period skip off":"Enable manifest ad-period skip";document.getElementById("periodNote").textContent=s.manifestSkip?"Active for manifests loaded after enabling. Reload the episode to apply it.":"Off by default. Removes only manifest periods marked as DAI ad media.";document.getElementById("adToggle").textContent=s.adSegments?"Stop exact ad-fragment test":"Enable exact ad-fragment test";document.getElementById("adNote").textContent=s.adSegments?"Only requests labeled ad-segment candidate are blocked. Click to turn it off.":"Off: matching is logged only. On: matching ad fragments are blocked."}).catch(function(){document.getElementById("summary").textContent="Status unavailable"});fetch("logs").then(function(r){return r.json()}).then(function(d){allRows=d.events||[];render()}).catch(function(){})}' +
  'document.getElementById("q").oninput=render;document.getElementById("refresh").onclick=poll;document.getElementById("periodToggle").onclick=function(){fetch("manifest-toggle",{method:"POST"}).then(poll).catch(poll)};document.getElementById("adToggle").onclick=function(){fetch("adsegments-toggle",{method:"POST"}).then(poll).catch(poll)};poll();setInterval(poll,1500)</script>';

function safeNetworkUrl(value) {
  try {
    var u = url.parse(String(value));
    if (!u.hostname) return String(u.protocol || 'unknown:');
    var path = u.pathname || '/';
    if (path.length > 180 || /[;=]/.test(path)) path = '/[long-path-redacted]';
    else path = path.replace(/\/content\/[^/]+\/vid\/[^/]+/i, '/content/{id}/vid/{id}')
      .replace(/\/(?:[A-Fa-f0-9-]{36}|[A-Za-z0-9_-]{48,})(?=\/|$)/g, '/{id}');
    return String(u.protocol || 'https:') + '//' + String(u.hostname).toLowerCase() + (u.port ? ':' + u.port : '') + path;
  } catch (e) { return '[unparseable URL]'; }
}

function ruleFor(value) {
  var u;
  try { u = url.parse(String(value)); } catch (e) { return null; }
  var host = String(u.hostname || '').toLowerCase();
  var path = u.pathname || '/';
  if ((host === 'dai.google.com' || host === 'pubads.g.doubleclick.net') && /^\/ondemand\/dash\/content\/[^/]+\/vid\/[^/]+\/GRQ\/streams\/[^/]+\/time-events\.json$/.test(path)) return { id: 'timeEvents', action: 'block' };
  if (host === 'imasdk.googleapis.com' && path === '/js/sdkloader/ima3.js') return { id: 'ima3Noop', action: 'noop' };
  if (host === 'imasdk.googleapis.com' && /^\/js\/core\/dai_iframe[^/]*\.html$/.test(path)) return { id: 'daiFrame', action: 'block' };
  if (host === 'pagead2.googlesyndication.com' && path === '/omsdk/releases/live/omweb-v1.js') return { id: 'omSdkNoop', action: 'noop' };
  if (host === 'securepubads.g.doubleclick.net' && /\/gpt$/.test(path)) return { id: 'securePubadsGpt', action: 'block' };
  if (host === 'shared.mediahuis.be' && path === '/ka-ching/goplay/ka-ching.umd.js') return { id: 'mediahuisKaching', action: 'block' };
  if (host === 'cdn.kaching.eu.com' && path === '/latest/play/kaching.js') return { id: 'kaching', action: 'block' };
  if (host === 'litix.io' || /\.litix\.io$/.test(host)) return { id: 'litix', action: 'block' };
  if (host === 'appboycdn.com' || /\.appboycdn\.com$/.test(host)) return { id: 'appboy', action: 'block' };
  if (host === 'gemius.pl' || /\.gemius\.pl$/.test(host)) return { id: 'gemius', action: 'block' };
  if (host === 'www.googletagmanager.com' && path === '/gtm.js') return { id: 'googleTagManager', action: 'noop' };
  return null;
}

// Match only the exact ad marker from the console experiment. Never retain or
// display source query values; inspect the nested DAI original URL in memory.
function adSegmentCandidate(value) {
  var outer;
  try { outer = url.parse(String(value), true); } catch (e) { return false; }
  var host = String(outer.hostname || '').toLowerCase();
  var path = outer.pathname || '/';
  if (host === 'dai.google.com' && /^\/segments\/redirect\//.test(path)) {
    try {
      var original = outer.query && outer.query.orig;
      var inner = url.parse(String(original || ''), true);
      return String(inner.query && inner.query.source || '') === 'dclk_video_ads';
    } catch (e) { return false; }
  }
  return /(?:^|\.)googlevideo\.com$/.test(host) && path === '/videoplayback' &&
    String(outer.query && outer.query.source || '') === 'dclk_video_ads';
}

// Inspect only structural DASH ad markers; never retain or display MPD text,
// URLs, query parameters, identifiers, or response contents.
function mpdDiagnostic(xml) {
  xml = String(xml || '');
  function count(re) { var m = xml.match(re); return m ? m.length : 0; }
  var periods = [], re = /<Period\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Period\s*>)/gi, match, index = 0;
  while ((match = re.exec(xml)) && periods.length < 60) {
    index++;
    var attrs = match[1] || '', body = match[2] || '';
    var dur = /\bduration=["']([^"']+)["']/i.exec(attrs);
    var media = [];
    if (/googlevideo\.com/i.test(body)) media.push('googlevideo');
    if (/stream3-vod\.cdn1\.sbs\.prd\.telenet-ops\.be/i.test(body)) media.push('play-vod');
    if (/dai\.google\.com\/segments\/redirect/i.test(body)) media.push('dai-redirect');
    if (/source(?:%3d|=)dclk_video_ads/i.test(body)) media.push('dclk-source');
    if (/\/geo\/SSAI\//i.test(body)) media.push('play-ssai');
    if (!media.length) media.push('no-period-url-match');
    periods.push(index + (dur ? ':' + dur[1] : '') + ':' + media.join('+'));
  }
  return 'MPD inspect: Periods=' + count(/<Period(?:\s|>)/gi) +
    ', EventStreams=' + count(/<EventStream(?:\s|>)/gi) +
    ', Events=' + count(/<Event(?:\s|>)/gi) +
    ', SCTE markers=' + count(/scte[-:]|urn:scte/gi) +
    ', ad markers=' + count(/\bad[-_ ]?(?:break|period|segment|insertion)\b|\bsplice\b/gi) +
    ', manifest URL hints: googlevideo=' + count(/googlevideo\.com/gi) +
    ', play-vod=' + count(/stream3-vod\.cdn1\.sbs\.prd\.telenet-ops\.be/gi) +
    ', dclk-source=' + count(/source(?:%3d|=)dclk_video_ads/gi) +
    ', periods [index:duration:host-hints]=[' + periods.join(',') + ']';
}

function parseIsoDuration(value) {
  var m = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(String(value || ''));
  if (!m) return null;
  return (Number(m[1] || 0) * 86400) + (Number(m[2] || 0) * 3600) + (Number(m[3] || 0) * 60) + Number(m[4] || 0);
}

function hasExplicitAdMarker(value) {
  return /dclk_video_ads|scte(?:35|-35)|urn:scte|ad[-_ ]?(?:break|period|segment|insertion)|advertisement|splice_info_section/i.test(String(value || ''));
}

function hasMediaAssetReference(value) {
  return /\/videoplayback\b|\/segments\/redirect\/|\.(?:mp4|m4s)(?:[^a-z]|$)/i.test(String(value || ''));
}

function hasKnownAdDeliveryReference(value) {
  var body = String(value || '').toLowerCase();
  for (var i = 0; i < AD_MEDIA_HOSTS.length; i++) {
    var host = AD_MEDIA_HOSTS[i], at = body.indexOf(host);
    while (at >= 0) {
      var end = at;
      while (end < body.length && !/[\s"'<>]/.test(body.charAt(end))) end++;
      if (hasMediaAssetReference(body.slice(at, end))) return true;
      at = body.indexOf(host, at + host.length);
    }
  }
  return false;
}

function hasPlayContentReference(value) {
  return /stream3-vod\.cdn1\.sbs\.prd\.telenet-ops\.be|\/geo\/SSAI\//i.test(String(value || ''));
}

function isKnownDaiMpd(value) {
  try {
    var u = url.parse(String(value));
    var host = String(u.hostname || '').toLowerCase();
    return (host === 'dai.google.com' || host === 'doubleclick.net' || /\.doubleclick\.net$/.test(host)) && /\.mpd$/i.test(u.pathname || '');
  } catch (e) { return false; }
}

function formatIsoDuration(seconds) {
  var rounded = Math.round(Math.max(0, seconds) * 1000) / 1000;
  return 'PT' + rounded.toFixed(3).replace(/0+$/, '').replace(/\.$/, '') + 'S';
}

function setXmlAttribute(tag, name, value) {
  var re = new RegExp('(\\s' + name + '\\s*=\\s*)(["\'])([^"\']*)(["\'])', 'i');
  if (re.test(tag)) return tag.replace(re, function (_, before, quote) { return before + quote + value + quote; });
  if (/\/>$/.test(tag)) return tag.replace(/\/>$/, ' ' + name + '="' + value + '"/>');
  return tag.replace(/>$/, ' ' + name + '="' + value + '">');
}

// Rebuild a static VOD MPD only when the period layout is continuous and all
// durations are explicit. Remove only periods whose own media references carry
// both the Googlevideo host and Google's dclk_video_ads source marker.
function rewriteMpd(xml) {
  xml = String(xml || '');
  var rootMatch = /<MPD\b[^>]*>/i.exec(xml);
  if (!rootMatch) return { ok: false, reason: 'MPD root missing' };
  var rootTag = rootMatch[0];
  var typeMatch = /\btype=["']([^"']+)["']/i.exec(rootTag);
  if (typeMatch && typeMatch[1].toLowerCase() !== 'static') return { ok: false, reason: 'MPD is not static VOD' };
  var totalMatch = /\bmediaPresentationDuration=["']([^"']+)["']/i.exec(rootTag);
  var totalDuration = totalMatch ? parseIsoDuration(totalMatch[1]) : null;
  if (totalDuration === null) return { ok: false, reason: 'MPD duration unavailable' };

  var re = /<Period\b[^>]*>[\s\S]*?<\/Period\s*>/gi, periods = [], match;
  while ((match = re.exec(xml)) && periods.length < 100) {
    var raw = match[0], open = /^<Period\b[^>]*>/i.exec(raw);
    if (!open) return { ok: false, reason: 'Period tag could not be read' };
    var durationMatch = /\bduration=["']([^"']+)["']/i.exec(open[0]);
    var startMatch = /\bstart=["']([^"']+)["']/i.exec(open[0]);
    var duration = durationMatch ? parseIsoDuration(durationMatch[1]) : null;
    if (duration === null || duration <= 0) return { ok: false, reason: 'A period has no usable duration' };
    var body = raw.slice(open[0].length).replace(/<\/Period\s*>$/i, '');
    periods.push({ startAt: match.index, endAt: re.lastIndex, raw: raw, open: open[0], body: body,
      duration: duration, explicitStart: startMatch ? parseIsoDuration(startMatch[1]) : null,
      explicitAd: hasExplicitAdMarker(body) && hasMediaAssetReference(body),
      knownAdDelivery: hasKnownAdDeliveryReference(body), content: hasPlayContentReference(body) });
  }
  if (!periods.length || periods.length >= 100) return { ok: false, reason: 'Unexpected period count' };

  var hasContent = false;
  for (var c = 0; c < periods.length; c++) if (periods[c].content) hasContent = true;
  var expected = 0, removed = 0, removedDuration = 0, retained = 0;
  for (var i = 0; i < periods.length; i++) {
    var period = periods[i];
    period.ad = !period.content && (period.explicitAd || (hasContent && period.knownAdDelivery && period.duration <= 180));
    if (period.explicitStart !== null && Math.abs(period.explicitStart - expected) > 1.0) return { ok: false, reason: 'Period timeline contains a gap or overlap' };
    period.start = period.explicitStart === null ? expected : period.explicitStart;
    expected = period.start + period.duration;
    if (period.ad) { removed++; removedDuration += period.duration; } else retained++;
  }
  if (!removed || !retained || Math.abs(expected - totalDuration) > 1.0 || removedDuration >= totalDuration) return { ok: false, reason: 'Period durations do not match MPD presentation duration' };

  var out = '', cursor = 0, shift = 0;
  for (var j = 0; j < periods.length; j++) {
    var p = periods[j];
    out += xml.slice(cursor, p.startAt);
    if (p.ad) shift += p.duration;
    else {
      var adjustedStart = Math.max(0, p.start - shift);
      var newOpen = setXmlAttribute(p.open, 'start', formatIsoDuration(adjustedStart));
      out += newOpen + p.body + '</Period>';
    }
    cursor = p.endAt;
  }
  out += xml.slice(cursor);
  var newTotal = totalDuration - removedDuration;
  var rewrittenRoot = setXmlAttribute(rootTag, 'mediaPresentationDuration', formatIsoDuration(newTotal));
  out = out.slice(0, rootMatch.index) + rewrittenRoot + out.slice(rootMatch.index + rootTag.length);
  return { ok: true, body: out, removed: removed, retained: retained, skippedSeconds: removedDuration };
}

function cdpClient(host, port, wsPath) {
  var socket, buffer = allocBuffer(0), ready = false, nextId = 0, pending = {}, listeners = {}, closed = false;
  var client = {};
  function emit(name, params) {
    (listeners[name] || []).slice().forEach(function (fn) { try { fn(params); } catch (e) {} });
  }
  function sendFrame(opcode, payload) {
    if (!socket || closed) throw new Error('Inspector socket is closed');
    payload = Buffer.isBuffer(payload) ? payload : makeBuffer(String(payload));
    var mask = crypto.randomBytes(4), head, i;
    if (payload.length < 126) {
      head = makeBuffer([0x80 | opcode, 0x80 | payload.length]);
    } else if (payload.length < 65536) {
      head = allocBuffer(4); head[0] = 0x80 | opcode; head[1] = 0x80 | 126; head.writeUInt16BE(payload.length, 2);
    } else {
      head = allocBuffer(10); head[0] = 0x80 | opcode; head[1] = 0x80 | 127;
      head.writeUInt32BE(Math.floor(payload.length / 4294967296), 2);
      head.writeUInt32BE(payload.length >>> 0, 6);
    }
    var out = allocBuffer(payload.length);
    for (i = 0; i < payload.length; i++) out[i] = payload[i] ^ mask[i % 4];
    socket.write(Buffer.concat([head, mask, out]));
  }
  function parseFrames() {
    while (buffer.length >= 2) {
      var b0 = buffer[0], b1 = buffer[1], op = b0 & 15, len = b1 & 127, offset = 2;
      if (len === 126) { if (buffer.length < 4) return; len = buffer.readUInt16BE(2); offset = 4; }
      else if (len === 127) { if (buffer.length < 10) return; var high = buffer.readUInt32BE(2); if (high !== 0) throw new Error('Oversize inspector frame'); len = buffer.readUInt32BE(6); offset = 10; }
      var maskOn = (b1 & 128) !== 0, mask, i;
      if (maskOn) { if (buffer.length < offset + 4) return; mask = buffer.slice(offset, offset + 4); offset += 4; }
      if (len > 2 * 1024 * 1024) throw new Error('Oversize inspector frame');
      if (buffer.length < offset + len) return;
      var body = makeBuffer(buffer.slice(offset, offset + len));
      if (maskOn) for (i = 0; i < body.length; i++) body[i] ^= mask[i % 4];
      buffer = buffer.slice(offset + len);
      if (op === 9) { sendFrame(10, body); continue; }
      if (op === 8) { closed = true; socket.end(); emit('close', {}); continue; }
      if (op !== 1) continue;
      var msg;
      try { msg = JSON.parse(body.toString('utf8')); } catch (e) { continue; }
      if (msg.id && pending[msg.id]) {
        var cb = pending[msg.id]; delete pending[msg.id];
        if (msg.error) cb(new Error(msg.error.message || 'Inspector command failed'));
        else cb(null, msg.result || {});
      } else if (msg.method) emit(msg.method, msg.params || {});
    }
  }
  client.on = function (name, fn) { (listeners[name] || (listeners[name] = [])).push(fn); };
  client.send = function (method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++nextId, timer = setTimeout(function () { delete pending[id]; reject(new Error('Inspector command timed out: ' + method)); }, 7000);
      pending[id] = function (err, result) { clearTimeout(timer); if (err) reject(err); else resolve(result); };
      try { sendFrame(1, JSON.stringify({ id: id, method: method, params: params || {} })); }
      catch (e) { clearTimeout(timer); delete pending[id]; reject(e); }
    });
  };
  client.close = function () { closed = true; try { if (socket) sendFrame(8, ''); } catch (e) {} try { if (socket) socket.end(); } catch (e) {} };
  client.ready = new Promise(function (resolve, reject) {
    var key = crypto.randomBytes(16).toString('base64'), handshake = allocBuffer(0);
    socket = net.connect(port, host);
    socket.setTimeout(15000, function () { reject(new Error('Inspector socket timed out')); socket.destroy(); });
    socket.on('error', reject);
    socket.on('connect', function () {
      socket.write('GET ' + wsPath + ' HTTP/1.1\r\nHost: ' + host + ':' + port + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + key + '\r\nSec-WebSocket-Version: 13\r\n\r\n');
    });
    socket.on('data', function (chunk) {
      if (!ready) {
        handshake = Buffer.concat([handshake, chunk]);
        var end = handshake.indexOf('\r\n\r\n');
        if (end < 0) return;
        if (!/^HTTP\/1\.1 101\b/.test(handshake.slice(0, end).toString('utf8'))) { reject(new Error('Inspector did not accept WebSocket')); socket.destroy(); return; }
        ready = true; socket.setTimeout(0); resolve();
        var rest = handshake.slice(end + 4); handshake = allocBuffer(0);
        if (rest.length) { buffer = Buffer.concat([buffer, rest]); parseFrames(); }
      } else { buffer = Buffer.concat([buffer, chunk]); try { parseFrames(); } catch (e) { reject(e); socket.destroy(); } }
    });
    socket.on('close', function () { if (!closed) emit('close', {}); });
  });
  return client;
}

function inspectorTarget(host, port) {
  return new Promise(function (resolve, reject) {
    var req = http.get({ hostname: host, port: port, path: '/json/list', timeout: 3500 }, function (res) {
      var body = '';
      res.setEncoding('utf8'); res.on('data', function (s) { body += s; if (body.length > 200000) req.abort(); });
      res.on('end', function () {
        try {
          var targets = JSON.parse(body), t = targets.filter(function (x) { return x.type === 'page' && x.webSocketDebuggerUrl; })[0];
          if (!t) reject(new Error('No page target in inspector response'));
          else resolve(url.parse(t.webSocketDebuggerUrl));
        } catch (e) { reject(new Error('Could not read inspector targets: ' + e.message)); }
      });
    });
    req.on('error', reject); req.on('timeout', function () { req.abort(); reject(new Error('Inspector HTTP timeout')); });
  });
}

function inspectorHosts() {
  var hosts = ['127.0.0.1', '127.0.0.2'], seen = { '127.0.0.1': true, '127.0.0.2': true };
  var all = os.networkInterfaces() || {};
  Object.keys(all).forEach(function (name) {
    (all[name] || []).forEach(function (entry) {
      var family = entry.family;
      if (!entry.internal && (family === 'IPv4' || family === 4) && entry.address && !seen[entry.address]) {
        seen[entry.address] = true; hosts.push(entry.address);
      }
    });
  });
  return hosts;
}

function findInspectorTarget(hosts, port, index, errors) {
  if (index >= hosts.length) return Promise.reject(new Error('RWI unreachable on TV interfaces (' + errors.join(', ') + ')'));
  return inspectorTarget(hosts[index], port).then(function (target) {
    return { host: hosts[index], target: target };
  }, function (error) {
    errors.push(hosts[index] + ':' + String(error.code || error.message || 'failed'));
    return findInspectorTarget(hosts, port, index + 1, errors);
  });
}

module.exports = function (ctx) {
  var state = { phase: 'idle', error: '', intercepted: 0, lastRule: '', lastPath: '', since: '', inspectorHost: '', networkLog: [], adSegments: false, adSegmentsSeen: 0, adSegmentsBlocked: 0, manifestSkip: true, manifestsRewritten: 0, periodsRemoved: 0 };
  var cdp = null, stopping = false, launchPromise = null, byRequestId = {};
  function addNetworkEntry(p) {
    var req = p.request || {}, entry = {
      time: new Date().toISOString().slice(11, 23),
      requestId: String(p.requestId || ''), method: String(req.method || ''),
      type: String(p.type || ''), url: safeNetworkUrl(req.url || ''),
      result: 'pending', rule: '', mimeType: '', bytes: 0
    };
    if (adSegmentCandidate(req.url || '')) {
      entry.rule = 'ad-segment candidate (source=dclk_video_ads)';
      state.adSegmentsSeen++;
    }
    if (p.redirectResponse) entry.result = 'redirect ' + String(p.redirectResponse.status || '');
    state.networkLog.push(entry);
    byRequestId[entry.requestId] = entry;
    if (state.networkLog.length > 500) {
      var removed = state.networkLog.shift();
      if (removed.requestId && byRequestId[removed.requestId] === removed) delete byRequestId[removed.requestId];
    }
    return entry;
  }
  function mappedEntry(id) { return byRequestId[String(id)] || null; }
  function markRule(requestId, rule, requestUrl) {
    var entry = mappedEntry(requestId) || addNetworkEntry({ requestId: requestId, request: { url: requestUrl, method: '' }, type: '' });
    entry.rule = rule.id + ' (' + rule.action + ')';
    entry.url = safeNetworkUrl(requestUrl);
    state.intercepted++;
    state.lastRule = entry.rule;
    state.lastPath = safeNetworkUrl(requestUrl);
  }
  function attachNetworkLog(client) {
    client.on('Network.requestWillBeSent', function (p) { addNetworkEntry(p); });
    client.on('Network.responseReceived', function (p) {
      var entry = mappedEntry(p.requestId);
      if (!entry) return;
      var response = p.response || {};
      entry.result = String(response.status || '') + (response.statusText ? ' ' + response.statusText : '');
      entry.mimeType = String(response.mimeType || '');
    });
    client.on('Network.loadingFinished', function (p) {
      var entry = mappedEntry(p.requestId);
      if (entry && entry.result === 'pending') entry.result = 'finished';
      if (entry) entry.bytes = Math.max(0, Math.round(Number(p.encodedDataLength) || 0));
      if (entry && isKnownDaiMpd(entry.url)) {
        client.send('Network.getResponseBody', { requestId: p.requestId }).then(function (body) {
          var text = body && body.body || '';
          if (body && body.base64Encoded) text = Buffer.from(text, 'base64').toString('utf8');
          var diagnostic = mpdDiagnostic(text);
          entry.rule = /^manifestSkip \(/.test(entry.rule) ? entry.rule + '; ' + diagnostic : diagnostic;
          text = '';
        }, function () { entry.rule = 'MPD inspect unavailable'; }).then(function () {
          delete byRequestId[String(p.requestId)];
        });
      } else delete byRequestId[String(p.requestId)];
    });
    client.on('Network.loadingFailed', function (p) {
      var entry = mappedEntry(p.requestId);
      if (entry) entry.result = String(p.errorText || 'failed') + (p.blockedReason ? ' (' + p.blockedReason + ')' : '');
      delete byRequestId[String(p.requestId)];
    });
  }
  function logRule(rule, requestUrl) {
    state.intercepted++;
    state.lastRule = rule.id + ' (' + rule.action + ')';
    state.lastPath = safePath(requestUrl);
  }
  function startPageFilter(client) {
    attachNetworkLog(client);
    client.on('Fetch.requestPaused', function (p) {
      var requestUrl = p.request && p.request.url;
      if (p.responseStatusCode && state.manifestSkip && isKnownDaiMpd(requestUrl)) {
        if (Number(p.responseStatusCode) === 200) handleMpdResponse(client, p);
        else client.send('Fetch.continueRequest', { requestId: p.requestId }).catch(function () {});
        return;
      }
      var isAdSegment = state.adSegments && adSegmentCandidate(requestUrl);
      var rule = isAdSegment ? { id: 'adSegments', action: 'block' } : ruleFor(requestUrl);
      if (!rule) { client.send('Fetch.continueRequest', { requestId: p.requestId }).catch(function () {}); return; }
      markRule(p.networkId || p.requestId, rule, requestUrl);
      if (isAdSegment) state.adSegmentsBlocked++;
      if (rule.action === 'noop') {
        client.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'application/javascript; charset=utf-8' }], body: '' }).catch(function (e) { state.error = e.message; });
      } else client.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(function (e) { state.error = e.message; });
    });
    return client.send('Network.enable', {})
      .then(function () { return enableFetchPatterns(client); })
      .then(function () { return client.send('Page.reload', { ignoreCache: false }); });
  }
  function enableFetchPatterns(client) {
    var patterns = PATTERNS.slice();
    if (state.adSegments) patterns = patterns.concat(AD_SEGMENT_PATTERNS);
    var fetchPatterns = patterns.map(function (p) { return { urlPattern: p, requestStage: 'Request' }; });
    if (state.manifestSkip) MPD_PATTERNS.forEach(function (pattern) { fetchPatterns.push({ urlPattern: pattern, requestStage: 'Response' }); });
    return client.send('Fetch.enable', { patterns: fetchPatterns });
  }
  function reconfigureFetch() {
    return cdp.send('Fetch.disable', {}).then(function () { return enableFetchPatterns(cdp); });
  }
  function toggleAdSegments() {
    if (!cdp || state.phase !== 'filter active') return Promise.reject(new Error('GoPlay filter is not active'));
    var next = !state.adSegments;
    if (next) state.manifestSkip = false;
    state.adSegments = next;
    return reconfigureFetch().then(function () {
      state.lastRule = next ? 'adSegments (exact source match enabled)' : 'adSegments (log only)';
      return { enabled: state.adSegments };
    }, function (e) {
      state.adSegments = false;
      state.error = String(e && e.message || e).slice(0, 180);
      return enableFetchPatterns(cdp).then(function () { throw e; }, function () { throw e; });
    });
  }
  function toggleManifestSkip() {
    if (!cdp || state.phase !== 'filter active') return Promise.reject(new Error('GoPlay filter is not active'));
    state.manifestSkip = !state.manifestSkip;
    if (state.manifestSkip) state.adSegments = false;
    return reconfigureFetch().then(function () {
      state.lastRule = state.manifestSkip ? 'manifestSkip (exact DAI periods enabled)' : 'manifestSkip (off)';
      return { enabled: state.manifestSkip };
    }, function (e) {
      state.manifestSkip = false;
      state.error = String(e && e.message || e).slice(0, 180);
      return enableFetchPatterns(cdp).then(function () { throw e; }, function () { throw e; });
    });
  }
  function handleMpdResponse(client, paused) {
    var networkEntry = mappedEntry(paused.networkId || paused.requestId);
    if (networkEntry) networkEntry.rule = 'manifestSkip (inspecting DAI periods)';
    client.send('Fetch.getResponseBody', { requestId: paused.requestId }).then(function (response) {
      var source = response && response.body || '';
      if (response && response.base64Encoded) source = decodeBase64(source).toString('utf8');
      var result = rewriteMpd(source);
      var bodyText = result.ok ? result.body : source;
      var headers = (paused.responseHeaders || []).filter(function (h) {
        return !/^(content-length|content-encoding|content-range|transfer-encoding|etag|content-md5)$/i.test(String(h.name || ''));
      });
      if (networkEntry) networkEntry.rule = result.ok ? 'manifestSkip (removed ' + result.removed + ' ad periods)' : 'manifestSkip unchanged (' + result.reason + ')';
      state.lastRule = networkEntry ? networkEntry.rule : (result.ok ? 'manifestSkip (rewritten)' : 'manifestSkip unchanged (' + result.reason + ')');
      state.lastPath = safeNetworkUrl(paused.request && paused.request.url || '');
      return client.send('Fetch.fulfillRequest', {
        requestId: paused.requestId,
        responseCode: Number(paused.responseStatusCode) || 200,
        responseHeaders: headers,
        body: makeBuffer(bodyText).toString('base64')
      }).then(function () {
        if (result.ok) {
          state.manifestsRewritten++;
          state.periodsRemoved += result.removed;
        }
      });
    }).then(function () {
      if (networkEntry) networkEntry.result = String(paused.responseStatusCode || 200) + ' (manifest response handled)';
    }, function (e) {
      state.error = ('Manifest response could not be rewritten: ' + String(e && e.message || e)).slice(0, 180);
      if (networkEntry) networkEntry.rule = 'manifestSkip failed open';
      return client.send('Fetch.continueRequest', { requestId: paused.requestId }).catch(function () {});
    });
  }
  function exec(command, timeout) { return ctx.execute(command, timeout); }
  function cleanupFailed(reason) {
    state.phase = 'fallback'; state.error = String(reason && reason.message || reason || 'POC setup failed').slice(0, 180);
    if (cdp) { cdp.close(); cdp = null; }
    return exec('app_launcher -k ' + APP, 5000).catch(function () {}).then(function () { throw new Error(state.error); });
  }
  function launch(appId) {
    if (appId !== APP || stopping) return Promise.resolve(false);
    if (launchPromise) {
      state.lastRule = 'duplicate launch ignored (startup already running)';
      return Promise.resolve(true);
    }
    if (state.phase === 'filter active' && cdp) {
      state.lastRule = 'active GoPlay switched to foreground';
      return exec('app_launcher -s ' + APP, 8000).then(function () { return true; }, function (e) {
        state.error = ('Could not switch active GoPlay to foreground: ' + String(e && e.message || e)).slice(0, 180);
        return false;
      });
    }
    state.phase = 'starting debug app'; state.error = '';
    var attempt = exec('app_launcher -k ' + APP, 5000).catch(function () {}).then(function () {
      return exec('app_launcher -w -s ' + APP, 25000);
    }).then(function (result) {
      var output = String((result && result.stdout || '') + '\n' + (result && result.stderr || ''));
      var match = output.match(/(?:debug\s*)?port\s*[:=]\s*(\d{4,5})/i);
      if (!match) throw new Error('Debug launch gave no RWI port; ' + output.slice(0, 100));
      state.phase = 'connecting inspector';
      return findInspectorTarget(inspectorHosts(), Number(match[1]), 0, []).then(function (found) {
        var target = found.target;
        state.inspectorHost = found.host;
        cdp = cdpClient(found.host, Number(target.port) || Number(match[1]), target.pathname + (target.search || ''));
        var attached = cdp;
        cdp.on('close', function () {
          if (cdp === attached) {
            cdp = null;
            if (!stopping && state.phase !== 'stopped' && state.phase !== 'fallback') {
              state.phase = 'inspector disconnected';
              state.error = 'GoPlay inspector disconnected; clicking the launcher tile can start it again.';
            }
          }
        });
        return cdp.ready.then(function () { state.phase = 'installing URL filters'; return startPageFilter(cdp); });
      });
    }).then(function () {
      state.phase = 'filter active'; state.since = new Date().toISOString(); return true;
    }).catch(cleanupFailed);
    launchPromise = attempt;
    return attempt.then(function (result) { launchPromise = null; return result; }, function (error) { launchPromise = null; throw error; });
  }
  return {
    start: function () { stopping = false; },
    stop: function () { stopping = true; if (cdp) { cdp.close(); cdp = null; } state.phase = 'stopped'; },
    status: function () { return { phase: state.phase, error: state.error, inspectorHost: state.inspectorHost, intercepted: state.intercepted, logCount: state.networkLog.length, lastRule: state.lastRule, lastPath: state.lastPath, since: state.since, adSegments: state.adSegments, adSegmentsSeen: state.adSegmentsSeen, adSegmentsBlocked: state.adSegmentsBlocked, manifestSkip: state.manifestSkip, manifestsRewritten: state.manifestsRewritten, periodsRemoved: state.periodsRemoved }; },
    route: function (req, res, sub) {
      if (sub === 'ui') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(PAGE); return true; }
      if (sub === 'status') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ phase: state.phase, error: state.error, inspectorHost: state.inspectorHost, intercepted: state.intercepted, logCount: state.networkLog.length, lastRule: state.lastRule, lastPath: state.lastPath, since: state.since, adSegments: state.adSegments, adSegmentsSeen: state.adSegmentsSeen, adSegmentsBlocked: state.adSegmentsBlocked, manifestSkip: state.manifestSkip, manifestsRewritten: state.manifestsRewritten, periodsRemoved: state.periodsRemoved })); return true; }
      if (sub === 'logs') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ events: state.networkLog })); return true; }
      if (sub === 'adsegments-toggle' && req.method === 'POST') {
        toggleAdSegments().then(function (result) { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(result)); }, function (e) { res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: String(e && e.message || e).slice(0, 180) })); });
        return true;
      }
      if (sub === 'manifest-toggle' && req.method === 'POST') {
        toggleManifestSkip().then(function (result) { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(result)); }, function (e) { res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: String(e && e.message || e).slice(0, 180) })); });
        return true;
      }
      return false;
    },
    launch: launch
  };
};
