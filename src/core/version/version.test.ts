import { describe, expect, it } from "vitest";
import { isFeatureUpdate } from "./version";

describe("isFeatureUpdate", () => {
  it("ignores patch releases", () => {
    expect(isFeatureUpdate("1.2.0", "1.2.1")).toBe(false);
    expect(isFeatureUpdate("1.2.9", "1.2.10")).toBe(false);
  });

  it("counts minor releases", () => {
    expect(isFeatureUpdate("1.2.3", "1.3.0")).toBe(true);
    expect(isFeatureUpdate("1.9.0", "1.10.0")).toBe(true);
  });

  it("counts major releases", () => {
    expect(isFeatureUpdate("1.2.3", "2.0.0")).toBe(true);
    expect(isFeatureUpdate("0.9.0", "1.0.0")).toBe(true);
  });

  it("ignores the same version and downgrades", () => {
    expect(isFeatureUpdate("1.2.0", "1.2.0")).toBe(false);
    expect(isFeatureUpdate("1.3.0", "1.2.0")).toBe(false);
    expect(isFeatureUpdate("2.0.0", "1.9.0")).toBe(false);
    expect(isFeatureUpdate("2.0.0", "1.10.0")).toBe(false);
  });

  it("ignores a missing previous version", () => {
    expect(isFeatureUpdate(undefined, "1.0.0")).toBe(false);
    expect(isFeatureUpdate("", "1.0.0")).toBe(false);
  });

  it("ignores versions that aren't three plain numbers", () => {
    expect(isFeatureUpdate("1.2", "1.3.0")).toBe(false);
    expect(isFeatureUpdate("1.2.0", "1.3")).toBe(false);
    expect(isFeatureUpdate("1.2.0.0", "1.3.0")).toBe(false);
    expect(isFeatureUpdate("1.2.0", "1.3.0.1")).toBe(false);
    expect(isFeatureUpdate("1", "2")).toBe(false);
    expect(isFeatureUpdate("1.2.0", "1.3.0-beta")).toBe(false);
    expect(isFeatureUpdate("v1.2.0", "1.3.0")).toBe(false);
    expect(isFeatureUpdate("1.2.0", " 1.3.0")).toBe(false);
  });
});
