import * as React from "react"
import { addons, types, useGlobals, useStorybookApi, useStorybookState } from "storybook/manager-api"
import { create, styled } from "storybook/theming"

const sharedTheme = {
  brandTitle: "Blocktickets Library",
  brandUrl: "./",
  brandTarget: "_self",
  fontBase: '"Geist", system-ui, sans-serif',
  fontCode: '"Geist Mono", monospace',
  appBorderRadius: 8,
}

const managerThemes = {
  dark: create({
    ...sharedTheme,
    base: "dark",
    brandImage: "./blocktickets-logo.svg",
    colorSecondary: "#97dd62",
    appBg: "#111113",
    appContentBg: "#0b0b0c",
    appPreviewBg: "#0b0b0c",
    barBg: "#151517",
    appBorderColor: "#2b2b2f",
    textColor: "#f2f2f0",
    textInverseColor: "#051b35",
  }),
  light: create({
    ...sharedTheme,
    base: "light",
    brandImage: "./blocktickets-logo-navy.svg",
    colorSecondary: "#325e19",
    appBg: "#f7f7f5",
    appContentBg: "#ffffff",
    appPreviewBg: "#ffffff",
    barBg: "#ffffff",
    appBorderColor: "#dededb",
    textColor: "#161617",
    textInverseColor: "#ffffff",
  }),
}

const ThemeGroup = styled.div(({ theme }) => ({
  display: "inline-flex",
  alignSelf: "center",
  border: `1px solid ${theme.appBorderColor}`,
  borderRadius: 16,
  padding: 2,
  whiteSpace: "nowrap",
}))

const ThemeButton = styled.button(({ theme }) => ({
  background: "transparent",
  border: 0,
  borderRadius: 13,
  color: theme.color.defaultText,
  cursor: "pointer",
  fontFamily: "inherit",
  fontSize: 13,
  fontWeight: 600,
  padding: "4px 9px",
  "&[aria-pressed=true]": { background: theme.color.secondary, color: theme.color.inverseText },
  "&:focus-visible": { outline: `2px solid ${theme.color.secondary}`, outlineOffset: 1 },
}))

const CatalogLink = styled.a(({ theme }) => ({
  alignSelf: "center",
  borderRadius: 5,
  color: theme.color.defaultText,
  fontSize: 13,
  fontWeight: 600,
  padding: "6px 8px",
  textDecoration: "none",
  whiteSpace: "nowrap",
  "&:hover": { textDecoration: "underline" },
  "&:focus-visible": { outline: `2px solid ${theme.color.secondary}` },
}))

function LibraryTools() {
  const [globals, updateGlobals] = useGlobals()
  const { storyId, viewMode } = useStorybookState()
  const api = useStorybookApi()
  const theme = globals.theme === "light" ? "light" : "dark"

  React.useEffect(() => {
    api.setOptions({ theme: managerThemes[theme] })
  }, [api, theme])

  const catalogParams = new URLSearchParams({ mode: theme })
  if (storyId) catalogParams.set(viewMode === "docs" ? "docs" : "story", storyId)

  return (
    <>
      <ThemeGroup role="group" aria-label="Component theme">
        <ThemeButton type="button" aria-pressed={theme === "light"} onClick={() => updateGlobals({ theme: "light" })}>Light</ThemeButton>
        <ThemeButton type="button" aria-pressed={theme === "dark"} onClick={() => updateGlobals({ theme: "dark" })}>Dark</ThemeButton>
      </ThemeGroup>
      <CatalogLink href={`./catalog/index.html?${catalogParams}`}>Catalog</CatalogLink>
    </>
  )
}

addons.setConfig({ sidebar: { showRoots: false }, theme: managerThemes.dark })

addons.register("blocktickets/library", () => {
  addons.add("blocktickets/library/theme", {
    type: types.TOOL,
    title: "Library appearance",
    match: ({ viewMode }) => viewMode === "story" || viewMode === "docs",
    render: () => <LibraryTools />,
  })
})
