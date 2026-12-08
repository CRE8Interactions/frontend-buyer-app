/// <reference types="vite/client" />

import { useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { createRoot } from "react-dom/client"
import {
  ArrowCounterClockwise, ArrowDown, ArrowElbowDownLeft, ArrowUp, BookOpen, FileText, Hash, CaretLeft, CaretRight, CirclesFour, Copy, CornersOut, GitBranch, List, X,
  MagnifyingGlass, Monitor, Moon, RocketLaunch, Sun,
} from "@phosphor-icons/react"
import { Command, CommandEmpty, CommandFooter, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ColorField } from "@/components/ui/color-field"
import { ColorSwatchPicker, ColorSwatchPickerItem } from "@/components/ui/color-swatch-picker"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Link } from "@/components/ui/link"
import { Card } from "@/components/ui/card"
import { SearchField } from "@/components/ui/search-field"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import styles from "@/app/globals.css?inline"

const root = document.documentElement
const icons = { start: BookOpen, components: CirclesFour, releases: RocketLaunch, migration: GitBranch }
const audience = { all: "All", u: "UI", g: "Graphic" }
const siteThemes = { light: Sun, dark: Moon, system: Monitor }
const viewports = { mobile: "Mobile", tablet: "Tablet", desktop: "Desktop" }
type Mount = { host: HTMLElement; target: HTMLElement; content: (target: HTMLElement) => ReactNode }

type SearchEntry = { l: string; h: string; to: string }

/* Results grouped by the guide's own sections. A page's hint reads "Section · summary"; a heading inside a page
   carries its page title, so its section is looked up from that page. */
function groupResults(entries: SearchEntry[]) {
  const pages = new Map<string, string>()
  for (const entry of entries) if (entry.h.includes(" · ")) pages.set(entry.l, entry.h.split(" · ")[0])
  const groups = new Map<string, { entry: SearchEntry; index: number; page: boolean }[]>()
  entries.forEach((entry, index) => {
    const page = entry.h.includes(" · ")
    const parent = pages.get(entry.h)
    // Entries that point at a page outside the guide (the component library) form a group named after it.
    const category = page ? entry.h.split(" · ")[0] : parent ?? entry.h
    groups.set(category, [...(groups.get(category) ?? []), { entry, index, page: page || !parent }])
  })
  return [...groups]
}

function Key({ children, label }: { children: ReactNode; label: string }) {
  return <kbd aria-label={label} className="flex h-5 min-w-5 items-center justify-center rounded-[8px] bg-h-default px-2 text-xs font-medium text-h-muted">{children}</kbd>
}

