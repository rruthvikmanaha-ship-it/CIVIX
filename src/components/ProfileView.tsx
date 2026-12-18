import { LogOut, RefreshCw, Save, Shield } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { getFirstName } from '../lib/validation';
import {
  MUNICIPAL_DEPARTMENTS,
  ROLE_LABELS,
  UserProfile,
  UserRole,
} from '../types/civix';

export function ProfileView() {
  const {
    user,
    profile,
    complaints,
    supportTickets,
    adminUsers,
    refreshAdminUsers,
    assignUserRole,
    signOutUser,
    updateProfile,
  } = useCivix();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [ward, setWard] = useState(profile?.ward || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [saving, setSaving] = useState(false);

  const [roleDrafts, setRoleDrafts] = useState<
    Record<string, { role: UserRole; department: string }>
  >({});
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setEmail(profile.email);
    setPhone(profile.phone);
    setWard(profile.ward);
    setAddress(profile.address);
    setBio(profile.bio);
  }, [profile]);

  if (!profile) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await updateProfile({
        displayName: displayName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        ward: ward.trim(),
        address: address.trim(),
        bio: bio.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRole = async (target: UserProfile) => {
    const draft = roleDrafts[target.uid] || {
      role: target.role,
      department: target.department || MUNICIPAL_DEPARTMENTS[0],
    };
    setUpdatingUid(target.uid);
    try {
      await assignUserRole(target, draft.role, draft.department);
    } finally {
      setUpdatingUid(null);
    }
  };

  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;
  const initial = (getFirstName(profile.displayName)[0] || 'U').toUpperCase();

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        <div className="xl:col-span-4 civix-card rounded-xl p-5 text-center">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover mx-auto border border-[#e6e1f1] dark:border-[#342e52]"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-[#5b32b8] text-white text-2xl font-semibold flex items-center justify-center mx-auto">
              {initial}
            </div>
          )}
          <h2 className="font-display text-[17px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-3">
            {profile.displayName}
          </h2>
          <p className="text-[12.5px] font-medium text-[#5b32b8] dark:text-[#c4b5fd] mt-0.5">
            {ROLE_LABELS[profile.role]}
            {profile.department ? ` · ${profile.department}` : ''}
          </p>
          {profile.ward && (
            <p className="text-[12px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">{profile.ward}</p>
          )}

          <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#efebf7] dark:border-[#2e2849]">
            <div>
              <p className="font-display text-[17px] font-semibold text-[#1b1734] dark:text-[#f2effa] tabular-nums">
                {complaints.length}
              </p>
              <p className="text-[11px] text-[#6d6687] dark:text-[#a8a0c2]">Cases</p>
            </div>
            <div>
              <p className="font-display text-[17px] font-semibold text-[#1a7a42] dark:text-emerald-400 tabular-nums">
                {resolvedCount}
              </p>
              <p className="text-[11px] text-[#6d6687] dark:text-[#a8a0c2]">Resolved</p>
            </div>
            <div>
              <p className="font-display text-[17px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                {supportTickets.length}
              </p>
              <p className="text-[11px] text-[#6d6687] dark:text-[#a8a0c2]">Tickets</p>
            </div>
          </div>

          <button
            onClick={() => void signOutUser()}
            className="w-full mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#e7d3d8] dark:border-rose-800/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[13px] font-medium transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
            Sign out
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="xl:col-span-8 civix-card rounded-xl p-5 space-y-4"
        >
          <div>
            <h1 className="font-display text-[19px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Profile Information
            </h1>
            <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">
              Private account information accessible only to you and Super Admins.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Full Name</span>
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
              />
            </label>
            <label className="block">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Email Address</span>
              <input
                type="email"
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
              />
            </label>
            <label className="block">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Phone Number</span>
              <input
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
              />
            </label>
            <label className="block">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Ward / District</span>
              <input
                type="text"
                maxLength={80}
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Street Address</span>
            <input
              type="text"
              maxLength={200}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
            />
          </label>

          <label className="block">
            <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Notes</span>
            <textarea
              rows={3}
              maxLength={300}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1 w-full p-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4] resize-none"
            />
          </label>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13px] font-medium disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" strokeWidth={1.75} />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>

      {profile.role === 'super_admin' && (
        <div className="civix-card rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-[#f1ecfb] dark:bg-[#2d2450] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center">
                <Shield className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <div>
                <h2 className="font-display text-[15.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                  Staff &amp; Role Management
                </h2>
                <p className="text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2]">
                  Assign verified accounts as Officers, Field Workers, or Super Admins.
                </p>
              </div>
            </div>
            <button
              onClick={() => void refreshAdminUsers()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#ded8eb] dark:border-[#39335c] hover:bg-[#f4f1fa] dark:hover:bg-[#2a2444] text-[#3c3657] dark:text-[#e4def4] text-[12px] font-medium cursor-pointer self-start"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#e6e1f1] dark:border-[#342e52]">
            <table className="w-full text-left border-collapse min-w-[660px]">
              <thead>
                <tr className="bg-[#f7f5fc] dark:bg-[#231f3b] text-[11.5px] font-semibold text-[#5e5878] dark:text-[#b4acd0] border-b border-[#e6e1f1] dark:border-[#342e52]">
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efebf7] dark:divide-[#2e2849] bg-white dark:bg-[#1a162b]">
                {adminUsers.map((u) => {
                  const draft = roleDrafts[u.uid] || {
                    role: u.role,
                    department: u.department || MUNICIPAL_DEPARTMENTS[0],
                  };
                  return (
                    <tr key={u.uid}>
                      <td className="py-2.5 px-4">
                        <p className="text-[13px] font-medium text-[#1b1734] dark:text-[#f2effa]">
                          {u.displayName}
                        </p>
                        <p className="text-[11.5px] text-[#736c8c] dark:text-[#9c94b8]">{u.email}</p>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={draft.role}
                          onChange={(e) =>
                            setRoleDrafts((prev) => ({
                              ...prev,
                              [u.uid]: {
                                ...draft,
                                role: e.target.value as UserRole,
                              },
                            }))
                          }
                          className="h-[34px] px-2.5 rounded-md bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa]"
                        >
                          <option value="citizen">Citizen</option>
                          <option value="officer">Officer</option>
                          <option value="field_worker">Field Worker</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={draft.department}
                          disabled={draft.role === 'citizen'}
                          onChange={(e) =>
                            setRoleDrafts((prev) => ({
                              ...prev,
                              [u.uid]: {
                                ...draft,
                                department: e.target.value,
                              },
                            }))
                          }
                          className="h-[34px] px-2.5 rounded-md bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa] disabled:opacity-50"
                        >
                          {MUNICIPAL_DEPARTMENTS.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          disabled={updatingUid === u.uid}
                          onClick={() => void handleSaveRole(u)}
                          className="px-3.5 py-1.5 rounded-md bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12px] font-medium disabled:opacity-50 cursor-pointer"
                        >
                          {updatingUid === u.uid ? 'Saving...' : 'Update'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
