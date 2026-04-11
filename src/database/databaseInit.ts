import * as SQLite from 'expo-sqlite';

// 1. Cria ou abre o arquivo do banco de dados na memória do celular
export const db = SQLite.openDatabaseSync('alarmeOnibus.db');

// 2. Função para criar as tabelas caso não existam
export function initDatabase() {
  try {
    db.execSync(`
      CREATE TABLE IF NOT EXISTS destinations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        radius_meters INTEGER NOT NULL
      );
    `);
    console.log("✅ Banco de dados e tabela inicializados com sucesso!");
  } catch (error) {
    console.error("❌ Erro ao inicializar o banco de dados: ", error);
  }
}