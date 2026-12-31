import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { loginPath, navigateToLogin } from "./loginNavigation";

describe("loginNavigation", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "requestAnimationFrame",
      (cb: FrameRequestCallback) => {
        cb(0);
        return 0;
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds login URLs with return path", () => {
    expect(loginPath("/team/flex")).toBe("/login/?from=%2Fteam%2Fflex");
    expect(loginPath("/x?y=1")).toBe("/login/?from=%2Fx%3Fy%3D1");
  });

  it("client-navigates to login", () => {
    const push = vi.fn();
    navigateToLogin({ push }, "/from-here");
    expect(push).toHaveBeenCalledWith("/login/?from=%2Ffrom-here");
  });

  it("runs onPending before push", () => {
    const push = vi.fn();
    const onPending = vi.fn();
    navigateToLogin({ push }, { from: "/x", onPending });
    expect(onPending).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/login/?from=%2Fx");
  });
});