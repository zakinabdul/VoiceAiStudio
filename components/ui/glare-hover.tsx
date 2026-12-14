'use client';

import type { ComponentProps, CSSProperties } from 'react';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';

type Color = `#${string}`;
type RGBA = `rgba(${number},${number},${number},${number})`;

type GlareHoverProps = ComponentProps<'div'> & {
  color?: Color;
  opacity?: number;
  angle?: number;
  size?: number;
  duration?: number;
  playOnce?: boolean;
  background?: string;
};

function parseHex(color: Color, opacity: number): RGBA | Color {
  const hex = color.replace('#', '');
  const parse = (value: string) => Number.parseInt(value, 16);
  if (/^[0-9A-Fa-f]{6}$/.test(hex)) {
    return `rgba(${parse(hex.slice(0, 2))},${parse(hex.slice(2, 4))},${parse(hex.slice(4, 6))},${opacity})`;
  }
  if (/^[0-9A-Fa-f]{3}$/.test(hex)) {
    return `rgba(${parse(hex[0] + hex[0])},${parse(hex[1] + hex[1])},${parse(hex[2] + hex[2])},${opacity})`;
  }
  return color;
}

export default function GlareHover({
  background = 'transparent',
  children,
  color = '#ffffff',
  opacity = 0.18,
  angle = -45,
  size = 250,
  duration = 450,
  playOnce = true,
  className,
  style,
  ...props
}: GlareHoverProps) {
  const rgba = useMemo(() => parseHex(color, opacity), [color, opacity]);
  const cssVars = {
    '--gh-angle': `${angle}deg`,
    '--gh-duration': `${duration}ms`,
    '--gh-size': `${size}%`,
    '--gh-rgba': rgba,
    background,
    ...style,
  } as CSSProperties;

  return (
    <div
      {...props}
      className={cn(
        `relative grid size-fit cursor-pointer place-items-center overflow-hidden bg-transparent before:pointer-events-none before:absolute before:inset-0 before:z-10 before:bg-no-repeat before:content-[''] before:[background-image:linear-gradient(var(--gh-angle),transparent_60%,var(--gh-rgba)_70%,transparent,transparent_100%)] before:[background-size:var(--gh-size)_var(--gh-size),100%_100%] before:[background-position:-100%_-100%,0_0]`,
        !playOnce && 'before:transition-[background-position] before:duration-[var(--gh-duration)] before:ease-in-out',
        playOnce && 'before:transition-none hover:before:transition-[background-position] hover:before:duration-[var(--gh-duration)]',
        'hover:before:[background-position:100%_100%,0_0]',
        className,
      )}
      style={cssVars}
    >
      {children}
    </div>
  );
}
