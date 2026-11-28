// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import App from "./App";

afterEach(cleanup);

it("updates and resets one console independently", () => {
  render(<App />);
  const cards = screen.getByRole("region", { name: "Compare consoles" });
  const seriesS = within(cards).getByRole("button", { name: /Xbox Series S/ });
  const ps5 = within(cards).getByRole("button", { name: "PS5" });
  const originalS = seriesS.textContent;
  const originalPs5 = ps5.textContent;
  fireEvent.click(seriesS);
  const assumptions = screen.getByRole("complementary", { name: "Xbox Series S assumptions" });
  const peakBandwidth = within(assumptions).getByRole("spinbutton", { name: /Fast \/ unified memory peak/ });
  fireEvent.change(peakBandwidth, { target: { value: "112" } });
  expect(seriesS.textContent).not.toBe(originalS);
  expect(ps5.textContent).toBe(originalPs5);
  fireEvent.click(ps5);
  fireEvent.click(seriesS);
  expect((screen.getByRole("spinbutton", { name: /Fast \/ unified memory peak/ }) as HTMLInputElement).value).toBe("112");
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(seriesS.textContent).toBe(originalS);
});
