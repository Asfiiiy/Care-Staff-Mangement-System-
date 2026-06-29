const pool = require('../../config/db');

// Canonical list of modules a role can be granted permissions on.
const MODULES = [
  'users',
  'employees',
  'visits',
  'clients',
  'attendance',
  'payroll',
  'invoices',
  'roles',
  'import',
  'page_builder',
  'search',
  'settings',
];

function normalizePermissionInput(permissions = []) {
  const map = new Map();
  for (const p of permissions) {
    if (!p || !p.module) continue;
    map.set(p.module, {
      can_read: Boolean(p.can_read),
      can_create: Boolean(p.can_create),
      can_update: Boolean(p.can_update),
      can_delete: Boolean(p.can_delete),
    });
  }
  return map;
}

async function findAll() {
  const [roles] = await pool.query(
    `SELECT id, name, description, is_system, created_at
       FROM roles
      ORDER BY id ASC`
  );

  const [permissions] = await pool.query(
    `SELECT id, role_id, module, can_read, can_create, can_update, can_delete
       FROM permissions`
  );

  const byRole = permissions.reduce((acc, perm) => {
    (acc[perm.role_id] = acc[perm.role_id] || []).push(perm);
    return acc;
  }, {});

  return roles.map((role) => ({
    ...role,
    permissions: byRole[role.id] || [],
  }));
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT id, name, description, is_system, created_at
       FROM roles
      WHERE id = ?
      LIMIT 1`,
    [id]
  );
  const role = rows[0];
  if (!role) return null;

  const [permissions] = await pool.query(
    `SELECT id, role_id, module, can_read, can_create, can_update, can_delete
       FROM permissions
      WHERE role_id = ?
      ORDER BY module ASC`,
    [id]
  );

  role.permissions = permissions;
  return role;
}

async function create({ name, description, permissions }) {
  const overrides = normalizePermissionInput(permissions);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO roles (name, description, is_system)
       VALUES (?, ?, FALSE)`,
      [name, description || null]
    );
    const roleId = result.insertId;

    // Insert one permission row per module (defaults false unless overridden).
    for (const module of MODULES) {
      const perm = overrides.get(module) || {
        can_read: false,
        can_create: false,
        can_update: false,
        can_delete: false,
      };
      await connection.query(
        `INSERT INTO permissions
           (role_id, module, can_read, can_create, can_update, can_delete)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          roleId,
          module,
          perm.can_read,
          perm.can_create,
          perm.can_update,
          perm.can_delete,
        ]
      );
    }

    await connection.commit();
    return findById(roleId);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function update(id, { name, description }) {
  const existing = await findById(id);
  if (!existing) return null;

  if (existing.is_system) {
    const err = new Error('System roles cannot be modified');
    err.statusCode = 403;
    throw err;
  }

  await pool.query(
    `UPDATE roles
        SET name = ?,
            description = ?
      WHERE id = ?`,
    [name ?? existing.name, description ?? existing.description, id]
  );
  return findById(id);
}

async function remove(id) {
  const existing = await findById(id);
  if (!existing) return false;

  if (existing.is_system) {
    const err = new Error('System roles cannot be deleted');
    err.statusCode = 403;
    throw err;
  }

  const [result] = await pool.query(`DELETE FROM roles WHERE id = ?`, [id]);
  return result.affectedRows > 0;
}

async function upsertPermissions(id, permissions = []) {
  const role = await findById(id);
  if (!role) return null;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    for (const p of permissions) {
      if (!p || !p.module) continue;
      await connection.query(
        `INSERT INTO permissions
           (role_id, module, can_read, can_create, can_update, can_delete)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           can_read = VALUES(can_read),
           can_create = VALUES(can_create),
           can_update = VALUES(can_update),
           can_delete = VALUES(can_delete)`,
        [
          id,
          p.module,
          Boolean(p.can_read),
          Boolean(p.can_create),
          Boolean(p.can_update),
          Boolean(p.can_delete),
        ]
      );
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  return findById(id);
}

module.exports = {
  MODULES,
  findAll,
  findById,
  create,
  update,
  remove,
  upsertPermissions,
};
