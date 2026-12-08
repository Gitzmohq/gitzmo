import { formatAbsolute, formatRelative } from "#/lib/format";

export function RelativeTime(props: {
  value: Date | string | null | undefined;
  className?: string;
}) {
  const absolute = formatAbsolute(props.value);
  const relative = formatRelative(props.value);

  return (
    <time
      className={props.className}
      dateTime={props.value ? new Date(props.value).toISOString() : undefined}
      title={absolute === "—" ? undefined : absolute}
    >
      {relative}
    </time>
  );
}
