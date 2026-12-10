// Switches for features that need outside services. They stay off until the
// service is set up; the forms are shown but their buttons are disabled.
// Turn on in .env.local once configured, e.g. GOOGLE_DRIVE_ENABLED=true

export const integrations = {
  files: process.env.GOOGLE_DRIVE_ENABLED === "true",
  email: process.env.GMAIL_ENABLED === "true",
  whatsapp: process.env.WHATSAPP_ENABLED === "true",
};
