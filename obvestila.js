// Obvestila urednikom na napravi (service worker, samo za /admin). Strani ne shranjuje in zahtevkov ne prestreza.
addEventListener('push',e=>e.waitUntil(registration.showNotification('Prijavljen komentar',{
  body:'Bralec je prijavil komentar na Digitalniku. Odpri ga in preglej.',icon:'/favicon-192.png',tag:'prijava',renotify:true
})));
addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.openWindow('/admin#/komentarji?f=prijavljeni'));
});
