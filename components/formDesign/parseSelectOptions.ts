export const parseSelectOptions = (raw: string) =>
  String(raw || '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const colonIdx = line.indexOf(':');
      const [label, value] = colonIdx >= 0 ? [line.slice(0, colonIdx), line.slice(colonIdx + 1)] : [line, line];
      return { label: label.trim(), value: (value || label).trim() };
    });
