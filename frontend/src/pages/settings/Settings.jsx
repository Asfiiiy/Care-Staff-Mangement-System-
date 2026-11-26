import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Camera,
  Loader2,
  Lock,
  Mail,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import api from '../../api/axios';
import { usePermission } from '../../hooks/usePermission';
import {
  useAuthStore,
  getStoredAccessToken,
  getStoredRefreshToken,
  getRemember,
} from '../../store/authStore';
import { mediaUrl, userInitials } from '../../utils/media';

const adminSchema = z
  .object({
    name: z.string().min(1, 'Name is required'),
    email: z.string().min(1, 'Username / email is required'),
    current_password: z.string().optional(),
    new_password: z
      .string()
      .optional()
      .refine((v) => !v || v.length >= 6, 'New password must be at least 6 characters'),
    confirm_password: z.string().optional(),
  })
  .refine((d) => !d.new_password || d.new_password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })
  .refine(
    (d) =>
      !d.new_password ||
      (d.current_password && d.current_password.length > 0),
    {
      message: 'Current password is required to set a new password',
      path: ['current_password'],
    }
  );

function ReadOnlyField({ label, value, icon: Icon }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3">
      <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-400">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        {label}
      </div>
      <p className="text-sm font-medium text-slate-800">{value || '—'}</p>
    </div>
  );
}

