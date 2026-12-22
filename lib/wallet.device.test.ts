/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from "vitest";
import { isPhoneDevice, isTabletDevice } from "@/lib/wallet";

describe("isPhoneDevice", () => {
  const originalScreen = window.screen;

  function setUserAgent(userAgent: string, maxTouchPoints = 0) {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      writable: true,
      value: userAgent,
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      writable: true,
      value: maxTouchPoints,
    });
  }

  function setPlatform(platform: string) {
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: platform,
    });
  }

  function setScreen(width: number, height: number) {
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: { width, height },
    });
  }

  afterEach(() => {
    Reflect.deleteProperty(navigator, "userAgent");
    Reflect.deleteProperty(navigator, "maxTouchPoints");
    Reflect.deleteProperty(navigator, "platform");
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: originalScreen,
    });
  });

  it("reads phones but not tablets", () => {
    setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
    expect(isPhoneDevice()).toBe(true);
    expect(isTabletDevice()).toBe(false);

    setUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)");
    expect(isPhoneDevice()).toBe(false);
    expect(isTabletDevice()).toBe(true);
  });

  it("reads iPhone Safari requesting the desktop site as a phone", () => {
    const desktopSafari =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

    setUserAgent(desktopSafari, 5);
    setPlatform("iPhone");
    expect(isPhoneDevice()).toBe(true);
    expect(isTabletDevice()).toBe(false);

    setPlatform("MacIntel");
    setScreen(390, 844);
    expect(isPhoneDevice()).toBe(true);
    expect(isTabletDevice()).toBe(false);
  });
});