"use client";

import { useEffect, useRef } from "react";
import { IDLE, type LoginState } from "@/types/form";
import { loginAction } from "@/services/actions/auth";
import { useFormAction } from "@/hooks/useFormAction";
import LoginView from "@/ui/login/Login";

type LoginProps = { next: string; expired: boolean };

export default function Login({ next, expired }: LoginProps) {
  const { state, pending, onSubmit } = useFormAction<LoginState>(loginAction, IDLE);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status !== "error") {
      return;
    }

    errorRef.current?.focus();
  }, [state]);

  return (
    <LoginView
      next={next}
      expired={expired && state.status === "idle"}
      error={state.status === "error" ? { message: state.message, fieldErrors: state.fieldErrors } : null}
      email={state.status === "error" ? state.email : ""}
      pending={pending}
      onSubmit={onSubmit}
      errorRef={errorRef}
    />
  );
}
