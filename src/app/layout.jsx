import { GeistSans } from "geist/font/sans";
import "./globals.css";
export const metadata = {
  title: "Nexora",
  description: "Nexora workspace",
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }) {
  return (
    <html lang="en" className={GeistSans.variable}>
      <body>{children}</body>
    </html>
  );
}
