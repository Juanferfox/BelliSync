"use client";

import { useState } from "react";
import { Password, Button, Message } from "@/lib/primereact";
import { changePassword } from "@/lib/auth-client";
import {
  FormField,
  PageHeader,
  PageMain,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";

export type PasswordLabels = Readonly<{
  title: string;
  subtitle: string;
  current: string;
  currentPh: string;
  newPwd: string;
  newPh: string;
  confirm: string;
  confirmPh: string;
  mismatch: string;
  tooShort: string;
  wrongCurrent: string;
  updated: string;
  update: string;
  saving: string;
  prompt: string;
  weak: string;
  medium: string;
  strong: string;
}>;

export function ChangePasswordForm({ labels }: Readonly<{ labels: PasswordLabels }>) {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={labels.title} subtitle={labels.subtitle} />

        <div className="mt-6 max-w-30rem">
          <SectionCard>
            <form
          action={async (formData) => {
            setLoading(true);
            setError(null);
            setSuccess(false);

            const currentPassword = formData.get("currentPassword") as string;
            const newPassword = formData.get("newPassword") as string;
            const confirm = formData.get("confirm") as string;

            if (newPassword !== confirm) {
              setError(labels.mismatch);
              setLoading(false);
              return;
            }
            if (newPassword.length < 8) {
              setError(labels.tooShort);
              setLoading(false);
              return;
            }

            const { error: err } = await changePassword({
              currentPassword,
              newPassword,
              revokeOtherSessions: true,
            });
            if (err) {
              setError(labels.wrongCurrent);
            } else {
              setSuccess(true);
              (formData as unknown as HTMLFormElement)?.reset?.();
            }
            setLoading(false);
          }}
          className="grid! gap-3"
        >
          <FormField label={labels.current} htmlFor="currentPassword">
            <Password
              inputId="currentPassword"
              name="currentPassword"
              required
              feedback={false}
              toggleMask
              placeholder={labels.currentPh}
              className="w-full"
              inputClassName="w-full"
            />
          </FormField>

          <FormField label={labels.newPwd} htmlFor="newPassword">
            <Password
              inputId="newPassword"
              name="newPassword"
              required
              toggleMask
              minLength={8}
              placeholder={labels.newPh}
              className="w-full"
              inputClassName="w-full"
              promptLabel={labels.prompt}
              weakLabel={labels.weak}
              mediumLabel={labels.medium}
              strongLabel={labels.strong}
            />
          </FormField>

          <FormField label={labels.confirm} htmlFor="confirm">
            <Password
              inputId="confirm"
              name="confirm"
              required
              feedback={false}
              toggleMask
              placeholder={labels.confirmPh}
              className="w-full"
              inputClassName="w-full"
            />
          </FormField>

          {error && <Message severity="error" text={error} className="w-full" />}
          {success && <Message severity="success" text={labels.updated} className="w-full" />}

          <div className="flex justify-content-end">
            <Button
              type="submit"
              label={loading ? labels.saving : labels.update}
              disabled={loading}
              icon={loading ? "pi pi-spin pi-spinner" : "pi pi-lock"}
              className="w-full sm:w-auto"
            />
          </div>
            </form>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
