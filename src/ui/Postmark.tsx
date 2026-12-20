/** A round postmark with a city name around the edge: how each friend appears. */
export default function Postmark({ name, city, tone = 'red', size = 64 }: { name: string; city: string; tone?: 'red' | 'green' | 'gold' | 'grey'; size?: number }) {
  const id = `pm-${(city + name).replace(/[^a-z0-9]/gi, '')}`;
  const label = `${city.toUpperCase()} · ${city.toUpperCase()} · `;
  return (
    <svg className={`postmark ${tone}`} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`${name}, ${city}`}>
      <defs>
        <path id={id} d="M32,32 m-22,0 a22,22 0 1,1 44,0 a22,22 0 1,1 -44,0" />
      </defs>
      <circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="15" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
      <text fontSize="7.2" letterSpacing="1.2" fill="currentColor" fontFamily="var(--font-body)" fontWeight="700">
        <textPath href={`#${id}`}>{label.slice(0, 40)}</textPath>
      </text>
      <text x="32" y="38" textAnchor="middle" fontSize="17" fill="currentColor" fontFamily="var(--font-display)" fontWeight="700">
        {name.slice(0, 1).toUpperCase()}
      </text>
    </svg>
  );
}
