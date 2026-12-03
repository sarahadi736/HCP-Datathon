export default function Background3D() {
  return (
    <div className="background-3d" aria-hidden="true">
      <svg
        className="background-3d__waves"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        focusable="false"
      >
        <defs>
          <linearGradient id="background-wave-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0" />
            <stop offset="18%" stopColor="#bae6fd" stopOpacity=".04" />
            <stop offset="42%" stopColor="#38bdf8" stopOpacity=".1" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity=".18" />
          </linearGradient>
          <linearGradient id="background-wave-mid" x1="0" y1="0" x2=".2" y2="1">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0" />
            <stop offset="18%" stopColor="#7dd3fc" stopOpacity=".04" />
            <stop offset="48%" stopColor="#38bdf8" stopOpacity=".12" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity=".2" />
          </linearGradient>
          <linearGradient id="background-wave-front" x1="0" y1="0" x2=".1" y2="1">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0" />
            <stop offset="18%" stopColor="#7dd3fc" stopOpacity=".05" />
            <stop offset="45%" stopColor="#38bdf8" stopOpacity=".13" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity=".22" />
          </linearGradient>
          <linearGradient id="background-wave-highlight" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0" />
            <stop offset="48%" stopColor="#bae6fd" stopOpacity=".48" />
            <stop offset="100%" stopColor="#a5f3fc" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="background-3d__wave background-3d__wave--far">
          <path
            d="M-100 400 C130 320 280 350 470 420 C680 500 810 485 1010 410 C1190 345 1370 355 1540 425 V930 H-100 Z"
            fill="url(#background-wave-far)"
          />
          <path
            d="M-100 400 C130 320 280 350 470 420 C680 500 810 485 1010 410 C1190 345 1370 355 1540 425"
            fill="none"
            stroke="url(#background-wave-highlight)"
            strokeWidth="2"
          />
        </g>
        <g className="background-3d__wave background-3d__wave--mid">
          <path
            d="M-100 535 C110 455 300 480 490 545 C700 615 875 585 1050 515 C1240 440 1390 475 1540 535 V930 H-100 Z"
            fill="url(#background-wave-mid)"
          />
          <path
            d="M-100 535 C110 455 300 480 490 545 C700 615 875 585 1050 515 C1240 440 1390 475 1540 535"
            fill="none"
            stroke="url(#background-wave-highlight)"
            strokeWidth="2"
          />
        </g>
        <g className="background-3d__wave background-3d__wave--front">
          <path
            d="M-100 670 C100 605 275 615 470 675 C680 740 850 725 1045 655 C1230 590 1390 620 1540 675 V930 H-100 Z"
            fill="url(#background-wave-front)"
          />
          <path
            d="M-100 670 C100 605 275 615 470 675 C680 740 850 725 1045 655 C1230 590 1390 620 1540 675"
            fill="none"
            stroke="url(#background-wave-highlight)"
            strokeWidth="2"
          />
        </g>
      </svg>
    </div>
  );
}
