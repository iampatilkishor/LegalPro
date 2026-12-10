"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import Modal from "@/components/modal";
import { Alert, Button } from "@/components/ui";
import TransactionForm from "./transaction-form";

/** "Add record" button + popup. Pass `cases` for a case picker, or `draftId`. */
export default function AddRecordButton({ draftId, cases, heads, modes, today, filesEnabled, limits, label = "Add record", size }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const router = useRouter();

  const done = useCallback(
    (res) => {
      setOpen(false);
      if (res?.message) {
        setNotice(res.message);
        router.refresh();
        setTimeout(() => setNotice(null), 4000);
      }
    },
    [router]
  );

  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        <Plus size={15} /> {label}
      </Button>
      {notice && (
        <div className="fixed inset-x-4 bottom-4 z-50 sm:inset-x-auto sm:right-6 sm:w-80">
          <Alert tone="green">{notice}</Alert>
        </div>
      )}
      <Modal open={open} onClose={() => done(null)} title="Add financial record" description="Received from the client, paid to govt, or an expense">
        <TransactionForm draftId={draftId} cases={cases} heads={heads} modes={modes} today={today} filesEnabled={filesEnabled} limits={limits} onDone={done} />
      </Modal>
    </>
  );
}
