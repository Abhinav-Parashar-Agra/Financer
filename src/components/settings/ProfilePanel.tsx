import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { PanelHeading } from '@/components/settings/PanelHeading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldError, Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFinance } from '@/context/finance-context';
import { initialsOf } from '@/utils/format';

const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Enter a display name (at least 2 characters).')
    .max(50, 'Keep the name under 50 characters.'),
  email: z
    .string()
    .trim()
    .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Enter a valid email address.'),
  college: z.string().trim().max(80, 'Keep this under 80 characters.'),
  course: z.string().trim().max(80, 'Keep this under 80 characters.'),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export function ProfilePanel() {
  const { state, updateProfile, mode } = useFinance();
  const { user } = state;

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: user.fullName,
      email: user.email,
      college: user.college,
      course: user.course,
    },
    mode: 'onSubmit',
  });

  const watchedName = watch('fullName') || user.fullName;
  const watchedEmail = watch('email') || user.email;

  const onSubmit = async (values: ProfileFormValues) => {
    const result = await updateProfile(values);
    if (!result.ok) {
      const fieldErrors = result.fieldErrors ?? {};
      for (const field of ['fullName', 'email', 'college', 'course'] as const) {
        if (fieldErrors[field]) {
          setError(field, { type: 'server', message: fieldErrors[field] });
        }
      }
      setError('root', {
        type: 'server',
        message: result.error ?? 'That profile could not be updated.',
      });
    }
  };

  return (
    <div>
      <PanelHeading
        title="Profile"
        description={
          mode === 'demo'
            ? 'This is a fictional demo profile used to personalise the interface. Nothing here is tied to a real account, and Google profile sync is planned for a later milestone.'
            : 'This profile is stored in your local Financer database. Updates are validated and saved through PATCH /me; Google profile sync is planned for a later milestone.'
        }
      />

      <div className="mt-6 flex flex-col gap-4 rounded-[22px] border border-[#EFE9E1] bg-[#FCFBF9] p-4 sm:flex-row sm:items-center">
        <span className="font-display inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(140deg,#FFE7D8_0%,#FFD0B3_100%)] text-[20px] font-bold text-[#7A320D] ring-4 ring-white">
          {initialsOf(watchedName)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-display text-[18px] font-semibold tracking-[-0.02em] text-[#242424]">
              {watchedName || 'Your name'}
            </p>
            <Badge variant="orange" size="sm">
              {mode === 'demo' ? 'Demo profile' : 'Local account'}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-[12.5px] text-[#77736D]">
            {watchedEmail || 'you@example.com'}
          </p>
        </div>
        <p className="text-[11.5px] leading-relaxed text-[#8A857E] sm:max-w-[190px]">
          Avatar uses your initials — no photo is uploaded or fetched.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="profile-name">Display name</Label>
            <Input
              id="profile-name"
              autoComplete="off"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'profile-name-error' : undefined}
              className="mt-2"
              {...register('fullName')}
            />
            <div className="mt-2">
              <FieldError id="profile-name-error" message={errors.fullName?.message} />
            </div>
          </div>
          <div>
            <Label htmlFor="profile-email">Email</Label>
            <Input
              id="profile-email"
              type="email"
              autoComplete="off"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'profile-email-error' : 'profile-email-hint'}
              className="mt-2"
              {...register('email')}
            />
            <div className="mt-2">
              {errors.email ? (
                <FieldError id="profile-email-error" message={errors.email.message} />
              ) : (
                <p id="profile-email-hint" className="text-xs leading-relaxed text-[#77736D]">
                  Use a fictional address such as name@example.com.
                </p>
              )}
            </div>
          </div>
          <div>
            <Label htmlFor="profile-college">College or workplace</Label>
            <Input
              id="profile-college"
              autoComplete="off"
              aria-invalid={Boolean(errors.college)}
              aria-describedby={errors.college ? 'profile-college-error' : undefined}
              className="mt-2"
              {...register('college')}
            />
            <div className="mt-2">
              <FieldError id="profile-college-error" message={errors.college?.message} />
            </div>
          </div>
          <div>
            <Label htmlFor="profile-course">Course or year</Label>
            <Input
              id="profile-course"
              autoComplete="off"
              aria-invalid={Boolean(errors.course)}
              aria-describedby={errors.course ? 'profile-course-error' : undefined}
              className="mt-2"
              {...register('course')}
            />
            <div className="mt-2">
              <FieldError id="profile-course-error" message={errors.course?.message} />
            </div>
          </div>
        </div>

        {errors.root?.message ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[16px] border border-[#F3CBC7] bg-[#FFF7F6] px-3.5 py-3 text-[12.5px] leading-relaxed font-medium text-[#9E2A21]"
          >
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <p>{errors.root.message}</p>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-[#F3EFE9] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11.5px] leading-relaxed text-[#8A857E]">
            {mode === 'demo'
              ? 'Profile edits update the header and dashboard greeting instantly, then reset on refresh.'
              : 'Profile edits are saved to your local PostgreSQL database and confirmed after each save.'}
          </p>
          <Button type="submit" className="sm:shrink-0" disabled={isSubmitting} aria-busy={isSubmitting}>
            <Save className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {isSubmitting ? 'Saving…' : 'Save profile'}
          </Button>
        </div>
      </form>
    </div>
  );
}
