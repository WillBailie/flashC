/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * In-memory mock for expo-sqlite for Jest testing.
 * Supports basic CRUD, JOINs, and defaults.
 */

interface ColumnDef { name: string; type: string; hasDefault: boolean; defaultValue?: string }

interface Table {
  columns: ColumnDef[];
  rows: Record<string, any>[];
  autoIncrement: number;
}

const tables: Record<string, Table> = {};

function resetTables() {
  Object.keys(tables).forEach((key) => delete tables[key]);
}

function parseColumns(colDefs: string): ColumnDef[] {
  const result: ColumnDef[] = [];
  const parts = colDefs.split(',').map((c) => c.trim());
  for (const part of parts) {
    const upper = part.toUpperCase();
    if (upper.startsWith('FOREIGN KEY') || upper.startsWith('PRIMARY KEY') || upper.startsWith('UNIQUE')) {
      continue;
    }
    const words = part.split(/\s+/);
    const name = words[0];
    const type = words[1] || 'TEXT';
    const defaultIdx = words.findIndex((w) => w.toUpperCase() === 'DEFAULT');
    const hasDefault = defaultIdx !== -1;
    let defaultValue: string | undefined;
    if (hasDefault) {
      const afterDefault = words.slice(defaultIdx + 1).join(' ');
      let dv = afterDefault.replace(/^'(.+)'$/, '$1');
      dv = dv.replace(/^\((.+)\)$/, '$1');
      defaultValue = dv;
    }
    result.push({ name, type, hasDefault, defaultValue });
  }
  return result;
}

function getOrCreateTable(name: string, columnDefs?: ColumnDef[]): Table {
  if (!tables[name]) {
    tables[name] = { columns: columnDefs || [], rows: [], autoIncrement: 1 };
  }
  return tables[name];
}

function applyDefaults(table: Table, row: Record<string, any>): void {
  for (const col of table.columns) {
    if (row[col.name] !== undefined) continue;
    if (col.hasDefault) {
      if (col.name === 'created_at' || col.name === 'modified_at') {
        row[col.name] = new Date().toISOString();
      } else if (col.defaultValue === 'datetime(\'now\')') {
        row[col.name] = new Date().toISOString();
      } else if (col.defaultValue === '1.3') {
        row[col.name] = 1.3;
      } else if (col.defaultValue === '2.5') {
        row[col.name] = 2.5;
      } else if (col.defaultValue === '0') {
        row[col.name] = 0;
      } else if (col.defaultValue === '1970-01-01') {
        row[col.name] = '1970-01-01T00:00:00.000Z';
      } else if (col.defaultValue && col.defaultValue !== '') {
        row[col.name] = col.defaultValue;
      }
    } else {
      row[col.name] = null;
    }
  }
}

function parseCreateTable(sql: string): { name: string; columnDefs: ColumnDef[] } | null {
  const match = sql.match(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(([\s\S]*)\)/i);
  if (!match) return null;
  return { name: match[1], columnDefs: parseColumns(match[2]) };
}

