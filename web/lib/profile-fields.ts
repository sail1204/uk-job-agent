export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "tel" | "url" | "yesno";
  hint?: string;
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
      { key: "rightToWorkUk", label: "Are you allowed to work in the UK?", type: "yesno" },
      { key: "needsSponsorship", label: "Will you need visa sponsorship, now or later?", type: "yesno" },
    ],
  },
];

