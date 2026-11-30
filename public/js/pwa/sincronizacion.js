// SINCRONIZACIÓN (ventas sin conexión)
// Cuando no hay internet la venta se guarda en IndexedDB (datos-locales.js)
// y cuando vuelve la conexión se sube al servidor.
// Usa funciones de app.js (cargarDashboard, cargarVentas, renderizarGrid, etc.) y de notificaciones.js (notificar).

// Sube al servidor todas las ventas pendientes. Regresa cuántas se subieron.
async function subirVentasPendientes() {
    const pendientes = await obtenerVentasPendientes();
    let subidas = 0;

    for(const venta of pendientes) {
        try {
            const res = await fetch('/ventas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    productos: venta.productos,
                    metodoPago: venta.metodoPago,
                    fecha: venta.fecha
                })
            });
            const data = await res.json();

            if(data.success) {
                // Se borra en cuanto se sube, para no duplicarla si se corta la conexión a la mitad
                await eliminarVentaPendiente(venta.idLocal);
                subidas++;
            }
        } catch (error) {
            // Sigue sin conexión: se queda en la cola para el siguiente intento
            break;
        }
    }

    return subidas;
}

// VENTAS SIN CONEXIÓN

async function guardarVentaOffline(productos) {
    try {
        const total = productos.reduce((acc, p) => acc + (p.cantidad * p.precioUnitario), 0);

        await guardarVentaPendiente({
            productos,
            metodoPago,
            total,
            fecha: new Date().toISOString()
        });
        await descontarStockLocal(productos);

        // Se refleja el nuevo stock en pantalla sin ir al servidor
        productosDisponibles = await obtenerProductosLocal();
        carrito = [];
        renderizarGrid(productosDisponibles);
        renderizarCarrito();

        mostrarNotificacion(`Sin conexión: venta de $${total.toFixed(2)} guardada. Se subirá al volver el internet`, 'advertencia');
        notificar('Venta guardada sin conexión', `Total $${total.toFixed(2)}. Se sincronizará automáticamente.`);

        registrarSincronizacion().catch(() => {});
        actualizarEstadoConexion();
    } catch (error) {
        console.log('Hubo un error: ', error);
        mostrarNotificacion('No se pudo guardar la venta en el dispositivo', 'error');
    }
}

// Le pide al service worker que avise cuando vuelva la conexión (Background Sync)
async function registrarSincronizacion() {
    if('serviceWorker' in navigator && 'SyncManager' in window) {
        const registro = await navigator.serviceWorker.ready;
        await registro.sync.register('sync-ventas');
    }
}

let sincronizando = false;

async function sincronizarVentas() {
    if(sincronizando || !navigator.onLine) return;
    sincronizando = true;

    try {
        const subidas = await subirVentasPendientes();

        if(subidas > 0) {
            mostrarNotificacion(`${subidas} venta(s) sincronizada(s) con el servidor`);
            notificar('Ventas sincronizadas', `Se subieron ${subidas} venta(s) hechas sin conexión`);

            // Se refresca lo que esté en pantalla
            cargarDashboard();
            const paginaActiva = document.querySelector('.page.active').id;
            if(paginaActiva === 'ventas') cargarVentas();
            if(paginaActiva === 'historial') cargarHistorial();
            if(paginaActiva === 'productos') cargarProductos();
            verificarStockBajo(true);
        }
    } catch (error) {
        console.log('Hubo un error: ', error);
    } finally {
        sincronizando = false;
        actualizarEstadoConexion();
    }
}

// INDICADOR DE CONEXIÓN

async function actualizarEstadoConexion() {
    const indicador = document.getElementById('estadoConexion');
    let pendientes = 0;

    try {
        pendientes = (await obtenerVentasPendientes()).length;
    } catch (error) {
        console.log('Hubo un error: ', error);
    }

    const textoPendientes = pendientes > 0 ? ` · ${pendientes} venta(s) por subir` : '';

    if(navigator.onLine) {
        indicador.className = 'estado-conexion en-linea';
        indicador.innerHTML = `<i class="fa-solid fa-wifi"></i> En línea${textoPendientes}`;
    } else {
        indicador.className = 'estado-conexion sin-conexion';
        indicador.innerHTML = `<i class="fa-solid fa-plane"></i> Sin conexión${textoPendientes}`;
    }
}

window.addEventListener('online', () => {
    mostrarNotificacion('Conexión recuperada, sincronizando...');
    actualizarEstadoConexion();
    sincronizarVentas();
});

window.addEventListener('offline', () => {
    mostrarNotificacion('Sin conexión. Puedes seguir vendiendo, se guardará en el dispositivo', 'advertencia');
    actualizarEstadoConexion();
});
