import React, { useEffect, useState } from 'react';
import { apiClient } from '@/services/api';
import { useAuthStore } from '@/stores/auth.store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';

type ManagedRole = 'owner' | 'admin' | 'developer' | 'viewer';
interface ManagedUser {
  id: string;
  email: string;
  name: string;
  role: ManagedRole;
  createdAt: string;
}

const roleLabels: Record<ManagedRole, string> = {
  owner: 'Owner',
  admin: 'Administrador',
  developer: 'Developer',
  viewer: 'Pendiente / Viewer',
};

export const UserManagementPanel: React.FC = () => {
  const currentUser = useAuthStore((state) => state.user);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient<ManagedUser[]>('/users')
      .then(setUsers)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las cuentas.'))
      .finally(() => setLoading(false));
  }, []);

  const updateRole = async (user: ManagedUser, role: ManagedRole) => {
    setBusyUserId(user.id);
    setError(null);
    try {
      const updated = await apiClient<ManagedUser>(`/users/${user.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setUsers((current) => current.map((entry) => entry.id === user.id ? updated : entry));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo actualizar el rol.');
    } finally {
      setBusyUserId(null);
    }
  };

  const assignableRoles: ManagedRole[] = currentUser?.role === 'owner'
    ? ['viewer', 'developer', 'admin', 'owner']
    : ['viewer', 'developer'];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cuentas y permisos</CardTitle>
        <CardDescription>Aprueba cuentas nuevas asignándoles un rol. Los administradores pueden asignar viewer o developer; solo un owner puede gestionar roles administrativos.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p role="alert" className="rounded-md border border-border-error/40 bg-bg-error-subtle p-3 text-caption text-fg-error">{error}</p>}
        {loading ? (
          <p className="text-caption text-fg-secondary">Cargando cuentas…</p>
        ) : users.length === 0 ? (
          <p className="text-caption text-fg-secondary">No hay cuentas en esta organización.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-caption">
              <thead className="text-fg-secondary">
                <tr className="border-b border-border-default">
                  <th className="py-2 pr-3 font-medium">Cuenta</th>
                  <th className="py-2 pr-3 font-medium">Rol</th>
                  <th className="py-2 font-medium">Creada</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const canEdit = user.id !== currentUser?.id && (
                    currentUser?.role === 'owner' || (user.role === 'viewer' || user.role === 'developer')
                  );
                  return (
                    <tr key={user.id} className="border-b border-border-default/60">
                      <td className="py-3 pr-3">
                        <span className="block text-fg-primary">{user.name}</span>
                        <span className="block text-fg-secondary">{user.email}</span>
                      </td>
                      <td className="py-3 pr-3 min-w-44">
                        <Select
                          aria-label={`Rol de ${user.email}`}
                          value={user.role}
                          disabled={!canEdit || busyUserId === user.id}
                          onChange={(event) => void updateRole(user, event.target.value as ManagedRole)}
                        >
                          {!assignableRoles.includes(user.role) && <option value={user.role}>{roleLabels[user.role]}</option>}
                          {assignableRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
                        </Select>
                      </td>
                      <td className="py-3 text-fg-secondary">{new Date(user.createdAt).toLocaleDateString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
