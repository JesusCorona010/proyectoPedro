// CÁMARA: ESCÁNER DE CÓDIGO DE BARRAS
// Este archivo solo se encarga de abrir la cámara, leer el código y avisar.
// Lo que se hace con el código leído se define en app.js (alEscanearVenta y alEscanearProducto).
// Usa la librería html5-qrcode (se carga en index.html).

const modalEscaner = document.getElementById('modalEscaner');
let lector = null;
let codigoLeido = false;
let alLeerCodigo = null;   // función que se ejecuta cuando se lee un código

// Recibe la función que se va a ejecutar con el código leído
async function abrirEscaner(alLeer) {
    if(typeof Html5Qrcode === 'undefined') {
        mostrarNotificacion('El lector no está disponible. Revisa tu conexión', 'error');
        return;
    }

    alLeerCodigo = alLeer;
    codigoLeido = false;
    modalEscaner.classList.add('active');

    lector = new Html5Qrcode('lectorCamara');

    try {
        // El navegador pide permiso para usar la cámara la primera vez
        await lector.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 260, height: 140 } },
            codigoEscaneado
        );
    } catch (error) {
        console.log('Hubo un error: ', error);
        mostrarNotificacion('No se pudo acceder a la cámara. Revisa los permisos', 'error');
        cerrarEscaner();
    }
}

async function cerrarEscaner() {
    if(lector) {
        try {
            if(lector.isScanning) await lector.stop();
            lector.clear();
        } catch (error) {
            console.log('Hubo un error: ', error);
        }
        lector = null;
    }
    modalEscaner.classList.remove('active');
}

function codigoEscaneado(codigo) {
    if(codigoLeido) return;   // evita leer el mismo código varias veces seguidas
    codigoLeido = true;
    cerrarEscaner();
    alLeerCodigo(codigo);
}

document.getElementById('cerrarEscaner').addEventListener('click', cerrarEscaner);
