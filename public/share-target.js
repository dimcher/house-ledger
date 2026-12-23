async function keepFile(cache, file) {
  const headers = { 'Content-Type': file.type, 'X-Filename': encodeURIComponent(file.name) };
  await cache.put(`/shared/${crypto.randomUUID()}`, new Response(file, { headers }));
}

async function receiveShare(request) {
  const form = await request.formData();
  const files = form.getAll('receipts').filter((item) => item instanceof File && item.size > 0);
  const cache = await caches.open('shared-receipts');
  await Promise.all(files.map((file) => keepFile(cache, file)));
  return Response.redirect('/', 303);
}

self.addEventListener('fetch', (event) => {
  const isShare = event.request.method === 'POST' && new URL(event.request.url).pathname === '/share';
  if (isShare) event.respondWith(receiveShare(event.request));
});
