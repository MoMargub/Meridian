const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
});

export function formatDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "Unknown" : dateFormatter.format(date);
}
