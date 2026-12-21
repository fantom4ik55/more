const base = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

export const SearchIcon = () => (
  <svg {...base}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </svg>
);

export const BagIcon = () => (
  <svg {...base}>
    <path d="M5 8h14l-1 12H6L5 8z" />
    <path d="M9 8V6a3 3 0 016 0v2" />
  </svg>
);

export const ArrowIcon = ({ dir = 'right' }) => (
  <svg {...base} style={{ transform: dir === 'left' ? 'rotate(180deg)' : 'none' }}>
    <path d="M4 12h16M14 6l6 6-6 6" />
  </svg>
);

export const PlusIcon = () => (
  <svg {...base} width="16" height="16">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const MinusIcon = () => (
  <svg {...base} width="16" height="16">
    <path d="M5 12h14" />
  </svg>
);

export const CloseIcon = () => (
  <svg {...base} width="18" height="18">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const CheckIcon = () => (
  <svg {...base} width="30" height="30" strokeWidth={1.8}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

// export const LockIcon = () => (
//   <svg {...base} width="16" height="16">
//     <rect x="5" y="11" width="14" height="9" rx="2" />
//     <path d="M8 11V8a4 4 0 018 0v3" />
//   </svg>
// );