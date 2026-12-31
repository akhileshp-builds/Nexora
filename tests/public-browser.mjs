import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
const origin = "http://127.0.0.1:" + (process.env.PORT || 3000);
try {
  for (const width of [320, 768, 1440]) {
    for (const theme of ["light", "dark"]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text() + " " + message.location().url);
      });
      for (const path of ["/", "/login", "/signup"]) {
        await page.goto(origin + path);
        await page.locator("html[data-theme=" + theme + "]").waitFor();
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        assert.equal(
          await page.evaluate(() =>
            getComputedStyle(document.documentElement).getPropertyValue("--background").trim(),
          ),
          theme === "dark" ? "#0f1412" : "#f6f8f7",
        );
        assert.equal(await page.locator("h1").count(), 1);
      }
      await page.goto(origin);
      const trigger = page.getByRole("button", { name: "Watch Demo" });
      await trigger.click();
      await page.getByRole("dialog").getByText("Video coming soon").waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      assert.equal(await trigger.evaluate((el) => el === document.activeElement), true);
      await page.getByRole("button", { name: "Change theme" }).click();
      const other = theme === "dark" ? "Light" : "Dark";
      await page.getByRole("menuitemradio", { name: other }).click();
      await page.reload();
      await page.locator("html[data-theme=" + other.toLowerCase() + "]").waitFor();
      await page.getByRole("button", { name: "Change theme" }).click();
      await page.getByRole("menuitemradio", { name: "System" }).click();
      await page.locator("html[data-theme=" + theme + "]").waitFor();
      assert.deepEqual(errors, []);
      await context.close();
      console.log(width, theme, "passed");
    }
  }
} finally {
  await browser.close();
}
