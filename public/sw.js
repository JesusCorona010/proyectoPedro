// SERVICE WORKER - Magic Star
// Caché estático: archivos base de la app (se guardan al instalar)
// Caché dinámico: lo que se va consultando mientras se usa (API, fuentes, etc.)

importScripts('/js/db.js');

const CACHE_ESTATICO = 'magicstar-estatico-v1';
const CACHE_DINAMICO = 'magicstar-dinamico-v1';
const LIMITE_DINAMICO = 60;

const ARCHIVOS_ESTATICOS = [
    '/',
    '/index.html',
    '/css/styles.css',
    '/js/app.js',
    '/js/db.js',
    '/manifest.json',
    '/icons/icon-192.png',
    '/icons/icon-512.png'
];

// Librerías externas (CDN). Se guardan aparte para que si una falla no se caiga la instalación.
const ARCHIVOS_CDN = [
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css',
    'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'
];

const RUTAS_API = ['/productos', '/categorias', '/ventas'];

// INSTALACIÓN: se llena el caché estático
self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_ESTATICO).then(async (cache) => {
            await cache.addAll(ARCHIVOS_ESTATICOS);
            await Promise.all(ARCHIVOS_CDN.map(url => cache.add(url).catch(() => {})));
        })
    );
    self.skipWaiting();
});

// ACTIVACIÓN: se borran cachés de versiones anteriores
self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then(nombres => Promise.all(
            nombres
                .filter(n => n !== CACHE_ESTATICO && n !== CACHE_DINAMICO)
                .map(n => caches.delete(n))
        ))
    );
    self.clients.claim();
});

// Evita que el caché dinámico crezca sin límite
async function limpiarCache(nombre, limite) {
    const cache = await caches.open(nombre);
    const llaves = await cache.keys();
    if(llaves.length > limite) {
        await cache.delete(llaves[0]);
        limpiarCache(nombre, limite);
    }
}

// Estrategia para la API: primero red, si no hay conexión se usa lo último guardado
async function redPrimero(request) {
    try {
        const respuesta = await fetch(request);
        const cache = await caches.open(CACHE_DINAMICO);
        cache.put(request, respuesta.clone());
        limpiarCache(CACHE_DINAMICO, LIMITE_DINAMICO);
        return respuesta;
    } catch (error) {
        const enCache = await caches.match(request);
        if(enCache) return enCache;

        return new Response(
            JSON.stringify({ success: false, offline: true, message: 'Sin conexión', data: [] }),
            { headers: { 'Content-Type': 'application/json' } }
        );
    }
}

// Estrategia para archivos: primero caché, si no está se descarga y se guarda
async function cachePrimero(request) {
    const enCache = await caches.match(request);
    if(enCache) return enCache;

    try {
        const respuesta = await fetch(request);
        const cache = await caches.open(CACHE_DINAMICO);
        cache.put(request, respuesta.clone());
        limpiarCache(CACHE_DINAMICO, LIMITE_DINAMICO);
        return respuesta;
    } catch (error) {
        // Si es una página y no hay red, se muestra la app guardada
        if(request.mode === 'navigate') return caches.match('/index.html');
        return new Response('', { status: 503, statusText: 'Sin conexión' });
    }
}

self.addEventListener('fetch', (e) => {
    const { request } = e;

    // Solo se cachean las consultas (GET). Los POST/PUT/DELETE van directo al servidor.
    if(request.method !== 'GET') return;

    const url = new URL(request.url);
    const esApi = url.origin === self.location.origin &&
                  RUTAS_API.some(ruta => url.pathname.startsWith(ruta));

    e.respondWith(esApi ? redPrimero(request) : cachePrimero(request));
});

// SINCRONIZACIÓN EN SEGUNDO PLANO (Background Sync)
// Se dispara cuando el navegador detecta que regresó la conexión
self.addEventListener('sync', (e) => {
    if(e.tag === 'sync-ventas') {
        e.waitUntil(sincronizarDesdeSW());
    }
});

async function sincronizarDesdeSW() {
    const clientes = await self.clients.matchAll({ type: 'window' });

    // Si la app está abierta, que ella sincronice (así actualiza la pantalla)
    if(clientes.length > 0) {
        clientes.forEach(c => c.postMessage({ tipo: 'sincronizar' }));
        return;
    }

    // Si la app está cerrada, el service worker sube las ventas por su cuenta
    const subidas = await subirVentasPendientes();
    if(subidas > 0) {
        await self.registration.showNotification('Magic Star', {
            body: `${subidas} venta(s) sincronizada(s) con el servidor`,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png'
        });
    }
}

// Al tocar una notificación se abre (o enfoca) la app
self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    e.waitUntil(
        self.clients.matchAll({ type: 'window' }).then(clientes => {
            if(clientes.length > 0) return clientes[0].focus();
            return self.clients.openWindow('/');
        })
    );
});
