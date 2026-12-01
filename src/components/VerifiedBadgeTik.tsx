interface VerifiedBadgeTikProps {
  size?: 'sm' | 'md' | 'lg';
  isBn?: boolean;
  className?: string;
}

export function VerifiedBadgeTik({
  size = 'md',
  isBn = false,
  className = '',
}: VerifiedBadgeTikProps) {
  const sizeClass =
    size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';
  const label = isBn ? 'অ্যাডমিন ভেরিফায়েড টিক মার্ক' : 'Verified by Admin';

  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={sizeClass}
        aria-hidden="true"
      >
        <path
          d="M12 1.75L14.84 3.56L18.19 3.35L19.57 6.42L22.25 8.43L21.58 11.72L22.87 14.83L20.57 17.28L19.72 20.53L16.41 21.02L14 23.38L10.89 22.14L7.56 22.82L5.64 20.06L2.37 19.04L2.39 15.68L0.43 12.95L2.12 10.03L1.75 6.69L4.77 5.18L6.68 2.41L9.99 2.96L12 1.75Z"
          fill="#0284C7"
        />
        <path
          d="M8.6 12.3L10.95 14.65L15.7 9.65"
          stroke="#FFFFFF"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
