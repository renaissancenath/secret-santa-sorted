/** Hand-drawn line icons for Secret Santa, Sorted. All 24x24, stroke in the current colour. */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const Gift = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="9" width="17" height="11.5" rx="1.2" />
    <path d="M2.5 6.5h19V9h-19zM12 6.5v14" />
    <path d="M12 6.5C10.5 3 6.5 2.6 6.6 4.8 6.7 6.4 10 6.5 12 6.5zM12 6.5c1.5-3.5 5.5-3.9 5.4-1.7-.1 1.6-3.4 1.7-5.4 1.7z" />
  </Svg>
);

export const Envelope = (p: P) => (
  <Svg {...p}>
    <rect x="2.5" y="5.5" width="19" height="13" rx="1.5" />
    <path d="M3 6.5l9 6.5 9-6.5" />
    <path d="M10 16.5h0M7.5 16.5h0" />
  </Svg>
);

export const Scroll = (p: P) => (
  <Svg {...p}>
    <path d="M7 3.5h11a2 2 0 0 1 2 2v1H9" />
    <path d="M7 3.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V6.5" />
    <path d="M8.5 9.5h6M8.5 12.5h6M8.5 15.5h4" />
  </Svg>
);

export const Hat = (p: P) => (
  <Svg {...p}>
    <path d="M4 18.5c2-6 5.5-12 11-13.5 2 .2 3 1.6 3.5 3.5" />
    <path d="M15 5c-1 4-1 8.5 1 13.5" />
    <rect x="3" y="18" width="15" height="3" rx="1.5" />
    <circle cx="19.5" cy="9.5" r="1.8" />
  </Svg>
);

export const Ribbon = (p: P) => (
  <Svg {...p}>
    <path d="M12 12c-3-5-8-6-8-3s5 3 8 3zM12 12c3-5 8-6 8-3s-5 3-8 3z" />
    <path d="M12 12l-4 8.5M12 12l4 8.5" />
    <circle cx="12" cy="12" r="1.4" />
  </Svg>
);

export const Lock = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    <path d="M12 14.5v2.5" />
  </Svg>
);

export const Hearts = (p: P) => (
  <Svg {...p}>
    <path d="M9 19S3 15.2 3 10.8A3.2 3.2 0 0 1 9 9a3.2 3.2 0 0 1 6 1.8" />
    <path d="M16 21s-4.5-2.8-4.5-6a2.4 2.4 0 0 1 4.5-1.2 2.4 2.4 0 0 1 4.5 1.2c0 3.2-4.5 6-4.5 6z" />
  </Svg>
);

export const Link = (p: P) => (
  <Svg {...p}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </Svg>
);

export const Parcel = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
    <path d="M3.5 7.5L12 12l8.5-4.5M12 12v9" />
    <path d="M7.8 5.3l8.4 4.5" />
  </Svg>
);

export const Stocking = (p: P) => (
  <Svg {...p}>
    <rect x="8" y="2.5" width="9" height="3.5" rx="1" />
    <path d="M9 6v7.5l-4.2 3.2a2.6 2.6 0 0 0 3.2 4.1L15 16.5a2.5 2.5 0 0 0 1-2V6" />
    <path d="M9.5 10h6" strokeDasharray="1 2" />
  </Svg>
);

export const Snowflake = (p: P) => (
  <Svg {...p}>
    <path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6" />
    <path d="M9.6 4.2L12 6.4l2.4-2.2M9.6 19.8L12 17.6l2.4 2.2M4.4 10.6l3.1-.9-.7-3.2M19.6 13.4l-3.1.9.7 3.2M4.4 13.4l3.1.9-.7 3.2M19.6 10.6l-3.1-.9.7-3.2" />
  </Svg>
);

export const Tree = (p: P) => (
  <Svg {...p}>
    <path d="M12 2.5l3 4.5h-1.5l3.5 5h-2l4 5.5H5l4-5.5H7l3.5-5H9z" />
    <path d="M12 17.5v4" />
  </Svg>
);

export const Bell = (p: P) => (
  <Svg {...p}>
    <path d="M6 16.5c1-1 1.2-3 1.2-6a4.8 4.8 0 0 1 9.6 0c0 3 .2 5 1.2 6z" />
    <path d="M4.5 16.5h15M10.5 19.5a1.6 1.6 0 0 0 3 0M12 4V2.8" />
  </Svg>
);

export const Music = (p: P) => (
  <Svg {...p}>
    <path d="M9 18.5V6l11-2.5v12.5" />
    <circle cx="6.5" cy="18.5" r="2.5" />
    <circle cx="17.5" cy="16" r="2.5" />
  </Svg>
);

export const MusicOff = (p: P) => (
  <Svg {...p}>
    <path d="M9 18.5V9M9 6l11-2.5v9" />
    <circle cx="6.5" cy="18.5" r="2.5" />
    <path d="M3 3l18 18" />
  </Svg>
);

