import { usePermission } from '../hooks/usePermission';

/**
 * Renders children only if the current user has the given permission.
 *
 * <PermissionGate module="employees" action="create">
 *   <Button>Add employee</Button>
 * </PermissionGate>
 *
 * Optional `fallback` is rendered when the permission is missing.
 */
export default function PermissionGate({
  module,
  action = 'read',
  fallback = null,
  children,
}) {
  const { hasPermission } = usePermission();
  return hasPermission(module, action) ? <>{children}</> : fallback;
}
