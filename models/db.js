// models/db.js
// Módulo de conexión a MySQL usando mysql2/promise con pool de conexiones.

const mysql = require('mysql2/promise');
require('dotenv').config();

/**
 * Configuración del Pool de conexiones.
 * El "pool" permite reutilizar conexiones abiertas, mejorando el rendimiento
 * y evitando la sobrecarga de crear una nueva conexión para cada consulta.
 */
const dbConfig = {
  host: process.env.DB_HOST || 'IUDigital',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'inventarioksc',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '+00:00',
};

const pool = mysql.createPool(dbConfig);

/**
 * Función de inicialización y migraciones automáticas.
 * Se encarga de verificar la conexión y asegurar que las tablas y columnas necesarias existan.
 */
async function initDatabase() {
  let conn;
  try {
    conn = await pool.getConnection();
    console.log('✅ Conexión a MySQL establecida correctamente.');

    // ── Migraciones de Tablas y Columnas ─────────────────────

    // 1. Columna "activo" en usuarios
    try {
      await conn.query(`ALTER TABLE usuarios ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1`);
      console.log('✅ Migración: columna "activo" añadida a usuarios.');
    } catch (err) {
      if (err.errno !== 1060) console.warn('⚠️ usuarios.activo:', err.message);
    }

    // 2. Categorías en productos_insumos
    for (const col of ['es_taller', 'es_evento', 'es_producto']) {
      try {
        await conn.query(`ALTER TABLE productos_insumos ADD COLUMN ${col} TINYINT(1) NOT NULL DEFAULT 0`);
      } catch (err) {
        if (err.errno !== 1060) console.warn(`⚠️ productos_insumos.${col}:`, err.message);
      }
    }

    // 3. Tabla de Eventos
    await conn.query(`CREATE TABLE IF NOT EXISTS eventos (
      id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
      nombre       VARCHAR(255) NOT NULL,
      fecha        DATE NOT NULL,
      responsable  VARCHAR(120) NOT NULL,
      estado       ENUM('activo','terminado') NOT NULL DEFAULT 'activo',
      creado_en    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      terminado_en TIMESTAMP NULL,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB`);

    // 4. Tabla de Items por Evento
    await conn.query(`CREATE TABLE IF NOT EXISTS eventos_items (
      id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
      evento_id   INT UNSIGNED NOT NULL,
      producto_id INT UNSIGNED NOT NULL,
      cantidad    INT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (id),
      UNIQUE KEY uq_evento_producto (evento_id, producto_id),
      CONSTRAINT fk_ei_evento   FOREIGN KEY (evento_id)   REFERENCES eventos (id)           ON DELETE CASCADE,
      CONSTRAINT fk_ei_producto FOREIGN KEY (producto_id) REFERENCES productos_insumos (id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);

    // 5. Ajuste de tipo de dato en eventos_items
    try {
      await conn.query(`ALTER TABLE eventos_items MODIFY COLUMN cantidad INT UNSIGNED NOT NULL DEFAULT 0`);
    } catch (err) {
      console.warn('⚠️ Ajuste eventos_items:', err.message);
    }

    // 6. Tabla de Talleres
    await conn.query(`CREATE TABLE IF NOT EXISTS talleres (
      id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
      tipo_taller    VARCHAR(100) NOT NULL,
      descripcion    TEXT NOT NULL,
      num_asistentes INT UNSIGNED NOT NULL,
      lugar          VARCHAR(255) NOT NULL,
      fecha          DATE NOT NULL,
      responsable    VARCHAR(120) NOT NULL,
      notas          TEXT NULL,
      estado         ENUM('activo','terminado') NOT NULL DEFAULT 'activo',
      creado_en      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      terminado_en   TIMESTAMP NULL,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB`);

    // 7. Tabla de Items por Taller
    await conn.query(`CREATE TABLE IF NOT EXISTS talleres_items (
      id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
      taller_id   INT UNSIGNED NOT NULL,
      producto_id INT UNSIGNED NOT NULL,
      cantidad    INT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (id),
      UNIQUE KEY uq_taller_producto (taller_id, producto_id),
      CONSTRAINT fk_ti_taller   FOREIGN KEY (taller_id)   REFERENCES talleres (id)              ON DELETE CASCADE,
      CONSTRAINT fk_ti_producto FOREIGN KEY (producto_id) REFERENCES productos_insumos (id)     ON DELETE RESTRICT
    ) ENGINE=InnoDB`);

    console.log('🚀 Base de datos sincronizada correctamente.');

  } catch (err) {
    console.error('❌ Error fatal de base de datos:', err.message);
    process.exit(1);
  } finally {
    if (conn) conn.release();
  }
}

// Ejecutar inicialización al cargar el módulo
initDatabase();

module.exports = pool;

