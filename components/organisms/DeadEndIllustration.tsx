/* A soft 3D clay figure that shrugs, in the family of a glossy toy: rounded shapes, a light from the top left, a darker underside, a small highlight on every form, a blurred floor shadow. Brand green
   throughout (a lighter lime for the head and hands, so no skin tone is implied). It pops in once when the page opens, then every few seconds the shoulders go up, the elbows go out, the palms open, the brows lift and the head sinks
   in a touch, holds for a beat and relaxes; it blinks now and then. Pure SVG and CSS (no script). The finished drawing is the shrug itself, so with reduced motion everything stops on that pose. */
function Arm() {
  /* drawn in the shrug pose from the shoulder (134,128): the upper arm goes out, the forearm goes up, a cream hand on top; the animation swings it down to rest and back */
  return (
    <g className="de-a">
      <path d="M134 131 L108 141" stroke="#3f7a26" strokeWidth="16" strokeLinecap="round" fill="none" />
      <path d="M134 128 L108 138" stroke="#7fc84d" strokeWidth="16" strokeLinecap="round" fill="none" />
      <path d="M134 124 L108 134" stroke="#c9f39b" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".55" />
      <g className="de-b">
        <path d="M108 141 L100 113" stroke="#3f7a26" strokeWidth="16" strokeLinecap="round" fill="none" />
        <path d="M108 138 L100 110" stroke="#7fc84d" strokeWidth="16" strokeLinecap="round" fill="none" />
        <path d="M104 134 L97 108" stroke="#c9f39b" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".55" />
        <circle cx="99" cy="102" r="9" fill="url(#de-cream)" />
        <ellipse cx="96" cy="98" rx="3.5" ry="2.5" fill="#fff" opacity=".7" />
      </g>
    </g>
  );
}

export default function DeadEndIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 240" role="img" aria-label="A little clay figure shrugging" className={className}>
      <defs>
        <linearGradient id="de-body" x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#c3f08f" />
          <stop offset=".45" stopColor="#97dd62" />
          <stop offset="1" stopColor="#5a9e36" />
        </linearGradient>
        <linearGradient id="de-cream" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#e6fbc9" />
          <stop offset=".55" stopColor="#b4e981" />
          <stop offset="1" stopColor="#7cc04b" />
        </linearGradient>
        <filter id="de-blur" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="4" /></filter>
        <filter id="de-soft" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="2.5" /></filter>
      </defs>
      <style>{`
        .de-pop{transform-origin:160px 204px;animation:de-pop .8s cubic-bezier(.16,1,.3,1) both}
        @keyframes de-pop{from{opacity:0;transform:scale(.9) translateY(8px)}to{opacity:1;transform:none}}
        .de-a{transform-origin:134px 128px;animation:de-a 7s cubic-bezier(.3,.9,.3,1) 1.4s infinite backwards}
        .de-b{transform-origin:108px 138px;animation:de-b 7s cubic-bezier(.3,.9,.3,1) 1.4s infinite backwards}
        @keyframes de-a{0%,34%{transform:rotate(-59deg)}44%,70%{transform:rotate(0)}82%,100%{transform:rotate(-59deg)}}
        @keyframes de-b{0%,36%{transform:rotate(-100deg)}47%,70%{transform:rotate(0)}84%,100%{transform:rotate(-100deg)}}
        .de-head{transform-origin:160px 112px;animation:de-head 7s cubic-bezier(.3,.9,.3,1) 1.4s infinite backwards}
        @keyframes de-head{0%,36%{transform:translateY(0) rotate(0)}46%,70%{transform:translateY(4px) rotate(-5deg)}84%,100%{transform:translateY(0) rotate(0)}}
        .de-brows{animation:de-brows 7s cubic-bezier(.3,.9,.3,1) 1.4s infinite backwards}
        @keyframes de-brows{0%,38%{transform:translateY(0)}48%,70%{transform:translateY(-3px)}84%,100%{transform:translateY(0)}}
        .de-eye{transform-box:fill-box;transform-origin:center;animation:de-blink 5s ease-in-out 2.4s infinite backwards}
        @keyframes de-blink{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
        .de-shadow{transform-box:fill-box;transform-origin:center;animation:de-shadow 7s cubic-bezier(.3,.9,.3,1) 1.4s infinite backwards}
        @keyframes de-shadow{0%,36%{transform:scaleX(1)}46%,70%{transform:scaleX(.93)}84%,100%{transform:scaleX(1)}}
        @media (prefers-reduced-motion:reduce){.de-pop,.de-a,.de-b,.de-head,.de-brows,.de-eye,.de-shadow{animation:none}}
      `}</style>

      <g className="de-pop">
        {/* the floor shadow */}
        <ellipse className="de-shadow" cx="160" cy="210" rx="58" ry="7" fill="currentColor" opacity=".22" filter="url(#de-blur)" />

        {/* the feet */}
        <ellipse cx="146" cy="203" rx="14" ry="8" fill="#3f7a26" />
        <ellipse cx="174" cy="203" rx="14" ry="8" fill="#3f7a26" />
        <ellipse cx="143" cy="200" rx="6" ry="2.6" fill="#97dd62" opacity=".5" />
        <ellipse cx="171" cy="200" rx="6" ry="2.6" fill="#97dd62" opacity=".5" />

        {/* the arms sit behind the body, the right one the left one mirrored */}
        <Arm />
        <g transform="translate(320 0) scale(-1 1)"><Arm /></g>

        {/* the body */}
        <rect x="128" y="106" width="64" height="94" rx="32" fill="url(#de-body)" />
        <rect x="128" y="106" width="64" height="94" rx="32" fill="none" stroke="#2f6a1a" strokeOpacity=".25" strokeWidth="2" />
        <ellipse cx="146" cy="136" rx="6" ry="17" fill="#fff" opacity=".28" filter="url(#de-soft)" transform="rotate(8 146 136)" />
        <ellipse cx="160" cy="116" rx="24" ry="6" fill="#2f6a1a" opacity=".3" filter="url(#de-soft)" />

        {/* the head: it sinks in and tilts, the brows lift, the eyes blink */}
        <g className="de-head">
          <circle cx="160" cy="84" r="29" fill="url(#de-cream)" />
          <ellipse cx="148" cy="68" rx="11" ry="6" fill="#fff" opacity=".6" filter="url(#de-soft)" transform="rotate(-25 148 68)" />
          <g className="de-brows" stroke="#1f2b17" strokeWidth="2.6" strokeLinecap="round" fill="none">
            <path d="M143 73 L154 69 M166 69 L177 73" />
          </g>
          <g>
            <ellipse className="de-eye" cx="151" cy="84" rx="3.2" ry="4.4" fill="#1f2b17" />
            <ellipse className="de-eye" cx="169" cy="84" rx="3.2" ry="4.4" fill="#1f2b17" />
            <circle cx="152.2" cy="82.4" r="1.1" fill="#fff" />
            <circle cx="170.2" cy="82.4" r="1.1" fill="#fff" />
          </g>
          <path d="M152 97 q4 -3.5 8 0 t8 0" stroke="#1f2b17" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </g>
      </g>
    </svg>
  );
}
