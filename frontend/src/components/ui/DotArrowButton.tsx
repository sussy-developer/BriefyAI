import type { ButtonHTMLAttributes } from "react";

interface DotArrowButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  size?: "md" | "lg";
  fullWidth?: boolean;
}

/** Pill CTA with circular dot-matrix chevron badge matching the studio's bold theme. */
export function DotArrowButton({
  label,
  size = "md",
  fullWidth = false,
  className = "",
  type = "button",
  ...rest
}: DotArrowButtonProps) {
  return (
    <button
      type={type}
      className={`studio-arrow-trigger ${fullWidth ? "w-full" : ""} ${className}`}
      {...rest}
    >
      <span
        data-size={size}
        className={`studio-arrow-surface ${fullWidth ? "w-full" : ""}`}
      >
        <span className="studio-arrow-text">{label}</span>
        <span className="studio-arrow-icon" aria-hidden="true">
          <svg
            width="13"
            height="15"
            viewBox="0 0 16 19"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle cx="1.61321" cy="1.61321" r="1.5" fill="#141418" />
            <circle cx="5.73583" cy="1.61321" r="1.5" fill="#141418" />
            <circle cx="5.73583" cy="5.5566" r="1.5" fill="#141418" />
            <circle cx="9.85851" cy="5.5566" r="1.5" fill="#141418" />
            <circle cx="9.85851" cy="9.5" r="1.5" fill="#141418" />
            <circle cx="13.9811" cy="9.5" r="1.5" fill="#141418" />
            <circle cx="5.73583" cy="13.4434" r="1.5" fill="#141418" />
            <circle cx="9.85851" cy="13.4434" r="1.5" fill="#141418" />
            <circle cx="1.61321" cy="17.3868" r="1.5" fill="#141418" />
            <circle cx="5.73583" cy="17.3868" r="1.5" fill="#141418" />
          </svg>
        </span>
      </span>
    </button>
  );
}