export const Chat = (p: P) => (
  <Svg {...p}>
    <path d="M4 5.5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" />
    <path d="M8 11h0M12 11h0M16 11h0" strokeWidth={2.4} />
  </Svg>
);

export const Send = (p: P) => (
  <Svg {...p}>
    <path d="M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.5z" />
  </Svg>
);

export const Close = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const Plus = (p: P) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const Arrow = (p: P) => (
  <Svg {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);

export const Back = (p: P) => (
  <Svg {...p}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Svg>
);

export const Pin = (p: P) => (
  <Svg {...p}>
    <path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.3" />
  </Svg>
);

export const Coin = (p: P) => (
  <Svg {...p}>
    <ellipse cx="12" cy="7" rx="7.5" ry="3" />
    <path d="M4.5 7v5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V7M4.5 12v5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-5" />
  </Svg>
);

export const Calendar = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    <path d="M12 13.2l.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" />
  </Svg>
);

export const People = (p: P) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 20c.5-3.6 3-5.5 6-5.5s5.5 1.9 6 5.5" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M16 14.6c2.6-.3 4.6 1.3 5 4.4" />
  </Svg>
);

export const Scissors = (p: P) => (
  <Svg {...p}>
    <circle cx="6" cy="7" r="2.6" />
    <circle cx="6" cy="17" r="2.6" />
    <path d="M8.2 8.4L20 17M8.2 15.6L20 7" />
  </Svg>
);

export const Copy = (p: P) => (
  <Svg {...p}>
    <rect x="8.5" y="8.5" width="12" height="12" rx="2" />
    <path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3" />
  </Svg>
);

export const Check = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 12.5l4.5 4.5 10.5-10.5" />
  </Svg>
);

export const Shuffle = (p: P) => (
  <Svg {...p}>
    <path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M3 17h3.5c1.8 0 3-1.6 4.2-3.5M13.3 10.5C14.5 8.6 15.7 7 17.5 7H21" />
    <path d="M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5" />
  </Svg>
);

export const Door = (p: P) => (
  <Svg {...p}>
    <path d="M14 3.5H6.5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1H14" />
    <path d="M10 12h10.5M17.5 9l3 3-3 3" />
  </Svg>
);

/* Things to pledge to the Kindness Stocking */
export const Blanket = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 6.5h14a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2h-15z" />
    <path d="M3.5 6.5v13M17.5 6.5a3 3 0 0 0-3 3v10" />
    <path d="M7 10.5h4M7 14h4M7 17.5h4" strokeDasharray="1.5 2" />
  </Svg>
);

export const Sweater = (p: P) => (
  <Svg {...p}>
    <path d="M9 3.5c.6 1.6 1.6 2.5 3 2.5s2.4-.9 3-2.5l4.5 2 2 7-3 1-1-3v10h-11v-10l-1 3-3-1 2-7z" />
    <path d="M7.5 15h9M9 12.5l1 1 1-1 1 1 1-1 1 1 1-1" />
  </Svg>
);

export const Socks = (p: P) => (
  <Svg {...p}>
    <path d="M5 3.5h5v8l-3.5 3a2.3 2.3 0 0 1-3.2-3.3L5 10z" />
    <path d="M13 6.5h5v8l-3.5 3a2.3 2.3 0 0 1-3.2-3.3L13 13z" />
    <path d="M5 6h5M13 9h5" />
  </Svg>
);

export const Bowl = (p: P) => (
  <Svg {...p}>
    <path d="M3 11.5h18a9 9 0 0 1-18 0z" />
    <path d="M8 8c0-1.5 1.5-1.5 1.5-3M12 8c0-1.5 1.5-1.5 1.5-3M16 8c0-1.5 1.5-1.5 1.5-3" />
  </Svg>
);

export const Book = (p: P) => (
  <Svg {...p}>
    <path d="M3 5c3-1 6-1 9 1v14c-3-2-6-2-9-1z" />
    <path d="M21 5c-3-1-6-1-9 1v14c3-2 6-2 9-1z" />
  </Svg>
);

export const Teddy = (p: P) => (
  <Svg {...p}>
    <circle cx="6.5" cy="5.5" r="2" />
    <circle cx="17.5" cy="5.5" r="2" />
    <circle cx="12" cy="9" r="5" />
    <path d="M10.5 10.5c.8.7 2.2.7 3 0M10 8h0M14 8h0" />
    <path d="M7.5 13.5c-2 1.5-2.5 6.5 1 7h7c3.5-.5 3-5.5 1-7" />
  </Svg>
);

export const pledgeIcons = { blanket: Blanket, sweater: Sweater, socks: Socks, meal: Bowl, books: Book, toy: Teddy };
