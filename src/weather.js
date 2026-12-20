// Weather is opt-in. Only the Worker talks to Open-Meteo. Share a report
// across an area, never use a player id or forward the incoming headers.
function point(area, cf) {
  if (area === 'dumka') return [24.27, 87.25];
  if (area !== 'nearby') return null;
  const pair = [cf?.latitude, cf?.longitude];
  if (pair.some((v,i) => typeof v !== 'string' || !v.trim() || !Number.isFinite(+v) || Math.abs(+v) > (i ? 180 : 90))) return null;
  return pair.map(v => Math.round(+v * 4) / 4);
}

export async function weatherReport(request, { get = fetch, cache = globalThis.caches?.default } = {}) {
  const url = new URL(request.url);
  const fail = status => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'GET') return fail(405);
  const coords = point(url.searchParams.get('area'), request.cf);
  if (!coords) return fail(400);
  const [lat, lon] = coords;
  const key = url.origin + '/weather-grid/v1/' + lat + '/' + lon;
  const reply = data => Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  const cached = await cache?.match(key).catch(() => null);
  if (cached) return reply(await cached.json());
  const api = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
    '&current=weather_code,is_day,temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m&timezone=auto&timeformat=unixtime';
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await get(api, { signal: controller.signal, redirect: 'manual' });
    if (!res.ok) return fail(503);
    const { current: c, utc_offset_seconds: offset } = await res.json();
    const data = { time: c.time, code: c.weather_code, day: c.is_day, temp: c.temperature_2m,
      cover: c.cloud_cover, speed: c.wind_speed_10m, direction: c.wind_direction_10m, offset };
    if (!Object.values(data).every(Number.isFinite) || Math.abs(Date.now()/1000 - data.time) > 1800) return fail(502);
    await cache?.put(key, Response.json(data, { headers: { 'Cache-Control': 'public, max-age=600' } })).catch(() => {});
    return reply(data);
  } catch {
    return fail(503);
  } finally { clearTimeout(timer); }
}
