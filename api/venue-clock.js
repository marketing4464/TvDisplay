// A short round trip supplies the same clock to signage devices with different local settings.
export function GET() {
  return Response.json({ now: Date.now() }, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
