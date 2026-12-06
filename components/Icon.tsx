import { ICONS } from "./icons";

export default function Icon({ name, size = 18, className }: { name: keyof typeof ICONS; size?: number; className?: string }) {
  return (
    <span
      className={className}
      style={{ display: "inline-block", width: size, height: size, lineHeight: 0, flex: "none" }}
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
      aria-hidden
    />
  );
}
