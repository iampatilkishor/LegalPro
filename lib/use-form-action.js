"use client";

import { useActionState, useTransition } from "react";

/**
 * Like useActionState, but the form keeps what the user typed when the
 * server returns an error. (Passing an action straight to <form action>
 * makes React clear the form after every submit, even a failed one.)
 *
 *   const [state, onSubmit, pending] = useFormAction(saveThing);
 *   <form onSubmit={onSubmit}>…</form>
 */
export function useFormAction(action, initialState = null) {
  const [state, dispatch, actionPending] = useActionState(action, initialState);
  const [transitionPending, startTransition] = useTransition();

  function onSubmit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return [state, onSubmit, actionPending || transitionPending];
}
