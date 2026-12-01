type CoordonneesSite = {
  email: string | null;
  telephone: string | null;
  localisation: string;
  reseauxSociaux: {
    linkedin: string | null;
    instagram: string | null;
    facebook: string | null;
    github: string | null;
  };
};

export const COORDONNEES_SITE: CoordonneesSite = {
  email: null,
  telephone: null,
  localisation: "Tanger–Tétouan–Al Hoceïma, Maroc",
  reseauxSociaux: {
    linkedin: null,
    instagram: null,
    facebook: null,
    github: null,
  },
};
