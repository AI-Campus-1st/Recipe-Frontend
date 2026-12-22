"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";
import { InternalLink } from "@/components/Link";
import { ScreenHeader } from "@/components/ScreenHeader";
import { TextInput } from "@/components/TextInput";
import { ApiError, errorMessage } from "@/lib/api/client";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { authHref, safeNextPath, validateSignup, type AuthFieldErrors } from "@/services/auth";
import { AuthFormShell } from "./AuthFormShell";
import { useSignup } from "./hooks";
import { useRedirectWhenSignedIn } from "./useRedirectWhenSignedIn";

export function SignupScreen() {
  const [welcome, setWelcome] = useState(false);
  // Right after sign-up the onboarding card stays up; "나중에" continues to where the user came from.
  const { next, reason } = useRedirectWhenSignedIn(!welcome);
  const router = useRouter();
  const signup = useSignup();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const submit = () => {
    const errors = validateSignup(username, password, passwordConfirm);
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;
    // Held before the session appears so the redirect cannot win against the onboarding card.
    setWelcome(true);
    signup.mutate(
      { username, password },
      {
        onError: (error) => {
          setWelcome(false);
          if (error instanceof ApiError && error.code === "username_taken") {
            setFieldErrors({ username: AUTH_MESSAGES.usernameTaken });
          } else if (error instanceof ApiError && error.code === "validation_error" && Object.keys(error.fieldErrors).length > 0) {
            // The server is authoritative: show its messages on the matching fields.
            setFieldErrors({ username: error.fieldErrors.username, password: error.fieldErrors.password });
          } else {
            setFormError(errorMessage(error));
          }
        },
      },
    );
  };

  if (welcome && signup.isSuccess) {
    return (
      <>
        <ScreenHeader title="가입 완료" />
        <div className="page-x pt-6">
          <section aria-labelledby="welcome-title" className="rounded-md border border-hairline bg-primary-soft p-5">
            <h2 id="welcome-title" className="text-heading-md text-ink">
              가입을 환영해요
            </h2>
            <p className="mt-2 mb-5 text-body-md text-body">링크 하나로 첫 레시피를 등록하고, 요리한 뒤에는 기록을 남겨 보세요.</p>
            <div className="flex flex-col gap-2">
              <InternalLink href="/recipes/new" variant="primary" size="lg">
                첫 레시피 등록하기
              </InternalLink>
              <Button variant="secondary" size="lg" onClick={() => router.replace(safeNextPath(next) ?? AUTH_ROUTES.home)}>
                나중에 할게요
              </Button>
            </div>
          </section>
        </div>
      </>
    );
  }

  return (
    <AuthFormShell
      title="회원가입"
      description="아이디와 비밀번호만으로 가입해요."
      onSubmit={submit}
      error={formError}
      footer={
        <>
          이미 계정이 있나요? <InternalLink href={authHref(AUTH_ROUTES.login, next, reason)}>로그인</InternalLink>
        </>
      }
    >
      <TextInput
        label="아이디"
        required
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint={AUTH_MESSAGES.usernameHint}
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        error={fieldErrors.username}
      />
      <TextInput
        label="비밀번호"
        required
        type="password"
        revealable
        autoComplete="new-password"
        hint={AUTH_MESSAGES.passwordHint}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
      />
      <TextInput
        label="비밀번호 확인"
        required
        type="password"
        revealable
        autoComplete="new-password"
        value={passwordConfirm}
        onChange={(event) => setPasswordConfirm(event.target.value)}
        error={fieldErrors.passwordConfirm}
      />
      <Button type="submit" size="lg" loading={signup.isPending}>
        가입하기
      </Button>
    </AuthFormShell>
  );
}
