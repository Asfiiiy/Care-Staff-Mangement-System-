import { useCallback } from 'react';
import { useAuthStore } from '../store/authStore';

const ACTION_COLUMN = {
  read: 'can_read',
  create: 'can_create',
  update: 'can_update',
  delete: 'can_delete',
};

/**
 * Permission hook.
 *
 * hasPermission('employees', 'read') -> boolean
 *
 * Reads role + permissions from the authenticated user object:
 *   user.role        -> { id, name, is_system }
 *   user.permissions -> [{ module, can_read, can_create, can_update, can_delete }]
 *
 * System/Admin roles (is_system === true or name 'Admin') are granted all.
 */
export function usePermission() {
  const user = useAuthStore((s) => s.user);
  const permissions = user?.permissions || [];
  const role = user?.role || null;

  const isAdmin = role?.is_system === true || role?.name === 'Admin';

  const hasPermission = useCallback(
    (module, action = 'read') => {
      if (isAdmin) return true;
      if (!module) return false;

      const column = ACTION_COLUMN[action] || `can_${action}`;
      const entry = permissions.find((p) => p.module === module);
      return entry ? Boolean(entry[column]) : false;
    },
    [permissions, isAdmin]
  );

  return { hasPermission, isAdmin };
}

export default usePermission;