export default function Settings() {
  const { isAdmin } = usePermission();
  const user = useAuthStore((s) => s.user);
  const isCarer = Boolean(user?.linked_employee_id);
  const canEditAccount = isAdmin && !isCarer;

  const setAuth = useAuthStore((s) => s.setAuth);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [profile, setProfile] = useState(null);
  const [localPreview, setLocalPreview] = useState(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: canEditAccount ? zodResolver(adminSchema) : undefined,
    defaultValues: {
      name: '',
      email: '',
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  });

  function applyUser(me) {
    setProfile(me);
    reset({
      name: me?.name || '',
      email: me?.email || '',
      current_password: '',
      new_password: '',
      confirm_password: '',
    });
    setLocalPreview(null);
    setAvatarBroken(false);
    setAuth(
      me,
      getStoredAccessToken(),
      getStoredRefreshToken(),
      getRemember()
    );
  }

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/auth/me');
        applyUser(data?.data ?? data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load profile.');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit(values) {
    if (!canEditAccount) return;

    setSaving(true);
    setError('');
    setSuccess('');

    const emailChanged = values.email !== profile?.email;
    if (emailChanged && !values.current_password) {
      setError('Current password is required to change your username / email.');
      setSaving(false);
      return;
    }

    try {
      const payload = {
        name: values.name,
        email: values.email,
      };
      if (values.new_password) {
        payload.current_password = values.current_password;
        payload.new_password = values.new_password;
      } else if (emailChanged) {
        payload.current_password = values.current_password;
      }

      const { data } = await api.patch('/auth/profile', payload);
      applyUser(data?.data ?? data);
      setSuccess('Profile saved successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setAvatarUploading(true);
    setError('');
    setSuccess('');

    const preview = URL.createObjectURL(file);
    setLocalPreview(preview);
    setAvatarBroken(false);

    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const { data } = await api.post('/auth/profile/avatar', formData);
      applyUser(data?.data ?? data);
      setSuccess('Profile picture updated.');
    } catch (err) {
      setLocalPreview(null);
      setAvatarBroken(false);
      setError(
        err.response?.data?.message ||
          err.message ||
          'Failed to upload picture.'
      );
    } finally {
      setAvatarUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleRemoveAvatar() {
    setAvatarUploading(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await api.delete('/auth/profile/avatar');
      applyUser(data?.data ?? data);
      setLocalPreview(null);
      setSuccess('Profile picture removed.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove picture.');
    } finally {
      setAvatarUploading(false);
    }
  }

  const savedAvatarSrc = mediaUrl(profile?.profile_picture);
  const displayAvatarSrc = localPreview || (!avatarBroken && savedAvatarSrc) || null;

  if (loading) {
    return (
      <div className="flex min-h-[16rem] items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">
          {isCarer ? 'My Profile' : 'Settings'}
        </h1>
        <p className="text-sm text-slate-500">
          {isCarer
            ? 'Update your profile picture. Contact your administrator to change your name or login.'
            : 'Manage your profile, account details and security.'}
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Profile hero */}
      <div className="card overflow-hidden p-0">
        <div className="bg-gradient-to-r from-sidebar to-primary px-6 py-8 sm:px-8">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-end">
            <div className="relative shrink-0">
              {displayAvatarSrc ? (
                <img
                  src={displayAvatarSrc}
                  alt="Profile"
                  className="h-28 w-28 rounded-2xl border-4 border-white/20 object-cover shadow-lg"
                  onError={() => {
                    if (!localPreview) setAvatarBroken(true);
                  }}
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-2xl border-4 border-white/20 bg-white/10 text-3xl font-semibold text-white shadow-lg">
                  {userInitials(profile?.name)}
                </div>
              )}
              {avatarUploading && (
                <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/40">
                  <Loader2 className="h-7 w-7 animate-spin text-white" />
                </div>
              )}
            </div>

            <div className="flex-1 text-center sm:text-left">
              <h2 className="text-xl font-semibold text-white sm:text-2xl">
                {profile?.name}
              </h2>
              <p className="mt-1 text-sm text-indigo-100">{profile?.email}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                <Badge variant="info">{profile?.role?.name || 'Member'}</Badge>
                {profile?.employee_id && (
                  <Badge variant="default">{profile.employee_id}</Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500">
            JPG, PNG, WebP or GIF · max 2 MB
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={avatarUploading}
              onClick={() => fileRef.current?.click()}
            >
              <Camera className="h-4 w-4" />
              {profile?.profile_picture ? 'Change photo' : 'Upload photo'}
            </Button>
            {profile?.profile_picture && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={avatarUploading}
                onClick={handleRemoveAvatar}
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {canEditAccount ? (
          <form onSubmit={handleSubmit(onSubmit)} className="contents">
            {/* Account details */}
            <div className="card p-6">
              <div className="mb-5 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-medium text-slate-800">Account details</h2>
                  <p className="text-xs text-slate-500">Edit your name and login</p>
                </div>
              </div>
              <div className="space-y-4">
                <Input label="Full name" error={errors.name?.message} {...register('name')} />
                <Input
                  label="Username / email"
                  error={errors.email?.message}
                  {...register('email')}
                />
              </div>
            </div>

            {/* Security — admin only */}
            <div className="card p-6">
              <div className="mb-5 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-medium text-slate-800">Security</h2>
                  <p className="text-xs text-slate-500">Change your password</p>
                </div>
              </div>
              <div className="space-y-4">
                <Input
                  label="Current password"
                  type="password"
                  autoComplete="current-password"
                  error={errors.current_password?.message}
                  {...register('current_password')}
                />
                <Input
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  error={errors.new_password?.message}
                  {...register('new_password')}
                />
                <Input
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  error={errors.confirm_password?.message}
                  {...register('confirm_password')}
                />
                <p className="text-xs text-slate-400">
                  Leave password fields blank to keep your current password. Current password is
                  required when changing email or setting a new password.
                </p>
              </div>
            </div>

            <div className="flex justify-end lg:col-span-2">
              <Button type="submit" loading={saving}>
                Save changes
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="card p-6">
              <div className="mb-5 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-medium text-slate-800">Account details</h2>
                  <p className="text-xs text-slate-500">Managed by your administrator</p>
                </div>
              </div>
              <div className="space-y-3">
                <ReadOnlyField label="Full name" value={profile?.name} icon={User} />
                <ReadOnlyField label="Username / email" value={profile?.email} icon={Mail} />
                {profile?.carer_name && (
                  <ReadOnlyField label="Linked carer record" value={profile.carer_name} icon={Shield} />
                )}
                {isCarer && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Your name and login are set by your administrator and cannot be changed here.
                  </p>
                )}
              </div>
            </div>

            <div className="card flex flex-col justify-center p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="font-medium text-slate-800">Password & security</h2>
              <p className="mt-2 text-sm text-slate-500">
                Password changes are managed by your administrator. Contact them if you need help
                signing in.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