function BrandCommand({ search, follow }: { search: (query: string) => SearchEntry[]; follow: (entry: SearchEntry) => void }) {
  const [query, setQuery] = useState("")
  const groups = groupResults(search(query))
  return (
    <Command size="lg" shouldFilter={false} label="Search the design system">
      <CommandInput autoFocus placeholder="Search the design system…" value={query} onValueChange={setQuery}
        prefix={<MagnifyingGlass weight="bold" />} suffix={<Key label="Escape">Esc</Key>} />
      <CommandList>
        <CommandEmpty>No results for that search.</CommandEmpty>
        {groups.map(([category, items]) => (
          <CommandGroup key={category} heading={category}>
            {items.map(({ entry, index, page }) => (
              <CommandItem key={index} value={String(index)} onSelect={() => follow(entry)}>
                {page ? <FileText weight="bold" /> : <Hash weight="bold" />}
                <span className="truncate">{entry.l}</span>
                <span className="ml-auto truncate pl-4 text-xs text-h-muted">
                  {entry.h.includes(" · ") ? entry.h.split(" · ").slice(1).join(" · ") : page ? "" : `in ${entry.h}`}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      <CommandFooter>
        <Key label="Up"><ArrowUp weight="bold" className="size-3" /></Key>
        <Key label="Down"><ArrowDown weight="bold" className="size-3" /></Key>
        <span>Navigate</span>
        <Key label="Enter"><ArrowElbowDownLeft weight="bold" className="size-3" /></Key>
        <span>Open</span>
      </CommandFooter>
    </Command>
  )
}

/* The components sidebar, laid out like the reference docs: a small search, then one alphabetical list of 36px rows with
   12px corners, the current page as a filled pill and a small badge for components tagged `new` or `updated`. */
function SidebarList({ links }: { links: HTMLAnchorElement[] }) {
  const [query, setQuery] = useState("")
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = links
    .filter((link) => !link.hidden && words.every((word) => (link.textContent ?? "").toLowerCase().includes(word)))
    .sort((a, b) => (a.textContent ?? "").localeCompare(b.textContent ?? "", "en", { sensitivity: "base" }))
  return (
    <div className="grid gap-3">
      <SearchField size="sm" aria-label="Find a component" placeholder="Find…" shortcutLabel="" shortcutKey=""
        value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
      <nav aria-label="Components" className="grid gap-0.5">
        {shown.map((link) => {
          const current = link.hasAttribute("aria-current")
          return (
            <a key={link.href} href={link.getAttribute("href") ?? "#"} aria-current={current ? "page" : undefined}
              onClick={() => document.body.classList.remove("nav-open")}
              className={`flex h-9 items-center rounded-[12px] px-2 text-sm outline-none [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:text-base transition-colors focus-visible:h-focus-ring ${current
                ? "bg-h-default text-h-foreground"
                : "text-h-muted hover:bg-h-default/60 hover:text-h-foreground"}`}>
              {link.textContent}
              {link.dataset.badge && (
                <Badge size="sm" variant={link.dataset.badge === "New" ? "soft" : "secondary"} color={link.dataset.badge === "New" ? "success" : "default"} className="ml-2">{link.dataset.badge}</Badge>
              )}
            </a>
          )
        })}
        {shown.length === 0 && <p role="status" className="px-2 py-3 text-sm text-h-muted">No components match.</p>}
      </nav>
    </div>
  )
}

function moveShadowFocus(event: KeyboardEvent) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || event.altKey || event.metaKey || event.ctrlKey) return
  const item = (event.target as Element | null)?.closest<HTMLElement>('[role="tab"], [data-slot="toggle-group-item"]')
  const list = item?.closest('[role="tablist"], [data-slot="toggle-group"]')
  if (!item || !list) return
  const items = [...list.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled]), [data-slot="toggle-group-item"]:not([disabled])')]
  const current = items.indexOf(item)
  if (current < 0) return
  const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
    : (current + (event.key === "ArrowRight" ? 1 : -1) + items.length) % items.length
  // Radix's document-level activeElement sees the shadow host rather than the focused item.
  event.preventDefault()
  event.stopPropagation()
  items[next].focus()
}

function mountControls() {
  const originalNav = document.querySelector<HTMLElement>(".ds-area-nav")
  const originalHeader = document.querySelector<HTMLElement>(".ds-header-actions")
  if (!originalNav || !originalHeader) return

  const sheet = new CSSStyleSheet()
  sheet.replaceSync(
    // Minified production CSS writes the attribute without quotes ([data-nt=light]), so accept both forms.
    styles.replace(/:root\[data-nt=(["']?)light\1\]/g, ':host([data-nt="light"])')
      .replace(/:root:not\(\[data-nt=(["']?)light\1\]\)/g, ':host(:not([data-nt="light"]))')
      .replaceAll(":root", ":host")
      + '\n:host { --font-geist-sans: Geist, system-ui, sans-serif; --font-geist-mono: "Geist Mono", monospace; font-family: var(--font-geist-sans); }'
      + '\n@media (pointer: coarse) { input, textarea, select { font-size: 16px !important; } }'
      // Tailwind v4 declares its --tw-* defaults with @property, which shadow roots ignore: without these,
      // translate, scale, rotate, ring and shadow utilities silently do nothing inside a mounted control.
      + '\n@layer properties { *, ::before, ::after { --tw-translate-x: 0; --tw-translate-y: 0; --tw-translate-z: 0; --tw-scale-x: 1; --tw-scale-y: 1; --tw-scale-z: 1; --tw-rotate-x: rotateX(0); --tw-rotate-y: rotateY(0); --tw-rotate-z: rotateZ(0); --tw-skew-x: skewX(0); --tw-skew-y: skewY(0); --tw-shadow: 0 0 #0000; --tw-shadow-color: initial; --tw-inset-shadow: 0 0 #0000; --tw-ring-shadow: 0 0 #0000; --tw-inset-ring-shadow: 0 0 #0000; --tw-ring-offset-shadow: 0 0 #0000; --tw-ring-offset-width: 0px; --tw-ring-offset-color: #fff; --tw-ring-color: initial; --tw-blur: ; --tw-brightness: ; --tw-contrast: ; --tw-grayscale: ; --tw-hue-rotate: ; --tw-invert: ; --tw-opacity: ; --tw-saturate: ; --tw-sepia: ; --tw-drop-shadow: ; --tw-backdrop-blur: ; --tw-border-style: solid; --tw-font-weight: ; --tw-leading: ; --tw-tracking: ; --tw-duration: ; --tw-ease: ; } }'
  )
  const mounts: Mount[] = []
  const react = createRoot(document.createElement("div"))
  let pending = false
  function redraw() {
    pending = false
    for (const { host, target } of mounts) {
      const light = root.dataset.theme === "light"
      host.toggleAttribute("data-light", light)
      if (light) host.dataset.nt = "light"
      else delete host.dataset.nt
      target.classList.toggle("dark", !light)
    }
    react.render(mounts.map(({ host, target, content }, index) =>
      createPortal(content(target), target, host.id || String(index))
    ))
  }
  const observer = new MutationObserver(() => {
    if (!pending) {
      pending = true
      queueMicrotask(redraw)
    }
  })
  observer.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-theme-preference", "data-aud", "data-ds-area-current"] })

  function attach(original: HTMLElement, className: string, content: (target: HTMLElement) => ReactNode) {
    const host = document.createElement("div")
    host.className = className
    const shadow = host.attachShadow({ mode: "open" })
    shadow.adoptedStyleSheets = [sheet]
    const target = document.createElement("div")
    target.addEventListener("keydown", moveShadowFocus, { capture: true })
    shadow.append(target)
    original.after(host)
    original.hidden = true
    original.dataset.dsReplaced = ""
    observer.observe(original, { subtree: true, attributes: true, characterData: true, childList: true })
    mounts.push({ host, target, content })
  }

  const links = [...originalNav.querySelectorAll<HTMLAnchorElement>("a[data-ds-area]")]
  attach(originalNav, "ds-area-nav ds-library-nav", () => (
    <nav aria-label="Design system sections" className="relative flex w-full items-stretch">
      <Tabs className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]" value={root.dataset.dsAreaCurrent ?? "start"} activationMode="manual"
        onValueChange={(value) => {
          const link = links.find((item) => item.dataset.dsArea === value)
          if (link) location.hash = link.hash
        }}>
        {/* The tab list draws the separator itself, edge to edge, and the active underline sits on it. */}
        <TabsList variant="line" size="md" aria-label="Documentation sections" className="w-full justify-start gap-0 px-[clamp(16px,2.2vw,32px)]">
          {links.map((link) => {
            const area = link.dataset.dsArea as keyof typeof icons
            const Icon = icons[area]
            return (
              <TabsTrigger key={area} value={area} className="flex-none !px-2.5 text-[13px] sm:!px-4 sm:text-sm" aria-current={area === root.dataset.dsAreaCurrent ? "page" : undefined}>
                <Icon weight="bold" className="size-4" />{link.textContent}
              </TabsTrigger>
            )
          })}
        </TabsList>
      </Tabs>
      {root.dataset.dsAreaCurrent !== "components" && (
        <ToggleGroup type="single" detached tone="neutral" size="sm" variant="ghost" aria-label="Content audience"
          value={root.dataset.aud ?? "all"} onValueChange={(value) => {
            if (value) window.dispatchEvent(new CustomEvent("blocktickets-docs-audience", { detail: value }))
          }} className="absolute top-1/2 right-[clamp(16px,2.2vw,32px)] hidden -translate-y-[calc(50%+0.5px)] rounded-[24px] bg-(--h-neutral-track) p-0.5 sm:flex">
          {Object.entries(audience).map(([value, label]) => <ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}
        </ToggleGroup>
      )}
    </nav>
  ))

  const search = document.querySelector<HTMLButtonElement>("#open-cmd")
  if (search) attach(search, "ds-library-search", () => (
    <>
      <div className="max-[760px]:hidden">
        <SearchField size="md" readOnly aria-label="Search the design system" placeholder="Search the design system"
          shortcutLabel="⌘K" shortcutKey="" className="cursor-pointer"
          onClick={() => search.click()}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); search.click() } }} />
      </div>
      <Button variant="secondary" size="icon" onClick={() => search.click()} aria-label="Search the design system"
        className="hidden max-[760px]:inline-flex">
        <MagnifyingGlass weight="bold" className="size-4" />
      </Button>
    </>
  ))

  const command = document.querySelector<HTMLElement>("#cmd")
  const originalCommand = command?.querySelector<HTMLElement>(".box")
  const brand = window as Window & {
    searchBrandDocs?: (query: string) => SearchEntry[]
    followBrandDoc?: (entry: SearchEntry) => void
  }
  if (command && originalCommand && brand.searchBrandDocs && brand.followBrandDoc) {
    const { searchBrandDocs, followBrandDoc } = brand
    observer.observe(command, { attributeFilter: ["class"] })
    attach(originalCommand, "ds-library-command", () => command.classList.contains("on")
      ? <BrandCommand search={searchBrandDocs} follow={followBrandDoc} /> : null)
  }

  const directorySearch = document.querySelector<HTMLInputElement>("#ds-component-search")
  if (directorySearch) attach(directorySearch, "ds-library-directory-search", () => (
    <SearchField size="md" shape="default" aria-label="Find a component" placeholder="Find a component…" shortcutLabel=""
      shortcutKey="" defaultValue={directorySearch.value} onChange={(event) => {
        directorySearch.value = event.currentTarget.value
        directorySearch.dispatchEvent(new Event("input"))
      }} />
  ))

  attach(originalHeader, "ds-library-header", () => {
    const current = root.dataset.themePreference ?? root.dataset.theme ?? "light"
    const order = Object.keys(siteThemes)
    const next = order[(order.indexOf(current) + 1) % order.length]
    const CurrentIcon = siteThemes[current as keyof typeof siteThemes] ?? Sun
    return (
      <div className="flex items-center gap-2">
        <ToggleGroup type="single" detached tone="neutral" size="sm" variant="ghost" aria-label="Site appearance"
          value={current}
          onValueChange={(value) => originalHeader.querySelector<HTMLButtonElement>(`[data-ds-site-theme="${value}"]`)?.click()}
          className="rounded-[24px] bg-(--h-neutral-track) p-0.5 max-sm:hidden">
          {Object.entries(siteThemes).map(([value, Icon]) => (
            <ToggleGroupItem key={value} value={value} iconOnly aria-label={value[0].toUpperCase() + value.slice(1) + " mode"}>
              <Icon weight="bold" className="size-4" />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button variant="secondary" size="icon" className="hidden max-sm:inline-flex" aria-label={`Appearance: ${current}. Switch to ${next}`}
          onClick={() => originalHeader.querySelector<HTMLButtonElement>(`[data-ds-site-theme="${next}"]`)?.click()}>
          <CurrentIcon weight="bold" className="size-4" />
        </Button>
      </div>
    )
  })

  const menu = document.querySelector<HTMLButtonElement>("#menu")
  if (menu) attach(menu, "ds-library-menu", () => {
    const expanded = menu.getAttribute("aria-expanded") === "true"
    const Icon = expanded ? X : List
    return (
      <Button variant="secondary" size="icon-sm" aria-expanded={expanded} aria-controls="nav"
        aria-label={expanded ? "Close navigation" : "Open navigation"} onClick={() => menu.click()}>
        <Icon weight="bold" className="size-4" />
      </Button>
    )
  })

  // The navigation sheet (phones): logo and close, the palette search and the audience filter above the page lists.
  const navSheet = document.querySelector<HTMLElement>("#nav")
  if (navSheet) {
    const placeholder = document.createElement("div")
    navSheet.prepend(placeholder)
    const closeSheet = () => (window as unknown as { __navSet?: (on: boolean) => void }).__navSet?.(false)
    attach(placeholder, "ds-sheet-head", () => (
      <div className="grid gap-3">
        <div className="flex items-center justify-between">
          <img src={root.dataset.theme === "dark" ? "logos/wordmark-white.svg" : "logos/wordmark-navy.svg"} alt="blocktickets" width={140} height={20} className="h-5 w-auto" />
          <Button variant="ghost" size="icon" aria-label="Close navigation" onClick={closeSheet}><X weight="bold" className="size-5" /></Button>
        </div>
        <SearchField size="lg" readOnly aria-label="Search the design system" placeholder="Search the design system" shortcutLabel="" shortcutKey=""
          className="cursor-pointer" onClick={() => { closeSheet(); search?.click() }} />
        <ToggleGroup type="single" detached tone="neutral" size="sm" variant="ghost" aria-label="Content audience" value={root.dataset.aud ?? "all"}
          onValueChange={(value) => { if (value) window.dispatchEvent(new CustomEvent("blocktickets-docs-audience", { detail: value })) }}
          className="w-full rounded-[24px] bg-(--h-neutral-track) p-0.5 [&>*]:flex-1">
          {Object.entries(audience).map(([value, label]) => <ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
    ))
  }

  const componentLinks = document.querySelector<HTMLElement>("#nav .ds-component-links")
  const sidebarLists = [...document.querySelectorAll<HTMLElement>("#nav .ng, #nav .ds-flat-list")]
  if (componentLinks) {
    const index = componentLinks.querySelector<HTMLAnchorElement>(".ds-index-link")
    if (index) attach(index, "ds-library-sidebar-index", () => (
      <Button asChild variant={index.hasAttribute("aria-current") ? "secondary" : "ghost"} size="sm" className="w-full justify-start">
        <a href={index.getAttribute("href") ?? "#"} aria-current={index.hasAttribute("aria-current") ? "page" : undefined}>All components</a>
      </Button>
    ))
  }
  for (const list of sidebarLists) {
    const links = [...list.querySelectorAll<HTMLAnchorElement>("a")]
    if (list.classList.contains("ds-flat-list")) {
      attach(list, "ds-library-sidebar-list", () => <SidebarList links={links} />)
      continue
    }
    attach(list, "ds-library-sidebar-list", () => (
      <nav className="grid gap-0.5">
        {links.filter((link) => !link.hidden).map((link) => {
          const current = link.hasAttribute("aria-current")
          return (
            <a key={link.href} href={link.getAttribute("href") ?? "#"} aria-current={current ? "page" : undefined}
              onClick={() => document.body.classList.remove("nav-open")}
              className={`flex h-9 items-center rounded-[12px] px-2 text-sm outline-none [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:text-base transition-colors focus-visible:h-focus-ring ${current
                ? "bg-h-default text-h-foreground"
                : "text-h-muted hover:bg-h-default/60 hover:text-h-foreground"}`}>
              {link.textContent}
            </a>
          )
        })}
      </nav>
    ))
  }
  const toc = document.querySelector<HTMLElement>(".ds-toc-fallback")
  if (toc) attach(toc, "ds-library-toc", () => (
    <div className="grid gap-1">
      <p className="mb-2 text-sm font-semibold text-h-foreground">On this page</p>
      {[...toc.querySelectorAll<HTMLAnchorElement>("a")]
        .filter((link) => !(root.dataset.aud === "u" && link.classList.contains("for-g")
          || root.dataset.aud === "g" && link.classList.contains("for-u")))
        .map((link) => (
          <Link key={link.href} href={link.getAttribute("href") ?? "#"}
            aria-current={link.classList.contains("on") ? "location" : undefined}
            className={`block rounded-[8px] py-1 text-sm ${link.classList.contains("ds-toc-sub") ? "ms-3" : ""}
              ${link.classList.contains("on") ? "text-h-foreground" : "text-h-muted"}`}>
            {link.textContent}
          </Link>
        ))}
    </div>
  ))

  const directory = document.querySelector<HTMLElement>(".ds-directory")
  if (directory) {
    const links = [...directory.querySelectorAll<HTMLAnchorElement>("a")]
    attach(directory, "ds-library-directory", () => {
      const visible = links.filter((link) => !link.hidden)
      const groups = new Map<string, HTMLAnchorElement[]>()
      for (const link of visible) {
        const group = link.dataset.group ?? "Components"
        groups.set(group, [...(groups.get(group) ?? []), link])
      }
      return (
        <div className="grid gap-6">
          <p role="status" className="text-sm text-h-muted">
            {visible.length === links.length ? `${links.length} components` : `${visible.length} of ${links.length} components`}
          </p>
          {[...groups].map(([group, items]) => (
            <section key={group} aria-label={group} className="grid gap-3">
              <h3 className="text-sm font-semibold text-h-foreground">{group}</h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3">
                {items.map((link) => (
                  <a key={link.href} href={link.getAttribute("href") ?? "#"} className="group rounded-[16px] outline-none focus-visible:h-focus-ring">
                    <Card variant="transparent" className="flex-row items-center justify-between gap-2 rounded-[16px] border border-h-separator px-4 py-3 text-sm font-medium shadow-none transition-colors group-hover:bg-h-default">
                      {link.textContent}
                      <CaretRight weight="bold" className="size-3.5 text-h-muted transition-transform group-hover:translate-x-0.5" />
                    </Card>
                  </a>
                ))}
              </div>
            </section>
          ))}
        </div>
      )
    })
  }
  for (const copy of document.querySelectorAll<HTMLButtonElement>(".ds-doc-page [data-copy-code]")) {
    attach(copy, "ds-library-code-copy", () => (
      <Button variant="secondary" size="sm" onClick={() => copy.click()}>{copy.textContent}</Button>
    ))
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>("#component-migration a, #component-guide a")) {
    if (link.closest(".pager")) continue
    attach(link, "ds-library-inline-link", () => <Link href={link.getAttribute("href") ?? "#"}>{link.textContent}</Link>)
  }

  // Previous / next page links at the foot of a page: a small label over the page title, with an arrow.
  for (const link of document.querySelectorAll<HTMLAnchorElement>(".pager a")) {
    const label = link.querySelector("small")?.textContent ?? ""
    const title = link.querySelector("b")?.textContent ?? link.textContent
    const next = /^next/i.test(label)
    attach(link, `ds-pager-link${next ? " ds-pager-next" : ""}`, () => (
      <a href={link.getAttribute("href") ?? "#"} className="group flex items-center gap-3 rounded-[16px] border border-h-separator px-4 py-3 outline-none transition-colors hover:bg-h-default/60 focus-visible:h-focus-ring">
        {!next && <CaretLeft weight="bold" className="size-4 shrink-0 text-h-muted transition-transform group-hover:-translate-x-0.5" />}
        <span className={`grid min-w-0 flex-1 gap-0.5 ${next ? "text-right" : ""}`}>
          <span className="text-xs text-h-muted">{label}</span>
          <span className="truncate text-base font-medium text-h-foreground">{title}</span>
        </span>
        {next && <CaretRight weight="bold" className="size-4 shrink-0 text-h-muted transition-transform group-hover:translate-x-0.5" />}
      </a>
    ))
  }

  for (const table of document.querySelectorAll<HTMLTableElement>(".ds-doc-page .ds-table table")) {
    const rows = [...table.rows]
    attach(table.parentElement!, "ds-library-table", () => (
      <Table density="sm" aria-label={table.getAttribute("aria-label") ?? undefined}>
        <TableHeader>
          <TableRow>{[...rows[0].cells].map((cell, index) => <TableHead key={index}>{cell.textContent}</TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>{rows.slice(1).map((row, index) => (
          <TableRow key={index}>
            {[...row.cells].map((cell, column) => (
              <TableCell key={column}>{column === 0 ? <code>{cell.textContent}</code> : cell.textContent}</TableCell>
            ))}
          </TableRow>
        ))}</TableBody>
      </Table>
    ))
  }

  for (const toolbar of document.querySelectorAll<HTMLElement>(".ds-stage-bar")) {
    attach(toolbar, "ds-library-toolbar", () => {
      const code = toolbar.querySelector<HTMLButtonElement>(".ds-code-link")
      const theme = toolbar.querySelector<HTMLButtonElement>("[data-ds-preview-theme]")!
      const expand = toolbar.querySelector<HTMLButtonElement>("[data-ds-expand]")!
      const viewport = toolbar.querySelector<HTMLElement>("[data-ds-viewport][aria-pressed=true]")?.dataset.dsViewport ?? "desktop"
      const ThemeIcon = theme.getAttribute("aria-label")?.endsWith("to dark") ? Moon : Sun
      return (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-2">
          {code && (
            <Button variant="ghost" size="sm" onClick={() => code.click()}
              aria-expanded={code.getAttribute("aria-expanded") === "true"} aria-controls={code.getAttribute("aria-controls") ?? undefined}>
              Get the code <CaretRight weight="bold" className="size-3" />
            </Button>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="icon-sm" onClick={() => theme.click()} aria-label={theme.getAttribute("aria-label") ?? undefined} title={theme.title}>
              <ThemeIcon weight="bold" className="size-4" />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Reload preview" title="Reload preview"
              onClick={() => { const frame = toolbar.closest(".ds-stage")?.querySelector("iframe"); if (frame?.src) frame.src = frame.src }}>
              <ArrowCounterClockwise weight="bold" className="size-4" />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={() => expand.click()} aria-label={expand.getAttribute("aria-label") ?? undefined} title="Fullscreen">
              <CornersOut weight="bold" className="size-4" />
            </Button>
            <span aria-hidden="true" className="mx-1 h-7 w-px bg-h-separator" />
            <Tabs value={viewport}
              onValueChange={(value) => toolbar.querySelector<HTMLButtonElement>(`[data-ds-viewport="${value}"]`)?.click()}>
              <TabsList variant="soft" tone="neutral" size="sm" aria-label={toolbar.querySelector("[role=group]")?.getAttribute("aria-label") ?? "Preview viewport"}
                className="rounded-[24px]">
                {Object.entries(viewports).map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}
              </TabsList>
            </Tabs>
          </div>
        </div>
      )
    })
  }

  for (const copy of document.querySelectorAll<HTMLElement>("[data-ds-copy-markdown]")) {
    attach(copy, "ds-library-copy", () => (
      <Button variant="secondary" size="sm" onClick={() => copy.click()}>
        <Copy weight="bold" className="size-4" /> Copy Markdown
      </Button>
    ))
  }
  for (const api of document.querySelectorAll<HTMLAnchorElement>(".ds-doc-links a")) {
    attach(api, "ds-library-copy", () => (
      <Button asChild variant="secondary" size="sm">
        <a href={api.href}>API reference <ArrowDown weight="bold" className="size-4" /></a>
      </Button>
    ))
  }
  // Segmented switches in the legacy guide pages (preview Light/Dark and a few option pickers) become library Tabs.
  // The original buttons stay in place, hidden, and are clicked, so the page's own handlers keep working.
  function mountSegs(scope: ParentNode) {
  for (const seg of scope.querySelectorAll<HTMLElement>(".seg:not(.aud):not([data-ds-replaced])")) {
    if (seg.closest(".top")) continue
    attach(seg, "ds-pv-seg", () => {
      const buttons = [...seg.querySelectorAll<HTMLButtonElement>("button")]
      const pressed = Math.max(0, buttons.findIndex((button) => button.getAttribute("aria-pressed") === "true"))
      return (
        <Tabs value={String(pressed)} onValueChange={(value) => buttons[Number(value)]?.click()}>
          <TabsList variant="soft" size="sm" aria-label={seg.getAttribute("aria-label") ?? "Preview options"}>
            {buttons.map((button, index) => <TabsTrigger key={index} value={String(index)}>{button.textContent}</TabsTrigger>)}
          </TabsList>
        </Tabs>
      )
    })
  }
  }
  mountSegs(document)

  // The Icon browser is built by the page's own script after load, so its controls are mounted once it appears.
  // Each library control writes to the original element and fires the event the page already listens for.
  const phApp = document.querySelector<HTMLElement>("#ph-app")
  if (phApp) {
    const mountBrowser = () => {
      if (phApp.dataset.dsMounted || phApp.hasAttribute("aria-busy") || !phApp.querySelector("#ph-q")) return
      phApp.dataset.dsMounted = ""
      const query = phApp.querySelector<HTMLInputElement>("#ph-q")
      const category = phApp.querySelector<HTMLSelectElement>("#ph-cat")
      const size = phApp.querySelector<HTMLInputElement>("#ph-size")
      const flip = phApp.querySelector<HTMLInputElement>("#ph-flip")
      if (query) attach(query, "ds-ph-field ds-ph-search", () => (
        <SearchField size="md" shape="default" aria-label="Search icons" placeholder={query.placeholder} shortcutLabel="" shortcutKey=""
          defaultValue={query.value} onChange={(event) => { query.value = event.currentTarget.value; query.dispatchEvent(new Event("input")) }} />
      ))
      if (category) attach(category, "ds-ph-field ds-ph-category", (target) => (
        <Select defaultValue={category.value} onValueChange={(value) => { category.value = value; category.dispatchEvent(new Event("change")) }}>
          <SelectTrigger size="md" aria-label="Category" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent position="popper" container={target} className="max-h-72">
            {[...category.options].map((option) => <SelectItem key={option.value} value={option.value}>{option.textContent}</SelectItem>)}
          </SelectContent>
        </Select>
      ))
      if (size) attach(size, "ds-ph-field ds-ph-size", () => (
        <Slider aria-label="Size" min={Number(size.min)} max={Number(size.max)} step={Number(size.step)} defaultValue={[Number(size.value)]}
          onValueChange={([value]) => { size.value = String(value); size.dispatchEvent(new Event("input")) }} />
      ))
      const flipLabel = flip?.closest("label")
      if (flip && flipLabel) attach(flipLabel as HTMLElement, "ds-ph-field ds-ph-flip", () => (
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-h-foreground">
          <Checkbox aria-label="Mirrored" defaultChecked={flip.checked}
            onCheckedChange={(checked) => { flip.checked = checked === true; flip.dispatchEvent(new Event("change")) }} />
          Mirrored
        </label>
      ))
      const colour = phApp.querySelector<HTMLElement>("#ph-col")
      const custom = phApp.querySelector<HTMLInputElement>("#ph-cc")
      if (colour && custom) attach(colour, "ds-ph-field ds-ph-colour", () => {
        const swatches = [...colour.querySelectorAll<HTMLButtonElement>("button[data-c]")]
        const pressed = swatches.find((swatch) => swatch.getAttribute("aria-pressed") === "true")
        return (
          <div className="flex flex-wrap items-center gap-3">
            <ColorSwatchPicker aria-label="Colour" size="md" value={pressed?.dataset.c ?? ""}
              onValueChange={(value) => swatches.find((swatch) => swatch.dataset.c?.toLowerCase() === value)?.click()}>
              {swatches.map((swatch) => (
                <ColorSwatchPickerItem key={swatch.dataset.c} color={swatch.dataset.c ?? "currentColor"}
                  label={swatch.getAttribute("aria-label") ?? swatch.dataset.c} />
              ))}
            </ColorSwatchPicker>
            <ColorField aria-label="Custom colour" size="sm" defaultValue={custom.value} className="w-28"
              onChange={(hex) => { custom.value = hex.slice(0, 7); custom.dispatchEvent(new Event("input")) }} />
          </div>
        )
      })
      mountSegs(phApp)
      redraw()
    }
    new MutationObserver(mountBrowser).observe(phApp, { childList: true, attributes: true, attributeFilter: ["aria-busy"] })
    mountBrowser()
  }
  root.dataset.dsSharedControls = ""
  redraw()
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountControls, { once: true })
else mountControls()
