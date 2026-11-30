// REGISTRO DEL SERVICE WORKER
// Registra el service worker (serviceworker.js) y escucha sus avisos.
// El código del service worker está en public/serviceworker.js

if('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/serviceworker.js')
            .then(() => console.log('Service Worker registrado'))
            .catch(error => console.log('Error al registrar el Service Worker: ', error));
    });

    // El service worker avisa cuando regresó la conexión (Background Sync)
    navigator.serviceWorker.addEventListener('message', (e) => {
        if(e.data && e.data.tipo === 'sincronizar') sincronizarVentas();
    });
}
