const get = (id) => document.getElementById(id)
const search = get("search")
const navigation = get("components")
const status = get("status")
const picker = get("story")
const previews = get("previews")
const storybook = get("storybook-link")
const themeButtons = [...document.querySelectorAll("[data-mode]")]
const params = new URLSearchParams(location.search)
const layout = params.get("layout")
const embedded = layout === "library" || layout === "example"
if (embedded) document.documentElement.dataset.layout = layout

const modes = ["light", "dark", "compare"]
let mode = modes.includes(params.get("mode")) ? params.get("mode") : "dark"
let selected
let renderedStory
const groups = new Map()

function element(tag, text) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  return node
}

function indexComponents(entries) {
  const byTitle = new Map()
  for (const entry of entries) {
    const split = entry.title.indexOf("/")
    if (split === -1 || !["story", "docs"].includes(entry.type)) continue
    const category = entry.title.slice(0, split)
    if (!byTitle.has(entry.title)) {
      const component = { category, name: entry.title.slice(split + 1), stories: [] }
      byTitle.set(entry.title, component)
      if (!groups.has(category)) groups.set(category, [])
      groups.get(category).push(component)
    }
    const component = byTitle.get(entry.title)
    if (entry.type === "story") component.stories.push(entry)
    else component.docs = entry.id
  }
  return [...byTitle.values()].filter((component) => component.stories.length)
}

function renderNavigation() {
  const term = search.value.trim().toLowerCase()
  const nodes = []
  for (const [category, components] of groups) {
    const matches = components.filter((component) =>
      component.stories.length && `${category} ${component.name}`.toLowerCase().includes(term)
    )
    if (!matches.length) continue
    const section = element("details")
    section.open = Boolean(term) || category === selected.category
    const list = element("ul")
    for (const component of matches) {
      const row = element("li")
      const button = element("button", component.name)
      button.type = "button"
      button.dataset.component = component.stories[0].id
      button.setAttribute("aria-current", String(component === selected))
      button.addEventListener("click", () => select(component))
      row.append(button)
      list.append(row)
    }
    section.append(element("summary", category), list)
    nodes.push(section)
  }
  navigation.replaceChildren(...nodes)
  status.hidden = nodes.length > 0
  status.textContent = "No matching components."
}

function select(component, storyId) {
  selected = component
  get("category").textContent = component.category
  get("component-name").textContent = component.name
  picker.replaceChildren(...component.stories.map(({ id, name }) => new Option(name, id)))
  picker.value = storyId ??
    component.stories.find(({ name }) => name === "Default" || name === "Playground")?.id ??
    component.stories[0].id
  for (const button of navigation.querySelectorAll("[data-component]")) {
    button.setAttribute("aria-current", String(button.dataset.component === component.stories[0].id))
  }
  renderPreview()
}

function createPreview(theme) {
  const figure = element("figure")
  figure.className = "preview"
  const frame = element("iframe")
  const args = new URLSearchParams({
    id: picker.value,
    viewMode: "story",
    globals: `theme:${theme}`,
    singleStory: "true",
    shortcuts: "false",
  })
  frame.src = `../iframe.html?${args}`
  figure.append(element("figcaption"), frame)
  previews.append(figure)
  return figure
}

function applyPreviewTheme(figure, theme) {
  const label = theme === "light" ? "Light" : "Dark"
  const frame = figure.querySelector("iframe")
  figure.dataset.theme = theme
  figure.querySelector("figcaption").textContent = label
  frame.title = `${selected.name}, ${label} preview`
  frame.dataset.previewTheme = theme
  frame.contentWindow?.dispatchEvent(new Event("blocktickets-preview-theme"))
}

function renderPreview() {
  const themes = mode === "compare" ? ["light", "dark"] : [mode]
  if (renderedStory !== picker.value) {
    previews.replaceChildren()
    renderedStory = picker.value
  }

  previews.toggleAttribute("data-compare", themes.length === 2)
  themes.forEach((theme, index) => {
    const figure = previews.children[index] ?? createPreview(theme)
    figure.hidden = false
    applyPreviewTheme(figure, theme)
  })
  if (themes.length === 1 && previews.children[1]) previews.children[1].hidden = true
  for (const button of themeButtons) button.setAttribute("aria-pressed", String(mode === button.dataset.mode))

  const storybookTheme = mode === "light" ? "light" : "dark"
  document.documentElement.dataset.appearance = storybookTheme
  storybook.href = `../?path=/story/${picker.value}&globals=theme:${storybookTheme}`
  params.delete("docs")
  params.set("story", picker.value)
  params.set("mode", mode)
  history.replaceState(null, "", `?${params}`)
}

function setMode(nextMode) {
  if (!modes.includes(nextMode) || mode === nextMode) return
  mode = nextMode
  if (selected) renderPreview()
}

if (embedded && document.referrer) {
  const parentOrigin = new URL(document.referrer).origin
  if (/^http:\/\/(localhost|127\.0\.0\.1):3000$/.test(parentOrigin)) {
    window.addEventListener("message", (event) => {
      if (event.source !== window.parent || event.origin !== parentOrigin) return
      if (event.data?.type === "blocktickets-brand-theme") setMode(event.data.theme)
    })

    const library = document.querySelector(".library")
    new ResizeObserver(([entry]) => {
      window.parent.postMessage({
        type: "blocktickets-catalog-height",
        height: Math.ceil(entry.contentRect.height),
      }, parentOrigin)
    }).observe(library)
  }
}

async function load() {
  try {
    const response = await fetch("../index.json")
    if (!response.ok) throw new Error("Story index unavailable")
    const components = indexComponents(Object.values((await response.json()).entries))
    const storyId = params.get("story")
    const fromStory = components.find((component) => component.stories.some(({ id }) => id === storyId))
    const fromDocs = components.find((component) => component.docs === params.get("docs"))
    const initial = fromStory ?? fromDocs ?? components.find(({ docs }) => docs === "atoms-button--docs") ?? components[0]
    if (!initial) throw new Error("Story index is empty")

    select(initial, fromStory ? storyId : undefined)
    renderNavigation()
    get("tools").hidden = false
    get("hint").hidden = false

    search.addEventListener("input", renderNavigation)
    picker.addEventListener("change", renderPreview)
    for (const button of themeButtons) {
      button.addEventListener("click", () => setMode(button.dataset.mode))
    }

  } catch {
    status.textContent = "The catalog couldn’t load. Open Storybook to browse the library."
  }
}

load()
