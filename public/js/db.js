// BASE DE DATOS LOCAL (IndexedDB)
// Este archivo lo usan la app (app.js) y el service worker (sw.js)
//  - productos: copia del catálogo para consultarlo sin conexión
//  - ventasPendientes: ventas hechas sin internet que faltan por subir al servidor

const DB_NOMBRE = 'magicstar-db';
const DB_VERSION = 1;

function abrirDB() {
    return new Promise((resolve, reject) => {
        const peticion = indexedDB.open(DB_NOMBRE, DB_VERSION);

        // Se ejecuta la primera vez (o cuando cambia la versión) para crear las tablas
        peticion.onupgradeneeded = (e) => {
            const db = e.target.result;

            if(!db.objectStoreNames.contains('productos')) {
                db.createObjectStore('productos', { keyPath: 'id' });
            }
            if(!db.objectStoreNames.contains('ventasPendientes')) {
                db.createObjectStore('ventasPendientes', { keyPath: 'idLocal', autoIncrement: true });
            }
        };

        peticion.onsuccess = () => resolve(peticion.result);
        peticion.onerror = () => reject(peticion.error);
    });
}

// Helper para ejecutar una operación dentro de una transacción
async function operacionDB(tabla, modo, operacion) {
    const db = await abrirDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(tabla, modo);
        const store = tx.objectStore(tabla);
        const resultado = operacion(store);

        tx.oncomplete = () => resolve(resultado && 'result' in resultado ? resultado.result : undefined);
        tx.onerror = () => reject(tx.error);
    });
}

// PRODUCTOS

// Reemplaza el catálogo local con el que viene del servidor
function guardarProductosLocal(productos) {
    return operacionDB('productos', 'readwrite', (store) => {
        store.clear();
        productos.forEach(p => store.put(p));
    });
}

function obtenerProductosLocal() {
    return operacionDB('productos', 'readonly', (store) => store.getAll());
}

// Descuenta stock en local cuando se vende sin conexión
async function descontarStockLocal(productosVendidos) {
    const productos = await obtenerProductosLocal();

    return operacionDB('productos', 'readwrite', (store) => {
        productosVendidos.forEach(v => {
            const p = productos.find(x => x.id === v.idProducto);
            if(p) {
                p.stock = Math.max(0, p.stock - v.cantidad);
                store.put(p);
            }
        });
    });
}

// VENTAS PENDIENTES (cola de sincronización)

function guardarVentaPendiente(venta) {
    return operacionDB('ventasPendientes', 'readwrite', (store) => store.add(venta));
}

function obtenerVentasPendientes() {
    return operacionDB('ventasPendientes', 'readonly', (store) => store.getAll());
}

function eliminarVentaPendiente(idLocal) {
    return operacionDB('ventasPendientes', 'readwrite', (store) => store.delete(idLocal));
}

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
