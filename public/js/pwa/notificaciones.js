// NOTIFICACIONES DEL SISTEMA (API Notification)
// Pide permiso al usuario y muestra avisos del sistema (stock bajo, ventas sincronizadas).
// Las notificaciones dentro de la pantalla (mostrarNotificacion) siguen en app.js.

const btnNotificaciones = document.getElementById('btnNotificaciones');

function actualizarBotonNotificaciones() {
    if(!('Notification' in window) || Notification.permission === 'granted') {
        btnNotificaciones.style.display = 'none';
    } else if(Notification.permission === 'denied') {
        btnNotificaciones.innerHTML = '<i class="fa-solid fa-bell-slash"></i> Notificaciones bloqueadas';
        btnNotificaciones.disabled = true;
    }
}

btnNotificaciones.addEventListener('click', async () => {
    const permiso = await Notification.requestPermission();

    if(permiso === 'granted') {
        mostrarNotificacion('Notificaciones activadas');
        notificar('Magic Star', 'Te avisaremos de stock bajo y ventas sincronizadas');
    } else {
        mostrarNotificacion('No se dieron permisos para notificaciones', 'advertencia');
    }
    actualizarBotonNotificaciones();
});

async function notificar(titulo, mensaje) {
    if(!('Notification' in window) || Notification.permission !== 'granted') return;

    const opciones = {
        body: mensaje,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        vibrate: [100, 50, 100]
    };

    try {
        // Se muestra desde el service worker porque en celular "new Notification" no funciona
        const registro = await navigator.serviceWorker.ready;
        await registro.showNotification(titulo, opciones);
    } catch (error) {
        new Notification(titulo, opciones);
    }
}

// Al cargar la página se decide si el botón de permiso se muestra, se bloquea o se oculta
actualizarBotonNotificaciones();
