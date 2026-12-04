import { type FormEvent, startTransition, useActionState, useCallback } from "react";

/**
 * useActionState, submitted from onSubmit instead of `<form action>`.
 * React resets uncontrolled fields after a `<form action>` submission; dispatching manually keeps
 * the user's input in place when validation fails. `pending` stays true through a redirect.
 */
export function useFormAction<State>(action: (state: Awaited<State>, formData: FormData) => State | Promise<State>, initialState: Awaited<State>) {
  const [state, dispatch, pending] = useActionState(action, initialState);

  const onSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);

      startTransition(() => {
        dispatch(formData);
      });
    },
    [dispatch],
  );

  return { state, pending, onSubmit };
}
