import type { SVGProps } from "react";

export type IconName =
  "arrow-up-right" | "arrow-right" | "arrow-left" | "sparkle" | "close";

export function Icon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName }) {
  const shared = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    focusable: false,
    ...props,
  };

  if (name === "arrow-up-right")
    return (
      <svg {...shared}>
        <path d="M7 17 17 7M8 7h9v9" />
      </svg>
    );
  if (name === "arrow-right")
    return (
      <svg {...shared}>
        <path d="M4 12h15M13 6l6 6-6 6" />
      </svg>
    );
  if (name === "arrow-left")
    return (
      <svg {...shared}>
        <path d="M20 12H5m6 6-6-6 6-6" />
      </svg>
    );
  if (name === "close")
    return (
      <svg {...shared}>
        <path d="m6 6 12 12M18 6 6 18" />
      </svg>
    );
  return (
    <svg {...shared}>
      <path d="M12 2.5 14 9l6.5 3-6.5 2-2 7-2-7-6.5-2L10 9l2-6.5Z" />
      <path d="m19 2 1 2m2 3-2 1" />
    </svg>
  );
}
