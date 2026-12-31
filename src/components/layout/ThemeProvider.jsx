"use client";
import { ThemeProvider as Provider } from "next-themes";
export default function ThemeProvider({ children }) {
  return (
    <Provider attribute="data-theme" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </Provider>
  );
}
