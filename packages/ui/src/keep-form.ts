import { startTransition, type FormEvent } from "react";

/**
 * React resets a <form action={...}> after every submit, so a failed submit
 * (wrong password, email taken…) wipes what the user typed. Use this as the
 * form's onSubmit instead: it runs the same action and keeps the inputs.
 */
export function keepInputs(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
}
