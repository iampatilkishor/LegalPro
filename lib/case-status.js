// Case status labels and colours, shared by every page that shows a case.

export const CASE_STATUS = {
  drafting: { label: "Drafting", tone: "slate" },
  draft_shared: { label: "Draft shared", tone: "blue" },
  payment_pending: { label: "Payment pending", tone: "amber" },
  appointment_booked: { label: "Appointment booked", tone: "violet" },
  executed: { label: "Executed", tone: "blue" },
  registered: { label: "Registered", tone: "green" },
  delivered: { label: "Delivered", tone: "green" },
  closed: { label: "Closed", tone: "slate" },
  cancelled: { label: "Cancelled", tone: "red" },
};

export const REGISTRATION_STATUS = {
  ready: { label: "Ready", tone: "slate" },
  scheduled: { label: "Scheduled", tone: "violet" },
  in_progress: { label: "In progress", tone: "amber" },
  completed: { label: "Completed", tone: "green" },
};

export const flatLabel = (wing, flat) => (wing ? `${wing}-${flat}` : flat);
