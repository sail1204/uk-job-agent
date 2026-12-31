export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "tel" | "url" | "yesno";
  hint?: string;
  options?: string[];
};

export const SECTIONS: { title: string; fields: Field[] }[] = [
  {
    title: "Contact",
    fields: [
      { key: "firstName", label: "First name" },
      { key: "lastName", label: "Last name" },
      { key: "email", label: "Email", type: "email" },
      { key: "phoneCountry", label: "Phone country", hint: "For example, United Kingdom" },
      { key: "phone", label: "Phone number", type: "tel" },
      { key: "city", label: "City you live in" },
    ],
  },
  {
    title: "Links",
    fields: [
      { key: "linkedin", label: "LinkedIn address", type: "url" },
      { key: "website", label: "Website or portfolio", type: "url" },
      { key: "github", label: "GitHub address", type: "url" },
    ],
  },
  {
    title: "Work",
    fields: [
      { key: "employer", label: "Current or last employer" },
      { key: "jobTitle", label: "Current or last job title" },
      { key: "noticePeriod", label: "Notice period" },
      { key: "salary", label: "Salary expectation" },
    ],
  },
  {
    title: "Right to work in the UK",
    fields: [
      {
        key: "workStatus",
        label: "Your status in the UK",
        options: ["Citizen", "Permanent Resident", "Visa Holder", "Require Sponsorship"],
      },
      { key: "rightToWorkUk", label: "Are you allowed to work in the UK?", type: "yesno" },
      { key: "needsSponsorship", label: "Will you need visa sponsorship, now or later?", type: "yesno" },
    ],
  },
];


// What to tell the person after a résumé has been read.
export function uploadNote(added: Record<string, string>, readable: boolean) {
  if (!readable) return "Uploaded. Its text could not be read, so no details were filled.";
  const labels = SECTIONS.flatMap((s) => s.fields).filter((f) => added[f.key]).map((f) => f.label);
  return labels.length
    ? `Uploaded and saved to your profile: ${labels.join(", ")}. Check they are right.`
    : "Uploaded. No empty profile boxes could be filled from it.";
}
