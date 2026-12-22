"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { InternalLink } from "@/components/Link";
import { TextInput } from "@/components/TextInput";
import { ApiError, errorMessage } from "@/lib/api/client";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { authHref, validateSignup, type AuthFieldErrors } from "@/services/auth";
import { AuthFormShell } from "./AuthFormShell";
import { useSignup } from "./hooks";
import { useRedirectWhenSignedIn } from "./useRedirectWhenSignedIn";

export function SignupScreen() {
  const { next, reason } = useRedirectWhenSignedIn();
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
    signup.mutate(
      { username, password },
      {
        onError: (error) => {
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
