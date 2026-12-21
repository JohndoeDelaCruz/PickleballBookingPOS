const offline = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Player account — Offline</title>
<style>body{margin:12vh auto;padding:0 20px;max-width:440px;font:1rem system-ui;background:#f4f5ed;color:#203b2e}a{color:inherit;font-weight:700}</style>
<main><h1>You’re offline</h1><p>Reconnect to view your bookings, check availability, or update your profile.</p><a href="/my-bookings">Try again</a></main>`;

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  // Bookings, payment status, and profile pages always come from the network.
  event.respondWith(fetch(event.request).catch(() => new Response(offline, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  })));
});
