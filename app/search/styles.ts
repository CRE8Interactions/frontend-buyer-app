/* /search: the palette's results as a page, on the same parts as /browse (its event rows and month headings come from BR_CSS) and the library controls.
   Almost everything is utility classes in SearchStudio; this is only the page frame. Colours come from the page's tokens, so it follows the theme switch. */
export const SR_CSS = `
.sr{-webkit-tap-highlight-color:transparent}
.sr a,.sr button{touch-action:manipulation}
.sr ::selection{background:color-mix(in srgb,var(--green) 40%,transparent)}
.sr-main{padding:clamp(104px,14svh,132px) 0 88px}
.sr-page.n-wrap{max-width:880px}
/* one column that may shrink: a row that scrolls sideways must never widen the page */
.sr-page{display:grid;grid-template-columns:minmax(0,1fr);gap:20px}
/* the nav measures what is under it only after the page has loaded; until then it is told the page is light (dark theme excepted), so it never flashes white controls on white */
.sr .un{--fg:1}
html[data-nt="dark"] .sr .un{--fg:0}
`;
