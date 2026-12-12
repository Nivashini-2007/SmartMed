import React, { useCallback, useEffect, useState } from 'react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { adminService } from '../../services/part2Service';
import { useAuth } from '../../context/AuthContext';
import type { AdminUserRecord } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setError(null);
    try {
      const data = await adminService.users({
        search: search.trim() || undefined,
        role: roleFilter || undefined,
      });
      setUsers(data);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load users'));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function handleToggleStatus(target: AdminUserRecord) {
    setError(null);
    try {
      await adminService.updateUserStatus(target.id, !target.active);
      await loadUsers();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout title="User Account Management" breadcrumb="Admin / Users">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or email..."
          aria-label="Search users"
          className="w-full sm:w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />

        <div className="flex items-center gap-2">
          <label htmlFor="admin-role-filter" className="text-xs font-medium text-slate-600">
            Role:
          </label>
          <select
            id="admin-role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
          >
            <option value="">All Roles</option>
            <option value="PATIENT">Patient</option>
            <option value="CAREGIVER">Caregiver</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-48 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold text-slate-500 bg-slate-50">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                    No matching user accounts found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{u.fullName}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{u.role}</td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600">{u.phoneNumber}</td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={u.active ? 'text-emerald-700' : 'text-rose-700'}>
                          {u.active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => void handleToggleStatus(u)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                          {isSelf ? 'Current Session' : u.active ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </AppShellLayout>
  );
}
