import { afterEach, describe, expect, it } from "vitest";
import { chartColors, setChartPreset } from "@/ui/chart-theme";
import { applyOrganizationTheme } from "@/ui/composables/useOrganizationTheme";
import { EMPTY_THEME } from "@/application/identity-api";

describe("organization chart palette", () => {
  afterEach(() => setChartPreset(null));

  it("changes brand and series colors in both modes, never the status ones", () => {
    for (const dark of [false, true]) {
      setChartPreset(null);
      const base = chartColors(dark);
      setChartPreset("accessible");
      const chosen = chartColors(dark);
      expect(chosen.series).not.toEqual(base.series);
      expect(chosen.primary).toBe(chosen.series[0]);
      expect([chosen.ok, chosen.warn, chosen.danger]).toEqual([base.ok, base.warn, base.danger]);
    }
  });

  it("follows the applied theme", () => {
    const base = chartColors(false).series;
    applyOrganizationTheme({ ...EMPTY_THEME, chartPreset: "sober" });
    expect(chartColors(false).series).not.toEqual(base);
    applyOrganizationTheme(null);
    expect(chartColors(false).series).toEqual(base);
  });
});
