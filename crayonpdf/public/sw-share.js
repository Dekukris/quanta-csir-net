// Added to the service worker: files shared to the installed app from another app arrive as a form. They're kept on
// the device and picked up by src/lib/incoming.ts. The form never reaches the web host.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'POST' || new URL(request.url).pathname !== new URL('share', self.registration.scope).pathname) return;
  event.respondWith(
    (async () => {
      try {
        const files = (await request.formData()).getAll('files').filter((file) => file instanceof File);
        await caches.delete('crayonpdf-shared');
        const cache = await caches.open('crayonpdf-shared');
        await Promise.all(files.map((file, i) => cache.put(`./shared/${i}`, new Response(file, { headers: { 'Content-Type': file.type, 'X-Name': encodeURIComponent(file.name) } }))));
      } catch (error) {
        console.info('Shared files:', error); // Storage is full, most likely. The app opens without them.
      }
      return Response.redirect('./?shared', 303);
    })(),
  );
});
