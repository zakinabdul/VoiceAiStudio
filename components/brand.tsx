import { AudioLines } from 'lucide-react';
import Link from 'next/link';

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Callwell home">
      <span className="brand-mark">
        <AudioLines size={23} />
      </span>
      <span className="brand-name">Callwell</span>
    </Link>
  );
}

export function Signal() {
  return (
    <svg
      className="signal"
      aria-hidden="true"
      viewBox="0 0 800 340"
      fill="none"
    >
      <defs>
        <linearGradient id="spectrum">
          <stop stopColor="#7d6aff" />
          <stop offset=".45" stopColor="#b3aaff" />
          <stop offset=".8" stopColor="#62edda" />
          <stop offset="1" stopColor="#65baff" />
        </linearGradient>
      </defs>
      {Array.from({ length: 54 }, (_, i) => (
        <path
          key={i}
          stroke="url(#spectrum)"
          strokeOpacity={0.35 + i / 95}
          strokeWidth="1.25"
          d={`M-5 ${160 + i * 1.6} C180 ${300 - i * 4},210 ${-225 + i * 10},385 ${170 + i} S620 ${340 - i * 11},805 ${115 + i * 2.2}`}
        />
      ))}
    </svg>
  );
}
