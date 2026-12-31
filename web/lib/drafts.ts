// Matches job_agent/applications/forms.py, which creates these fields.
export type DraftField = {
  key: string;
  label: string;
  required: boolean;
  type: "contact" | "resume" | "profile" | "yours" | "question";
  options: string[];
  value: string;
  source: string;
};

export function questionKey(label: string) {
  return (label.toLowerCase().match(/[a-z0-9]+/g) ?? []).join(" ").slice(0, 300);
}

export function missing(fields: DraftField[]) {
  return fields.filter((f) => f.required && !f.value && f.type !== "yours");
}
