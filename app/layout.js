import "./globals.css";

export const metadata = {
  title: "LegalPro",
  description: "Drafting, accounting and registration tracking",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
