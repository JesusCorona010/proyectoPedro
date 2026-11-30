// DATOS LOCALES (IndexedDB)
// Base de datos guardada en el dispositivo. Solo guarda y consulta datos, no habla con el servidor.
//  - productos: copia del catálogo para consultarlo sin conexión
//  - ventasPendientes: ventas hechas sin internet que faltan por subir al servidor
// El envío de las ventas pendientes al servidor está en sincronizacion.js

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
