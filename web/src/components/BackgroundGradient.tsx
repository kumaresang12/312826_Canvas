import React from 'react';

export function BackgroundGradient() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <svg
        className="absolute w-full h-full"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Large teal-to-gold organic blob - top right */}
        <g filter="url(#bgBlur1)" opacity="0.18">
          <path
            d="M900 350C890 180 1100 80 1200 30C1220 26 1350 -20 1400 20C1480 80 1460 130 1340 145C1220 160 1100 200 1080 400C1060 600 850 700 720 700C590 698 530 610 660 596C790 582 912 480 900 350Z"
            fill="url(#grad1)"
          />
        </g>

        {/* Smaller teal blob - right side */}
        <g filter="url(#bgBlur2)" opacity="0.1">
          <path
            d="M1100 250C1095 170 1200 120 1260 90C1270 88 1330 65 1360 85C1410 120 1400 150 1330 158C1260 166 1200 190 1190 300C1180 410 1060 470 980 470C900 469 865 420 940 412C1015 404 1107 350 1100 250Z"
            fill="#62D1D8"
          />
        </g>

        {/* Large blurred circle - top center */}
        <g filter="url(#bgBlur3)" opacity="0.5">
          <circle cx="900" cy="100" r="200" fill="#EFECE5" />
        </g>

        {/* Teal circle - left side */}
        <g filter="url(#bgBlur3)" opacity="0.15">
          <circle cx="100" cy="300" r="200" fill="#7BB9BE" />
        </g>

        {/* Gold circle - bottom left */}
        <g filter="url(#bgBlur3)" opacity="0.08">
          <circle cx="50" cy="700" r="200" fill="#FFD581" />
        </g>

        {/* Warm circle - left center */}
        <g filter="url(#bgBlur3)" opacity="0.4">
          <circle cx="0" cy="550" r="200" fill="#EFE3CB" />
        </g>

        {/* Bottom warm circle */}
        <g filter="url(#bgBlur3)" opacity="0.12">
          <circle cx="1100" cy="800" r="200" fill="#EFE3CB" />
        </g>

        {/* Second organic blob - left */}
        <g filter="url(#bgBlur1)" opacity="0.12">
          <path
            d="M200 500C190 330 400 180 500 120C520 116 650 -20 700 20C780 80 760 130 640 145C520 160 400 200 380 400C360 600 200 700 100 700C0 698 -50 610 80 596C210 582 212 600 200 500Z"
            fill="url(#grad2)"
          />
        </g>

        {/* Soft blob - center */}
        <g filter="url(#bgBlur4)" opacity="0.15">
          <path
            d="M750 350C740 220 600 280 650 180C680 130 780 90 810 130C870 200 850 250 790 260C730 270 760 320 750 440C740 560 620 600 550 600C480 599 450 550 520 540C590 530 762 500 750 350Z"
            fill="url(#grad1)"
          />
        </g>

        {/* Decorative ellipse stroke - center top */}
        <g filter="url(#bgBlur5)" opacity="0.4">
          <ellipse
            cx="780"
            cy="250"
            rx="160"
            ry="220"
            stroke="url(#grad3)"
            strokeWidth="3"
            fill="none"
            transform="rotate(25 780 250)"
          />
        </g>

        {/* Thin ellipse stroke */}
        <ellipse
          cx="780"
          cy="250"
          rx="140"
          ry="200"
          stroke="url(#grad4)"
          strokeWidth="0.8"
          fill="none"
          opacity="0.4"
          transform="rotate(25 780 250)"
        />

        {/* Decorative circles - top right area */}
        <g opacity="0.25">
          <g filter="url(#bgBlur6)">
            <circle
              cx="870"
              cy="220"
              r="35"
              stroke="#FDFEFD"
              strokeWidth="6"
              fill="none"
              opacity="0.5"
            />
          </g>
          <g filter="url(#bgBlur6)">
            <circle
              cx="920"
              cy="200"
              r="13"
              stroke="#FDFEFD"
              strokeWidth="3"
              fill="none"
              opacity="0.5"
            />
          </g>
          <circle cx="955" cy="190" r="4" fill="#FDFEFD" opacity="0.3" />
          <circle cx="1000" cy="175" r="7" fill="#FDFEFD" opacity="0.2" />
        </g>

        {/* Glowing circles with gradient */}
        <g filter="url(#bgBlur7)" opacity="0.25">
          <ellipse cx="870" cy="230" rx="40" ry="42" fill="url(#grad5)" />
        </g>
        <g filter="url(#bgBlur7)" opacity="0.25">
          <ellipse cx="920" cy="210" rx="22" ry="23" fill="url(#grad5)" />
        </g>
        <g filter="url(#bgBlur7)" opacity="0.25">
          <ellipse cx="955" cy="195" rx="9" ry="10" fill="url(#grad5)" />
        </g>

        {/* Glowing line at bottom */}
        <g filter="url(#bgBlur8)" opacity="0.25">
          <line x1="500" y1="680" x2="940" y2="680" stroke="url(#grad6)" strokeWidth="2" />
        </g>

        {/* Small center blur */}
        <g filter="url(#bgBlur3)" opacity="0.4">
          <circle cx="450" cy="530" r="70" fill="#EFECE5" />
        </g>

        <defs>
          <filter
            id="bgBlur1"
            x="-200"
            y="-200"
            width="2000"
            height="1300"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="67" />
          </filter>
          <filter
            id="bgBlur2"
            x="-200"
            y="-200"
            width="2000"
            height="1300"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="67" />
          </filter>
          <filter
            id="bgBlur3"
            x="-500"
            y="-500"
            width="2500"
            height="2000"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="120" />
          </filter>
          <filter
            id="bgBlur4"
            x="-200"
            y="-200"
            width="2000"
            height="1300"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="40" />
          </filter>
          <filter
            id="bgBlur5"
            x="-200"
            y="-200"
            width="2000"
            height="1300"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="12" />
          </filter>
          <filter
            id="bgBlur6"
            x="-100"
            y="-100"
            width="1600"
            height="1100"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="2" />
          </filter>
          <filter
            id="bgBlur7"
            x="-100"
            y="-100"
            width="1600"
            height="1100"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="18" />
          </filter>
          <filter
            id="bgBlur8"
            x="-100"
            y="-100"
            width="1600"
            height="1100"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="3.5" />
          </filter>

          <linearGradient
            id="grad1"
            x1="1400"
            y1="100"
            x2="600"
            y2="700"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#9FDCE1" />
            <stop offset="1" stopColor="#EFE3CB" />
          </linearGradient>
          <linearGradient
            id="grad2"
            x1="700"
            y1="50"
            x2="100"
            y2="600"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#9FDCE1" />
            <stop offset="1" stopColor="#9FDCE1" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient
            id="grad3"
            x1="620"
            y1="100"
            x2="700"
            y2="400"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#9FDCE1" />
            <stop offset="1" stopColor="#EFE3CB" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id="grad4"
            x1="750"
            y1="50"
            x2="730"
            y2="250"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#9FDCE1" />
            <stop offset="1" stopColor="#EFE3CB" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id="grad5"
            x1="850"
            y1="200"
            x2="870"
            y2="260"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#9FDCE1" />
            <stop offset="1" stopColor="#EFE3CB" />
          </linearGradient>
          <linearGradient
            id="grad6"
            x1="500"
            y1="680"
            x2="940"
            y2="680"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#D8D1F6" stopOpacity="0" />
            <stop offset="0.5" stopColor="#9FDCE1" />
            <stop offset="1" stopColor="#D8D1F6" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
