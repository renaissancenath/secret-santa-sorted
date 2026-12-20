const flakes = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 1.7) % 12,
  duration: 10 + ((i * 3) % 9),
  size: 6 + ((i * 5) % 10),
}));

/** Gentle falling snow. Hidden for people who prefer reduced motion. */
export default function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((f, i) => (
        <span
          key={i}
          style={{
            left: `${f.left}%`,
            animationDelay: `${f.delay}s`,
            animationDuration: `${f.duration}s`,
            fontSize: `${f.size}px`,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}
