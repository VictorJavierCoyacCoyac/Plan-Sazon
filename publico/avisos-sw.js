// Parte del service worker que recibe los avisos push. Lo carga el que genera Workbox.
self.addEventListener('push', (evento) => {
  let aviso = { id: 'aviso', titulo: 'Sazón', texto: '' };
  try {
    aviso = { ...aviso, ...evento.data.json() };
  } catch {
    // Sin contenido legible: iOS exige mostrar algo de todos modos.
  }
  evento.waitUntil(
    self.registration.showNotification(aviso.titulo, {
      body: aviso.texto,
      tag: aviso.id,
      icon: '/icono-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas[0];
      return abierta ? abierta.focus() : self.clients.openWindow('/');
    }),
  );
});
