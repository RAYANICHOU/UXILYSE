/** Données historiques de l'annuaire, masqué temporairement dans l'interface. */

export type Designer = {
  id: string;
  name: string;
  role: string;
  description: string;
  experienceYears: number;
  specialties: string[];
  location: string;
  availability: "disponible" | "bientôt" | "complet";
  languages: string[];
};

export const SPECIALTIES = [
  "UX Research",
  "UI Design",
  "Design System",
  "Mobile",
  "Accessibilité",
  "UX Writing",
  "Prototypage",
  "Audit UX",
] as const;

export const DESIGNERS: Designer[] = [
  {
    id: "amina-kone",
    name: "Amina Koné",
    role: "Product Designer Senior",
    description:
      "Spécialiste des parcours complexes, elle transforme les constats d'audit en interfaces claires et testées.",
    experienceYears: 8,
    specialties: ["Audit UX", "UX Research", "Design System"],
    location: "Abidjan · Remote",
    availability: "disponible",
    languages: ["Français", "Anglais"],
  },
  {
    id: "yao-kouassi",
    name: "Yao Kouassi",
    role: "UI Designer",
    description:
      "Passionné de hiérarchie visuelle et typographie, il rend les rapports d'audit concrets en maquettes soignées.",
    experienceYears: 5,
    specialties: ["UI Design", "Design System", "Prototypage"],
    location: "Abidjan · Remote",
    availability: "disponible",
    languages: ["Français"],
  },
  {
    id: "fatou-diallo",
    name: "Fatou Diallo",
    role: "UX Researcher",
    description:
      "Tests utilisateurs et entretiens : elle valide chaque recommandation avant de la confier aux équipes produit.",
    experienceYears: 6,
    specialties: ["UX Research", "Audit UX", "Accessibilité"],
    location: "Dakar · Remote",
    availability: "bientôt",
    languages: ["Français", "Anglais"],
  },
  {
    id: "marc-osei",
    name: "Marc Osei",
    role: "Designer Mobile",
    description:
      "Expert mobile-first, il corrige les frictions téléphone relevées dans vos audits en parcours fluides.",
    experienceYears: 4,
    specialties: ["Mobile", "Prototypage", "UI Design"],
    location: "Accra · Remote",
    availability: "disponible",
    languages: ["Anglais", "Français"],
  },
  {
    id: "sara-benali",
    name: "Sara Benali",
    role: "Content Designer",
    description:
      "UX writing et clarté : elle reformule titres, boutons et messages pour lever les incompréhensions.",
    experienceYears: 7,
    specialties: ["UX Writing", "Accessibilité", "Audit UX"],
    location: "Paris · Remote",
    availability: "disponible",
    languages: ["Français", "Anglais"],
  },
  {
    id: "ibrahim-traore",
    name: "Ibrahim Traoré",
    role: "Design System Lead",
    description:
      "Systèmes et accessibilité : il fiabilise couleurs, contrastes et composants sur le long terme.",
    experienceYears: 9,
    specialties: ["Design System", "Accessibilité", "UI Design"],
    location: "Bamako · Remote",
    availability: "complet",
    languages: ["Français"],
  },
];

export type DesignerFilters = {
  query: string;
  specialty: string; // "all" ou une spécialité
  availability: string; // "all" | "disponible" | "bientôt" | "complet"
  minExperience: number; // 0 = tous
};

export const DEFAULT_FILTERS: DesignerFilters = {
  query: "",
  specialty: "all",
  availability: "all",
  minExperience: 0,
};

export function filterDesigners(list: Designer[], filters: DesignerFilters): Designer[] {
  const q = filters.query.trim().toLowerCase();
  return list.filter((d) => {
    if (filters.specialty !== "all" && !d.specialties.includes(filters.specialty)) return false;
    if (filters.availability !== "all" && d.availability !== filters.availability) return false;
    if (d.experienceYears < filters.minExperience) return false;
    if (!q) return true;
    const hay =
      `${d.name} ${d.role} ${d.description} ${d.specialties.join(" ")} ${d.location}`.toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
}

export function experienceLabel(years: number): string {
  if (years < 2) return "Junior";
  if (years < 5) return "Confirmé";
  if (years < 8) return "Senior";
  return "Expert";
}