function parseInsert(sql: string, params: any[]): { table: string; values: Record<string, any>; autoId: boolean } | null {
  const match = sql.match(/INSERT (?:OR \w+ )?INTO (\w+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
  if (!match) return null;
  const table = match[1];
  const cols = match[2].split(',').map((c) => c.trim());
  const valuePlaceholders = match[3].split(',').map((v) => v.trim());

  const values: Record<string, any> = {};
  let paramIdx = 0;

  for (let i = 0; i < cols.length; i++) {
    if (valuePlaceholders[i] === '?') {
      values[cols[i]] = params[paramIdx++];
    } else {
      values[cols[i]] = valuePlaceholders[i].replace(/^'(.*)'$/, '$1');
    }
  }

  const autoId = values.id === undefined;
  return { table, values, autoId };
}

function parseUpdate(sql: string, params: any[]): { table: string; updates: Record<string, any>; whereCol: string; whereVal: any } | null {
  const match = sql.match(/UPDATE\s+(\w+)\s+SET\s+([\s\S]*?)\s+WHERE\s+(\w+)\s*=\s*\?/i);
  if (!match) return null;
  const table = match[1];
  const setClause = match[2];
  const whereCol = match[3];

  const updates: Record<string, any> = {};
  const pairs = setClause.split(',').map((p) => p.trim());
  let usedParams = 0;

  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const col = pair.substring(0, eqIdx).trim();
    const val = pair.substring(eqIdx + 1).trim();
    if (val === '?') {
      updates[col] = params[usedParams++];
    } else {
      updates[col] = val.replace(/^'(.*)'$/, '$1');
    }
  }

  const whereVal = params[usedParams];
  return { table, updates, whereCol, whereVal };
}

function parseDelete(sql: string, params: any[]): { table: string; whereCol: string; whereVal: any } | null {
  const match = sql.match(/DELETE FROM (\w+) WHERE (\w+) = \?/i);
  if (!match) return null;
  return { table: match[1], whereCol: match[2], whereVal: params[0] };
}

function evalOp(val: any, target: any, operator: string): boolean {
  if (operator === '<=') {
    const v1 = new Date(val).getTime();
    const v2 = new Date(target).getTime();
    if (!isNaN(v1) && !isNaN(v2)) return v1 <= v2;
  }
  if (operator === '=') {
    return String(val) === String(target);
  }
  if (operator === '<') {
    return Number(val) < Number(target);
  }
  if (operator === '>') {
    return Number(val) > Number(target);
  }
  return String(val) === String(target);
}

class MockStatement {
  private mockDb: MockDatabase;
  private sql: string;

  constructor(mockDb: MockDatabase, sql: string) {
    this.mockDb = mockDb;
    this.sql = sql;
  }

  executeAsync(params: any[] = []): Promise<{ lastInsertRowId: number; changes: number }> {
    return this.mockDb.runAsync(this.sql, params);
  }

  finalizeAsync(): Promise<void> {
    return Promise.resolve();
  }

  finalizeSync(): void {}
}

class MockDatabase {
  prepareAsync(sql: string): Promise<MockStatement> {
    return Promise.resolve(new MockStatement(this, sql));
  }

  async withTransactionAsync(task: () => Promise<void>): Promise<void> {
    await task();
  }

  execAsync(sql: string): Promise<void> {
    const createTableMatches = sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(([\s\S]*?)\);/gi);
    for (const match of createTableMatches) {
      const colStr = match[2];
      const name = match[1];
      const existing = tables[name];
      if (!existing) {
        tables[name] = { columns: parseColumns(colStr), rows: [], autoIncrement: 1 };
      }
    }
    const alterMatches = sql.matchAll(/ALTER TABLE (\w+) ADD COLUMN (\w+) ([^;\n]+)/gi);
    for (const match of alterMatches) {
      const table = getOrCreateTable(match[1]);
      const columnName = match[2];
      if (table.columns.some((column) => column.name === columnName)) continue;
      const [column] = parseColumns(`${columnName} ${match[3]}`);
      if (column) table.columns.push(column);
      for (const row of table.rows) applyDefaults(table, row);
    }
    return Promise.resolve();
  }

  runAsync(sql: string, params: any[] = []): Promise<{ lastInsertRowId: number; changes: number }> {
    if (/INSERT/i.test(sql)) {
      const parsed = parseInsert(sql, params);
      if (parsed) {
        const table = getOrCreateTable(parsed.table);
        const row = { ...parsed.values };
        applyDefaults(table, row);
        if (parsed.autoId) {
          row.id = table.autoIncrement++;
        }
        table.rows.push(row);
        return Promise.resolve({ lastInsertRowId: row.id, changes: 1 });
      }
    }

    if (/UPDATE/i.test(sql)) {
      // Handle UPDATE ... SET ... WHERE id IN (?, ?, ...)
      const updateInMatch = sql.match(/UPDATE\s+(\w+)\s+SET\s+(\w+)\s*=\s*\?\s*WHERE\s+(\w+)\s+IN\s+\(([^)]*)\)/i);
      if (updateInMatch) {
        const table = getOrCreateTable(updateInMatch[1]);
        const setCol = updateInMatch[2];
        const whereCol = updateInMatch[3];
        const newVal = params[0];
        const inVals = params.slice(1);
        let changes = 0;
        for (const row of table.rows) {
          if (inVals.some((v: any) => String(row[whereCol]) === String(v))) {
            row[setCol] = newVal;
            changes++;
          }
        }
        return Promise.resolve({ lastInsertRowId: 0, changes });
      }

      const parsed = parseUpdate(sql, params);
      if (parsed) {
        const table = getOrCreateTable(parsed.table);
        let changes = 0;
        for (const row of table.rows) {
          if (String(row[parsed.whereCol]) === String(parsed.whereVal)) {
            Object.assign(row, parsed.updates);
            changes++;
          }
        }
        return Promise.resolve({ lastInsertRowId: 0, changes });
      }
    }

    if (/DELETE/i.test(sql)) {
      // Handle DELETE ... WHERE col NOT IN (SELECT id FROM otherTable)
      const notInDeleteMatch = sql.match(/DELETE\s+FROM\s+(\w+)\s+WHERE\s+(\w+)\s+NOT\s+IN\s+\(\s*SELECT\s+id\s+FROM\s+(\w+)\s*\)/i);
      if (notInDeleteMatch) {
        const table = getOrCreateTable(notInDeleteMatch[1]);
        const col = notInDeleteMatch[2];
        const otherTable = tables[notInDeleteMatch[3]] || { rows: [] };
        const validIds = new Set(otherTable.rows.map((r) => String(r.id)));
        const before = table.rows.length;
        const deletedCardIds = table.rows
          .filter((r) => !validIds.has(String(r[col])))
          .map((r) => r.id);
        table.rows = table.rows.filter((r) => validIds.has(String(r[col])));
        // Cascade: delete reviews for orphan cards
        if (notInDeleteMatch[1] === 'cards' && tables['reviews']) {
          tables['reviews'].rows = tables['reviews'].rows.filter(
            (r) => !deletedCardIds.includes(r.card_id)
          );
        }
        return Promise.resolve({ lastInsertRowId: 0, changes: before - table.rows.length });
      }

      const parsed = parseDelete(sql, params);
      if (parsed) {
        const table = getOrCreateTable(parsed.table);
        const before = table.rows.length;
        const deletedIds = table.rows
          .filter((r) => String(r[parsed.whereCol]) === String(parsed.whereVal))
          .map((r) => r.id);
        table.rows = table.rows.filter(
          (r) => String(r[parsed.whereCol]) !== String(parsed.whereVal)
        );

        // Cascade delete: remove rows from child tables
        if (parsed.table === 'decks') {
          // Collect card IDs that belong to deleted decks
          const childCardIds = (tables['cards']?.rows || [])
            .filter((c) => deletedIds.includes(c.deck_id))
            .map((c) => c.id);
          // Remove cards
          if (tables['cards']) {
            tables['cards'].rows = tables['cards'].rows.filter(
              (r) => !deletedIds.includes(r.deck_id)
            );
          }
          // Remove reviews for those cards
          if (tables['reviews']) {
            tables['reviews'].rows = tables['reviews'].rows.filter(
              (r) => !childCardIds.includes(r.card_id)
            );
          }
        }
        if (parsed.table === 'cards') {
          if (tables['reviews']) {
            tables['reviews'].rows = tables['reviews'].rows.filter(
              (r) => !deletedIds.includes(r.card_id)
            );
          }
        }

        // Cascade SET NULL: deleting a template sets card.template_id to NULL
        if (parsed.table === 'templates') {
          if (tables['cards']) {
            for (const row of tables['cards'].rows) {
              if (deletedIds.includes(row.template_id)) {
                row.template_id = null;
              }
            }
          }
        }

        return Promise.resolve({ lastInsertRowId: 0, changes: before - table.rows.length });
      }
    }

    return Promise.resolve({ lastInsertRowId: 0, changes: 0 });
  }

  getAllAsync<T>(sql: string, params: any[] = []): Promise<T[]> {
    const pragmaMatch = sql.match(/PRAGMA table_info\((\w+)\)/i);
    if (pragmaMatch) {
      const table = tables[pragmaMatch[1]];
      return Promise.resolve(
        (table?.columns ?? []).map((column) => ({ name: column.name })) as T[]
      );
    }

    const isJoin = /INNER JOIN/i.test(sql);

    if (isJoin) {
      const table1Match = sql.match(/FROM (\w+)/i);
      const joinMatch = sql.match(/INNER JOIN (\w+)/i);
      const onMatch = sql.match(/ON (\w+)\.(\w+) = (\w+)\.(\w+)/i);

      if (table1Match && joinMatch && onMatch) {
        const table1 = table1Match[1];
        const table2 = joinMatch[1];
        const t1Col = onMatch[2];
        const t2Col = onMatch[4];
        const t1 = tables[table1] || { rows: [] };
        const t2 = tables[table2] || { rows: [] };

        let results: any[] = [];
        for (const r1 of t1.rows) {
          for (const r2 of t2.rows) {
            if (String(r1[t1Col]) === String(r2[t2Col])) {
              results.push({ ...r1, ...r2 });
            }
          }
        }

        // Apply WHERE clauses - handle compound conditions with AND
        const whereMatches = [...sql.matchAll(/(?:r\.|c\.)?(\w+)\s*([><=]+)\s*\?/gi)];
        for (const wm of whereMatches) {
          const [, col, op] = wm;
          const val = params.shift();
          results = results.filter((r) => evalOp(r[col], val, op));
        }

        // Handle NOT IN (id NOT IN (?, ?, ...))
        const notInMatch = sql.match(/AND\s+(?:c\.)?(\w+)\s+NOT\s+IN\s+\(([^)]+)\)/i);
        if (notInMatch) {
          const col = notInMatch[1];
          const placeholderCount = (notInMatch[2].match(/\?/g) || []).length;
          const excludeVals = params.splice(0, placeholderCount);
          results = results.filter((r) =>
            !excludeVals.some((v: any) => String(r[col]) === String(v))
          );
        }

        // ORDER BY
        const orderMatch = sql.match(/ORDER BY (?:r\.)?(\w+) (\w+)/i);
        if (orderMatch) {
          const [, col, dir] = orderMatch;
          results.sort((a, b) => {
            const va = String(a[col] || '');
            const vb = String(b[col] || '');
            return dir.toUpperCase() === 'ASC' ? va.localeCompare(vb) : vb.localeCompare(va);
          });
        }

        // LIMIT
        let limit: number | undefined;
        const limitMatch = sql.match(/LIMIT (\d+)/i);
        if (limitMatch) {
          limit = parseInt(limitMatch[1]);
        } else if (/LIMIT \?/i.test(sql) && params.length > 0) {
          limit = params.shift() as number;
        }
        if (limit !== undefined) {
          results = results.slice(0, limit);
        }

        return Promise.resolve(results as T[]);
      }
    }

    // Simple SELECT
    const fromMatch = sql.match(/FROM (\w+)/i);
    if (!fromMatch) return Promise.resolve([]);
    const tableName = fromMatch[1];
    const table = getOrCreateTable(tableName);

    const isCount = /COUNT\(\*\) as count/i.test(sql);

    if (isCount) {
      // Handle NOT IN (SELECT id FROM otherTable)
      const countNotInMatch = sql.match(/(\w+)\s+NOT\s+IN\s+\(\s*SELECT\s+id\s+FROM\s+(\w+)\s*\)/i);
      let countRows = table.rows;
      if (countNotInMatch) {
        const col = countNotInMatch[1];
        const otherTable = tables[countNotInMatch[2]] || { rows: [] };
        const validIds = new Set(otherTable.rows.map((r) => String(r.id)));
        countRows = countRows.filter((r) => !validIds.has(String(r[col])));
      }

      // Check for WHERE on deck_id
      const countWhereMatch = sql.match(/WHERE (\w+)\.(\w+) = \?/i) || sql.match(/WHERE (\w+) = \?/i);
      if (countWhereMatch && params.length > 0) {
        const col = countWhereMatch[2] || countWhereMatch[1];
        countRows = countRows.filter((r) => String(r[col]) === String(params[0]));
      }
      // Handle JOIN in COUNT query
      const countJoin = sql.match(/INNER JOIN (\w+) \w+ ON (?:c|c\.\w+|\w+)\.(\w+) = (?:r|r\.\w+|\w+)\.(\w+)/i);
      if (countJoin) {
        const joinTable = tables[countJoin[1]] || { rows: [] };
        const col1 = countJoin[2];
        const col2 = countJoin[3];
        countRows = [];
        for (const r1 of table.rows) {
          for (const r2 of joinTable.rows) {
            if (String(r1[col1]) === String(r2[col2])) {
              countRows.push({ ...r1, ...r2 });
            }
          }
        }
        // Filter by deck_id
        if (countWhereMatch && params.length > 0) {
          const filterCol = countWhereMatch[2] || countWhereMatch[1];
          countRows = countRows.filter((r) => String(r[filterCol]) === String(params[0]));
        }
        // Check for additional conditions like `last_review_date IS NULL`
        if (/last_review_date IS NULL/i.test(sql)) {
          countRows = countRows.filter((r) => r.last_review_date === null || r.last_review_date === undefined);
        }
        // Check for due date condition
        const dueMatch = sql.match(/next_review_date <= \?/i);
        if (dueMatch && params.length > 0) {
          countRows = countRows.filter((r) => evalOp(r.next_review_date, params[0], '<='));
        }
      }
      return Promise.resolve([{ count: countRows.length }] as unknown as T[]);
    }

    let result = [...table.rows];

    // Handle NOT IN (SELECT id FROM otherTable)
    const notInSelectMatch = sql.match(/(\w+)\s+NOT\s+IN\s+\(\s*SELECT\s+id\s+FROM\s+(\w+)\s*\)/i);
    if (notInSelectMatch) {
      const col = notInSelectMatch[1];
      const otherTable = tables[notInSelectMatch[2]] || { rows: [] };
      const validIds = new Set(otherTable.rows.map((r) => String(r.id)));
      result = result.filter((r) => !validIds.has(String(r[col])));
    }

    const whereMatch = sql.match(/WHERE (\w+)\.(\w+) = \?/) || sql.match(/WHERE (\w+) = \?/i);
    if (whereMatch && params.length > 0) {
      const col = whereMatch[2] || whereMatch[1];
      const val = params[0];
      result = result.filter((r) => String(r[col]) === String(val));
    }

    // Handle IS NULL / IS NOT NULL
    for (const m of sql.matchAll(/(\w+)\s+IS\s+NOT\s+NULL/gi)) {
      const col = m[1];
      result = result.filter((r: any) => r[col] !== null && r[col] !== undefined);
    }
    for (const m of sql.matchAll(/(\w+)\s+IS\s+NULL/gi)) {
      const col = m[1];
      result = result.filter((r: any) => r[col] === null || r[col] === undefined);
    }

    // DISTINCT
    if (/SELECT\s+DISTINCT/i.test(sql)) {
      const seen = new Set<string>();
      result = result.filter((r: any) => {
        const key = Object.values(r).join('\x00');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    const orderMatch = sql.match(/ORDER BY (\w+) (\w+)/i);
    if (orderMatch) {
      const [, col, dir] = orderMatch;
      result.sort((a, b) => {
        const va = String(a[col] || '');
        const vb = String(b[col] || '');
        return dir.toUpperCase() === 'ASC' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
    }

    const limitMatch = sql.match(/LIMIT (\d+)/i);
    if (limitMatch) {
      result = result.slice(0, parseInt(limitMatch[1]));
    }

    // Column aliases (e.g., last_review_date as review_date)
    const selectMatch = sql.match(/SELECT\s+(?:DISTINCT\s+)?(.+?)\s+FROM/i);
    if (selectMatch) {
      const cols = selectMatch[1].split(',').map((c: string) => c.trim());
      const aliasMap = new Map<string, string>();
      for (const col of cols) {
        const aliasMatch = col.match(/^(\w+)\s+as\s+(\w+)$/i);
        if (aliasMatch) {
          aliasMap.set(aliasMatch[1].toLowerCase(), aliasMatch[2]);
        }
      }
      if (aliasMap.size > 0) {
        result = result.map((r: any) => {
          const mapped: any = {};
          for (const [key, val] of Object.entries(r)) {
            const alias = aliasMap.get(key.toLowerCase());
            mapped[alias || key] = val;
          }
          return mapped;
        });
      }
    }

    return Promise.resolve(result as T[]);
  }

  getFirstAsync<T>(sql: string, params: any[] = []): Promise<T | null> {
    const fromMatch = sql.match(/FROM (\w+)/i);
    if (!fromMatch) return Promise.resolve(null);
    const tableName = fromMatch[1];
    const table = getOrCreateTable(tableName);

    const isCount = /COUNT\(\*\) as count/i.test(sql);
    if (isCount) {
      let countRows = table.rows;

      // Handle NOT IN (SELECT id FROM otherTable)
      const notInSelectMatch = sql.match(/(\w+)\s+NOT\s+IN\s+\(\s*SELECT\s+id\s+FROM\s+(\w+)\s*\)/i);
      if (notInSelectMatch) {
        const col = notInSelectMatch[1];
        const otherTable = tables[notInSelectMatch[2]] || { rows: [] };
        const validIds = new Set(otherTable.rows.map((r) => String(r.id)));
        countRows = countRows.filter((r) => !validIds.has(String(r[col])));
      }

      // Handle COUNT with JOIN
      const countJoin = sql.match(/INNER JOIN (\w+) \w+ ON (?:c\.)?(\w+) = (?:r\.)?(\w+)/i);
      if (countJoin) {
        const joinTable = tables[countJoin[1]] || { rows: [] };
        const col1 = countJoin[2];
        const col2 = countJoin[3];
        countRows = [];
        for (const r1 of table.rows) {
          for (const r2 of joinTable.rows) {
            if (String(r1[col1]) === String(r2[col2])) {
              countRows.push({ ...r1, ...r2 });
            }
          }
        }
      }

      // Apply WHERE
      const whereMatch = sql.match(/WHERE (?:c\.)?(\w+) = \?/i) || sql.match(/WHERE (\w+)\.(\w+) = \?/i);
      if (whereMatch && params.length > 0) {
        const col = whereMatch[2] || whereMatch[1];
        countRows = countRows.filter((r) => String(r[col]) === String(params[0]));
      }

      // Check for IS NULL/IS NOT NULL
      if (/last_review_date IS NULL/i.test(sql)) {
        countRows = countRows.filter((r) => r.last_review_date === null || r.last_review_date === undefined);
      }
      if (/last_review_date IS NOT NULL/i.test(sql)) {
        countRows = countRows.filter((r) => r.last_review_date !== null && r.last_review_date !== undefined);
      }

      // Check for next_review_date <= ?
      const dueMatch = sql.match(/next_review_date <= \?/i);
      if (dueMatch && params.length > 0) {
        countRows = countRows.filter((r) => evalOp(r.next_review_date, params[0], '<='));
      }

      return Promise.resolve({ count: countRows.length } as unknown as T);
    }

    let result = table.rows;

    // Handle NOT IN (SELECT id FROM otherTable)
    const notInSelectMatch = sql.match(/(\w+)\s+NOT\s+IN\s+\(\s*SELECT\s+id\s+FROM\s+(\w+)\s*\)/i);
    if (notInSelectMatch) {
      const col = notInSelectMatch[1];
      const otherTable = tables[notInSelectMatch[2]] || { rows: [] };
      const validIds = new Set(otherTable.rows.map((r) => String(r.id)));
      result = result.filter((r) => !validIds.has(String(r[col])));
    }

    const whereMatch = sql.match(/WHERE (\w+)\.(\w+) = \?/) || sql.match(/WHERE (\w+) = \?/i);
    if (whereMatch && params.length > 0) {
      const col = whereMatch[2] || whereMatch[1];
      const val = params[0];
      result = result.filter((r) => String(r[col]) === String(val));
    }

    return Promise.resolve((result.length > 0 ? result[0] : null) as T | null);
  }
}

const dbInstances: Record<string, MockDatabase> = {};

export function openDatabaseAsync(name: string): Promise<MockDatabase> {
  if (!dbInstances[name]) {
    dbInstances[name] = new MockDatabase();
    resetTables();
  }
  return Promise.resolve(dbInstances[name]);
}

export const SQLiteDatabase = MockDatabase;
export const SQLiteStatement = MockStatement;
