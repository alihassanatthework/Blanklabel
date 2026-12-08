import { cn } from "@/lib/utils";

// U.S. flag drawn to the official specification (Executive Order 10834): 10:19 ratio, 13 stripes,
// canton 7 stripes tall and 0.76 of the hoist wide, 50 stars in 9 alternating rows of 6 and 5.
// Units: hoist = 650. Colors: Old Glory Red and Old Glory Blue.
const H = 650;
const W = 1235;
const STRIPE = H / 13;
const CANTON_W = 0.76 * H;
const CANTON_H = 7 * STRIPE;
const E = 0.054 * H; // vertical star spacing
const G = 0.063 * H; // horizontal star spacing
const R = (0.0616 * H) / 2; // star radius

const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 === 0 ? R : R * 0.382;
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  return `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`;
}).join(" ");

const STARS: [number, number][] = [];
for (let row = 0; row < 9; row++)
  for (let col = row % 2; col < 11; col += 2) STARS.push([G * (col + 1), E * (row + 1)]);

export function UsFlag({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn("h-3 w-auto shrink-0 rounded-[1.5px] shadow-[0_0_0_0.5px_rgba(0,0,0,0.25)]", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect width={W} height={H} fill="#FFFFFF" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} y={i * 2 * STRIPE} width={W} height={STRIPE} fill="#B22234" />
      ))}
      <rect width={CANTON_W} height={CANTON_H} fill="#3C3B6E" />
      <g fill="#FFFFFF">
        {STARS.map(([x, y]) => (
          <polygon key={`${x}-${y}`} points={STAR} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`} />
        ))}
      </g>
    </svg>
  );
}
