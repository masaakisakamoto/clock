import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

// One adapter for persistent local clocks and isolated in-memory tests.
export function database(filename = ':memory:') {
  const db = new DatabaseSync(filename);
  const dir = new URL('./drizzle/', import.meta.url);
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  transaction(() => {
    db.exec('CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)');
    const applied = db.prepare('SELECT name FROM migrations WHERE name = ?');
    const record = db.prepare('INSERT INTO migrations (name) VALUES (?)');
    for (const file of readdirSync(dir).filter(name => name.endsWith('.sql')).sort()) {
      if (applied.get(file)) continue;
      db.exec(readFileSync(new URL(file, dir), 'utf8'));
      record.run(file);
    }
  });

  return {
    prepare(query) {
      const stmt = db.prepare(query);
      function bind(...params) {
        return {
          bind,
          first(column) {
            const row = stmt.get(...params);
            return (column ? row?.[column] : row) ?? null;
          },
          all: () => ({ success: true, results: stmt.all(...params) }),
          run: () => ({ success: true, meta: stmt.run(...params), results: [] }),
        };
      }
      return bind();
    },
    // A transaction must not yield to a second request on this connection.
    batch: queries => transaction(() => queries.map(query => query.run())),
    close: () => db.close(),
  };
}
