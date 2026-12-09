export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Gancho e hastes do cabide */}
      <path
        d="M32 15C32 10.5 36.2 8 39 10.8C41.2 13 38.6 16.6 34.4 18.2L32 19.2L10 31.2C7.4 32.6 8.4 36.5 11.4 36.5H19"
        stroke="#CBA168"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M32 19.2L54 31.2C56.6 32.6 55.6 36.5 52.6 36.5H45"
        stroke="#CBA168"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Letra D estilizada */}
      <path
        d="M22 23V51H33.5C42.8 51 49 45.2 49 37C49 28.8 42.8 23 33.5 23H22Z"
        stroke="#CBA168"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Curva diagonal de renovação */}
      <path
        d="M20 49.5C28 40 37 35 51 34.5"
        stroke="#CBA168"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
