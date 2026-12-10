"use client";

import { useState, useTransition } from "react";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui";
import { cancelCase } from "../actions";

export default function CancelCaseButton({ id, caseNo }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(null);

  const onClick = () => {
    if (!window.confirm(`Cancel case ${caseNo}? It can't be edited afterwards, and the flat becomes free for a new case.`)) return;
    startTransition(async () => {
      const res = await cancelCase(id);
      if (res?.error) setError(res.error);
    });
  };

  return (
    <>
      <Button variant="danger" onClick={onClick} disabled={pending}>
        <Ban size={15} /> {pending ? "Cancelling…" : "Cancel case"}
      </Button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </>
  );
}
