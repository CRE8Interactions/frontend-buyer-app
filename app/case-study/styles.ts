/* /case-study/[slug]: the few rules this page adds on top of the landing page's own stylesheet (app/concept/styles.ts), which carries the hero card,
   the pinned text, the dark results card, the sticky list, the bento cards, the story cards, the quote stage and the cube closing. What is here:
   a large mark for the team in the hero and the results card, the facts list in the hero, the figures in the results card, the before and after
   pair inside a list card, and a 3-up row for the story cards (there are three other studies, not four). */
export const CS_CSS = `
/* the team's mark, large: on a ticket-coloured tile so every logo reads the same on any photo */
.cs-logo{display:grid;place-items:center;width:fit-content;height:clamp(84px,8.4vw,116px);padding:0 clamp(22px,2.4vw,32px);margin-bottom:clamp(22px,3vw,34px);border-radius:24px;background:var(--ticket);box-shadow:0 18px 40px -18px rgb(0 0 0 / .6)}
.cs-logo img{display:block;height:clamp(50px,5.4vw,76px);width:auto;max-width:min(300px,56vw);object-fit:contain}
.cs-logo-s{height:clamp(64px,6vw,80px);margin:0;border-radius:20px;box-shadow:none;justify-self:start}
.cs-logo-s img{height:clamp(38px,3.8vw,50px)}
@media(min-width:960px){.cs-logo-s{justify-self:end}}
.n-hero-body .cs-h1{font-size:clamp(40px,5.6vw,84px);max-width:14ch}

/* hero facts: three glass pills along the bottom edge, like the landing hero's own pill */
.cs-stock{position:absolute;left:0;right:0;bottom:20px;display:flex;flex-wrap:wrap;justify-content:center;gap:8px;padding:0 16px;margin:0}
.cs-stock>div{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 16px;border-radius:999px;background:rgb(0 0 0 / .35);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border:1px solid rgb(255 255 255 / .18);white-space:nowrap}
.cs-stock dt{font-size:13px;font-weight:500;color:rgb(255 255 255 / .6)}
.cs-stock dd{font-size:13px;font-weight:600;color:var(--ticket)}
.cs-stock dd::before{content:"";display:inline-block;width:6px;height:6px;margin-right:8px;border-radius:50%;background:var(--green);vertical-align:middle}
@media(max-width:759px){.cs-page .n-hero-card{padding-bottom:156px}.cs-stock{justify-content:flex-start;bottom:16px}}

/* results card: one or two figures */
.cs-res{display:grid;margin-top:clamp(28px,4vw,40px);border-top:1px solid rgb(255 255 255 / .14)}
@media(min-width:800px){.cs-res{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.cs-res .cs-rc+.cs-rc{padding-left:40px;border-left:1px solid rgb(255 255 255 / .14)}}
.cs-rc{padding:28px 0 36px}
.cs-rnum{display:block;font-size:clamp(52px,6.4vw,92px);line-height:1;letter-spacing:-.045em;font-weight:600;color:var(--ticket);font-variant-numeric:tabular-nums}
.cs-unit{color:var(--green)}
.n .n-card-dark .cs-rc p{margin-top:16px;max-width:32ch}

/* before and after, inside one list card */
.cs-ba{display:grid;gap:0}
.cs-tag{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--ink2)}
.cs-tag-now{color:var(--ink)}
.cs-tag-now i{width:7px;height:7px;border-radius:50%;background:var(--green);box-shadow:0 0 0 3px rgb(var(--green-rgb) / .28)}
.n-sw-list .cs-was{margin-top:18px;padding-bottom:22px;border-bottom:1px solid var(--line)}
.n-sw-list .cs-was h3{margin-top:8px;font-size:var(--fs-title-sm);font-weight:500;letter-spacing:-.01em;color:var(--ink2);text-decoration-color:rgb(var(--ink-rgb) / .35)}
.n-sw-list .cs-was p{margin-top:8px;font-size:var(--fs-body-sm);color:var(--ink2)}
.n-sw-list .cs-now{margin-top:22px}
.n-sw-list .cs-now h3{margin-top:8px;color:var(--ink)}

/* fan steps */
.cs-step{display:block;margin-bottom:44px;font-size:13px;color:var(--ink2)}

/* why: three columns inside the dark card, the lead words bright */
.cs-cols{display:grid;margin-top:clamp(28px,4vw,40px);padding:0;list-style:none;border-top:1px solid rgb(255 255 255 / .14)}
.cs-cols li{padding:28px 0 36px}
.cs-cols .n-mono{font-size:13px;color:rgb(255 255 255 / .55)}
.cs-cols h3{margin-top:14px;font-size:var(--fs-title-lg);line-height:1.15;letter-spacing:-.02em;font-weight:600;text-wrap:balance}
.cs-cols h3 b{font-weight:600;color:var(--ticket)}
.cs-cols h3 span{color:rgb(255 255 255 / .55)}
.n .n-card-dark .cs-cols p{margin-top:12px;font-size:var(--fs-body-lg);line-height:1.5;max-width:34ch}
@media(min-width:960px){.cs-cols{grid-template-columns:repeat(3,minmax(0,1fr))}.cs-cols li+li{padding-left:32px;border-left:1px solid rgb(255 255 255 / .14)}.cs-cols li:first-child{padding-right:32px}.cs-cols li:nth-child(2){padding-right:32px}}

/* testimonials as a chat thread */
.th{position:relative;isolation:isolate;overflow:hidden;margin-top:0;padding:20px 20px 28px;border-radius:28px;background:radial-gradient(90% 70% at 85% 0%,rgb(var(--green-rgb) / .2),transparent 70%),var(--dark);color:var(--ticket)}
@media(min-width:640px){.th{padding:32px 44px 48px;border-radius:36px}}
.th-bar{display:flex;align-items:center;gap:14px;padding-bottom:20px;border-bottom:1px solid rgb(255 255 255 / .12)}
.th-faces{display:flex}
.th-faces img{width:40px;height:40px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 2px var(--dark)}
.th-faces img+img{margin-left:-10px}
.th-who{display:grid;gap:2px}
.th-who b{font-size:var(--fs-title-sm);font-weight:600;letter-spacing:-.01em}
.th-who span{display:inline-flex;align-items:center;gap:7px;font-size:13px;color:rgb(255 255 255 / .62)}
.th-who i{width:7px;height:7px;border-radius:50%;background:var(--green);box-shadow:0 0 0 3px rgb(var(--green-rgb) / .28)}
.th-list{display:grid;gap:clamp(28px,4vw,44px);margin:0;padding:clamp(28px,4vw,44px) 0 0;list-style:none}
.th-msg{display:grid;grid-template-columns:44px minmax(0,1fr);gap:14px;align-items:end}
@media(min-width:640px){.th-msg{grid-template-columns:56px minmax(0,1fr);gap:18px}}
.th-msg[data-side="r"]{grid-template-columns:minmax(0,1fr) 44px}
@media(min-width:640px){.th-msg[data-side="r"]{grid-template-columns:minmax(0,1fr) 56px}}
.th-msg[data-side="r"] .th-av{order:2}
.th-msg[data-side="r"] .th-col{justify-items:end;text-align:right}
.th-av{width:44px;height:44px;border-radius:50%;object-fit:cover;align-self:end}
@media(min-width:640px){.th-av{width:56px;height:56px}}
.th-col{display:grid;gap:10px;min-width:0}
.th-name{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;font-size:var(--fs-body-sm)}
.th-msg[data-side="r"] .th-name{justify-content:flex-end}
.th-name b{font-weight:600}
.th-name span{font-size:13px;color:rgb(255 255 255 / .55)}
.th-slot{position:relative;display:grid;max-width:min(100%,40ch)}
@media(min-width:960px){.th-slot{max-width:min(100%,46ch)}}
.th-bub{grid-area:1/1;margin:0;padding:20px 24px;border-radius:26px 26px 26px 8px;background:rgb(255 255 255 / .09);font-size:clamp(18px,1.9vw,25px);line-height:1.32;letter-spacing:-.02em;font-weight:500;text-align:left;text-wrap:pretty}
.th-msg[data-side="r"] .th-bub{border-radius:26px 26px 8px 26px;background:var(--green);color:var(--ticket-ink)}
.th-bub mark{color:inherit;background:linear-gradient(rgb(var(--green-rgb) / .5),rgb(var(--green-rgb) / .5)) no-repeat 0 92%/100% .38em;padding:0 .05em;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.th-msg[data-side="r"] .th-bub mark{background:linear-gradient(rgb(0 0 0 / .16),rgb(0 0 0 / .16)) no-repeat 0 92%/100% .38em}
.th-typing{grid-area:1/1;align-self:end;justify-self:start;display:inline-flex;gap:5px;padding:16px 18px;border-radius:22px 22px 22px 8px;background:rgb(255 255 255 / .09);opacity:0;pointer-events:none}
.th-msg[data-side="r"] .th-typing{justify-self:end;border-radius:22px 22px 8px 22px;background:rgb(var(--green-rgb) / .9)}
.th-typing i{width:7px;height:7px;border-radius:50%;background:rgb(255 255 255 / .7)}
.th-msg[data-side="r"] .th-typing i{background:rgb(0 0 0 / .55)}
/* before it plays: the bubble and the name wait, invisible but taking their space */
.th[data-on="0"] .th-bub,.th[data-on="0"] .th-name{opacity:0}
.th[data-on="1"] .th-typing{animation:th-type 1.1s var(--ease) calc(var(--k) * 2.6s + .3s) both}
.th[data-on="1"] .th-typing i{animation:th-dot .9s ease-in-out calc(var(--k) * 2.6s + .3s) 2}
.th[data-on="1"] .th-typing i:nth-child(2){animation-delay:calc(var(--k) * 2.6s + .45s)}
.th[data-on="1"] .th-typing i:nth-child(3){animation-delay:calc(var(--k) * 2.6s + .6s)}
.th[data-on="1"] .th-bub{animation:th-pop .6s var(--ease) calc(var(--k) * 2.6s + 1.4s) both}
.th[data-on="1"] .th-name{animation:th-fade .5s var(--ease) calc(var(--k) * 2.6s + 1.4s) both}
.th-msg[data-side="l"] .th-bub{transform-origin:0 100%}
.th-msg[data-side="r"] .th-bub{transform-origin:100% 100%}
@keyframes th-type{0%{opacity:0;transform:translateY(6px) scale(.94)}20%,80%{opacity:1;transform:none}100%{opacity:0;transform:scale(.94)}}
@keyframes th-dot{0%,100%{transform:translateY(0);opacity:.5}50%{transform:translateY(-4px);opacity:1}}
@keyframes th-pop{from{opacity:0;transform:translateY(8px) scale(.94);filter:blur(3px)}}
@keyframes th-fade{from{opacity:0}}
@media(prefers-reduced-motion:reduce){.th[data-on] .th-bub,.th[data-on] .th-name{opacity:1;animation:none}.th-typing{display:none}}

/* the other studies: three across */
@media(min-width:960px){.cs-more .st{grid-template-columns:repeat(3,minmax(0,1fr))}.cs-more .st .st-p{min-height:520px}}

/* the closing card is shorter than the landing's: less air above the line and a lower floor for the cubes */
.cs-page .cb-card{min-height:420px;padding:44px 20px 140px}
@media(min-width:840px){.cs-page .cb-card{min-height:500px;padding:64px 32px 190px}}

/* the closing line is longer than the landing's, so it sets a little smaller */
.cs-page .cb-copy h2{max-width:18ch;margin-inline:auto;font-size:clamp(34px,5.2vw,68px);line-height:1.02}
`;
