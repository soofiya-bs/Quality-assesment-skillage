import Image from "next/image";

/** Skillage Academy logo (public/skillage-logo.png, 646 × 162). */
export function Logo({ size = "md" }: { size?: "sm" | "md" }) {
  const h = size === "sm" ? 44 : 64;
  return (
    <Image
      className={`logo logo-${size}`}
      src="/skillage-logo.png"
      alt="Skillage Academy, Malappuram"
      width={Math.round((h * 646) / 162)}
      height={h}
      priority
    />
  );
}
