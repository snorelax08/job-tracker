self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => { const m = e.data.json(); e.waitUntil(self.registration.showNotification(m.title, { body: m.body, icon: '/icon.png' })); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async c => { if (c[0]) { c[0].postMessage('refresh'); return c[0].focus(); } return self.clients.openWindow('/'); })); });
