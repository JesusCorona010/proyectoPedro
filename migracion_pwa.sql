-- Agrega el código de barras a una base que ya existía (correr una sola vez)
USE inventario_accesorios;
ALTER TABLE productos ADD COLUMN IF NOT EXISTS codigo_barras VARCHAR(50) NULL UNIQUE AFTER nombre;
